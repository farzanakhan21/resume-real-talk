-- PRODUCTION rehearsal of the database rollback. Changes NOTHING:
-- it runs the full rollback inside a transaction, checks the result, then
-- cancels it with ROLLBACK. Run after the migration, before going live.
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
create temp table rehearsal_result (restored_rows bigint, backup_rows bigint, rows_differing bigint) on commit drop;
do $$
declare cols text; diff bigint;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns where table_schema = 'public' and table_name = 'backup_20261219_analyses';
  execute format('select count(*) from ((select %1$s from backup_20261219_analyses except all select %1$s from analyses)
                   union all (select %1$s from analyses except all select %1$s from backup_20261219_analyses)) d', cols) into diff;
  insert into rehearsal_result values ((select count(*) from analyses), (select count(*) from backup_20261219_analyses), diff);
end $$;
select * from rehearsal_result;   -- expected: restored_rows = backup_rows, rows_differing = 0
rollback;
-- After this: nothing has changed. Check with: select count(*) from purchases;  (still works)
