// Who is entitled to what. Pure rules + small db helpers.
//
// Model (new purchases from release 2026-12):
//   - Free: one free roast per email (any non-failed analysis counts).
//   - A purchase is a row in `purchases`, keyed by Stripe Checkout Session.
//   - Upgrade (bought from a report): unlocks that report. analyses_allowed = PAID_RERUNS.
//   - Credit (bought before uploading, e.g. from the paywall): analyses_allowed = 1 + PAID_RERUNS.
//   - A paid report is viewable online until its access_expires_at (purchase date + 90 days).
//     The PDF is the customer's to keep.
//   - Failed generations never consume a free roast or a credit.
//   - Legacy purchases (before this release) are backfilled by the migration
//     with generous terms - see supabase/migrations/20261219_entitlements.sql.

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
  return Math.max(0, (p.analyses_allowed || 0) - (p.analyses_used || 0));
}

export function computeEntitlement(rows, purchases, now = new Date()) {
  const usedFree = rows.some(r => {
    if (r.status === 'failed') return false;
    if (r.status === 'pending') return now - new Date(r.date) < STALE_PENDING_MS;
    return true; // complete, or legacy rows with no status
  });
  const credit = purchases
    .filter(p => isActive(p.access_expires_at, now) && creditsLeft(p) > 0)
    .sort((a, b) => new Date(a.access_expires_at) - new Date(b.access_expires_at))[0] || null;
  return { usedFree, creditPurchase: credit };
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
