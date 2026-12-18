// Checks the Supabase adapter builds correct PostgREST requests (fake fetch).
// The SQL functions themselves are tested against Postgres in scripts/test-migration.sh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseDb } from '../lib/db.js';

function recorder(responses = []) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url: decodeURIComponent(url), method: opts.method, headers: opts.headers, body: opts.body && JSON.parse(opts.body) });
    const r = responses.shift() || { status: 200, body: [] };
    return { ok: r.status < 300, status: r.status, text: async () => JSON.stringify(r.body), json: async () => r.body, arrayBuffer: async () => new ArrayBuffer(0) };
  };
  return { calls, fetchImpl };
}
const cfg = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key' };

test('auth headers and conditional update filters', async () => {
  const { calls, fetchImpl } = recorder([{ status: 200, body: [{ result_id: 'r1' }] }]);
  const db = createSupabaseDb(cfg, fetchImpl);
  const out = await db.updateAnalysis('r1', { is_paid: true }, { is_paid: false, stripe_session_id: null, access_expires_at: { op: 'lt', value: '2026-12-19T00:00:00.000Z' } });
  assert.equal(out.length, 1);
  const c = calls[0];
  assert.equal(c.method, 'PATCH');
  assert.equal(c.url, 'https://proj.supabase.co/rest/v1/analyses?result_id=eq.r1&is_paid=eq.false&stripe_session_id=is.null&access_expires_at=lt.2026-12-19T00:00:00.000Z');
  assert.equal(c.headers.apikey, 'service-key');
  assert.equal(c.headers.Authorization, 'Bearer service-key');
  assert.equal(c.headers.Prefer, 'return=representation');
});

test('insertPurchase: unique conflict returns the existing purchase', async () => {
  const { calls, fetchImpl } = recorder([{ status: 409, body: { code: '23505' } }, { status: 200, body: [{ id: 'p1', stripe_session_id: 'cs_1' }] }]);
  const db = createSupabaseDb(cfg, fetchImpl);
  const r = await db.insertPurchase({ stripe_session_id: 'cs_1', email: 'a@b.com' });
  assert.deepEqual(r, { inserted: false, row: { id: 'p1', stripe_session_id: 'cs_1' } });
  assert.equal(calls[1].url, 'https://proj.supabase.co/rest/v1/purchases?stripe_session_id=eq.cs_1&select=*&limit=1');
});

test('RPC calls and boolean results', async () => {
  const { calls, fetchImpl } = recorder([{ status: 200, body: true }, { status: 200, body: false }, { status: 200, body: [{ allowed: false, hits: 7 }] }]);
  const db = createSupabaseDb(cfg, fetchImpl);
  assert.equal(await db.consumeCredit('p1'), true);
  assert.equal(await db.consumeRewrite('r1', 15), false);
  assert.deepEqual(await db.rateLimitHit('analyze:ip:1.2.3.4', 3600, 6), { allowed: false, hits: 7 });
  assert.equal(calls[0].url, 'https://proj.supabase.co/rest/v1/rpc/rmr_consume_credit');
  assert.deepEqual(calls[0].body, { p_purchase_id: 'p1' });
  assert.deepEqual(calls[1].body, { p_result_id: 'r1', p_limit: 15 });
  assert.deepEqual(calls[2].body, { p_bucket: 'analyze:ip:1.2.3.4', p_window_seconds: 3600, p_limit: 6 });
});

test('infrastructure errors throw (callers fail closed)', async () => {
  const { fetchImpl } = recorder([{ status: 503, body: { message: 'down' } }]);
  const db = createSupabaseDb(cfg, fetchImpl);
  await assert.rejects(() => db.listAnalysesByEmail('a@b.com'), /503/);
});

test('emails with + and dots are encoded safely in filters', async () => {
  const { calls, fetchImpl } = recorder([{ status: 200, body: [] }]);
  const db = createSupabaseDb(cfg, fetchImpl);
  await db.listAnalysesByEmail('jane.doe+cv@example.com');
  assert.match(calls[0].url, /email=eq\.jane\.doe\+cv@example\.com/);
});
