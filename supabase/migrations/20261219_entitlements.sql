-- Migration: purchases, entitlements, rate limits, generation status.
-- Supersedes 20261211_payment_details.sql (its columns are included here, so
-- it is safe whether or not that one was run).
--
-- RUN ORDER: run this in Supabase on RELEASE DAY, just before deploying the
-- fix/paywall-access code. Existing customers' 30 days of beta access start
-- from the moment this runs.
-- It only ADDS tables/columns/functions and backfills purchases for existing
-- paid customers. It does not delete or change any existing values.
-- Supabase dashboard: SQL Editor -> New query -> paste -> Run.

begin;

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
-- fair-use signals: keyed one-way hashes, not reversible without the server secret
alter table analyses add column if not exists doc_fingerprint text;
alter table analyses add column if not exists ip_hash text;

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
  kind text not null,          -- multiple_people | many_locations | high_volume | high_cost | daily_spend
  detail jsonb,
  reviewed_at timestamptz,
  review_note text
);
create index if not exists usage_flags_open_idx on usage_flags (reviewed_at, created_at desc);
alter table usage_flags enable row level security;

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
grant execute on function rmr_add_cost(uuid, text, bigint) to service_role;
grant execute on function rmr_rate_limit_hit(text, integer, integer) to service_role;
grant execute on function rmr_cleanup_rate_limits() to service_role;
grant execute on function rmr_consume_credit(uuid) to service_role;
grant execute on function rmr_refund_credit(uuid) to service_role;
grant execute on function rmr_consume_rewrite(uuid, integer) to service_role;
grant execute on function rmr_refund_rewrite(uuid) to service_role;

-- 5. Honour existing customers (legacy backfill) --------------------------------
-- Every report already marked paid stays online for at least 90 days from
-- TODAY (more than the "90 days from purchase" previously stated).
update analyses
   set access_expires_at = greatest(date::timestamptz + interval '90 days', now() + interval '90 days')
 where is_paid = true and access_expires_at is null;

-- One legacy purchase per paying email with the same beta benefit as new
-- customers: unlimited full roasts for 30 days starting NOW (release day).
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

-- Link existing paid reports to their customer's legacy purchase (for analytics)
update analyses a set purchase_id = p.id
  from purchases p
 where p.legacy and a.is_paid and a.purchase_id is null and lower(a.email) = p.email;

commit;
