-- ROAST MY RESUME - PRODUCTION RELEASE DATABASE STEP (22 Dec 2026)
-- One all-or-nothing transaction: if ANY part fails, nothing changes.
--   Part 1  safety checks (stops if the backup is missing or a public role uses the table)
--   Part 2  security fix: remove the misconfigured public policy, remove public-role table access
--   Part 3  release migration 20261219_entitlements.sql (unchanged)
--   Part 4  results check
begin;

-- Part 1: safety checks
do $$
declare n bigint;
begin
  if to_regclass('public.backup_20261219_analyses') is null then
    raise exception 'STOPPED: backup table backup_20261219_analyses not found. Nothing was changed.';
  end if;
  select count(*) into n from backup_20261219_analyses;
  if n < 30 then raise exception 'STOPPED: backup has % rows, expected at least 30. Nothing was changed.', n; end if;
  if to_regclass('extensions.pg_stat_statements') is not null then
    execute $q$select count(*) from extensions.pg_stat_statements s join pg_roles r on r.oid = s.userid
               where s.query ilike '%analyses%' and r.rolname in ('anon','authenticated')$q$ into n;
    if n > 0 then raise exception 'STOPPED: a public role has queried analyses. Nothing was changed.'; end if;
  end if;
end $$;

-- Part 2: security fix (the correct service_role_full_access policy is kept)
drop policy if exists "Service role full access" on public.analyses;
revoke all on public.analyses from anon, authenticated;
revoke all on public.backup_20261219_analyses from anon, authenticated;

-- Part 3: release migration
-- Migration: purchases, entitlements, rate limits, generation status.
-- Supersedes 20261211_payment_details.sql (its columns are included here, so
-- it is safe whether or not that one was run).
--
-- RUN ORDER: run this in Supabase on RELEASE DAY, just before deploying the
-- fix/paywall-access code. Existing customers get their beta access here;
-- scripts/go-live.sql restarts their 30 days at the moment of go-live.
-- It only ADDS tables/columns/functions, fills the new columns for existing
-- paid reports and creates purchases for existing paid customers. It does not
-- delete or overwrite any existing data.
-- Supabase dashboard: SQL Editor -> New query -> paste -> Run.

-- 1. analyses: payment + lifecycle columns -----------------------------------
alter table analyses add column if not exists amount_paid integer;          -- cents
alter table analyses add column if not exists promo_code text;
alter table analyses add column if not exists stripe_session_id text;
alter table analyses add column if not exists status text not null default 'complete'; -- pending | complete | failed
alter table analyses add column if not exists purchase_id uuid;
alter table analyses add column if not exists access_expires_at timestamptz;
alter table analyses add column if not exists rewrites_used integer not null default 0;
alter table analyses add column if not exists marketing_consent boolean not null default false;
-- analytics + cost (no resume content)
alter table analyses add column if not exists overall_score integer;
alter table analyses add column if not exists ai_input_tokens integer;
alter table analyses add column if not exists ai_output_tokens integer;
alter table analyses add column if not exists ai_cost_micros bigint not null default 0;      -- USD millionths
alter table analyses add column if not exists rewrite_cost_micros bigint not null default 0;
-- fair-use signal: keyed one-way hash of the network (cleared with the report)
alter table analyses add column if not exists ip_hash text;
-- figures that appear in the resume (e.g. 35%, $2M) so suggested wording can reuse them, never invent them
alter table analyses add column if not exists resume_figures jsonb;
-- score comparability: normalised role + similarity hash (keyed, not reversible)
alter table analyses add column if not exists role_key text;
alter table analyses add column if not exists doc_simhash text;

create unique index if not exists analyses_stripe_session_id_idx on analyses (stripe_session_id);
create index if not exists analyses_email_idx on analyses (email);
create index if not exists analyses_purchase_idx on analyses (purchase_id);

-- 2. purchases: one row per Stripe Checkout Session ---------------------------
create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  stripe_session_id text not null unique,
  email text not null,
  result_id uuid,                       -- report this purchase unlocked (null = unused credit)
  amount_paid integer,                  -- cents
  currency text default 'aud',
  promo_code text,
  created_at timestamptz not null default now(),        -- purchase date
  entitlement_version text not null,                     -- plan id, see lib/plans.js
  plan_snapshot jsonb,                                   -- terms as sold, never edited
  generation_expires_at timestamptz not null,            -- can run paid roasts until
  analyses_allowed integer,                              -- null = unlimited within the window
  analyses_used integer not null default 0,
  report_access_days integer not null default 90,        -- each paid report online this long from generation
  legacy boolean not null default false,
  suspended_at timestamptz,                              -- set manually by admin only
  suspended_reason text,
  paid_email_sent_at timestamptz
);
create index if not exists purchases_email_idx on purchases (email);
alter table purchases enable row level security;   -- no anon/auth policies: service role only

-- 2b. usage flags for admin review (never auto-enforced) --------------------------
create table if not exists usage_flags (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  purchase_id uuid,
  email text,
  kind text not null,          -- many_different_resumes | many_locations | high_volume | high_cost | daily_spend
  detail jsonb,
  reviewed_at timestamptz,
  review_note text
);
create index if not exists usage_flags_open_idx on usage_flags (reviewed_at, created_at desc);
alter table usage_flags enable row level security;

-- 2c. environment label. Production gets NO row. A staging database gets
-- one row ('staging') added by hand; staging builds refuse any other database.
create table if not exists rmr_environment (name text primary key);
alter table rmr_environment enable row level security;

-- 2d. one-time sign-in codes: random, hashed, 10-minute expiry, single use, 5 attempts
create table if not exists rmr_auth_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts integer not null default 0,
  used_at timestamptz
);
create index if not exists rmr_auth_codes_email_idx on rmr_auth_codes (email, created_at desc);
alter table rmr_auth_codes enable row level security;

create or replace function rmr_auth_attempt(p_id uuid) returns integer
language sql security definer set search_path = public as $$
  update rmr_auth_codes set attempts = attempts + 1 where id = p_id returning attempts;
$$;

-- 3. rate limits ---------------------------------------------------------------
create table if not exists rmr_rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (bucket, window_start)
);
alter table rmr_rate_limits enable row level security;

create or replace function rmr_rate_limit_hit(p_bucket text, p_window_seconds integer, p_limit integer)
returns table(allowed boolean, hits integer)
language plpgsql security definer set search_path = public as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into rmr_rate_limits as r (bucket, window_start, hits) values (p_bucket || '|' || p_window_seconds, v_start, 1)
  on conflict (bucket, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;
  return query select v_hits <= p_limit, v_hits;
end $$;

create or replace function rmr_cleanup_rate_limits() returns void
language sql security definer set search_path = public as $$
  delete from rmr_rate_limits where window_start < now() - interval '2 days';
  delete from rmr_auth_codes where created_at < now() - interval '1 day';
$$;

-- 4. atomic credit / rewrite counters -------------------------------------------
create or replace function rmr_consume_credit(p_purchase_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update purchases set analyses_used = analyses_used + 1
   where id = p_purchase_id
     and (analyses_allowed is null or analyses_used < analyses_allowed)
     and generation_expires_at > now()
     and suspended_at is null;
  return found;
end $$;

create or replace function rmr_add_cost(p_result_id uuid, p_field text, p_micros bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_field = 'ai_cost_micros' then
    update analyses set ai_cost_micros = ai_cost_micros + p_micros where result_id = p_result_id;
  elsif p_field = 'rewrite_cost_micros' then
    update analyses set rewrite_cost_micros = rewrite_cost_micros + p_micros where result_id = p_result_id;
  else
    raise exception 'unknown cost field %', p_field;
  end if;
end $$;

create or replace function rmr_refund_credit(p_purchase_id uuid) returns void
language sql security definer set search_path = public as $$
  update purchases set analyses_used = greatest(analyses_used - 1, 0) where id = p_purchase_id;
$$;

create or replace function rmr_consume_rewrite(p_result_id uuid, p_limit integer) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update analyses set rewrites_used = rewrites_used + 1
   where result_id = p_result_id and rewrites_used < p_limit;
  return found;
end $$;

create or replace function rmr_refund_rewrite(p_result_id uuid) returns void
language sql security definer set search_path = public as $$
  update analyses set rewrites_used = greatest(rewrites_used - 1, 0) where result_id = p_result_id;
$$;

revoke all on function rmr_rate_limit_hit(text, integer, integer) from public, anon, authenticated;
revoke all on function rmr_cleanup_rate_limits() from public, anon, authenticated;
revoke all on function rmr_consume_credit(uuid) from public, anon, authenticated;
revoke all on function rmr_refund_credit(uuid) from public, anon, authenticated;
revoke all on function rmr_consume_rewrite(uuid, integer) from public, anon, authenticated;
revoke all on function rmr_refund_rewrite(uuid) from public, anon, authenticated;
revoke all on function rmr_add_cost(uuid, text, bigint) from public, anon, authenticated;
revoke all on function rmr_auth_attempt(uuid) from public, anon, authenticated;
grant execute on function rmr_auth_attempt(uuid) to service_role;
grant execute on function rmr_add_cost(uuid, text, bigint) to service_role;
grant execute on function rmr_rate_limit_hit(text, integer, integer) to service_role;
grant execute on function rmr_cleanup_rate_limits() to service_role;
grant execute on function rmr_consume_credit(uuid) to service_role;
grant execute on function rmr_refund_credit(uuid) to service_role;
grant execute on function rmr_consume_rewrite(uuid, integer) to service_role;
grant execute on function rmr_refund_rewrite(uuid) to service_role;

-- 5. Honour existing customers (legacy backfill) - RUNS EXACTLY ONCE --------------
-- Guarded by a marker row: re-running this file later never creates new
-- legacy purchases, never moves anyone's dates and never resets usage.
create table if not exists rmr_migrations (name text primary key, applied_at timestamptz not null default now());
alter table rmr_migrations enable row level security;

-- Explicit API permissions on the new tables: the server's service_role key only.
-- (Does not change anything on the existing analyses table.)
grant select, insert, update, delete on purchases, usage_flags, rmr_environment, rmr_auth_codes, rmr_rate_limits, rmr_migrations to service_role;
revoke all on purchases, usage_flags, rmr_environment, rmr_auth_codes, rmr_rate_limits, rmr_migrations from anon, authenticated;

do $$
begin
  if exists (select 1 from rmr_migrations where name = 'legacy_beta_backfill_2026_12') then
    raise notice 'legacy backfill already applied - skipping (nothing changed)';
    return;
  end if;

  -- Existing paid reports stay online at least 90 days from today (release day)
  update analyses
     set access_expires_at = greatest(date::timestamptz + interval '90 days', now() + interval '90 days')
   where is_paid = true and access_expires_at is null;

  -- One legacy purchase per paying email: the same beta benefit as new
  -- customers, unlimited full roasts for 30 days starting now (release day).
  insert into purchases (stripe_session_id, email, result_id, amount_paid, promo_code, created_at,
                         entitlement_version, plan_snapshot, generation_expires_at,
                         analyses_allowed, analyses_used, report_access_days, legacy)
  select distinct on (lower(a.email))
         coalesce(a.stripe_session_id, 'legacy_' || a.result_id::text),
         lower(a.email), a.result_id, a.amount_paid, a.promo_code, a.date::timestamptz,
         'legacy-beta-2026-12',
         jsonb_build_object('id', 'legacy-beta-2026-12', 'generationWindowDays', 30, 'analysesAllowed', null,
                            'reportAccessDays', 90, 'grantedAt', now()),
         now() + interval '30 days',
         null, 0, 90, true
    from analyses a
   where a.is_paid = true
   order by lower(a.email), a.date asc
  on conflict (stripe_session_id) do nothing;

  -- Link existing paid reports to their customer's legacy purchase (analytics)
  update analyses a set purchase_id = p.id
    from purchases p
   where p.legacy and a.is_paid and a.purchase_id is null and lower(a.email) = p.email;

  insert into rmr_migrations (name) values ('legacy_beta_backfill_2026_12');
end $$;

commit;

-- Part 4: results (expected: granted = paying_emails, reports >= 30, marker = 1,
--         only policy = service_role_full_access, public_role_grants = 0)
select (select count(*) from purchases where legacy)                     as existing_customers_granted,
       (select count(distinct lower(email)) from analyses where is_paid)  as paying_emails,
       (select count(*) from analyses)                                    as reports,
       (select count(*) from rmr_migrations)                              as migration_marker,
       (select string_agg(policyname, ', ') from pg_policies
         where schemaname = 'public' and tablename = 'analyses')          as analyses_policies,
       (select count(*) from information_schema.role_table_grants
         where table_schema = 'public' and grantee in ('anon','authenticated')
           and table_name in ('analyses','backup_20261219_analyses','purchases','usage_flags',
                              'rmr_environment','rmr_auth_codes','rmr_rate_limits','rmr_migrations')) as public_role_grants;
