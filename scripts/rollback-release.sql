-- EMERGENCY ONLY, and only if Farzana approves. You normally do NOT need this:
-- rolling back the CODE in Vercel is enough, because the old code ignores the
-- new tables and columns. Use this only to remove the release's database
-- changes entirely (e.g. before re-running a corrected migration).
-- It restores the customer table to the pre-release backup copy.
begin;
drop function if exists rmr_rate_limit_hit(text, integer, integer), rmr_cleanup_rate_limits(), rmr_consume_credit(uuid),
  rmr_refund_credit(uuid), rmr_consume_rewrite(uuid, integer), rmr_refund_rewrite(uuid), rmr_add_cost(uuid, text, bigint), rmr_auth_attempt(uuid);
drop table if exists purchases, usage_flags, rmr_rate_limits, rmr_auth_codes, rmr_environment, rmr_migrations;
alter table analyses rename to analyses_after_release;            -- kept, not deleted
create table analyses as table backup_20261219_analyses;
alter table analyses enable row level security;
-- re-create what the original migrations had
create unique index if not exists analyses_result_id_idx on analyses (result_id);
create policy "service_role_full_access" on analyses as permissive for all to service_role using (true) with check (true);
commit;
-- Afterwards: anything customers did after release lives in analyses_after_release.
