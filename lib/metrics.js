// Beta analytics, computed from purchases + analyses metadata only
// (scores, dates, target role titles, token costs). No resume or report text.
import { annotateComparisons } from './compare.js';

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const round = (x, d = 2) => (x === null || x === undefined ? null : Number(x.toFixed(d)));
const usd = (micros) => micros / 1e6;

// Stripe domestic card fee estimate (check your Stripe pricing): 1.75% + 30c
const stripeFeeCents = (cents) => (cents > 0 ? Math.round(cents * 0.0175 + 30) : 0);

export function computeMetrics({ purchases, analyses }) {
  const complete = analyses.filter(a => a.status === 'complete' || a.status == null);
  const newPurchases = purchases.filter(p => !p.legacy);
  // Everyone starts with a free roast, so every roaster counts (unlocked reports lose their 'free' look)
  const freeEmails = new Set(complete.map(a => a.email).filter(Boolean));
  const converted = new Set(newPurchases.map(p => p.email).filter(e => freeEmails.has(e)));
  const revenueCents = newPurchases.reduce((t, p) => t + (p.amount_paid || 0), 0);
  const feesCents = newPurchases.reduce((t, p) => t + stripeFeeCents(p.amount_paid || 0), 0);
  const aiUsdTotal = complete.reduce((t, r) => t + (r.ai_cost_micros || 0) + (r.rewrite_cost_micros || 0), 0) / 1e6
    + analyses.filter(a => a.status === 'failed').reduce((t, r) => t + (r.ai_cost_micros || 0), 0) / 1e6;
  const byPurchase = new Map(purchases.map(p => [p.id, []]));
  for (const a of complete) if (a.purchase_id && byPurchase.has(a.purchase_id)) byPurchase.get(a.purchase_id).push(a);

  const perCustomer = purchases.map(p => {
    const rows = (byPurchase.get(p.id) || []).sort((x, y) => new Date(x.date) - new Date(y.date));
    const gapsHours = rows.slice(1).map((r, i) => (new Date(r.date) - new Date(rows[i].date)) / 3600000);
    const roles = new Set(rows.map(r => r.role_key || String(r.job_title || '').trim().toLowerCase()).filter(Boolean));
    // Only comparable steps count (same person, same role, revised same resume)
    const annotated = annotateComparisons(rows);
    const comparableSteps = annotated.filter(r => r.comparison === 'comparable' && r.delta !== null).map(r => r.delta);
    const incomparable = annotated.filter(r => r.comparison === 'different_role' || r.comparison === 'different_resume').length;
    const costMicros = rows.reduce((t, r) => t + (r.ai_cost_micros || 0) + (r.rewrite_cost_micros || 0), 0);
    return {
      plan: p.entitlement_version,
      legacy: !!p.legacy,
      roasts: rows.length,
      gapsHours,
      distinctRoles: roles.size,
      comparableSteps,
      comparableTotal: comparableSteps.length ? comparableSteps.reduce((a, b) => a + b, 0) : null,
      incomparable,
      costUsd: usd(costMicros),
      rewrites: rows.reduce((t, r) => t + (r.rewrites_used || 0), 0),
      reportsUsingRewrites: rows.filter(r => (r.rewrites_used || 0) > 0).length,
    };
  });

  const n = perCustomer.length;
  const allGaps = perCustomer.flatMap(c => c.gapsHours);
  const steps = perCustomer.flatMap(c => c.comparableSteps);
  const totals = perCustomer.map(c => c.comparableTotal).filter(d => d !== null);
  const costs = perCustomer.map(c => c.costUsd);
  const paidReports = complete.filter(a => a.is_paid);
  const freeRows = complete.filter(a => !a.is_paid && !a.purchase_id);
  const byPlan = {};
  perCustomer.forEach(c => { (byPlan[c.plan] ||= []).push(c); });

  return {
    payingCustomers: n,
    roastsPerPayingCustomer: { average: round(avg(perCustomer.map(c => c.roasts))), median: median(perCustomer.map(c => c.roasts)), max: n ? Math.max(...perCustomer.map(c => c.roasts)) : null },
    hoursBetweenRoasts: { median: round(median(allGaps), 1), average: round(avg(allGaps), 1), samples: allGaps.length },
    returningCustomersPct: n ? round((perCustomer.filter(c => c.roasts >= 2).length / n) * 100, 1) : null,
    distinctTargetRoles: { average: round(avg(perCustomer.map(c => c.distinctRoles))), max: n ? Math.max(...perCustomer.map(c => c.distinctRoles)) : null },
    // Like-for-like only: same person, same target role, revised same resume
    scoreChange: {
      perRevisionAverage: round(avg(steps), 1),
      perCustomerTotalAverage: round(avg(totals), 1),
      customersImprovedPct: totals.length ? round((totals.filter(d => d > 0).length / totals.length) * 100, 1) : null,
      customersWithComparableRevisions: totals.length,
      roastsNotComparable: perCustomer.reduce((t, c) => t + c.incomparable, 0),
    },
    aiCostPerPayingCustomerUsd: { average: round(avg(costs), 3), max: costs.length ? round(Math.max(...costs), 3) : null, total: round(costs.reduce((a, b) => a + b, 0), 2) },
    aiCostPerFreeRoastUsd: round(avg(freeRows.map(r => usd(r.ai_cost_micros || 0)).filter(x => x > 0)), 3),
    rewriteUsage: {
      total: perCustomer.reduce((t, c) => t + c.rewrites, 0),
      perPaidReportAverage: round(avg(paidReports.map(r => r.rewrites_used || 0))),
      paidReportsUsingRewritesPct: paidReports.length ? round((paidReports.filter(r => (r.rewrites_used || 0) > 0).length / paidReports.length) * 100, 1) : null,
    },
    byPlan: Object.fromEntries(Object.entries(byPlan).map(([k, cs]) => [k, {
      customers: cs.length,
      avgRoasts: round(avg(cs.map(c => c.roasts))),
      avgCostUsd: round(avg(cs.map(c => c.costUsd)), 3),
    }])),
    conversion: {
      freeRoasters: freeEmails.size,
      paidAfterFreeRoast: converted.size,
      freeToPaidPct: freeEmails.size ? round((converted.size / freeEmails.size) * 100, 1) : null,
      purchases: newPurchases.length,
      purchasesWithPromoAtZero: newPurchases.filter(p => (p.amount_paid || 0) === 0).length,
    },
    unitEconomics: {
      revenueAud: round(revenueCents / 100, 2),
      stripeFeesAudEstimate: round(feesCents / 100, 2),
      aiCostUsd: round(aiUsdTotal, 2),
      note: 'Revenue and fees in AUD, AI cost in USD (Anthropic bills in USD). Free roasts cost AI money too - included.',
      perPaidCustomer: newPurchases.length ? {
        revenueAud: round(revenueCents / 100 / newPurchases.length, 2),
        aiCostUsd: round(avg(perCustomer.filter(c => !c.legacy).map(c => c.costUsd)) || 0, 3),
      } : null,
    },
    reliability: {
      failedRoasts: analyses.filter(a => a.status === 'failed').length,
      stuckRoasts: analyses.filter(a => a.status === 'pending' && Date.now() - new Date(a.date) > 15 * 60 * 1000).length,
      failureRatePct: analyses.length ? round((analyses.filter(a => a.status === 'failed').length / analyses.length) * 100, 1) : null,
    },
    totals: {
      roasts: complete.length,
      freeRoasts: freeRows.length,
      paidRoasts: complete.length - freeRows.length,
      aiSpendUsd: round(usd(complete.reduce((t, r) => t + (r.ai_cost_micros || 0) + (r.rewrite_cost_micros || 0), 0)), 2),
    },
  };
}
