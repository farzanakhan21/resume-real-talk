-- PRODUCTION, run once straight after the new code goes live (with approval).
-- Covers anyone who paid on the OLD code between the migration and go-live:
-- gives them the same legacy beta benefit as other existing customers.
-- Safe to run more than once: it only touches paying emails that have no purchase at all.
begin;
update analyses
   set access_expires_at = greatest(date::timestamptz + interval '90 days', now() + interval '90 days')
 where is_paid = true and access_expires_at is null
   and lower(email) not in (select email from purchases);

insert into purchases (stripe_session_id, email, result_id, amount_paid, promo_code, created_at,
                       entitlement_version, plan_snapshot, generation_expires_at,
                       analyses_allowed, analyses_used, report_access_days, legacy)
select distinct on (lower(a.email))
       coalesce(a.stripe_session_id, 'legacy_' || a.result_id::text),
       lower(a.email), a.result_id, a.amount_paid, a.promo_code, a.date::timestamptz,
       'legacy-beta-2026-12',
       jsonb_build_object('id', 'legacy-beta-2026-12', 'generationWindowDays', 30, 'analysesAllowed', null,
                          'reportAccessDays', 90, 'grantedAt', now()),
       now() + interval '30 days', null, 0, 90, true
  from analyses a
 where a.is_paid = true and lower(a.email) not in (select email from purchases)
 order by lower(a.email), a.date asc
on conflict (stripe_session_id) do nothing
returning email as caught_up;

update analyses a set purchase_id = p.id
  from purchases p
 where p.legacy and a.is_paid and a.purchase_id is null and lower(a.email) = p.email;
commit;
-- Expected on a quiet release: no rows returned (nobody paid in the gap).
