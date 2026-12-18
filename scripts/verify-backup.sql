-- PRODUCTION, read-only. Run right after scripts/backup-before-release.sql.
-- Proves the backup copy is identical to the live table, row for row.
select (select count(*) from analyses)                        as live_rows,
       (select count(*) from backup_20261219_analyses)        as backup_rows,
       (select md5(string_agg(t::text, '|' order by t.id)) from analyses t)
     = (select md5(string_agg(b::text, '|' order by b.id)) from backup_20261219_analyses b) as identical;
-- Expected: the two counts match and identical = true.
