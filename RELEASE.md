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

## 3. Test on a preview with TEST keys (needs your approval to push the branch)
Pushing the branch makes Vercel build a preview site. Previews use the **Preview** env vars.
If those are your LIVE Stripe keys and production Supabase, the preview would talk to real
customer data. So, before pushing:
1. Create a free second Supabase project (e.g. "rmr-staging"), run the migration there.
2. In Vercel env vars, set **Preview-only** values: staging SUPABASE_URL/KEY, Stripe **test**
   secret key + a test-mode price, a test webhook secret, CRON_SECRET.
3. Push the branch, open the preview URL, and run the test script in section 6.

## 4. Release (each step needs your go-ahead)
1. Supabase (production) SQL editor: run `supabase/migrations/20261219_entitlements.sql`.
   It only adds tables/columns and backfills purchases for existing paying customers.
   It is safe to run twice.
2. Vercel production env: add `CRON_SECRET` (any long random string).
   Decide `RETENTION_ENABLED` (see section 7) - the new privacy text assumes `true`.
3. Merge `fix/paywall-access` into `master` -> Vercel deploys.
4. Log in at `/admin`, open `/api/admin/health` -> every value should be `true`.
5. Do one real purchase with a 100% promo code on your own email and check the report, PDF and email.

## 5. After release: remediation (each action needs your approval)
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
4. Paywall -> pay by email -> upload -> full report. Upload again -> paywall.
5. "Find my reports" in the footer -> links arrive.
6. Stripe -> Webhooks (test mode) -> deliveries show 200.

## 7. Decisions waiting on you
- **Retention:** `RETENTION_ENABLED=true` deletes stored report content after its window
  (free 90 days, paid when access ends). The privacy text promises this. Recommend enabling at release.
- **Free retention length:** recommend 30 days instead of 90 (less data held). One env var.
- **Re-roasts with a purchase:** `PAID_RERUNS` (default 0). Recommend 1 - "fix it, re-upload,
  see if it landed" is a strong selling point and costs roughly 15c.
- **$79 strikethrough:** it's shown as a "was" price that was never charged.
