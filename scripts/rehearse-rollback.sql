-- PRODUCTION rehearsal of the database rollback. Changes NOTHING: runs the
-- rollback inside a transaction, checks nothing was lost, then cancels it.
begin;
create temp table before_counts on commit drop as
  select (select count(*) from public.analyses) as reports, (select count(*) from public.purchases) as purchases;
create schema if not exists rmr_archive;
do $$
declare t text;
begin
  foreach t in array array['purchases','usage_flags','rmr_rate_limits','rmr_auth_codes','rmr_environment','rmr_migrations'] loop
    if to_regclass('public.' || t) is not null then execute format('alter table public.%I set schema rmr_archive', t); end if;
  end loop;
end $$;
drop function if exists rmr_rate_limit_hit(text, integer, integer), rmr_cleanup_rate_limits(), rmr_consume_credit(uuid),
  rmr_refund_credit(uuid), rmr_consume_rewrite(uuid, integer), rmr_refund_rewrite(uuid), rmr_add_cost(uuid, text, bigint), rmr_auth_attempt(uuid);
select b.reports   = (select count(*) from public.analyses)       as all_reports_kept,
       b.purchases = (select count(*) from rmr_archive.purchases) as all_purchases_kept
  from before_counts b;
rollback;
-- Expected: true | true. Afterwards nothing has changed.
