-- Migration: Record Stripe payment details on the analysis row that was bought
-- Run in Supabase dashboard: SQL Editor → New query → paste → Run
-- Safe to run before or after deploying: the server falls back to is_paid only
-- until these columns exist.

-- Amount charged in cents (2999 = $29.99; 0 = fully discounted via promo code)
ALTER TABLE analyses
  ADD COLUMN IF NOT EXISTS amount_paid INTEGER;

-- Customer-facing promotion code used at checkout (e.g. "LAUNCH50"), if any
ALTER TABLE analyses
  ADD COLUMN IF NOT EXISTS promo_code TEXT;

-- Stripe Checkout Session id — one sale per row, and prevents double-recording
-- when both the webhook and the success redirect fire
ALTER TABLE analyses
  ADD COLUMN IF NOT EXISTS stripe_session_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS analyses_stripe_session_id_idx
  ON analyses (stripe_session_id);
