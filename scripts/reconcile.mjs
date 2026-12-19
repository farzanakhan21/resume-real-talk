#!/usr/bin/env node
// Read-only reconciliation of Stripe payments against production report records.
// Nothing is changed anywhere: it reads two CSV exports and writes a remediation list.
//
//   node scripts/reconcile.mjs <stripe-payments.csv> <supabase-reports.csv> [today YYYY-MM-DD] > remediation-list.csv
//
// Inputs:
//  - Stripe dashboard -> Payments -> Export (all columns). Column names are matched loosely.
//  - Supabase SQL query R1 in RELEASE.md (booleans only, no resume or report content).
//
// Matching: production (master) never stored Stripe IDs, so payments are matched to
// reports by email + time: the report a payment unlocked is that email's latest
// report created before the payment (this is exactly what the live code marks paid).
// If a future export carries a checkout session / payment ID on both sides, it is used first.

import fs from 'node:fs';

export function parseCsv(text) {
  const rows = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { f += '"'; i++; }
      else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); f = ''; if (row.some(v => v !== '')) rows.push(row); row = [];
    } else f += c;
  }
  row.push(f); if (row.some(v => v !== '')) rows.push(row);
  const [head, ...body] = rows;
  const keys = head.map(h => h.trim().toLowerCase());
  return body.map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

const pick = (row, ...names) => {
  for (const n of names) { const k = Object.keys(row).find(key => key === n || key.replace(/[^a-z]/g, '') === n.replace(/[^a-z]/g, '')); if (k && row[k] !== '') return row[k]; }
  return '';
};
const truthy = (v) => ['true', 't', '1', 'yes'].includes(String(v).toLowerCase());
const DAY = 86400000;
const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toDate = (s) => { if (!s) return null; const d = new Date(/z|[+-]\d\d:?\d\d$/i.test(s) ? s : s.replace(' ', 'T') + 'Z'); return isNaN(d) ? null : d; };
const ymd = (d) => (d ? d.toISOString().slice(0, 10) : '');

export function normalisePayments(rows) {
  return rows.map(r => ({
    id: pick(r, 'id', 'payment id', 'payment intent id', 'paymentintent id', 'charge id'),
    sessionId: pick(r, 'checkout session id', 'session id', 'checkout session'),
    email: pick(r, 'customer email', 'email', 'receipt email', 'billing details email', 'metadata email', 'email (metadata)').toLowerCase(),
    created: toDate(pick(r, 'created date (utc)', 'created (utc)', 'created', 'date')),
    amount: Number(String(pick(r, 'amount', 'converted amount')).replace(/[^0-9.]/g, '')) || 0,
    refunded: Number(String(pick(r, 'amount refunded', 'refunded amount', 'converted amount refunded')).replace(/[^0-9.]/g, '')) || 0,
    status: pick(r, 'status').toLowerCase(),
  })).filter(p => p.created && ['paid', 'succeeded', 'refunded', 'partially refunded', ''].includes(p.status));
}

export function normaliseReports(rows) {
  return rows.map(r => ({
    resultId: pick(r, 'result_id'),
    sessionId: pick(r, 'stripe_session_id', 'session_id'),
    email: pick(r, 'email').toLowerCase(),
    date: toDate(pick(r, 'date')),
    isPaid: truthy(pick(r, 'is_paid')),
    hasReport: truthy(pick(r, 'has_report')),
    complete: truthy(pick(r, 'has_linkedin_rewrite')) && truthy(pick(r, 'has_30_day_plan')) && Number(pick(r, 'rewrite_count') || 0) >= 5,
    missing: [
      !truthy(pick(r, 'has_report')) && 'whole report',
      truthy(pick(r, 'has_report')) && !truthy(pick(r, 'has_linkedin_rewrite')) && 'LinkedIn rewrite',
      truthy(pick(r, 'has_report')) && !truthy(pick(r, 'has_30_day_plan')) && '30-day plan',
      truthy(pick(r, 'has_report')) && Number(pick(r, 'rewrite_count') || 0) < 5 && `rewrites (${Number(pick(r, 'rewrite_count') || 0)} of 5)`,
    ].filter(Boolean),
    resumeStored: truthy(pick(r, 'resume_still_stored')),
    resumeExpires: toDate(pick(r, 'resume_expires_at')),
  })).filter(r => r.email && r.date).sort((a, b) => a.date - b.date);
}

// Deadline for acting on a report whose fix needs the resume file: 3 days before
// the file can be deleted by the live code.
const actByFor = (rep) => (rep?.resumeStored && rep.resumeExpires ? new Date(rep.resumeExpires.getTime() - 3 * DAY) : null);

export const RMR_MAX_PRICE = 29.99;

export function reconcile(payments, reports, today = new Date()) {
  const issues = [];
  const add = (o) => issues.push({ ...o });
  const used = new Set();
  const live2 = new Set();
  const lastAt = new Map();

  const byEmail = new Map();
  for (const r of reports) { if (!byEmail.has(r.email)) byEmail.set(r.email, []); byEmail.get(r.email).push(r); }

  for (const p of payments.sort((a, b) => a.created - b.created)) {
    const mine = byEmail.get(p.email) || [];
    // 1. reliable identifier first
    let rep = p.sessionId ? mine.find(r => r.sessionId && r.sessionId === p.sessionId) : null;
    let match = rep ? 'payment ID' : '';
    // 2. email + time: latest report created before the payment (within 7 days)
    if (!rep) { rep = [...mine].reverse().find(r => r.date <= new Date(p.created.getTime() + 10 * 60000) && p.created - r.date < 7 * DAY); match = rep ? 'email + time' : ''; }
    // Payments above the Roast My Resume price belong to other services (e.g. coaching): list, don't match
    if (p.amount > RMR_MAX_PRICE) { add({ email: p.email, payment_id: p.id, payment_date: ymd(p.created), amount: p.amount.toFixed(2), refunded: p.refunded.toFixed(2), result_id: '', match: '', issue: 'other service (not Roast My Resume)', detail: 'Amount above the Roast My Resume price - excluded from matching', action: 'None', act_by: '' }); continue; }
    const base = { email: p.email, payment_id: p.id, payment_date: ymd(p.created), amount: p.amount.toFixed(2), refunded: p.refunded.toFixed(2), result_id: rep?.resultId || '', match };
    if (p.refunded >= p.amount && p.amount > 0) { add({ ...base, issue: 'refunded', detail: 'Fully refunded already', action: 'None', act_by: '' }); if (rep) used.add(rep.resultId); continue; }
    if (!rep) {
      add({ ...base, issue: 'unrecognised payment', detail: mine.length ? `No report in the 7 days before payment (${mine.length} report(s) at other times)` : 'No report under this email at all', action: 'Check Stripe for the email they roasted with; otherwise contact and offer a fresh roast or refund', act_by: 'before travel' });
      continue;
    }
    const prevAt = lastAt.get(p.email);
    lastAt.set(p.email, p.created);
    // (payments within 48h are reported once, as 'possible duplicate payment')
    if (live2.has(rep.resultId) && !(prevAt && p.created - prevAt < 2 * DAY)) {
      add({ ...base, issue: 'second payment for the same report', detail: 'An earlier payment already unlocked this report and no new report was created in between', action: 'Check whether they meant to buy twice; refund the second payment if not', act_by: 'before travel' });
      continue; // the report's own problems are already listed under the first payment
    }
    live2.add(rep.resultId);
    used.add(rep.resultId);
    if (!rep.isPaid) add({ ...base, issue: 'paid but never marked paid', detail: 'Customer was shown the free version', action: 'Unlock and resend the full report (admin remediate)', act_by: 'before travel' });
    if (!rep.complete) {
      const canRerun = rep.resumeStored && (!rep.resumeExpires || rep.resumeExpires > today);
      add({ ...base, issue: 'paid without all deliverables', detail: `Missing: ${rep.missing.join(', ')}`,
        resume_file: rep.resumeStored ? `stored until ${ymd(rep.resumeExpires)}` : 'gone',
        days_left: rep.resumeExpires ? Math.floor((rep.resumeExpires - today) / DAY) : '',
        restorable: canRerun ? 'yes - re-run from stored resume' : 'no - needs re-upload',
        action: canRerun ? 'Re-run from stored file, then resend' : 'Contact: ask for a re-upload, or offer a refund',
        act_by: canRerun ? ymd(actByFor(rep)) : 'before travel' });
    }
  }

  // duplicates: same email, 2+ un-refunded payments within 48 hours
  const live = payments.filter(p => p.amount <= RMR_MAX_PRICE && !(p.refunded >= p.amount && p.amount > 0));
  for (let i = 1; i < live.length; i++) {
    const a = live[i - 1]; const b = live[i];
    if (a.email === b.email && b.created - a.created < 2 * DAY) add({ email: b.email, payment_id: b.id, payment_date: ymd(b.created), amount: b.amount.toFixed(2), refunded: b.refunded.toFixed(2), result_id: '', match: '', issue: 'possible duplicate payment', detail: `Second payment within 48h of ${a.id || ymd(a.created)}`, action: 'Check with Stripe; refund the duplicate if they did not mean to buy twice', act_by: 'before travel' });
  }

  // reports flagged paid with no matching Stripe payment (100% promo codes, or manual)
  const emailsPaid = new Set(payments.map(p => p.email));
  for (const r of reports) {
    if (r.isPaid && !used.has(r.resultId) && !emailsPaid.has(r.email)) add({ email: r.email, payment_id: '', payment_date: '', amount: '', refunded: '', result_id: r.resultId, match: '', issue: 'marked paid, no Stripe payment', detail: 'Probably a 100% promo code - confirm', action: 'Confirm; no customer action unless deliverables are missing', act_by: '' });
    // paid customer who came back and was served a free report (lost access)
    if (!r.isPaid && emailsPaid.has(r.email) && reports.some(o => o.email === r.email && o.isPaid && o.date < r.date)) add({ email: r.email, payment_id: '', payment_date: ymd(r.date), amount: '', refunded: '', result_id: r.resultId, match: '', issue: 'paid customer later shown free report', detail: 'Returned after paying and lost access', action: 'Covered by complimentary 30 days at release; unlock this report too', act_by: 'release day' });
    if (!r.hasReport && !r.isPaid) add({ email: r.email, payment_id: '', payment_date: ymd(r.date), amount: '', refunded: '', result_id: r.resultId, match: '', issue: 'failed or unsaved free report', detail: 'No report content saved', action: 'None needed unless they contact you', act_by: '' });
  }

  // legacy resume files approaching deletion (all, paid or not)
  for (const r of reports) {
    if (!r.resumeStored || !r.resumeExpires) continue;
    const left = Math.floor((r.resumeExpires - today) / DAY);
    if (left <= 45) add({ email: r.email, payment_id: '', payment_date: '', amount: '', refunded: '', result_id: r.resultId, match: '', issue: 'resume file nearing deletion', detail: `Live site deletes it on ${ymd(r.resumeExpires)}`, days_left: left, resume_file: `stored until ${ymd(r.resumeExpires)}`, restorable: r.complete ? 'not needed - report complete' : 'yes, until then', action: r.complete ? 'None' : 'Re-run before the file goes', act_by: r.complete ? '' : ymd(actByFor(r)) });
  }

  const order = { 'unrecognised payment': 0, 'paid but never marked paid': 1, 'second payment for the same report': 1.5, 'paid without all deliverables': 2, 'possible duplicate payment': 3, 'paid customer later shown free report': 4, 'resume file nearing deletion': 5, 'marked paid, no Stripe payment': 6, 'failed or unsaved free report': 7, refunded: 8, 'other service (not Roast My Resume)': 9 };
  return issues.sort((a, b) => (order[a.issue] - order[b.issue]) || String(a.act_by).localeCompare(String(b.act_by)));
}

export const COLUMNS = ['issue', 'email', 'payment_id', 'payment_date', 'amount', 'refunded', 'result_id', 'match', 'detail', 'resume_file', 'days_left', 'restorable', 'action', 'act_by'];
export const toCsv = (issues) => [COLUMNS.join(','), ...issues.map(i => COLUMNS.map(c => csvCell(i[c])).join(','))].join('\n') + '\n';

if (import.meta.url === `file://${process.argv[1]}`) {
  const [stripeCsv, reportsCsv, todayArg] = process.argv.slice(2);
  if (!stripeCsv || !reportsCsv) { console.error('Usage: node scripts/reconcile.mjs stripe-payments.csv supabase-reports.csv [YYYY-MM-DD] > remediation-list.csv'); process.exit(1); }
  const payments = normalisePayments(parseCsv(fs.readFileSync(stripeCsv, 'utf8')));
  const reports = normaliseReports(parseCsv(fs.readFileSync(reportsCsv, 'utf8')));
  const issues = reconcile(payments, reports, todayArg ? new Date(todayArg) : new Date());
  process.stdout.write(toCsv(issues));
  const count = {}; for (const i of issues) count[i.issue] = (count[i.issue] || 0) + 1;
  console.error(`Read ${payments.length} payments, ${reports.length} reports.`);
  for (const [k, v] of Object.entries(count)) console.error(`  ${k}: ${v}`);
}
