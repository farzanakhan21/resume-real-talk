-- EMERGENCY ONLY, and only if Farzana approves. You normally do NOT need this:
-- rolling back the CODE in Vercel is enough, because the old code ignores the
-- new tables and columns. Use this only to undo the release's database changes.
-- Restores the customer rows to the pre-release backup. Everything as it stood
-- at rollback time is kept in analyses_after_release. The new columns stay on
-- analyses (the old code ignores them).
begin;
drop function if exists rmr_rate_limit_hit(text, integer, integer), rmr_cleanup_rate_limits(), rmr_consume_credit(uuid),
  rmr_refund_credit(uuid), rmr_consume_rewrite(uuid, integer), rmr_refund_rewrite(uuid), rmr_add_cost(uuid, text, bigint), rmr_auth_attempt(uuid);
drop table if exists purchases, usage_flags, rmr_rate_limits, rmr_auth_codes, rmr_environment, rmr_migrations;
-- keep a full copy of the table as it was at rollback time (nothing customers did is lost)
drop table if exists analyses_after_release;
create table analyses_after_release as table analyses;
alter table analyses_after_release enable row level security;
-- reload the pre-release rows into the SAME table (keeps its ids, defaults, indexes and security)
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns where table_schema = 'public' and table_name = 'backup_20261219_analyses';
  delete from analyses;
  execute format('insert into analyses (%s) overriding system value select %s from backup_20261219_analyses', cols, cols);
  perform setval(pg_get_serial_sequence('analyses', 'id'), greatest((select max(id) from analyses), 1));
end $$;
select (select count(*) from analyses) as restored_rows, (select count(*) from backup_20261219_analyses) as backup_rows;
commit;
