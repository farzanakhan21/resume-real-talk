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
- Production backup + migration + rollback rehearsal (section 4).
- Push to master (section 5), go-live promotion (section 7), gap catch-up SQL (section 8).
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
2. Stripe (live) -> Payments -> All -> Export -> All time, all columns -> `stripe-payments.csv`.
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
4. `supabase/migrations/20261219_entitlements.sql` -> runs in one transaction. Existing paying
   customers get 30 days of unlimited roasts from now; their paid reports stay online 90+ days.
5. `scripts/rehearse-rollback.sql` -> `restored_rows = backup_rows`, `rows_differing = 0`.
   It ends with ROLLBACK: nothing changes.
The old live code keeps working normally on the migrated database (tested).

## 5. Deploy, staged [approval]
Claude merges `fix/paywall-access` into `master` and pushes. Vercel builds a staged production
deployment with production settings. roast.noturregularhr.com still serves the old code.

## 6. Verify on the staged deployment (customers can't see it)
Vercel -> resume-real-talk-v1 -> Deployments -> the new "Staged" one -> Visit (you're signed in to
Vercel, which unlocks it). Use your own email. Claude can run checks alongside.
1. `/api/admin/health` (log in at /admin first): stripe, anthropic, resend, webhookSecret,
   sessionSecret true; `vercelEnv: production`; `isolation: production`; `livePrice` 2999 aud
   from stripe and matching; destructiveJobs false/off.
2. Free roast -> score and top issues only, email arrives.
3. Upgrade with a **100% promo code** -> full report, code email, PDF, rewrite studio.
4. One **real $29.99 card payment** on your own card -> full report. Then refund it yourself in
   Stripe (you keep the ~$0.82 Stripe fee as the cost of the test).
5. Roast again (no charge), score history, "Find my reports", phone check.
Expected quirks while staged: email links open the live domain (old code until promotion); Stripe's
webhook still goes to the old code, which may send an extra old-style "paid" email. Harmless.
If anything fails: don't promote. The live site is untouched. Fix or roll back the database (section 9).

## 7. Go live [approval]
Deployments -> staged deployment -> ... -> **Promote to Production**. Then:
- roast.noturregularhr.com/api/admin/health matches section 6.
- Stripe -> Webhooks -> the endpoint -> resend the test purchase's event -> 200.
- Turn auto-assign back ON (or leave it off and promote each release manually).

## 8. Straight after go-live [approval]
`scripts/post-release-catchup.sql`: gives the legacy beta benefit to anyone who paid on the old
code between the migration and go-live. Usually returns no rows.

## 9. Rollback
- **App (seconds, no data change):** Vercel -> Deployments -> the previous production deployment
  (commit cd2058c) -> ... -> Instant Rollback. The old code works with the migrated database.
  Note: purchases made on the new code keep their reports, but the old code doesn't know about
  unlimited roasts.
- **Database (only with approval, rarely needed):** `scripts/rollback-release.sql` reloads the
  pre-release rows into the same table and removes the new tables. Everything as it stood at
  rollback time is kept in `analyses_after_release`. Rehearsed in section 4.
- **Stripe:** nothing to roll back. No Stripe settings change in this release.

## 10. After release
- Monitoring: `/api/admin/metrics?days=30` (conversion, return rate, roasts per payer, time between
  roasts, roles, same-resume score changes, rewrite use, AI cost per customer, revenue, est. Stripe
  fees, failures), `/api/admin/flags` (review only; nothing is blocked automatically).
- Remediation: actions from the list in section 1, each approved by you. `/api/admin/remediate/<id>`
  fills missing sections from a stored resume file. Old resume files are no longer auto-deleted.
- The backup table holds customer data: drop it after about 30 days (destructive: your approval).
- Retention stays off until remediation is done; latest date for legacy file deletion 31 March 2027.
