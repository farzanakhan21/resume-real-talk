-- DATABASE ROLLBACK - should not be needed. Prefer the application-only rollback
-- (Vercel Instant Rollback): the old code works on the migrated database as-is.
-- Use this only if one of the NEW tables itself causes a problem. Only with Farzana's approval.
--
-- It deletes NO data. Every report, purchase, entitlement, flag and code created
-- after the migration is preserved:
--   * analyses (all reports, old and new) is not touched at all
--   * the new tables are MOVED into a separate "rmr_archive" schema, intact
--   * only the new database functions are removed (they are code, recreated by the migration)
-- To undo this rollback, run scripts/undo-rollback.sql (moves everything back).
begin;
create schema if not exists rmr_archive;
revoke all on schema rmr_archive from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['purchases','usage_flags','rmr_rate_limits','rmr_auth_codes','rmr_environment','rmr_migrations'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I set schema rmr_archive', t);
    end if;
  end loop;
end $$;
drop function if exists rmr_rate_limit_hit(text, integer, integer), rmr_cleanup_rate_limits(), rmr_consume_credit(uuid),
  rmr_refund_credit(uuid), rmr_consume_rewrite(uuid, integer), rmr_refund_rewrite(uuid), rmr_add_cost(uuid, text, bigint), rmr_auth_attempt(uuid);
select (select count(*) from public.analyses)                    as reports_kept,
       (select count(*) from rmr_archive.purchases)              as purchases_kept_in_archive;
commit;
