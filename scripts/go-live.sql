-- PRODUCTION, run immediately after promoting the new deployment (with approval).
-- A. Starts existing customers' complimentary 30 days at GO-LIVE, not at the migration.
--    Runs once (guarded); re-running does not extend anyone again.
-- B. Gives the same benefit to anyone who paid on the old code between the migration
--    and go-live. Safe to re-run: only touches paying emails with no purchase at all.
begin;
do $$
begin
  if exists (select 1 from rmr_migrations where name = 'legacy_clock_started_at_golive') then
    raise notice 'go-live clock already started - skipping part A';
    return;
  end if;
  update purchases
     set generation_expires_at = now() + interval '30 days',
         plan_snapshot = jsonb_set(coalesce(plan_snapshot, '{}'::jsonb), '{grantedAt}', to_jsonb(now()))
   where legacy and entitlement_version = 'legacy-beta-2026-12';
  update analyses
     set access_expires_at = greatest(access_expires_at, now() + interval '90 days')
   where is_paid = true and purchase_id in (select id from purchases where legacy);
  insert into rmr_migrations (name) values ('legacy_clock_started_at_golive');
end $$;

-- B. Catch-up for anyone who paid on the old code after the migration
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
on conflict (stripe_session_id) do nothing;
update analyses a set purchase_id = p.id
  from purchases p
 where p.legacy and a.is_paid and a.purchase_id is null and lower(a.email) = p.email;
commit;

select count(*) filter (where legacy)                                   as existing_customers,
       min(generation_expires_at) filter (where legacy)                 as earliest_access_end,
       max(generation_expires_at) filter (where legacy)                 as latest_access_end
  from purchases;
-- Expected: both dates are about 30 days from now for every existing customer.
