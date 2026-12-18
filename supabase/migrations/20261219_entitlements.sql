-- Migration: purchases, entitlements, rate limits, generation status.
-- Supersedes 20261211_payment_details.sql (its columns are included here, so
-- it is safe whether or not that one was run).
--
-- RUN ORDER: run this in Supabase BEFORE deploying the fix/paywall-access code.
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

create unique index if not exists analyses_stripe_session_id_idx on analyses (stripe_session_id);
create index if not exists analyses_email_idx on analyses (email);

-- 2. purchases: one row per Stripe Checkout Session ---------------------------
create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  stripe_session_id text not null unique,
  email text not null,
  result_id uuid,                       -- report this purchase unlocked (null = unused credit)
  amount_paid integer,                  -- cents
  currency text default 'aud',
  promo_code text,
  created_at timestamptz not null default now(),
  access_expires_at timestamptz not null,
  analyses_allowed integer not null default 0,
  analyses_used integer not null default 0,
  legacy boolean not null default false,
  paid_email_sent_at timestamptz
);
create index if not exists purchases_email_idx on purchases (email);
alter table purchases enable row level security;   -- no anon/auth policies: service role only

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
   where id = p_purchase_id and analyses_used < analyses_allowed and access_expires_at > now();
  return found;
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
grant execute on function rmr_rate_limit_hit(text, integer, integer) to service_role;
grant execute on function rmr_cleanup_rate_limits() to service_role;
grant execute on function rmr_consume_credit(uuid) to service_role;
grant execute on function rmr_refund_credit(uuid) to service_role;
grant execute on function rmr_consume_rewrite(uuid, integer) to service_role;
grant execute on function rmr_refund_rewrite(uuid) to service_role;

-- 5. Honour existing customers (legacy backfill) --------------------------------
-- Every report already marked paid keeps paid access for at least 90 days from
-- TODAY (more than the "90 days from purchase" previously stated).
update analyses
   set access_expires_at = greatest(date::timestamptz + interval '90 days', now() + interval '90 days')
 where is_paid = true and access_expires_at is null;

-- One legacy purchase per paying email, with ONE goodwill full roast credit
-- (covers customers whose report was generated before they paid and so lacks
-- the LinkedIn rewrite / 30-day plan, and whose resume is no longer stored).
insert into purchases (stripe_session_id, email, result_id, amount_paid, promo_code, created_at,
                       access_expires_at, analyses_allowed, analyses_used, legacy)
select distinct on (lower(a.email))
       coalesce(a.stripe_session_id, 'legacy_' || a.result_id::text),
       lower(a.email), a.result_id, a.amount_paid, a.promo_code, a.date::timestamptz,
       greatest(a.date::timestamptz + interval '90 days', now() + interval '90 days'),
       1, 0, true
  from analyses a
 where a.is_paid = true
 order by lower(a.email), a.date asc
on conflict (stripe_session_id) do nothing;

commit;
