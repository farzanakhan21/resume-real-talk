# Release runbook - fix/paywall-access

Written for a non-technical founder. Do the steps in order. Nothing here is done
for you: every step that touches production needs you to click it.

**Scope is frozen.** Anything not in the first four groups below waits until after release.

## Status

### Completed and tested (branch only, nothing deployed)
- Paywall: unpaid viewers never receive paid content (server-side redaction).
- Beta plan: $29.99 AUD one-time, 30 days unlimited full roasts, 5/hour, 10/day, one at a time,
  15 rewrites per report, 90 days online per paid report (from generation or unlocking), PDF kept.
- Purchases recorded with a snapshot of what was bought; later plan or Terms changes can't reduce it.
- Existing payers: complimentary 30 days from the release migration (backfill runs exactly once).
- Email ownership: paying never signs anyone in. Account features (repeat roasts, report history,
  unlocking a report with beta access) need a 6-digit emailed code: random, stored hashed, 10 min,
  single use, 5 attempts, newest code only, 3 sends per 15 min. The code always goes to the
  report owner's email, never to an address typed by the visitor.
- A report link opens that one report only; history and other reports need the code (tested).
- Figure guard: suggested wording may reuse any figure from the resume; invented ones become
  descriptive placeholders like [add % reduction in turnover].
- Data minimisation: identity fingerprint removed. Career details, IP code, similarity code and
  resume figures are deleted with the report; flags after 12 months; free-roast records after
  24 months; sign-in codes and rate counters within 1-2 days. Emails removed from server logs.
- Analytics: no report IDs, payment IDs, emails or query strings (except utm_*) reach Google
  Analytics; purchase event carries no transaction ID; referrer limited to the site origin.
- "Analysed in 8 seconds" removed (no supporting data).
- Price lock: checkout refuses unless Stripe's price is 2999 AUD one-time.
- Staging isolation (refuses live Stripe keys, allow-listed [STAGING] email, staging-labelled DB).
- Metrics: free-to-paid conversion, return rate, roasts per payer, hours between roasts, roles,
  same-resume score changes, rewrite usage, AI cost per customer, revenue, est. Stripe fees,
  failed and stuck roasts, unusual-usage flags.
- Remediation: `scripts/reconcile.mjs` (tested on synthetic data) + admin remediate/resend.
- Backup and rollback scripts (tested on a local copy of the schema).
- Tests: `npm test` (API, database adapter, comparisons, reconciliation).

### Awaiting your approval
- Release copy doc (privacy, terms, refund wording, FAQ, emails) - and legal review of the flagged clauses.
- Remediation list actions (each re-run, resend, contact or refund) - see section 0.
- The 22 Jan 2027 deletion risk (section 0, step 4): release before you travel, or a one-line hotfix.
- `RETENTION_ENABLED` and `RESUME_PDF_DELETION` settings (section 7).
- Confirming processor settings only you can see: Supabase region, Stripe data retention,
  Google Analytics data retention (set to 2 months) and enhanced measurement (turn OFF
  "page changes based on browser history events").

### Awaiting staging verification
- The full preview journey in section 6, on a phone and a laptop, with a real Stripe test payment.
- Staging health check: isolation "staging", stripeMode "test", staging database host, price matches.

### Required before production release
- Remediation list produced and every "before travel" row actioned or decided.
- Backup taken (scripts/backup-before-release.sql) and rollback path read.
- Production env vars: SESSION_SECRET, CRON_SECRET, EXPECTED_PRICE_CENTS=2999, EXPECTED_CURRENCY=aud.
- Migration run on release day, then merge, then health check, then one real purchase with a 100% promo code.

### Post-release improvements (not in this release)
- Premium redesign (backlog). The unfinished rebrand stays unmerged.
- Any new analytics, plan changes after beta, automated customer emails for remediation.

## 0. Existing customers: remediation list (do this BEFORE you travel)

Read-only. Nothing is changed in Stripe or Supabase. About 20 minutes.

**Step 1 - export the report records (no resume or report content, just yes/no answers).**
Supabase -> your production project -> **SQL Editor** -> **New query** -> paste -> **Run** ->
**Download CSV** -> save as `supabase-reports.csv`.
```sql
-- R1: one row per report, booleans only
select result_id, email, date, is_paid,
       results_data is not null                                      as has_report,
       coalesce(results_data ? 'linkedInRewrite', false)             as has_linkedin_rewrite,
       coalesce(results_data ? 'thirtyDayPlan', false)               as has_30_day_plan,
       coalesce(jsonb_array_length(results_data->'rewriteSuggestions'), 0) as rewrite_count,
       resume_url is not null                                        as resume_still_stored,
       resume_expires_at
from analyses order by date;
```

**Step 2 - export Stripe payments.** Stripe (live mode) -> **Payments** -> filter: **All**
(include refunded) -> **Export** -> date range **All time** -> columns **All** -> save as
`stripe-payments.csv`.

**Step 3 - send both files to Claude** (attach them in the chat). Claude runs
`node scripts/reconcile.mjs stripe-payments.csv supabase-reports.csv > remediation-list.csv`
and gives you the list. Each row has: issue, email, payment, matched report, what's missing,
whether the resume file still exists and until when, whether it can be restored, the
recommended action and the act-by date.

How matching works: the live site never stored Stripe payment IDs, so each payment is matched
to that email's latest report created before the payment (that is exactly the report the live
site marked as paid). If an ID is ever present on both sides, it is used first. Rows marked
"unrecognised payment" are the ones email matching couldn't explain - check those by hand.

Issues it finds: unrecognised payments, paid but never marked paid, paid without all
deliverables, possible duplicate payments, paid customers later shown a free report, reports
marked paid with no payment (100% promo codes), failed or unsaved reports, and resume files
nearing deletion.

**Step 4 - the deletion deadline.** The LIVE site deletes each resume file 90 days after upload.
The first files (uploaded 24 Oct) go on **22 Jan 2027**, while you're away. Those files are the
only way to restore missing deliverables without asking the customer to re-upload. Options:
- **Recommended: release before you travel.** The new code never deletes files unless you
  switch it on, so releasing stops the clock.
- If release slips: approve a one-line production hotfix that switches off the live deletion
  (no other change). Claude prepares it; you approve the deploy.

Failed generations before this release were not recorded anywhere, so they can't be listed.
From this release, failures are saved with `status = 'failed'` and appear in the admin metrics.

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

## 6. Preview test script (Stripe test mode) - the full journey
Card `4242 4242 4242 4242`, any future date, any CVC. Do it once on a laptop and once on a phone.
1. **Free roast** with a new allow-listed email -> score and top issues only; email arrives with a link.
2. **Paid upgrade from the report** -> pay -> full report shows straight away -> a code email
   arrives -> enter it -> "unlimited" is now on for this device.
3. **Deliverables:** detailed recommendations, LinkedIn rewrite, 30-day plan, 5 rewrites,
   rewrite studio (15 requests, invented figures become [add ...] placeholders), PDF download.
4. **Paid email** has the PDF attached and the report link.
5. **Returning access:** open the link in a private window -> report opens; "Your roasts" asks
   for a code before showing history. "Find my reports" emails the links.
6. **Repeat roasts:** "Roast another version" -> full report, no charge -> score history shows
   the change only for the same resume and role ("new role" / "new resume" labels otherwise).
7. **Paying with someone else's email:** pay with email A in a fresh browser -> you are NOT
   signed in as A until A's code is entered.
8. **Failed generation recovery:** Claude can force a failure on staging -> roast is marked
   failed, doesn't count, and you can roast again.
9. **Access expiry:** Claude sets a staging purchase's dates back -> unlimited ends, reports
   older than 90 days show the expired message, PDF already downloaded still opens.
10. **Pricing and copy:** paywall shows $29.99 AUD (from Stripe), no $79, fair-use line, no
    "8 seconds"; Privacy, Terms and FAQ match the approved copy doc.
11. **Stripe test webhooks** -> deliveries show 200. Staging emails all start with [STAGING].

## 7. Decisions waiting on you
- **Retention (approved in principle, NOT enabled):** free 30 days, paid 90 days from generation.
  `RETENTION_ENABLED` stays off until the existing-customer investigation is done and missing
  deliverables are restored. Legacy resume PDFs: `RESUME_PDF_DELETION=unpaid` deletes expired files
  of people who never paid (not needed for remediation) - recommended at release. Switch to `all`
  once remediation is verified, and no later than 31 March 2027 (approved latest date).
- **Fair-use pace (decided):** 5 an hour / 10 a day, shown before purchase and in Terms/FAQ.
  Change the env vars AND the copy together.
- **After beta:** add a new plan to `lib/plans.js`, set `CURRENT_PLAN`. Beta buyers keep their terms.
