// Entitlement plans. A purchase stores a SNAPSHOT of its plan's terms at the
// moment of purchase (purchases.plan_snapshot + explicit columns), so changing
// CURRENT_PLAN later never alters what an existing customer bought.
//
// To change the offer for future customers: add a new plan here (never edit
// one that has been sold) and set the CURRENT_PLAN env var to its id.

export const PLANS = {
  // Beta: unlimited full roasts for 30 days from purchase. Each paid report
  // stays online 90 days from generation (or unlock). PDF is theirs to keep.
  'beta-unlimited-30d': {
    id: 'beta-unlimited-30d',
    label: 'Beta: 30 days unlimited full roasts',
    generationWindowDays: 30,
    analysesAllowed: null,          // null = unlimited within the window (fair-use pace limits apply)
    reportAccessDays: 90,
    unlockReportOnPurchase: true,   // buying from a report unlocks that report too
  },
  // Pre-beta model kept for possible future use: buy one report.
  'single-report': {
    id: 'single-report',
    label: 'One full report',
    generationWindowDays: 90,
    analysesAllowed: 1,             // when bought from the paywall; 0 when bought from a report
    reportAccessDays: 90,
    unlockReportOnPurchase: true,
  },
  // Assigned by the migration to customers who paid before this release.
  // Same benefit as beta, with the 30 days starting on release day.
  'legacy-beta-2026-12': {
    id: 'legacy-beta-2026-12',
    label: 'Existing customer: beta benefit from release',
    generationWindowDays: 30,
    analysesAllowed: null,
    reportAccessDays: 90,
    unlockReportOnPurchase: true,
  },
};

export function getPlan(id) {
  const plan = PLANS[id];
  if (!plan) throw new Error(`Unknown plan "${id}". Check the CURRENT_PLAN env var.`);
  return plan;
}

// Columns written to `purchases` for a new purchase under `plan`.
export function purchaseTermsFor(plan, { purchasedAt, unlocksReport }) {
  const generationExpires = new Date(purchasedAt.getTime() + plan.generationWindowDays * 86400000);
  let allowed = plan.analysesAllowed;
  if (allowed !== null && unlocksReport) allowed = Math.max(0, allowed - 1);
  return {
    entitlement_version: plan.id,
    generation_expires_at: generationExpires.toISOString(),
    analyses_allowed: allowed,
    report_access_days: plan.reportAccessDays,
    plan_snapshot: { ...plan },
  };
}

export function isUnlimited(purchase) {
  return purchase.analyses_allowed === null || purchase.analyses_allowed === undefined;
}
