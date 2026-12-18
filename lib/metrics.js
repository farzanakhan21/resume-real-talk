// Beta analytics, computed from purchases + analyses metadata only
// (scores, dates, target role titles, token costs). No resume or report text.

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const round = (x, d = 2) => (x === null || x === undefined ? null : Number(x.toFixed(d)));
const usd = (micros) => micros / 1e6;

export function computeMetrics({ purchases, analyses }) {
  const complete = analyses.filter(a => a.status === 'complete' || a.status == null);
  const byPurchase = new Map(purchases.map(p => [p.id, []]));
  for (const a of complete) if (a.purchase_id && byPurchase.has(a.purchase_id)) byPurchase.get(a.purchase_id).push(a);

  const perCustomer = purchases.map(p => {
    const rows = (byPurchase.get(p.id) || []).sort((x, y) => new Date(x.date) - new Date(y.date));
    const gapsHours = rows.slice(1).map((r, i) => (new Date(r.date) - new Date(rows[i].date)) / 3600000);
    const scored = rows.filter(r => Number.isFinite(r.overall_score));
    const roles = new Set(rows.map(r => String(r.job_title || '').trim().toLowerCase()).filter(Boolean));
    // score change for the SAME target role (like-for-like), first -> latest
    const byRole = {};
    scored.forEach(r => { const k = String(r.job_title || '').trim().toLowerCase(); (byRole[k] ||= []).push(r.overall_score); });
    const sameRoleDeltas = Object.values(byRole).filter(v => v.length >= 2).map(v => v[v.length - 1] - v[0]);
    const costMicros = rows.reduce((t, r) => t + (r.ai_cost_micros || 0) + (r.rewrite_cost_micros || 0), 0);
    return {
      plan: p.entitlement_version,
      legacy: !!p.legacy,
      roasts: rows.length,
      gapsHours,
      distinctRoles: roles.size,
      scoreDelta: scored.length >= 2 ? scored[scored.length - 1].overall_score - scored[0].overall_score : null,
      sameRoleDeltas,
      costUsd: usd(costMicros),
      rewrites: rows.reduce((t, r) => t + (r.rewrites_used || 0), 0),
      reportsUsingRewrites: rows.filter(r => (r.rewrites_used || 0) > 0).length,
    };
  });

  const n = perCustomer.length;
  const allGaps = perCustomer.flatMap(c => c.gapsHours);
  const deltas = perCustomer.map(c => c.scoreDelta).filter(d => d !== null);
  const sameRole = perCustomer.flatMap(c => c.sameRoleDeltas);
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
    scoreChange: {
      firstToLatestAverage: round(avg(deltas), 1),
      sameRoleAverage: round(avg(sameRole), 1),
      improvedPct: deltas.length ? round((deltas.filter(d => d > 0).length / deltas.length) * 100, 1) : null,
      customersWithTwoPlusScoredRoasts: deltas.length,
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
    totals: {
      roasts: complete.length,
      freeRoasts: freeRows.length,
      paidRoasts: complete.length - freeRows.length,
      aiSpendUsd: round(usd(complete.reduce((t, r) => t + (r.ai_cost_micros || 0) + (r.rewrite_cost_micros || 0), 0)), 2),
    },
  };
}
