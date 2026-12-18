// End-to-end API tests with fake Stripe/Anthropic/Resend and an in-memory DB.
// Run: npm test
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, signedWebhook, samplePdf } from './helpers.mjs';
import { PAID_ONLY_KEYS } from '../lib/redact.js';
import { REQUIRED_SECTIONS } from '../lib/prompt.js';

const leaks = (obj) => {
  const s = JSON.stringify(obj);
  return ['PAID-', 'PAID-SECRET', 'PAID-INSIGHT', 'PAID-LI', 'PAID-W1'].filter(m => s.includes(m));
};
const assertRedacted = (data) => {
  for (const k of PAID_ONLY_KEYS) assert.equal(data[k], undefined, `paid key ${k} leaked`);
  assert.deepEqual(leaks(data), [], 'paid content leaked');
  assert.equal(data.hardTruth.coreDisconnect, 'FREE core disconnect');
  assert.equal(data.scores.overall, 52);
};
const webhook = (t, sessionId) => {
  const { payload, header } = signedWebhook({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: sessionId } } });
  return fetch(`${t.base}/api/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'stripe-signature': header }, body: payload });
};
const sessionIdFromUrl = (url) => url.split('/').pop();

describe('free roast', () => {
  let t; before(async () => { t = await startApp(); }); after(() => t.close());

  test('returns only free content, stores the full report, emails a result link', async () => {
    const r = await t.analyze('Jane@Example.com');
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.isPaid, false);
    assertRedacted(r.data.data);
    const row = t.db._analyses.find(a => a.result_id === r.data.resultId);
    assert.equal(row.email, 'jane@example.com');
    assert.equal(row.status, 'complete');
    for (const k of REQUIRED_SECTIONS) assert.ok(row.results_data[k], `stored report missing ${k}`);
    assert.equal(row.resume_url, undefined, 'resume file must not be stored');
    const mail = t.resend.sent.at(-1);
    assert.match(mail.subject, /52\/100/);
    assert.ok(mail.html.includes(`/results/${r.data.resultId}`));
    assert.deepEqual(leaks({ html: mail.html.replace(/PAID-/g, '') }), []);
    assert.equal(t.resend.audience.length, 0, 'no marketing enrolment without consent');
  });

  test('marketing list only with explicit consent', async () => {
    await t.analyze('optin@example.com', { consent: true });
    assert.equal(t.resend.audience.length, 1);
    assert.equal(t.resend.audience[0].email, 'optin@example.com');
  });

  test('second free roast for the same email (any case) is paywalled server-side', async () => {
    const r = await t.analyze('JANE@example.com ');
    assert.deepEqual(r.data, { paywalled: true });
    assert.equal(t.db._analyses.filter(a => a.email === 'jane@example.com').length, 1);
  });

  test('deep link for an unpaid report is redacted; pdf and rewrite refused', async () => {
    const row = t.db._analyses.find(a => a.email === 'jane@example.com');
    const r = await t.call('GET', `/api/results/${row.result_id}`);
    assert.equal(r.status, 200);
    assert.equal(r.data.isPaid, false);
    assertRedacted(r.data.results);
    assert.equal((await t.call('GET', `/api/results/${row.result_id}/pdf`)).status, 403);
    assert.equal((await t.call('POST', '/api/rewrite', { json: { resultId: row.result_id, index: 0 } })).status, 403);
  });

  test('old client-trusting endpoint is gone', async () => {
    const r = await t.call('POST', '/api/resend-results', { json: { email: 'x@y.com', data: { scores: {} }, sessionId: 'cs_test_x' } });
    assert.equal(r.status, 404);
  });
});

describe('upgrade from a free roast (emailed link, another device)', () => {
  let t, resultId, sessionId; before(async () => { t = await startApp(); }); after(() => t.close());

  test('checkout from the report link needs no email and pays for that report', async () => {
    resultId = (await t.analyze('amaya@example.com')).data.resultId;
    const r = await t.call('POST', '/api/create-checkout', { json: { resultId } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    sessionId = sessionIdFromUrl(r.data.url);
    const s = t.stripe.sessions.get(sessionId);
    assert.equal(s.customer_email, 'amaya@example.com');
    assert.equal(s.metadata.result_id, resultId);
    assert.equal(s.metadata.kind, 'unlock');
    assert.ok(!s._params.success_url.includes('email='), 'no email in redirect URL');
  });

  test('webhook records the purchase, unlocks the report and sends the paid email once', async () => {
    t.stripe.complete(sessionId);
    const before = t.resend.sent.length;
    assert.equal((await webhook(t, sessionId)).status, 200);
    assert.equal((await webhook(t, sessionId)).status, 200); // Stripe retry
    const v = await t.call('GET', `/api/verify-payment?session_id=${sessionId}`); // browser redirect also fires
    assert.equal(v.data.paid, true);
    assert.equal(v.data.resultId, resultId);
    assert.equal(t.db._purchases.length, 1);
    const paidMails = t.resend.sent.slice(before);
    assert.equal(paidMails.length, 1, 'exactly one paid email');
    assert.equal(paidMails[0].attachments?.[0]?.filename, 'resume-roast-report.pdf');
    assert.ok(paidMails[0].html.includes(`/results/${resultId}`));
  });

  test('every promised deliverable is in the unlocked report, from a fresh device', async () => {
    const r = await t.call('GET', `/api/results/${resultId}`, { headers: { 'user-agent': 'other-device' } });
    assert.equal(r.data.isPaid, true);
    for (const k of REQUIRED_SECTIONS) assert.ok(r.data.results[k], `missing ${k}`);
    assert.equal(r.data.results.rewriteSuggestions.length, 5);
    assert.ok(r.data.results.linkedInRewrite.aboutSection);
    assert.ok(r.data.results.thirtyDayPlan.week4);
    const days = (new Date(r.data.accessExpiresAt) - Date.now()) / 86400000;
    assert.ok(days > 89 && days <= 90.01, `access ~90 days, got ${days}`);
  });

  test('paid PDF downloads', async () => {
    const r = await t.call('GET', `/api/results/${resultId}/pdf`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'application/pdf');
    assert.equal(r.data.slice(0, 5).toString(), '%PDF-');
  });

  test('buying again for an already-paid report is blocked', async () => {
    const r = await t.call('POST', '/api/create-checkout', { json: { resultId } });
    assert.deepEqual(r.data, { alreadyPaid: true, resultId });
  });

  test('rewrite studio uses the real target role, caps usage, refunds failures', async () => {
    const r = await t.call('POST', '/api/rewrite', { json: { resultId, index: 1 } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.rewritesLeft, 14);
    const prompt = t.anthropic.calls.at(-1).messages[0].content;
    assert.match(prompt, /for a HR Manager role/);
    assert.ok(!prompt.includes('PAID-LINKEDIN-HEADLINE'), 'must not use the LinkedIn headline as job title');
    assert.equal((await t.call('POST', '/api/rewrite', { json: { resultId, index: 99 } })).status, 404);
    t.anthropic.state.failAll = true;
    const f = await t.call('POST', '/api/rewrite', { json: { resultId, index: 0 } });
    assert.equal(f.status, 502);
    t.anthropic.state.failAll = false;
    assert.equal(t.db._analyses.find(a => a.result_id === resultId).rewrites_used, 1, 'failed rewrite refunded');
    for (let i = 0; i < 14; i++) assert.equal((await t.call('POST', '/api/rewrite', { json: { resultId, index: 0 } })).status, 200);
    const capped = await t.call('POST', '/api/rewrite', { json: { resultId, index: 0 } });
    assert.equal(capped.status, 429);
  });
});

describe('purchase before roasting (paywall path)', () => {
  let t, sessionId; before(async () => { t = await startApp(); }); after(() => t.close());

  test('credit purchase via redirect only (no webhook) gives one full roast', async () => {
    await t.analyze('sam@example.com');
    assert.deepEqual((await t.analyze('sam@example.com')).data, { paywalled: true });
    const c = await t.call('POST', '/api/create-checkout', { json: { email: 'sam@example.com' } });
    sessionId = sessionIdFromUrl(c.data.url);
    assert.equal(t.stripe.sessions.get(sessionId).metadata.kind, 'credit');
    t.stripe.complete(sessionId);
    const v = await t.call('GET', `/api/verify-payment?session_id=${sessionId}`);
    assert.equal(v.data.paid, true);
    assert.equal(v.data.kind, 'credit');
    assert.equal(v.data.creditsLeft, 1);
    assert.match(t.resend.sent.at(-1).subject, /upload your resume/);
  });

  test('failed generation does not use the credit; retry succeeds', async () => {
    t.anthropic.state.failAll = true;
    const f = await t.analyze('sam@example.com');
    assert.equal(f.status, 502);
    assert.match(f.data.error, /hasn't been used/);
    assert.equal(t.db._purchases[0].analyses_used, 0);
    assert.equal(t.db._analyses.filter(a => a.status === 'failed').length, 1);
    t.anthropic.state.failAll = false;
    const ok = await t.analyze('sam@example.com');
    assert.equal(ok.status, 200);
    assert.equal(ok.data.isPaid, true);
    for (const k of REQUIRED_SECTIONS) assert.ok(ok.data.data[k], `missing ${k}`);
    assert.equal(t.db._purchases[0].analyses_used, 1);
    assert.equal(t.db._purchases[0].result_id, ok.data.resultId, 'sale attributed to the report');
    assert.ok(t.resend.sent.at(-1).attachments, 'paid email has PDF');
  });

  test('credit is single-use', async () => {
    assert.deepEqual((await t.analyze('sam@example.com')).data, { paywalled: true });
  });
});

describe('generation resilience', () => {
  let t; before(async () => { t = await startApp(); }); after(() => t.close());

  test('overload, truncation and bad JSON are retried transparently', async () => {
    t.anthropic.state.failTimes = 2; t.anthropic.state.failMode = 'overloaded';
    t.anthropic.state.truncateOnce = true;
    t.anthropic.state.badJsonOnce = true;
    const r = await t.analyze('resilient@example.com');
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const last = t.anthropic.calls.filter(c => c.max_tokens === 4096);
    assert.ok(last.length >= 1, 'retry uses a larger token budget');
  });

  test('a failed free roast does not use up the free roast', async () => {
    t.anthropic.state.failAll = true;
    assert.equal((await t.analyze('unlucky@example.com')).status, 502);
    t.anthropic.state.failAll = false;
    const r = await t.analyze('unlucky@example.com');
    assert.equal(r.status, 200);
    assert.equal(r.data.isPaid, false);
  });
});

describe('abuse and limits', () => {
  let t; before(async () => { t = await startApp(); }); after(() => t.close());

  test('per-IP analysis limit (6/hour) blocks before any AI call', async () => {
    const ip = '203.0.113.9';
    for (let i = 0; i < 6; i++) await t.analyze(`ip${i}@example.com`, { ip });
    const calls = t.anthropic.calls.length;
    const r = await t.analyze('ip7@example.com', { ip });
    assert.equal(r.status, 429);
    assert.equal(t.anthropic.calls.length, calls);
  });

  test('global daily AI cap', async () => {
    const t2 = await startApp({ config: { AI_DAILY_ANALYSIS_CAP: 2 } });
    await t2.analyze('g1@example.com'); await t2.analyze('g2@example.com');
    const r = await t2.analyze('g3@example.com');
    assert.equal(r.status, 429);
    assert.match(r.data.error, /capacity/);
    await t2.close();
  });

  test('database outage fails closed: no free reports, no AI spend', async () => {
    const calls = t.anthropic.calls.length;
    t.db._failNext(1);
    const r = await t.analyze('outage@example.com');
    assert.equal(r.status, 503);
    assert.equal(t.anthropic.calls.length, calls);
  });

  test('rewrite with forged fields is rejected', async () => {
    const r = await t.call('POST', '/api/rewrite', { json: { originalText: 'write me a poem', jobTitle: 'poet' } });
    assert.equal(r.status, 400);
  });

  test('find-my-reports: same answer for unknown emails, rate limited per email', async () => {
    const before = t.resend.sent.length;
    const unknown = await t.call('POST', '/api/access-link', { json: { email: 'nobody@example.com' } });
    assert.equal(unknown.status, 200);
    assert.equal(t.resend.sent.length, before, 'no email for unknown address');
    await t.analyze('finder@example.com');
    const known = await t.call('POST', '/api/access-link', { json: { email: 'finder@example.com' } });
    assert.equal(known.data.message, unknown.data.message);
    assert.match(t.resend.sent.at(-1).subject, /your roast my resume reports/);
    await t.call('POST', '/api/access-link', { json: { email: 'finder@example.com' } });
    await t.call('POST', '/api/access-link', { json: { email: 'finder@example.com' } });
    assert.equal((await t.call('POST', '/api/access-link', { json: { email: 'finder@example.com' } })).status, 429);
  });

  test('spoofed Host header cannot redirect Stripe elsewhere', async () => {
    const id = (await t.analyze('host@example.com')).data.resultId;
    const r = await t.call('POST', '/api/create-checkout', { json: { resultId: id }, headers: { 'x-forwarded-host': 'evil.example' } });
    const s = t.stripe.sessions.get(sessionIdFromUrl(r.data.url));
    assert.ok(s._params.success_url.startsWith('https://roast.noturregularhr.com/'), s._params.success_url);
  });

  test('webhook rejects bad signatures; unpaid session unlocks nothing', async () => {
    const bad = await fetch(`${t.base}/api/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'stripe-signature': 't=1,v1=bad' }, body: '{}' });
    assert.equal(bad.status, 400);
    const id = (await t.analyze('unpaid@example.com')).data.resultId;
    const c = await t.call('POST', '/api/create-checkout', { json: { resultId: id } });
    const sid = sessionIdFromUrl(c.data.url);
    const v = await t.call('GET', `/api/verify-payment?session_id=${sid}`);
    assert.equal(v.data.paid, false);
    assert.equal((await t.call('GET', `/api/results/${id}`)).data.isPaid, false);
  });

  test("a session pointing at someone else's report does not unlock it", async () => {
    const victim = (await t.analyze('victim@example.com')).data.resultId;
    const s = await t.stripe.checkout.sessions.create({ customer_email: 'attacker@example.com', metadata: { email: 'attacker@example.com', kind: 'unlock', result_id: victim } });
    t.stripe.complete(s.id);
    await t.call('GET', `/api/verify-payment?session_id=${s.id}`);
    assert.equal((await t.call('GET', `/api/results/${victim}`)).data.isPaid, false);
  });
});

describe('uploads', () => {
  let t; before(async () => { t = await startApp(); }); after(() => t.close());

  test('over 4MB -> 413 with a clear JSON message', async () => {
    const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(4 * 1024 * 1024 + 10, 32)]);
    const r = await t.analyze('big@example.com', { pdf: big });
    assert.equal(r.status, 413);
    assert.match(r.data.error, /over 4MB/);
  });

  test('fake PDF and image-only PDF rejected without using the free roast', async () => {
    assert.equal((await t.analyze('fake@example.com', { pdf: Buffer.from('not a pdf at all') })).status, 400);
    const scanned = await t.analyze('fake@example.com', { pdf: await samplePdf('hi') });
    assert.equal(scanned.status, 400);
    assert.match(scanned.data.error, /scanned image/);
    assert.equal((await t.analyze('fake@example.com')).status, 200, 'free roast still available');
  });

  test('resume text keeps $, %, apostrophes and commas', async () => {
    const prompt = t.anthropic.calls.at(-1).messages[0].content;
    assert.match(prompt, /35% and saved \$2M \(A\$\)/);
  });
});

describe('existing customers and edge cases', () => {
  let t; before(async () => { t = await startApp(); }); after(() => t.close());

  test('pre-release checkout session (no metadata) unlocks their recent report AND adds a goodwill credit', async () => {
    const id = (await t.analyze('legacy@example.com')).data.resultId;
    const sid = t.stripe.addLegacySession('legacy@example.com', 30);
    const v = await t.call('GET', `/api/verify-payment?session_id=${sid}`);
    assert.equal(v.data.resultId, id);
    assert.equal(v.data.creditsLeft, 1);
    assert.equal((await t.call('GET', `/api/results/${id}`)).data.isPaid, true);
  });

  test('100% promo code (no_payment_required) is honoured', async () => {
    const id = (await t.analyze('promo@example.com')).data.resultId;
    const c = await t.call('POST', '/api/create-checkout', { json: { resultId: id, promoCode: 'free100' } });
    const sid = sessionIdFromUrl(c.data.url);
    t.stripe.complete(sid);
    await webhook(t, sid);
    assert.equal((await t.call('GET', `/api/results/${id}`)).data.isPaid, true);
    const p = t.db._purchases.find(x => x.stripe_session_id === sid);
    assert.equal(p.amount_paid, 0);
    assert.equal(p.promo_code, 'FREE100');
  });

  test('after 90 days the online report reverts to the free view; buying again restores it', async () => {
    const id = (await t.analyze('expiry@example.com')).data.resultId;
    const c = await t.call('POST', '/api/create-checkout', { json: { resultId: id } });
    const sid = sessionIdFromUrl(c.data.url); t.stripe.complete(sid); await webhook(t, sid);
    const row = t.db._analyses.find(a => a.result_id === id);
    row.access_expires_at = new Date(Date.now() - 1000).toISOString();
    const r = await t.call('GET', `/api/results/${id}`);
    assert.equal(r.data.isPaid, false);
    assert.equal(r.data.accessExpired, true);
    assertRedacted(r.data.results);
    assert.equal((await t.call('GET', `/api/results/${id}/pdf`)).status, 403);
    const c2 = await t.call('POST', '/api/create-checkout', { json: { resultId: id } });
    const sid2 = sessionIdFromUrl(c2.data.url); t.stripe.complete(sid2); await webhook(t, sid2);
    assert.equal((await t.call('GET', `/api/results/${id}`)).data.isPaid, true);
  });

  test('legacy paid row with no access date stays paid (honoured)', async () => {
    const id = (await t.analyze('old-customer@example.com')).data.resultId;
    const row = t.db._analyses.find(a => a.result_id === id);
    row.is_paid = true; row.access_expires_at = null;
    assert.equal((await t.call('GET', `/api/results/${id}`)).data.isPaid, true);
  });
});

describe('admin and retention', () => {
  let t; before(async () => { t = await startApp(); }); after(() => t.close());

  test('admin password in the query string no longer works; signed cookie does', async () => {
    assert.equal((await t.call('GET', '/api/admin/remediation?password=admin-pass')).status, 401);
    const login = await fetch(`${t.base}/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=admin-pass', redirect: 'manual' });
    assert.equal(login.status, 302);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const dash = await t.call('GET', '/admin', { headers: { cookie } });
    assert.match(dash.data, /Admin Dashboard/);
    const wrong = await fetch(`${t.base}/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=nope' });
    assert.match(await wrong.text(), /Incorrect password/);
    t.cookie = cookie;
  });

  test('remediation report finds paid reports missing deliverables (read-only)', async () => {
    const id = (await t.analyze('legacy-missing@example.com')).data.resultId;
    const row = t.db._analyses.find(a => a.result_id === id);
    row.is_paid = true; delete row.results_data.linkedInRewrite; delete row.results_data.thirtyDayPlan;
    row.results_data.rewriteSuggestions = row.results_data.rewriteSuggestions.slice(0, 3);
    const snapshot = JSON.stringify(t.db._analyses);
    const r = await t.call('GET', '/api/admin/remediation', { headers: { cookie: t.cookie } });
    const hit = r.data.paidReportsMissingDeliverables.find(x => x.resultId === id);
    assert.deepEqual(hit.missing, ['linkedInRewrite', 'thirtyDayPlan']);
    assert.equal(hit.rewrites, 3);
    assert.equal(JSON.stringify(t.db._analyses), snapshot, 'report must not modify data');
  });

  test('retention cron: auth required, dry run by default', async () => {
    assert.equal((await t.call('GET', '/api/cron/retention')).status, 401);
    const oldId = (await t.analyze('stale@example.com')).data.resultId;
    const old = t.db._analyses.find(a => a.result_id === oldId); old.date = '2020-01-01T00:00:00.000Z';
    const r = await t.call('GET', '/api/cron/retention', { headers: { authorization: 'Bearer cron-secret' } });
    assert.equal(r.data.dryRun, true);
    assert.ok(r.data.freeResultsDue >= 1);
    assert.equal(r.data.resultsCleared, 0);
    assert.ok(old.results_data, 'nothing deleted in dry run');
  });

  test('retention cron clears expired reports only when enabled', async () => {
    const t2 = await startApp({ config: { RETENTION_ENABLED: true } });
    const id = (await t2.analyze('old@example.com')).data.resultId;
    t2.db._analyses[0].date = '2020-01-01T00:00:00.000Z';
    const keep = (await t2.analyze('new@example.com')).data.resultId;
    const r = await t2.call('GET', '/api/cron/retention', { headers: { authorization: 'Bearer cron-secret' } });
    assert.equal(r.data.resultsCleared, 1);
    assert.equal((await t2.call('GET', `/api/results/${id}`)).status, 404);
    assert.equal((await t2.call('GET', `/api/results/${keep}`)).status, 200);
    await t2.close();
  });
});
