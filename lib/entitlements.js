// Who is entitled to what. Pure rules + small db helpers.
//
// Model:
//   - Free: one free roast per email (any non-failed analysis counts).
//   - A purchase is a row in `purchases`, keyed by Stripe Checkout Session, with
//     its plan's terms snapshotted at purchase (see lib/plans.js):
//       generation_expires_at  - can run paid roasts until (beta: purchase + 30 days)
//       analyses_allowed       - null = unlimited within the window (beta)
//       report_access_days     - each paid report online this long from generation
//   - Buying from a report also unlocks that report.
//   - Failed generations never consume anything.
//   - suspended_at (admin only) pauses generation; reports stay viewable.

export const DAY_MS = 24 * 60 * 60 * 1000;
export const STALE_PENDING_MS = 10 * 60 * 1000;

export function isActive(expiresAt, now = new Date()) {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() > now.getTime();
}

// Paid view of a report: row unlocked and (legacy rows without a date, or) still in its access window.
export function reportIsPaidActive(row, now = new Date()) {
  if (!row || !row.is_paid) return false;
  if (!row.access_expires_at) return true; // pre-migration legacy row: honour as paid
  return isActive(row.access_expires_at, now);
}

export function creditsLeft(p) {
  if (p.analyses_allowed === null || p.analyses_allowed === undefined) return null; // unlimited
  return Math.max(0, (p.analyses_allowed || 0) - (p.analyses_used || 0));
}

// Can this purchase generate a paid roast right now?
export function purchaseCanGenerate(p, now = new Date()) {
  if (!p || p.suspended_at) return false;
  if (!isActive(p.generation_expires_at, now)) return false;
  const left = creditsLeft(p);
  return left === null || left > 0;
}

export function computeEntitlement(rows, purchases, now = new Date()) {
  const recentPending = (r) => r.status === 'pending' && now - new Date(r.date) < STALE_PENDING_MS;
  const usedFree = rows.some(r => {
    if (r.status === 'failed') return false;
    if (r.status === 'pending') return recentPending(r);
    return true; // complete, or legacy rows with no status
  });
  const usable = purchases.filter(p => purchaseCanGenerate(p, now))
    // prefer unlimited, then the one expiring soonest
    .sort((a, b) => (creditsLeft(a) === null ? -1 : 0) - (creditsLeft(b) === null ? -1 : 0)
      || new Date(a.generation_expires_at) - new Date(b.generation_expires_at));
  const suspended = purchases.some(p => p.suspended_at && isActive(p.generation_expires_at, now));
  return {
    usedFree,
    activePurchase: usable[0] || null,
    suspended,
    inProgress: rows.some(recentPending),
  };
}

export async function getEmailEntitlement(db, email, now = new Date()) {
  const [rows, purchases] = await Promise.all([db.listAnalysesByEmail(email), db.listPurchasesByEmail(email)]);
  return computeEntitlement(rows, purchases, now);
}

export function normaliseEmail(email) {
  return String(email || '').toLowerCase().trim();
}

export function isValidEmail(email) {
  return /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]{2,}$/.test(email) && email.length <= 254;
}
