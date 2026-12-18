-- Reverses scripts/rollback-release.sql: moves the preserved tables back.
-- Then re-run supabase/migrations/20261219_entitlements.sql to recreate the functions
-- (the legacy backfill will NOT run again: its marker is preserved).
begin;
do $$
declare t text;
begin
  foreach t in array array['purchases','usage_flags','rmr_rate_limits','rmr_auth_codes','rmr_environment','rmr_migrations'] loop
    if to_regclass('rmr_archive.' || t) is not null and to_regclass('public.' || t) is null then
      execute format('alter table rmr_archive.%I set schema public', t);
    end if;
  end loop;
end $$;
commit;
