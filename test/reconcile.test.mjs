import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, normalisePayments, normaliseReports, reconcile, toCsv } from '../scripts/reconcile.mjs';

// Synthetic data only, shaped like a Stripe payments export and query R1.
const stripe = `id,Created date (UTC),Amount,Amount Refunded,Currency,Status,Customer Email
py_ok,2026-11-01 10:05:00,29.99,0.00,aud,Paid,ok@example.com
py_unmarked,2026-11-02 09:00:00,29.99,0.00,aud,Paid,unmarked@example.com
py_partial,2026-11-03 09:00:00,29.99,0.00,aud,Paid,partial@example.com
py_gone,2026-11-04 09:00:00,29.99,0.00,aud,Paid,gone@example.com
py_stranger,2026-11-05 09:00:00,29.99,0.00,aud,Paid,stranger@example.com
py_dup1,2026-11-06 09:00:00,29.99,0.00,aud,Paid,dup@example.com
py_dup2,2026-11-06 09:03:00,29.99,0.00,aud,Paid,dup@example.com
py_ref,2026-11-07 09:00:00,29.99,29.99,aud,Refunded,ref@example.com
py_again,2026-11-06 12:00:00,29.99,0.00,aud,Paid,partial@example.com
py_coach,2026-11-09 09:00:00,199.00,0.00,aud,Paid,coach@example.com
py_coach2,2026-11-09 09:00:00,199.00,0.00,aud,Paid,ok@example.com
`;
const reports = `result_id,email,date,is_paid,has_report,has_linkedin_rewrite,has_30_day_plan,rewrite_count,resume_still_stored,resume_expires_at
r_ok,ok@example.com,2026-11-01T10:00:00Z,true,true,true,true,5,true,2027-01-30T10:00:00Z
r_unmarked,unmarked@example.com,2026-11-02T08:50:00Z,false,true,true,true,5,true,2027-01-31T08:50:00Z
r_partial,partial@example.com,2026-11-03T08:50:00Z,true,true,false,true,3,true,2027-02-01T08:50:00Z
r_gone,gone@example.com,2026-10-01T08:50:00Z,false,true,true,true,5,false,
r_gone2,gone@example.com,2026-11-04T08:55:00Z,true,true,true,false,2,false,
r_dup,dup@example.com,2026-11-06T08:58:00Z,true,true,true,true,5,true,2027-02-04T08:58:00Z
r_back,ok@example.com,2026-11-20T10:00:00Z,false,true,false,false,0,true,2027-02-18T10:00:00Z
r_promo,promo@example.com,2026-11-08T10:00:00Z,true,true,true,true,5,true,2027-02-06T10:00:00Z
r_fail,free@example.com,2026-10-24T10:00:00Z,false,false,false,false,0,true,2027-01-22T10:00:00Z
`;

test('reconciliation finds every kind of problem without touching anything', () => {
  const p = normalisePayments(parseCsv(stripe));
  const r = normaliseReports(parseCsv(reports));
  const out = reconcile(p, r, new Date('2026-12-18T00:00:00Z'));
  const by = (issue) => out.filter(i => i.issue === issue);

  assert.deepEqual(by('unrecognised payment').map(i => i.payment_id), ['py_stranger']);
  assert.deepEqual(by('second payment for the same report').map(i => i.payment_id), ['py_again']);
  assert.deepEqual(by('other service (not Roast My Resume)').map(i => i.payment_id).sort(), ['py_coach', 'py_coach2']);
  assert.deepEqual(by('paid but never marked paid').map(i => i.result_id), ['r_unmarked']);
  const missing = by('paid without all deliverables');
  assert.deepEqual(missing.map(i => i.result_id).sort(), ['r_gone2', 'r_partial']);
  const partial = missing.find(i => i.result_id === 'r_partial');
  assert.match(partial.detail, /LinkedIn rewrite/);
  assert.match(partial.restorable, /^yes/);
  assert.equal(partial.act_by, '2027-01-29');
  assert.match(missing.find(i => i.result_id === 'r_gone2').restorable, /re-upload/);
  assert.equal(by('possible duplicate payment').length, 1);
  assert.equal(by('refunded').length, 1);
  assert.deepEqual(by('paid customer later shown free report').map(i => i.result_id), ['r_back']);
  assert.deepEqual(by('marked paid, no Stripe payment').map(i => i.result_id), ['r_promo']);
  assert.deepEqual(by('failed or unsaved free report').map(i => i.result_id), ['r_fail']);
  // 24 Oct uploads are the first to go (22 Jan) and show up as nearing deletion
  assert.ok(by('resume file nearing deletion').some(i => i.result_id === 'r_fail' && i.days_left === 35));
  // r_ok matched by email + time, no issue raised for it
  assert.equal(out.some(i => i.result_id === 'r_ok' && i.issue !== 'resume file nearing deletion'), false);
  const csv = toCsv(out);
  assert.match(csv.split('\n')[0], /^issue,email,payment_id/);
});

test('a shared transaction ID beats email matching', () => {
  const p = normalisePayments(parseCsv('id,Checkout Session ID,Created date (UTC),Amount,Amount Refunded,Status,Customer Email\npy_1,cs_A,2026-11-01 10:00:00,29.99,0,Paid,a@example.com\n'));
  const r = normaliseReports(parseCsv('result_id,stripe_session_id,email,date,is_paid,has_report,has_linkedin_rewrite,has_30_day_plan,rewrite_count,resume_still_stored,resume_expires_at\nr_old,cs_A,a@example.com,2026-11-01T09:00:00Z,false,true,true,true,5,false,\nr_new,,a@example.com,2026-11-01T09:59:00Z,true,true,true,true,5,false,\n'));
  const out = reconcile(p, r, new Date('2026-12-18'));
  assert.equal(out.find(i => i.issue === 'paid but never marked paid').match, 'payment ID');
  assert.equal(out.find(i => i.issue === 'paid but never marked paid').result_id, 'r_old');
});
