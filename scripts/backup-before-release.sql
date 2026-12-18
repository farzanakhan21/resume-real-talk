-- Run in Supabase SQL Editor (PRODUCTION) immediately BEFORE the release migration.
-- Makes full copies of the customer table inside the database. Read-only for
-- existing data: it only creates new backup tables. Safe to run more than once
-- (it refuses to overwrite an existing backup).
create table backup_20261219_analyses as table analyses;
alter table backup_20261219_analyses enable row level security;   -- not reachable from the public API
select (select count(*) from analyses) as live_rows,
       (select count(*) from backup_20261219_analyses) as backup_rows;  -- the two numbers must match
