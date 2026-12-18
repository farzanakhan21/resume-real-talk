# Release runbook - fix/paywall-access (Phase 1)

Written for a non-technical founder. Do the steps in order. Nothing here is done
for you: every step that touches production needs you to click it.

## 0. Before anything: read-only customer investigation (Supabase)

Supabase dashboard -> your project -> **SQL Editor** -> **New query** -> paste ONE
query -> **Run**. These only read data. Export each result (Download CSV) and keep it.

**Q1. Paid reports and whether they have everything that was promised**
```sql
select email, date, result_id,
       results_data ? 'linkedInRewrite'                     as has_linkedin_rewrite,
       results_data ? 'thirtyDayPlan'                       as has_30_day_plan,
       jsonb_array_length(results_data->'rewriteSuggestions') as rewrite_count,
       resume_url is not null                               as resume_still_stored,
       resume_expires_at
from analyses where is_paid = true order by date;
```
Any row with `false` / fewer than 5 rewrites = a customer who paid and didn't get everything.

**Q2. Paying customers who were later served free reports (lost access)**
```sql
select a.email, a.date, a.is_paid
from analyses a
where a.email in (select email from analyses where is_paid)
order by a.email, a.date;
```
A `false` row AFTER a `true` row for the same email = they paid, came back, and got the free version.

**Q3. Free tier reuse (how much free AI you've paid for)**
```sql
select email, count(*) as free_reports from analyses
where coalesce(is_paid,false) = false group by email having count(*) > 1 order by 2 desc;
```

**Q4. Reports that were never saved properly**
```sql
select email, date, is_paid from analyses where results_data is null order by date;
```

**Stripe (payments that never got marked paid, and duplicates)**
Stripe dashboard -> **Payments** -> filter **Succeeded** -> **Export** (CSV, include email).
Compare the emails with Q1. Anyone in Stripe but not in Q1 paid and was never marked paid
(HANDOFF.md already mentions 3 of these). Two payments from one email within a day = possible duplicate.

Failed generations before this release were not recorded anywhere, so they can't be listed.
From this release, failures are saved with `status = 'failed'` and shown in the admin remediation report.

## 1. Check the Stripe webhook (dashboard, read-only)
Stripe -> **Developers** -> **Webhooks**. You should see an endpoint
`https://roast.noturregularhr.com/api/webhook` listening for `checkout.session.completed`.
Click it -> **Event deliveries**: recent ones should show `200`. (Our probe confirmed the
signing secret IS set in Vercel; this confirms Stripe is actually sending to it.)
If the endpoint is missing: tell Claude - don't create it yet.

## 2. Check Vercel settings (dashboard, read-only)
Vercel -> project **resume-real-talk** -> **Settings** -> **Domains**: confirm which project
owns `roast.noturregularhr.com`. There is a second project, **resume-real-talk-v1**, deploying the
same repo - note whether it has a domain. (One of them is probably redundant.)
**Settings -> Environment Variables**: confirm these names exist for **Production**
(values hidden is fine): ANTHROPIC_API_KEY, APP_URL, SUPABASE_URL, SUPABASE_KEY, STRIPE_SECRET_KEY,
STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY, RESEND_FROM, ADMIN_PASSWORD.
Also note which ones are ticked for **Preview** - see step 4.

## 3. Staging preview (isolation is enforced in code, set up in dashboards)
A preview build does NOTHING (no AI, payments, email or database) unless the Preview
environment has `DEPLOY_ENV=staging`. With it, the code still refuses live Stripe keys,
emails only `EMAIL_ALLOWLIST` (subjects prefixed [STAGING]), never touches the marketing list,
and only uses a database containing the row `rmr_environment = 'staging'`.
Preview-only env vars (both Vercel projects): DEPLOY_ENV=staging, EMAIL_ALLOWLIST, APP_URL
(the branch preview URL), SUPABASE_URL/SUPABASE_KEY (staging project), STRIPE_SECRET_KEY
(sk_test_), STRIPE_PRICE_ID (test price, $29.99 AUD one-time), STRIPE_WEBHOOK_SECRET (test),
SESSION_SECRET, CRON_SECRET, ADMIN_PASSWORD, ANTHROPIC_API_KEY, RESEND_API_KEY, RESEND_FROM.
Staging database: run the migration, then `insert into rmr_environment (name) values ('staging');`
Verify: log in to the preview's /admin, open /api/admin/health -> isolation "staging",
stripeMode "test", supabaseHost = the staging project, livePrice.matchesDisplayed true.

## Backup and rollback (read before release day)
**Backup** (2 minutes, release day, before the migration): Supabase -> SQL Editor -> paste
`scripts/backup-before-release.sql` -> Run. The two numbers it prints must match. Also check
Supabase -> Database -> Backups: if your plan shows daily backups, note the latest backup time.
**Rollback, code** (seconds, no data change): Vercel -> project -> Deployments -> the previous
production deployment (commit cd2058c) -> "..." -> Instant Rollback. The old code works with the
migrated database (it ignores the new tables/columns), so this is the first and usually only step.
**Rollback, database** (only with your approval): `scripts/rollback-release.sql` restores the
pre-release customer table from the backup and keeps the post-release copy alongside it.
**Stripe:** nothing to roll back - no Stripe settings change in this release.

## 4. Release (each step needs your go-ahead) - do it all on ONE day
1. Vercel production env: add `CRON_SECRET` and `SESSION_SECRET` (two different long random
   strings - a password manager's generator is perfect). Decide `RETENTION_ENABLED`
   (section 7) - the new privacy text assumes `true`.
2. Supabase (production) SQL editor: run `supabase/migrations/20261219_entitlements.sql`
   **on release day**. Existing customers' 30 days of unlimited roasts start the moment it runs.
   It only adds tables/columns and backfills a purchase for each existing paying customer.
   Safe to run twice.
3. Merge `fix/paywall-access` into `master` -> Vercel deploys.
4. Log in at `/admin`, open `/api/admin/health` -> every value should be `true`, `plan` should be
   `beta-unlimited-30d`, and `livePrice` should show `cents: 2999, currency: aud, source: stripe`.
   **That confirms the live Stripe price.** If it shows `source: fallback`, the price ID is wrong.
5. Do one real purchase with a 100% promo code on your own email and check the report, PDF and email.

## 5. After release: monitoring the beta
- `/api/admin/metrics?days=30`: roasts per paying customer, hours between roasts, % returning,
  target roles tried, score change between versions (overall and same-role), AI cost per customer
  (average, max), cost per free roast, rewrite usage, breakdown by plan.
- `/api/admin/flags`: unusual usage for you to review (several people's resumes on one purchase,
  many locations, high volume, high cost, daily spend). Nothing is blocked automatically.
  `POST /api/admin/flags/<id>/review` marks one reviewed.
- `POST /api/admin/purchases/<id>/suspend` pauses a customer's roasting (reports stay viewable).
  Customer-affecting: your decision only. `/unsuspend` reverses it.

## 5b. After release: remediation (each action needs your approval)
- `/api/admin/remediation` (admin login) lists paid reports missing deliverables, unused credits,
  stuck/failed roasts and duplicate purchases. Read-only.
- `POST /api/admin/remediate/<resultId>` fills missing sections from the stored resume PDF.
  **Time-sensitive:** stored PDFs auto-delete 90 days after upload (earliest ~22 Jan 2027).
- `POST /api/admin/resend-report/<resultId>` re-sends a customer's paid email. Customer
  communication - only after you approve the wording.

## 6. Preview test script (Stripe test mode)
Card `4242 4242 4242 4242`, any future date, any CVC.
1. Free roast with a new email -> only score/issues visible, report emailed with a link.
2. Same email again -> paywall.
3. Open the emailed link in a different browser/phone -> upgrade -> pay -> full report,
   LinkedIn rewrite, 30-day plan, 5 rewrites, PDF downloads, paid email has PDF + link.
4. Paywall -> pay by email -> upload -> full report. Upload again -> another full report
   (unlimited). On the report: "Roast another version" and "Your roasts" score history.
5b. Open a private window, roast with the same paid email -> you're asked for a 6-digit
   code -> it arrives by email -> enter it -> full report. Wrong code is rejected.
5. "Find my reports" in the footer -> links arrive.
6. Stripe -> Webhooks (test mode) -> deliveries show 200.

## 7. Decisions waiting on you
- **Retention (approved in principle, NOT enabled):** free 30 days, paid 90 days from generation.
  `RETENTION_ENABLED` stays off until the existing-customer investigation is done and missing
  deliverables are restored. Legacy resume PDFs: `RESUME_PDF_DELETION=unpaid` deletes expired files
  of people who never paid (not needed for remediation) - recommended at release. Switch to `all`
  once remediation is verified, and no later than 31 March 2027 (approved latest date).
- **Fair-use pace (decided):** 5 an hour / 10 a day, shown before purchase and in Terms/FAQ.
  Change the env vars AND the copy together.
- **After beta:** add a new plan to `lib/plans.js`, set `CURRENT_PLAN`. Beta buyers keep their terms.
