# Release runbook - direct production release of fix/paywall-access

Release to the existing live app (Vercel project **resume-real-talk-v1**, roast.noturregularhr.com,
production Supabase, live Stripe, Resend, Anthropic). No staging environment, no new infrastructure.
Scope is frozen. Every step marked **[approval]** waits for Farzana's explicit yes.

## Status

### Completed and tested locally
- All branch work (see backlog change log): paywall, beta plan, email-ownership codes, figure guard,
  data minimisation, analytics sanitising, legal copy, metrics, remediation script.
- `npm test`: 69/69. Browser end-to-end (desktop + mobile, test Stripe, fake email): 31/31.
- Production-like database rehearsal on Postgres 16: backup -> verify -> migration -> rollback
  rehearsal (changes nothing) -> real rollback -> catch-up for gap payers. All pass. Migration is
  safe to run twice; legacy backfill runs once.
- Destructive deletion is off by default and tested: nothing is deleted unless `RETENTION_ENABLED=true`
  or `RESUME_PDF_DELETION` is set. Releasing also STOPS the live code's automatic deletion of old
  resume files (first due 22 Jan 2027).

### Awaiting your approval
- Customer investigation exports (read-only, section 1).
- Vercel production settings: `SESSION_SECRET`, staged deployments (section 3).
- Production backup + migration + rollback rehearsal (section 4) - separate approval just before.
- Push to master (section 5) - separate approval. Promotion + go-live script (section 7) - separate approval.
- Copy doc + legal review flags. Remediation actions per customer.

### Can only be verified on production (covered by the staged test in section 6)
- Production `SUPABASE_KEY` is the service_role key (the new tables accept nothing else).
- Live Stripe price is exactly $29.99 AUD one-time (checkout refuses to start otherwise).
- Live checkout, live webhook signature, Resend delivery from your domain, PDF attachment.
- Real AI timing and Anthropic rate limits with 8 parallel calls; Vercel 120-second function limit
  and daily cron on your Vercel plan (if the plan refuses, the build fails and the live site is untouched).

### Post-release (not in this release)
- Premium redesign. Cleanup of rmr-staging and the duplicate Vercel project. Enabling retention.

## 1. Customer investigation (read-only, before release, before you travel)
1. Supabase (production) -> SQL Editor -> paste query R1 below -> Run -> Download CSV ->
   save as `supabase-reports.csv`.
2. Stripe (live) -> Payments -> All -> Export -> date range from your first sale to today ->
   Columns: **Custom**, tick ONLY: id, Created date (UTC), Amount, Amount Refunded, Currency,
   Status, Customer Email -> `stripe-payments.csv`. No names, cards or addresses.
3. Save both in one folder on your PC (not OneDrive). Claude reads them through the desktop link,
   runs `scripts/reconcile.mjs` and gives you the remediation list. No customer data in chat.
```sql
-- R1: one row per report, yes/no flags only, no resume or report content
select result_id, email, date, is_paid,
       results_data is not null                                      as has_report,
       coalesce(results_data ? 'linkedInRewrite', false)             as has_linkedin_rewrite,
       coalesce(results_data ? 'thirtyDayPlan', false)               as has_30_day_plan,
       coalesce(jsonb_array_length(results_data->'rewriteSuggestions'), 0) as rewrite_count,
       resume_url is not null                                        as resume_still_stored,
       resume_expires_at
from analyses order by date;
```

## 2. Environment variables (production, resume-real-talk-v1)
Existing names are all reused unchanged: ANTHROPIC_API_KEY, APP_URL, SUPABASE_URL, SUPABASE_KEY,
STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY, RESEND_FROM,
RESEND_AUDIENCE_ID (optional), ADMIN_PASSWORD. `RESUME_RETENTION_DAYS` is no longer read.
- **Add (only essential one):** `SESSION_SECRET` = a long random string from your password manager,
  Production only. Set it before go-live; changing it later signs every customer out.
- **Leave unset:** `CRON_SECRET` (without it the daily cron does nothing at all),
  `RETENTION_ENABLED`, `RESUME_PDF_DELETION`, `DEPLOY_ENV`, `EMAIL_ALLOWLIST`, `CURRENT_PLAN`,
  `EXPECTED_PRICE_CENTS`. Defaults are correct.
- **Check:** `APP_URL` is `https://roast.noturregularhr.com`.

## 3. Vercel settings [approval]
1. resume-real-talk-v1 -> Settings -> Environment Variables -> add `SESSION_SECRET` (Production).
2. resume-real-talk-v1 -> Settings -> Environments -> Production -> turn OFF
   **Auto-assign Custom Production Domains**. Pushing to master then builds a "staged" production
   deployment that customers can't see until you promote it.
3. Same toggle OFF on the duplicate project **resume-real-talk**, so it keeps serving the old code.

## 4. Backup, migration, rollback rehearsal [approval] - production Supabase SQL Editor
1. Supabase -> Database -> Backups: note whether daily backups exist and the latest time.
   Table Editor -> analyses -> Export to CSV: off-site copy, store privately.
2. `scripts/backup-before-release.sql` -> two equal numbers.
3. `scripts/verify-backup.sql` -> counts equal, `identical = true`.
4. `supabase/migrations/20261219_entitlements.sql` -> runs in one transaction. Creates each existing
   paying customer's complimentary access; the 30-day clock is reset to start at go-live (section 7).
5. `scripts/rehearse-rollback.sql` -> `true | true` (every report and purchase would be kept).
   It ends with ROLLBACK: nothing changes.
The old live code keeps working normally on the migrated database (tested).

## 5. Deploy, staged [approval]
Claude merges `fix/paywall-access` into `master` and pushes. Vercel builds a staged production
deployment with production settings. roast.noturregularhr.com still serves the old code.

## 6. Verify on the staged deployment (customers can't see it)
Vercel -> resume-real-talk-v1 -> Deployments -> the new "Staged" one -> Visit (you're signed in to
Vercel, which unlocks it). Use your own email.
1. `/api/admin/health` (log in at /admin first): stripe, anthropic, resend, webhookSecret,
   sessionSecret true; `vercelEnv: production`; `isolation: production`; `livePrice` 2999 aud
   from stripe and matching; destructiveJobs false/off.
2. Free roast -> score and top issues only.
3. Upgrade with a **100% promo code** -> full report, code email, PDF, rewrite studio.
4. One **real $29.99 card payment** on your own card -> full report. Refund it yourself in Stripe
   afterwards (the ~$0.82 Stripe fee is the cost of the test).
5. Roast again (no charge), score history, phone check.
**This is NOT full end-to-end verification.** While staged, Stripe's webhook and every email link
still point to the old live app (which may send an extra old-style "paid" email - harmless).
Those parts are verified live in section 7. If anything fails here: don't promote; the live site
is untouched.

## 7. Go live [separate approval]
1. Deployments -> staged deployment -> ... -> **Promote to Production**.
2. Supabase: `scripts/go-live.sql` -> starts existing customers' 30 days NOW (go-live), and covers
   anyone who paid on the old code since the migration. Expected: both dates ~30 days from today.
3. **Live verification on roast.noturregularhr.com** (release isn't done until this passes):
   - `/api/admin/health` matches section 6.
   - One purchase with a 100% promo code on your own email -> Stripe -> Webhooks -> that event
     shows 200 from the new code; the paid email arrives and its link opens the new app; code email
     works; "Find my reports" works.
   - Stripe -> Webhooks -> resend the event from your section-6 card payment -> 200.
   - One existing customer's legacy access shows in `/api/admin/metrics` (byPlan legacy).
4. If any live check fails: application rollback (section 9), then decide.
5. Turn auto-assign back ON (or leave it off and promote each release manually).

## 9. Rollback
- **Application (preferred, seconds):** Vercel -> Deployments -> the previous production deployment
  (commit cd2058c) -> ... -> Instant Rollback. The old code works on the migrated database.
  No data is changed: every report, purchase and entitlement created after the migration stays in
  the database and is used again when the new code is re-promoted. (While the old code runs,
  customers can't use unlimited roasts; anyone who pays then is covered by re-running `go-live.sql`.)
- **Database (should never be needed, only with approval):** `scripts/rollback-release.sql`
  deletes no data: reports are untouched, the new tables move intact into an `rmr_archive` schema,
  only the new functions are removed. `scripts/undo-rollback.sql` + re-running the migration puts
  everything back without granting anyone a second 30 days. Rehearsed in section 4.
- **The backup** is a last-resort source for repairing specific rows. It is never restored over
  live data (that would lose what customers did after the migration).
- **Stripe:** nothing to roll back. No Stripe settings change in this release.

## 10. After release
- Monitoring: `/api/admin/metrics?days=30` (conversion, return rate, roasts per payer, time between
  roasts, roles, same-resume score changes, rewrite use, AI cost per customer, revenue, est. Stripe
  fees, failures), `/api/admin/flags` (review only; nothing is blocked automatically).
- Remediation: actions from the list in section 1, each approved by you. `/api/admin/remediate/<id>`
  fills missing sections from a stored resume file. Old resume files are no longer auto-deleted.
- The backup table holds customer data: drop it after about 30 days (destructive: your approval).
- Retention stays off until remediation is done; latest date for legacy file deletion 31 March 2027.
