// End-to-end API tests with fake Stripe/Anthropic/Resend and an in-memory DB.
// Run: npm test
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, signedWebhook, samplePdf, SESSION_SECRET } from './helpers.mjs';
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

  test('an active beta customer can unlock their older free report without paying again', async () => {
    const older = t.db._analyses.find(a => a.email === 'amaya@example.com');
    const otherFree = { ...older, id: 999, result_id: '11111111-2222-4333-8444-555555555555', is_paid: false, access_expires_at: null, purchase_id: null, stripe_session_id: null, date: new Date(Date.now() - 86400000).toISOString() };
    t.db._analyses.push(otherFree);
    const linkOnly = await t.call('POST', '/api/create-checkout', { json: { resultId: otherFree.result_id } });
    assert.equal(linkOnly.data.verifyEmail, true, 'a report link alone cannot use the account');
    assert.equal(linkOnly.data.maskedEmail, 'a***@e***.com', 'email is masked');
    assert.equal(t.db._analyses.find(a => a.result_id === otherFree.result_id).is_paid, false);
    // sign in by report link: the code goes to the owner's inbox, never the link holder
    await t.call('POST', '/api/auth/send-code', { json: { resultId: otherFree.result_id } });
    assert.equal(t.resend.sent.at(-1).to, 'amaya@example.com');
    const v = await t.call('POST', '/api/auth/verify', { json: { resultId: otherFree.result_id, code: t.lastCode('amaya@example.com') } });
    assert.equal(v.status, 200);
    assert.equal(v.data.email, undefined, 'verify never reveals the email');
    const r = await t.call('POST', '/api/create-checkout', { json: { resultId: otherFree.result_id }, cookie: v.setCookie });
    assert.deepEqual(r.data, { alreadyPaid: true, resultId: otherFree.result_id });
    assert.equal((await t.call('GET', `/api/results/${otherFree.result_id}`)).data.isPaid, true);
    assert.equal(t.db._purchases.length, 1, 'no new charge');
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

describe('beta: buy from the paywall, then unlimited roasts for 30 days', () => {
  let t, sessionId, cookie; before(async () => { t = await startApp(); }); after(() => t.close());

  test('purchase via redirect only (no webhook) grants unlimited 30-day access; sign-in still needs the emailed code', async () => {
    await t.analyze('sam@example.com');
    assert.deepEqual((await t.analyze('sam@example.com')).data, { paywalled: true });
    const c = await t.call('POST', '/api/create-checkout', { json: { email: 'sam@example.com' } });
    sessionId = sessionIdFromUrl(c.data.url);
    assert.equal(t.stripe.sessions.get(sessionId).metadata.plan, 'beta-unlimited-30d');
    t.stripe.complete(sessionId);
    const v = await t.call('GET', `/api/verify-payment?session_id=${sessionId}`);
    assert.equal(v.data.paid, true);
    assert.equal(v.data.unlimited, true);
    assert.equal(v.data.plan, 'beta-unlimited-30d');
    const days = (new Date(v.data.generationExpiresAt) - Date.now()) / 86400000;
    assert.ok(days > 29.9 && days <= 30.01, `30-day window, got ${days}`);
    // sam already had a free report under this email, so paying alone must NOT sign in
    assert.equal(v.data.signedIn, false);
    assert.equal(v.setCookie, null, 'no session from checkout when the email has history');
    cookie = await t.signIn('sam@example.com');
    const p = t.db._purchases[0];
    assert.equal(p.entitlement_version, 'beta-unlimited-30d');
    assert.equal(p.analyses_allowed, null);
    assert.equal(p.plan_snapshot.generationWindowDays, 30);
    assert.ok(t.resend.sent.some(m => /unlimited roasts until/.test(m.subject)), 'confirmation email sent');
  });

  test('several full roasts in a row, each with every deliverable and its own 90-day expiry', async () => {
    for (let i = 0; i < 3; i++) {
      const r = await t.analyze('sam@example.com', { cookie, fields: { jobTitle: i === 2 ? 'Head of People' : 'HR Manager' } });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.equal(r.data.isPaid, true);
      for (const k of REQUIRED_SECTIONS) assert.ok(r.data.data[k], `missing ${k}`);
      const days = (new Date(r.data.accessExpiresAt) - Date.now()) / 86400000;
      assert.ok(days > 89.9 && days <= 90.01);
      assert.equal(r.data.owner.unlimited, true);
    }
    assert.equal(t.db._purchases[0].analyses_used, 3);
    assert.ok(t.resend.sent.at(-1).html.includes('unlimited full roasts until'));
  });

  test('a failed roast does not count', async () => {
    t.anthropic.state.failAll = true;
    const f = await t.analyze('sam@example.com', { cookie });
    assert.equal(f.status, 502);
    assert.match(f.data.error, /didn't count/);
    t.anthropic.state.failAll = false;
    assert.equal(t.db._purchases[0].analyses_used, 3);
  });

  test('someone who only knows the email cannot use the access', async () => {
    const before = t.resend.sent.length;
    const r = await t.analyze('sam@example.com'); // no cookie
    assert.deepEqual(r.data, { verifyEmail: true, email: 'sam@example.com' });
    assert.match(t.resend.sent.at(-1).subject, /is your roast my resume code/, 'code goes to the owner inbox');
    assert.equal(t.resend.sent.length, before + 1);
    const wrong = await t.call('POST', '/api/auth/verify', { json: { email: 'sam@example.com', code: '000000' } });
    assert.equal(wrong.status, 400);
    const forged = await t.analyze('sam@example.com', { cookie: cookie.replace(/.$/, c => (c === 'A' ? 'B' : 'A')) });
    assert.equal(forged.data.verifyEmail, true, 'tampered cookie rejected');
    const otherCookie = t.sessionFor('someone-else@example.com');
    assert.equal((await t.analyze('sam@example.com', { cookie: otherCookie })).data.verifyEmail, true, "another person's session doesn't work");
  });

  test('the owner on a new device verifies with the emailed code, then roasts', async () => {
    const fresh = await t.signIn('sam@example.com');
    const r = await t.analyze('sam@example.com', { cookie: fresh });
    assert.equal(r.status, 200);
    assert.equal(r.data.isPaid, true);
  });

  test('code verification is rate limited (5 per 15 min)', async () => {
    for (let i = 0; i < 5; i++) await t.call('POST', '/api/auth/verify', { json: { email: 'brute@example.com', code: '111111' } });
    const r = await t.call('POST', '/api/auth/verify', { json: { email: 'brute@example.com', code: '111111' } });
    assert.equal(r.status, 429);
  });

  test('account page lists roasts with scores and access dates, no report content', async () => {
    const me = await t.call('GET', '/api/me', { cookie });
    assert.equal(me.data.signedIn, true);
    assert.equal(me.data.access.unlimited, true);
    assert.equal(me.data.access.active, true);
    assert.ok(me.data.reports.length >= 5);
    assert.equal(me.data.reports[0].score, 52);
    assert.deepEqual(leaks(me.data), []);
    assert.equal((await t.call('GET', '/api/me')).data.signedIn, false);
  });

  test('after 30 days new roasts are paywalled but existing reports stay online for their 90 days', async () => {
    const p = t.db._purchases[0];
    p.generation_expires_at = new Date(Date.now() - 1000).toISOString();
    assert.deepEqual((await t.analyze('sam@example.com', { cookie })).data, { paywalled: true });
    const anyPaid = t.db._analyses.find(a => a.email === 'sam@example.com' && a.is_paid);
    assert.equal((await t.call('GET', `/api/results/${anyPaid.result_id}`)).data.isPaid, true);
  });
});

describe('fair use: pace limits, one at a time, flags, suspension', () => {
  let t, cookie;
  before(async () => {
    t = await startApp({ config: { PAID_ROASTS_PER_HOUR: 3, FLAG_DISTINCT_PEOPLE: 3, FLAG_DISTINCT_NETWORKS_24H: 3 } });
    const id = (await t.analyze('pat@example.com')).data.resultId;
    const c = await t.call('POST', '/api/create-checkout', { json: { resultId: id } });
    const sid = sessionIdFromUrl(c.data.url); t.stripe.complete(sid);
    await t.call('GET', `/api/verify-payment?session_id=${sid}`);
    cookie = await t.signIn('pat@example.com');
  });
  after(() => t.close());

  test('one roast at a time', async () => {
    t.db._analyses.push({ result_id: '00000000-0000-4000-8000-00000000abcd', email: 'pat@example.com', date: new Date().toISOString(), status: 'pending' });
    const r = await t.analyze('pat@example.com', { cookie });
    assert.equal(r.status, 409);
    assert.match(r.data.error, /already got a roast cooking/);
    t.db._analyses.pop();
  });

  test('different people on one purchase and many networks get flagged, not blocked', async () => {
    const people = [
      'Alex Morgan\nSenior Data Analyst at Example Co 2019-2025. Built executive dashboards in Power BI, automated monthly reporting, cut reporting time 40% and saved $300k a year in contractor costs. SQL, Python, stakeholder workshops.',
      'Bianca Rossi\nRegistered Nurse, Royal Prince Alfred Hospital, emergency department since 2016. Triage lead on night shift, trained 30 graduate nurses, introduced sepsis screening checklist adopted hospital wide. Bachelor of Nursing.',
      'Chen Wei\nApprentice electrician turned site supervisor at BuildRight Constructions. Managed crews of twelve on commercial fit outs, maintained zero lost time injuries for three years, holds Certificate III and white card.',
    ];
    for (const [i, text] of people.entries()) {
      const r = await t.analyze('pat@example.com', { cookie, ip: `198.51.${100 + i}.7`, fields: { resumeText: text } });
      assert.equal(r.status, 200, JSON.stringify(r.data));
    }
    const kinds = t.db._flags.map(f => f.kind).sort();
    assert.ok(kinds.includes('many_different_resumes'), kinds.join());
    assert.ok(kinds.includes('many_locations'), kinds.join());
    assert.ok(t.db._flags.find(f => f.kind === 'many_different_resumes').detail.distinctResumes >= 3);
    assert.ok(!JSON.stringify(t.db._flags).includes('Bianca'), 'flags hold no resume content');
    assert.ok(t.db._analyses.every(a => a.doc_fingerprint === undefined), 'no identity fingerprint stored');
  });

  test('pace limit (configurable, 3/hour here) with a clear message', async () => {
    const r = await t.analyze('pat@example.com', { cookie });
    assert.equal(r.status, 429);
  });

  test('admin review: flags listed, suspension pauses roasting but not report viewing', async () => {
    const login = await fetch(`${t.base}/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=admin-pass', redirect: 'manual' });
    const admin = login.headers.get('set-cookie').split(';')[0];
    const flags = await t.call('GET', '/api/admin/flags', { cookie: admin });
    assert.ok(flags.data.length >= 2);
    const pid = t.db._purchases[0].id;
    await t.call('POST', `/api/admin/purchases/${pid}/suspend`, { cookie: admin, json: { reason: 'review' } });
    const blocked = await t.analyze('pat@example.com', { cookie, ip: '192.0.2.50' });
    assert.equal(blocked.status, 403);
    assert.match(blocked.data.error, /paused/);
    const report = t.db._analyses.find(a => a.email === 'pat@example.com' && a.is_paid);
    assert.equal((await t.call('GET', `/api/results/${report.result_id}`)).data.isPaid, true);
    await t.call('POST', `/api/admin/purchases/${pid}/unsuspend`, { cookie: admin });
    await t.call('POST', `/api/admin/flags/${flags.data[0].id}/review`, { cookie: admin, json: { note: 'family member' } });
    assert.equal((await t.call('GET', '/api/admin/flags', { cookie: admin })).data.length, flags.data.length - 1);
  });

  test('free traffic cannot exhaust the paid daily cap', async () => {
    const t2 = await startApp({ config: { AI_DAILY_FREE_CAP: 1 } });
    try {
    const id = (await t2.analyze('buyer@example.com')).data.resultId;
    const c = await t2.call('POST', '/api/create-checkout', { json: { resultId: id } });
    const sid = sessionIdFromUrl(c.data.url); t2.stripe.complete(sid);
    await t2.call('GET', `/api/verify-payment?session_id=${sid}`);
    const ck = await t2.signIn('buyer@example.com');
    assert.equal((await t2.analyze('freeloader@example.com')).status, 429, 'free cap reached');
    assert.equal((await t2.analyze('buyer@example.com', { cookie: ck })).status, 200, 'paid still works');
    } finally { await t2.close(); }
  });
});

describe('entitlement versions: changing the offer never changes existing purchases', () => {
  test('beta purchase keeps unlimited after CURRENT_PLAN switches to single-report', async () => {
    const t1 = await startApp();
    const id = (await t1.analyze('early@example.com')).data.resultId;
    const c = await t1.call('POST', '/api/create-checkout', { json: { resultId: id } });
    const sid = sessionIdFromUrl(c.data.url); t1.stripe.complete(sid);
    await t1.call('GET', `/api/verify-payment?session_id=${sid}`);
    const ck = await t1.signIn('early@example.com');
    await t1.close();

    const t2 = await startApp({ db: t1.db, stripe: t1.stripe, config: { CURRENT_PLAN: 'single-report' } });
    for (let i = 0; i < 2; i++) assert.equal((await t2.analyze('early@example.com', { cookie: ck })).data.isPaid, true, 'beta buyer still unlimited');
    // a new customer under the new plan gets one report
    const id2 = (await t2.analyze('later@example.com')).data.resultId;
    const c2 = await t2.call('POST', '/api/create-checkout', { json: { resultId: id2 } });
    const sid2 = sessionIdFromUrl(c2.data.url); t2.stripe.complete(sid2);
    const v2 = await t2.call('GET', `/api/verify-payment?session_id=${sid2}`);
    assert.equal(v2.data.plan, 'single-report');
    assert.equal(v2.data.unlimited, false);
    assert.equal(v2.data.creditsLeft, 0, 'bought from a report: that report only');
    assert.deepEqual((await t2.analyze('later@example.com', { cookie: await t2.signIn('later@example.com').catch(() => null) || undefined })).data.paywalled ?? (await t2.analyze('later@example.com')).data.paywalled, true);
    assert.equal(t2.db._purchases.find(p => p.email === 'early@example.com').entitlement_version, 'beta-unlimited-30d');
    await t2.close();
  });

  test('unknown plan id fails at boot, not at checkout', async () => {
    await assert.rejects(() => startApp({ config: { CURRENT_PLAN: 'typo-plan' } }), /Unknown plan/);
  });
});

describe('analytics', () => {
  test('metrics answer the beta questions without report content', async () => {
    const t = await startApp();
    const id = (await t.analyze('m@example.com')).data.resultId;
    const c = await t.call('POST', '/api/create-checkout', { json: { resultId: id } });
    const sid = sessionIdFromUrl(c.data.url); t.stripe.complete(sid);
    await t.call('GET', `/api/verify-payment?session_id=${sid}`);
    const ck = await t.signIn('m@example.com');
    await t.analyze('m@example.com', { cookie: ck, fields: { jobTitle: 'Head of People' } });
    const r3 = await t.analyze('m@example.com', { cookie: ck });
    t.db._analyses.find(a => a.result_id === r3.data.resultId).overall_score = 70; // pretend the resume improved
    await t.call('POST', '/api/rewrite', { json: { resultId: r3.data.resultId, index: 0 } });
    const login = await fetch(`${t.base}/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=admin-pass', redirect: 'manual' });
    const admin = login.headers.get('set-cookie').split(';')[0];
    const m = (await t.call('GET', '/api/admin/metrics', { cookie: admin })).data;
    assert.equal(m.payingCustomers, 1);
    assert.equal(m.roastsPerPayingCustomer.average, 3);
    assert.equal(m.returningCustomersPct, 100);
    assert.equal(m.distinctTargetRoles.max, 2);
    // roast 2 was a different role, so only roast 1 -> roast 3 (same role, same resume) counts
    assert.equal(m.scoreChange.perRevisionAverage, 18);
    assert.equal(m.scoreChange.perCustomerTotalAverage, 18);
    assert.equal(m.scoreChange.roastsNotComparable, 1);
    const me = (await t.call('GET', '/api/me', { cookie: ck })).data.reports;
    assert.deepEqual(me.map(r => [r.comparison, r.scoreChange]), [['comparable', 18], ['different_role', null], ['first', null]]);
    assert.ok(m.aiCostPerPayingCustomerUsd.average > 0);
    assert.equal(m.rewriteUsage.total, 1);
    assert.ok(m.hoursBetweenRoasts.samples === 2);
    assert.deepEqual(leaks(m), []);
    assert.equal(m.conversion.freeToPaidPct, 100);
    assert.equal(m.unitEconomics.revenueAud, 29.99);
    assert.equal(m.unitEconomics.stripeFeesAudEstimate, 0.82);
    assert.equal(m.reliability.failedRoasts, 0);
    const row = t.db._analyses.find(a => a.result_id === r3.data.resultId);
    assert.ok(row.ai_cost_micros > 0 && row.rewrite_cost_micros > 0 && row.ai_input_tokens > 0);
    await t.close();
  });

  test('public plan endpoint shows the live Stripe price', async () => {
    const t = await startApp();
    const r = await t.call('GET', '/api/plan');
    assert.deepEqual([r.data.priceCents, r.data.currency, r.data.unlimited, r.data.generationWindowDays, r.data.reportAccessDays], [2999, 'aud', true, 30, 90]);
    await t.close();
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
    const t2 = await startApp({ config: { AI_DAILY_FREE_CAP: 2 } });
    try {
      await t2.analyze('g1@example.com'); await t2.analyze('g2@example.com');
      const r = await t2.analyze('g3@example.com');
      assert.equal(r.status, 429);
      assert.match(r.data.error, /capacity/);
    } finally { await t2.close(); }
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

  test('pre-release checkout session (no metadata) unlocks their recent report and gets the beta benefit', async () => {
    const id = (await t.analyze('legacy@example.com')).data.resultId;
    const sid = t.stripe.addLegacySession('legacy@example.com', 30);
    const v = await t.call('GET', `/api/verify-payment?session_id=${sid}`);
    assert.equal(v.data.resultId, id);
    assert.equal(v.data.unlimited, true);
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

  test('the AI is told today\'s date, so Present roles are judged correctly', async () => {
    const { buildReportPrompt } = await import('../lib/prompt.js');
    const p = buildReportPrompt({ documentText: 'x', jobTitle: 'HR', company: 'A', today: new Date('2026-12-22T03:00:00Z') });
    assert.match(String(typeof p === 'string' ? p : JSON.stringify(p)), /TODAY'S DATE: 22 December 2026/);
  });

  test('CAREERBESTIE: one beta grant per customer, reuse never resets the 30 days', async () => {
    const id = (await t.analyze('bestie@example.com')).data.resultId;
    const c = await t.call('POST', '/api/create-checkout', { json: { resultId: id, promoCode: 'careerbestie' } });
    const sid = sessionIdFromUrl(c.data.url); t.stripe.complete(sid); await webhook(t, sid);
    const first = t.db._purchases.find(x => x.stripe_session_id === sid);
    assert.equal(first.promo_code, 'CAREERBESTIE');
    assert.equal(first.amount_paid, 0);
    assert.ok(new Date(first.generation_expires_at) - Date.now() > 29 * 86400000);
    // 30 days pass
    first.generation_expires_at = new Date(Date.now() - 1000).toISOString();
    // typed in our paywall again: refused before Stripe
    const again = await t.call('POST', '/api/create-checkout', { json: { email: 'bestie@example.com', promoCode: 'CAREERBESTIE' } });
    assert.equal(again.status, 400);
    assert.match(again.data.error, /already been used/);
    // typed on Stripe's own page instead: recorded, but no new access window
    const c2 = await t.call('POST', '/api/create-checkout', { json: { email: 'bestie@example.com' } });
    const sid2 = sessionIdFromUrl(c2.data.url);
    const s2 = t.stripe.sessions.get(sid2);
    s2.amount_total = 0; s2.discounts = [{ promotion_code: { id: 'promo_CAREERBESTIE', code: 'CAREERBESTIE' } }];
    t.stripe.complete(sid2); await webhook(t, sid2);
    const second = t.db._purchases.find(x => x.stripe_session_id === sid2);
    assert.equal(second.generation_expires_at, first.generation_expires_at);
    // a different customer can still use it
    const other = await t.call('POST', '/api/create-checkout', { json: { email: 'friend@example.com', promoCode: 'CAREERBESTIE' } });
    assert.ok(other.data.url);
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
    // still inside the 30-day beta window: re-unlocked at no charge
    const ck = await t.signIn('expiry@example.com');
    const free = await t.call('POST', '/api/create-checkout', { json: { resultId: id }, cookie: ck });
    assert.deepEqual(free.data, { alreadyPaid: true, resultId: id });
    assert.equal((await t.call('GET', `/api/results/${id}`)).data.isPaid, true);
    // beta window over too: buying again restores it
    row.access_expires_at = new Date(Date.now() - 1000).toISOString();
    t.db._purchases.filter(p => p.email === 'expiry@example.com').forEach(p => { p.generation_expires_at = new Date(Date.now() - 1000).toISOString(); });
    const c2 = await t.call('POST', '/api/create-checkout', { json: { resultId: id } });
    const sid2 = sessionIdFromUrl(c2.data.url); t.stripe.complete(sid2); await webhook(t, sid2);
    assert.equal((await t.call('GET', `/api/results/${id}`)).data.isPaid, true);
  });

  test('free reports stop opening after 30 days without deleting anything', async () => {
    const id = (await t.analyze('oldfree@example.com')).data.resultId;
    const row = t.db._analyses.find(a => a.result_id === id);
    row.date = new Date(Date.now() - 31 * 86400000).toISOString();
    assert.equal((await t.call('GET', `/api/results/${id}`)).status, 404);
    assert.ok(row.results_data, 'stored copy untouched');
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
    // 2020 free-roast record is past 24 months: the whole row goes
    assert.equal(r.data.unpaidRecordsDeleted, 1);
    assert.equal(t2.db._analyses.some(a => a.result_id === id), false);
    assert.equal(t2.db._analyses.some(a => a.result_id === keep), true);
    await t2.close();
  });
});

describe('release safeguards', () => {
  test('1. paying with someone else\'s email does not give access to their account', async () => {
    const t = await startApp();
    try {
      const victimReport = (await t.analyze('victim@example.com')).data.resultId;
      const c = await t.call('POST', '/api/create-checkout', { json: { email: 'victim@example.com' } }); // attacker types victim's email
      const sid = sessionIdFromUrl(c.data.url); t.stripe.complete(sid);
      const v = await t.call('GET', `/api/verify-payment?session_id=${sid}`);
      assert.equal(v.data.paid, true);
      assert.equal(v.data.signedIn, false);
      assert.equal(v.setCookie, null);
      assert.equal((await t.call('GET', '/api/me')).data.signedIn, false);
      const r = await t.analyze('victim@example.com');
      assert.equal(r.data.verifyEmail, true, 'a code goes to the real owner instead');
      assert.equal(t.resend.sent.at(-1).to, 'victim@example.com');
      const res = await t.call('GET', `/api/results/${victimReport}`);
      assert.equal(res.data.owner, null, 'no owner context without a session');
    } finally { await t.close(); }
  });

  test('2. codes: random, expire, single use, 5 attempts, newest only', async () => {
    const t = await startApp();
    try {
      const id = (await t.analyze('codes@example.com')).data.resultId;
      const c = await t.call('POST', '/api/create-checkout', { json: { resultId: id } });
      const sid = sessionIdFromUrl(c.data.url); t.stripe.complete(sid);
      await t.call('GET', `/api/verify-payment?session_id=${sid}`);
      const send = () => t.call('POST', '/api/auth/send-code', { json: { email: 'codes@example.com' } });
      const verify = (code) => t.call('POST', '/api/auth/verify', { json: { email: 'codes@example.com', code } });

      await send(); const first = t.lastCode('codes@example.com');
      assert.ok(!t.db._authCodes.some(x => x.code_hash.includes(first)), 'stored hashed');
      await send(); const second = t.lastCode('codes@example.com');
      if (first !== second) assert.equal((await verify(first)).status, 400, 'older code no longer works');
      assert.equal((await verify(second)).status, 200);
      assert.equal((await verify(second)).data.reason, 'used', 'single use');

      await send(); const third = t.lastCode('codes@example.com');
      t.db._authCodes.at(-1).expires_at = new Date(Date.now() - 1000).toISOString();
      assert.equal((await verify(third)).data.reason, 'expired');

      // attempt limit: plant a known code (sending is itself limited to 3 per 15 min)
      const { hashOneTimeCode } = await import('../lib/security.js');
      await t.db.insertAuthCode({ email: 'codes@example.com', code_hash: hashOneTimeCode('codes@example.com', '424242', SESSION_SECRET), expires_at: new Date(Date.now() + 600000).toISOString() });
      for (let i = 0; i < 5; i++) await verify('000000');
      const after = await verify('424242');
      assert.ok(after.status === 400 || after.status === 429, 'right code refused after 5 wrong tries');
      assert.ok(t.db._authCodes.at(-1).used_at === null, 'never marked used');
      assert.equal((await send()).status, 429, 'code requests are limited too (3 per 15 min)');
    } finally { await t.close(); }
  });

  test('3/4. a preview without DEPLOY_ENV=staging is completely inert', async () => {
    const t = await startApp({ config: { VERCEL_ENV: 'preview', DEPLOY_ENV: '' } });
    try {
      const calls = t.anthropic.calls.length;
      assert.equal((await t.analyze('anyone@example.com')).status, 503);
      assert.equal((await t.call('POST', '/api/create-checkout', { json: { email: 'a@b.com' } })).status, 503);
      assert.equal((await t.call('POST', '/api/access-link', { json: { email: 'a@b.com' } })).status, 503);
      assert.equal(t.anthropic.calls.length, calls);
      assert.equal(t.resend.sent.length, 0);
    } finally { await t.close(); }
  });

  test('3/4. staging preview: emails only to the allowlist, tagged, never to the marketing list; live Stripe key refused', async () => {
    const t = await startApp({ config: { VERCEL_ENV: 'preview', DEPLOY_ENV: 'staging', EMAIL_ALLOWLIST: 'farzana@noturregularhr.com,@testers.example' } });
    try {
      await t.analyze('real.customer@gmail.com', { consent: true });
      assert.equal(t.resend.sent.length, 0, 'customer address suppressed');
      assert.equal(t.resend.audience.length, 0, 'marketing list untouched');
      await t.analyze('farzana@noturregularhr.com');
      await t.analyze('qa@testers.example');
      assert.deepEqual(t.resend.sent.map(m => m.to), ['farzana@noturregularhr.com', 'qa@testers.example']);
      assert.ok(t.resend.sent.every(m => m.subject.startsWith('[STAGING] ')));
    } finally { await t.close(); }
    const live = await startApp({ config: { VERCEL_ENV: 'preview', DEPLOY_ENV: 'staging', STRIPE_SECRET_KEY: 'sk_live_abc' } });
    try {
      const id = (await live.analyze('x@example.com')).data.resultId;
      assert.equal((await live.call('POST', '/api/create-checkout', { json: { resultId: id } })).status, 503);
    } finally { await live.close(); }
  });

  test('3/4. staging build refuses a database not labelled staging (e.g. production)', async () => {
    const { createMemoryDb } = await import('../lib/db.js');
    const prodLike = createMemoryDb(); prodLike._envLabel = null;
    const t = await startApp({ db: prodLike, config: { VERCEL_ENV: 'preview', DEPLOY_ENV: 'staging' } });
    try {
      assert.equal((await t.analyze('a@example.com')).status, 503);
      assert.equal(prodLike._analyses.length, 0, 'nothing written');
    } finally { await t.close(); }
  });

  test('5. checkout refuses if the Stripe price differs from the displayed price', async () => {
    const t = await startApp();
    try {
      t.stripe.prices.retrieve = async (id) => ({ id, unit_amount: 3999, currency: 'aud', active: true, type: 'one_time' });
      const id = (await t.analyze('price@example.com')).data.resultId;
      const r = await t.call('POST', '/api/create-checkout', { json: { resultId: id } });
      assert.equal(r.status, 503);
      assert.match(r.data.error, /paused while we update pricing/);
      t.stripe.prices.retrieve = async (id) => ({ id, unit_amount: 2999, currency: 'usd', active: true, type: 'one_time' });
      assert.equal((await t.call('POST', '/api/create-checkout', { json: { resultId: id } })).status, 503, 'currency must match too');
      t.stripe.prices.retrieve = async (id) => ({ id, unit_amount: 2999, currency: 'aud', active: true, type: 'recurring' });
      assert.equal((await t.call('POST', '/api/create-checkout', { json: { resultId: id } })).status, 503, 'must be one-time');
      t.stripe.prices.retrieve = async (id) => ({ id, unit_amount: 2999, currency: 'aud', active: true, type: 'one_time' });
      const ok = await t.call('POST', '/api/create-checkout', { json: { resultId: id } });
      assert.equal(ok.status, 200);
      assert.equal(t.stripe.sessions.get(sessionIdFromUrl(ok.data.url))._params.line_items[0].price, 'price_test', 'checks the same price it charges');
      const plan = await t.call('GET', '/api/plan');
      assert.deepEqual([plan.data.priceCents, plan.data.currency], [2999, 'aud']);
    } finally { await t.close(); }
  });

  test('retention: nothing is deleted by default, including legacy resume PDFs', async () => {
    const t = await startApp();
    try {
      let deleted = false; t.db.deleteExpiredResumes = async () => { deleted = true; return 5; };
      const r = await t.call('GET', '/api/cron/retention', { headers: { authorization: 'Bearer cron-secret' } });
      assert.equal(r.data.dryRun, true);
      assert.equal(r.data.resumePdfsDeleted, 0);
      assert.equal(deleted, false);
    } finally { await t.close(); }
    const t2 = await startApp({ config: { RESUME_PDF_DELETION: 'unpaid' } });
    try {
      let args; t2.db.deleteExpiredResumes = async (a) => { args = a; return 2; };
      const r = await t2.call('GET', '/api/cron/retention', { headers: { authorization: 'Bearer cron-secret' } });
      assert.equal(r.data.resumePdfsDeleted, 2);
      assert.deepEqual(args, { unpaidOnly: true }, 'paying customers\' files are kept for remediation');
    } finally { await t2.close(); }
  });

  test('suggested wording cannot invent figures, but can reuse real ones from anywhere in the resume', async () => {
    const { stripInventedNumbers, extractFigures, guardReportFigures } = await import('../server.js');
    const resume = 'Reduced turnover 35% for 300 staff. Elsewhere: saved $2M in agency fees, 82% survey participation.';
    // figure from another part of the resume is kept; invented ones are replaced
    assert.equal(stripInventedNumbers('Cut turnover 35% and lifted engagement to 82%, saving $2M; grew NPS 40 points', [extractFigures(resume)].join(' ')),
      'Cut turnover 35% and lifted engagement to 82%, saving $2M; grew NPS [add metric] points');
    // times, quarters, ordinals and ratios are not figures: no stray placeholders
    assert.equal(stripInventedNumbers('Available 9am-5pm, Q3 launch, 2nd hire, 24/7 support, 1:1 coaching', resume), 'Available 9am-5pm, Q3 launch, 2nd hire, 24/7 support, 1:1 coaching');
    // descriptive placeholders written by the AI are left alone, even with digits inside
    assert.equal(stripInventedNumbers('Supported [add number of staff, e.g. 2-3 sites] across 300 staff', resume), 'Supported [add number of staff, e.g. 2-3 sites] across 300 staff');
    const report = { linkedInRewrite: { headline: 'HR lead | cut turnover 35% | 10x ROI' }, positioningStrategy: { elevatorPitch: 'I saved $2M and $9M.' } };
    guardReportFigures(report, resume);
    assert.equal(report.linkedInRewrite.headline, 'HR lead | cut turnover 35% | [add metric] ROI');
    assert.equal(report.positioningStrategy.elevatorPitch, 'I saved $2M and [add metric].');
  });
});
