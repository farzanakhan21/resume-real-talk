// Data access. Two implementations with the same async interface:
//   createSupabaseDb(config)  - production (Supabase PostgREST, service key)
//   createMemoryDb()          - tests / local dev without Supabase
// Every method THROWS on infrastructure failure. Callers decide whether to
// fail closed (paywall, AI endpoints) - nothing here silently returns "free".

const now = () => new Date();

// What the retention job clears when a report expires: the report, the career
// details entered for it, and the abuse-detection hashes. Kept: email, date,
// paid status, score and cost (for the free-roast limit, purchases, accounting).
export const RETENTION_CLEAR = {
  results_data: null, job_title: null, industry: null, career_situation: null, timeframe: null,
  role_key: null, doc_simhash: null, ip_hash: null, resume_figures: null,
};

// ── Supabase ───────────────────────────────────────────────────────────────
export function createSupabaseDb({ SUPABASE_URL, SUPABASE_KEY }, fetchImpl = fetch) {
  const base = `${SUPABASE_URL}/rest/v1`;
  const headers = (extra = {}) => ({
    'Content-Type': 'application/json',
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    ...extra,
  });
  const enc = encodeURIComponent;
  const filters = (conds = {}) => Object.entries(conds).map(([k, v]) => {
    if (v === null) return `${k}=is.null`;
    if (v && typeof v === 'object' && v.op) return `${k}=${v.op}.${enc(v.value)}`;
    return `${k}=eq.${enc(v)}`;
  }).join('&');

  async function req(method, path, body, extraHeaders) {
    const res = await fetchImpl(`${base}${path}`, {
      method,
      headers: headers(extraHeaders),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) {
      const err = new Error(`Supabase ${method} ${path.split('?')[0]} failed: ${res.status} ${text.slice(0, 300)}`);
      err.status = res.status;
      err.body = text;
      throw err;
    }
    return text ? JSON.parse(text) : null;
  }
  const rpc = (fn, args) => req('POST', `/rpc/${fn}`, args);

  return {
    kind: 'supabase',
    async insertAnalysis(row) {
      const rows = await req('POST', '/analyses', row, { Prefer: 'return=representation' });
      return rows[0];
    },
    async updateAnalysis(resultId, patch, conds = {}) {
      return req('PATCH', `/analyses?${filters({ result_id: resultId, ...conds })}`, patch, { Prefer: 'return=representation' });
    },
    async getAnalysis(resultId) {
      const rows = await req('GET', `/analyses?result_id=eq.${enc(resultId)}&select=*&limit=1`);
      return rows[0] || null;
    },
    async listAnalysesByEmail(email) {
      return req('GET', `/analyses?email=eq.${enc(email)}&select=result_id,date,status,is_paid,job_title,access_expires_at,purchase_id,stripe_session_id,overall_score,role_key,doc_simhash&order=date.desc&limit=500`);
    },
    async listAnalysesByPurchase(purchaseId) {
      return req('GET', `/analyses?purchase_id=eq.${enc(purchaseId)}&select=result_id,date,status,doc_simhash,ip_hash,ai_cost_micros,rewrite_cost_micros&order=date.desc&limit=1000`);
    },
    async listAnalysesForMetrics(sinceIso) {
      return req('GET', `/analyses?date=gte.${enc(sinceIso)}&select=result_id,email,date,status,is_paid,purchase_id,job_title,overall_score,ai_cost_micros,rewrite_cost_micros,rewrites_used,role_key,doc_simhash&order=date.asc&limit=10000`);
    },
    async listAnalysesForAdmin() {
      return req('GET', '/analyses?select=email,date,job_title,industry,career_situation,timeframe,is_paid,amount_paid,promo_code,stripe_session_id,status,result_id&order=date.desc&limit=1000');
    },
    async insertPurchase(p) {
      try {
        const rows = await req('POST', '/purchases', p, { Prefer: 'return=representation' });
        return { inserted: true, row: rows[0] };
      } catch (err) {
        if (err.status === 409) return { inserted: false, row: await this.getPurchaseBySession(p.stripe_session_id) };
        throw err;
      }
    },
    async getPurchaseBySession(sid) {
      const rows = await req('GET', `/purchases?stripe_session_id=eq.${enc(sid)}&select=*&limit=1`);
      return rows[0] || null;
    },
    async getPurchase(id) {
      const rows = await req('GET', `/purchases?id=eq.${enc(id)}&select=*&limit=1`);
      return rows[0] || null;
    },
    async listPurchasesByEmail(email) {
      return req('GET', `/purchases?email=eq.${enc(email)}&select=*&order=created_at.desc&limit=100`);
    },
    async listPurchasesForAdmin() {
      return req('GET', '/purchases?select=*&order=created_at.desc&limit=1000');
    },
    async updatePurchase(id, patch, conds = {}) {
      return req('PATCH', `/purchases?${filters({ id, ...conds })}`, patch, { Prefer: 'return=representation' });
    },
    async consumeCredit(purchaseId) { return (await rpc('rmr_consume_credit', { p_purchase_id: purchaseId })) === true; },
    async addCost(resultId, field, micros) { await rpc('rmr_add_cost', { p_result_id: resultId, p_field: field, p_micros: Math.round(micros) }); },
    async insertFlag(f) { const rows = await req('POST', '/usage_flags', f, { Prefer: 'return=representation' }); return rows[0]; },
    async listFlags({ openOnly = true } = {}) {
      return req('GET', `/usage_flags?select=*${openOnly ? '&reviewed_at=is.null' : ''}&order=created_at.desc&limit=500`);
    },
    async hasRecentFlag(purchaseId, kind, sinceIso) {
      const pid = purchaseId ? `eq.${enc(purchaseId)}` : 'is.null';
      const rows = await req('GET', `/usage_flags?purchase_id=${pid}&kind=eq.${enc(kind)}&created_at=gte.${enc(sinceIso)}&select=id&limit=1`);
      return rows.length > 0;
    },
    async updateFlag(id, patch) { return req('PATCH', `/usage_flags?id=eq.${enc(id)}`, patch, { Prefer: 'return=representation' }); },
    async refundCredit(purchaseId) { await rpc('rmr_refund_credit', { p_purchase_id: purchaseId }); },
    async consumeRewrite(resultId, limit) { return (await rpc('rmr_consume_rewrite', { p_result_id: resultId, p_limit: limit })) === true; },
    async refundRewrite(resultId) { await rpc('rmr_refund_rewrite', { p_result_id: resultId }); },
    async rateLimitHit(bucket, windowSeconds, limit) {
      const rows = await rpc('rmr_rate_limit_hit', { p_bucket: bucket, p_window_seconds: windowSeconds, p_limit: limit });
      const r = Array.isArray(rows) ? rows[0] : rows;
      return { allowed: !!r.allowed, hits: r.hits };
    },
    async insertAuthCode(c) { const rows = await req('POST', '/rmr_auth_codes', c, { Prefer: 'return=representation' }); return rows[0]; },
    async getLatestAuthCode(email) {
      const rows = await req('GET', `/rmr_auth_codes?email=eq.${enc(email)}&select=*&order=created_at.desc&limit=1`);
      return rows[0] || null;
    },
    async authAttempt(id) { const r = await rpc('rmr_auth_attempt', { p_id: id }); return Array.isArray(r) ? r[0] : r; },
    async useAuthCode(id) {
      const rows = await req('PATCH', `/rmr_auth_codes?id=eq.${enc(id)}&used_at=is.null`, { used_at: now().toISOString() }, { Prefer: 'return=representation' });
      return rows.length > 0;
    },
    async getEnvironmentLabel() {
      const rows = await req('GET', '/rmr_environment?select=name&limit=1');
      return rows[0]?.name || null;
    },
    async schemaCheck() {
      // Cheap probes that fail if the 2026-12-19 migration hasn't run.
      await req('GET', '/purchases?select=id&limit=1');
      await req('GET', '/analyses?select=status,access_expires_at,rewrites_used,marketing_consent,stripe_session_id,overall_score,ai_cost_micros,doc_simhash,resume_figures&limit=1');
      await req('GET', '/purchases?select=entitlement_version,generation_expires_at,plan_snapshot,suspended_at&limit=1');
      await req('GET', '/usage_flags?select=id&limit=1');
      return true;
    },
    // Retention
    async listResultsForRetention({ freeBefore, paidExpiredBefore }) {
      const free = await req('GET', `/analyses?is_paid=eq.false&results_data=not.is.null&date=lt.${enc(freeBefore)}&select=result_id&limit=1000`);
      const paid = await req('GET', `/analyses?is_paid=eq.true&results_data=not.is.null&access_expires_at=lt.${enc(paidExpiredBefore)}&select=result_id&limit=1000`);
      return { free: free.map(r => r.result_id), paid: paid.map(r => r.result_id) };
    },
    async clearResults(resultIds) {
      if (!resultIds.length) return 0;
      const rows = await req('PATCH', `/analyses?result_id=in.(${resultIds.map(enc).join(',')})`, RETENTION_CLEAR, { Prefer: 'return=representation' });
      return rows.length;
    },
    async cleanupRateLimits() { await rpc('rmr_cleanup_rate_limits', {}); },
    async deleteOldUnpaidRecords(beforeIso) { const rows = await req('DELETE', `/analyses?date=lt.${enc(beforeIso)}&or=(is_paid.is.null,is_paid.is.false)&purchase_id=is.null`, undefined, { Prefer: 'return=representation' }); return rows.length; },
    async deleteOldFlags(beforeIso) { const rows = await req('DELETE', `/usage_flags?created_at=lt.${enc(beforeIso)}`, undefined, { Prefer: 'return=representation' }); return rows.length; },
    // Legacy resume PDF storage (no longer written; existing files expire)
    async deleteExpiredResumes({ unpaidOnly = true } = {}) {
      const expired = await req('GET', `/analyses?resume_url=not.is.null&resume_expires_at=lte.${enc(now().toISOString())}${unpaidOnly ? '&is_paid=eq.false' : ''}&select=id,resume_url`);
      if (!expired.length) return 0;
      const paths = expired.map(r => r.resume_url.replace(/^resumes\//, ''));
      const del = await fetchImpl(`${SUPABASE_URL}/storage/v1/object/resumes`, {
        method: 'DELETE', headers: headers(), body: JSON.stringify({ prefixes: paths }),
      });
      if (!del.ok) throw new Error(`Storage delete failed: ${del.status} ${await del.text()}`);
      await req('PATCH', `/analyses?id=in.(${expired.map(r => r.id).join(',')})`, { resume_url: null, resume_expires_at: null });
      return expired.length;
    },
    async downloadResume(resumeUrl) {
      const p = resumeUrl.replace(/^resumes\//, '');
      const res = await fetchImpl(`${SUPABASE_URL}/storage/v1/object/resumes/${p}`, { headers: headers() });
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    },
    async signResumeUrl(resumeUrl) {
      const p = resumeUrl.replace(/^resumes\//, '');
      const res = await fetchImpl(`${SUPABASE_URL}/storage/v1/object/sign/resumes/${p}`, {
        method: 'POST', headers: headers(), body: JSON.stringify({ expiresIn: 3600 }),
      });
      if (!res.ok) return null;
      const { signedURL } = await res.json();
      return `${SUPABASE_URL}/storage/v1${signedURL}`;
    },
  };
}

// ── In-memory (tests / local dev) ───────────────────────────────────────────
export function createMemoryDb() {
  const analyses = [];
  const purchases = [];
  const flags = [];
  const buckets = new Map();
  let failNext = 0; // tests: simulate an outage for the next N calls
  const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const guard = () => { if (failNext > 0) { failNext--; throw new Error('memory db: simulated outage'); } };
  const match = (row, conds) => Object.entries(conds).every(([k, v]) => {
    if (v === null) return row[k] == null;
    if (v && typeof v === 'object' && v.op) return v.op === 'lt' ? row[k] < v.value : row[k] === v.value;
    return row[k] === v;
  });
  let seq = 1;

  return {
    kind: 'memory',
    _analyses: analyses,
    _purchases: purchases,
    _flags: flags,
    _failNext(n = 1) { failNext = n; },
    async insertAnalysis(row) {
      guard();
      const r = { id: seq++, status: 'complete', is_paid: false, rewrites_used: 0, results_data: null, ...clone(row) };
      analyses.push(r);
      return clone(r);
    },
    async updateAnalysis(resultId, patch, conds = {}) {
      guard();
      const hits = analyses.filter(a => a.result_id === resultId && match(a, conds));
      hits.forEach(a => Object.assign(a, clone(patch)));
      return clone(hits);
    },
    async getAnalysis(resultId) { guard(); return clone(analyses.find(a => a.result_id === resultId) || null); },
    async listAnalysesByEmail(email) {
      guard();
      return clone(analyses.filter(a => a.email === email).sort((a, b) => (a.date < b.date ? 1 : -1)));
    },
    async listAnalysesForAdmin() { guard(); return clone(analyses); },
    async listAnalysesByPurchase(id) { guard(); return clone(analyses.filter(a => a.purchase_id === id).sort((a, b) => (a.date < b.date ? 1 : -1))); },
    async listAnalysesForMetrics(since) { guard(); return clone(analyses.filter(a => a.date >= since).sort((a, b) => (a.date < b.date ? -1 : 1))); },
    async addCost(resultId, field, micros) { guard(); const a = analyses.find(x => x.result_id === resultId); if (a) a[field] = (a[field] || 0) + Math.round(micros); },
    async insertFlag(f) { guard(); const row = { id: `f_${seq++}`, created_at: now().toISOString(), reviewed_at: null, ...clone(f) }; flags.push(row); return clone(row); },
    async listFlags({ openOnly = true } = {}) { guard(); return clone(flags.filter(f => !openOnly || !f.reviewed_at)); },
    async hasRecentFlag(pid, kind, since) { guard(); return flags.some(f => (f.purchase_id || null) === (pid || null) && f.kind === kind && f.created_at >= since); },
    async updateFlag(id, patch) { guard(); const f = flags.find(x => x.id === id); if (f) Object.assign(f, clone(patch)); return f ? [clone(f)] : []; },
    async insertPurchase(p) {
      guard();
      const existing = purchases.find(x => x.stripe_session_id === p.stripe_session_id);
      if (existing) return { inserted: false, row: clone(existing) };
      const row = { id: `p_${seq++}`, analyses_used: 0, created_at: now().toISOString(), ...clone(p) };
      purchases.push(row);
      return { inserted: true, row: clone(row) };
    },
    async getPurchaseBySession(sid) { guard(); return clone(purchases.find(p => p.stripe_session_id === sid) || null); },
    async getPurchase(id) { guard(); return clone(purchases.find(p => p.id === id) || null); },
    async listPurchasesByEmail(email) { guard(); return clone(purchases.filter(p => p.email === email)); },
    async listPurchasesForAdmin() { guard(); return clone(purchases); },
    async updatePurchase(id, patch, conds = {}) {
      guard();
      const hits = purchases.filter(p => p.id === id && match(p, conds));
      hits.forEach(p => Object.assign(p, clone(patch)));
      return clone(hits);
    },
    async consumeCredit(id) {
      guard();
      const p = purchases.find(x => x.id === id);
      if (!p || p.suspended_at || new Date(p.generation_expires_at) <= now()) return false;
      if (p.analyses_allowed !== null && p.analyses_allowed !== undefined && p.analyses_used >= p.analyses_allowed) return false;
      p.analyses_used++;
      return true;
    },
    async refundCredit(id) { guard(); const p = purchases.find(x => x.id === id); if (p && p.analyses_used > 0) p.analyses_used--; },
    async consumeRewrite(resultId, limit) {
      guard();
      const a = analyses.find(x => x.result_id === resultId);
      if (!a || (a.rewrites_used || 0) >= limit) return false;
      a.rewrites_used = (a.rewrites_used || 0) + 1;
      return true;
    },
    async refundRewrite(resultId) { guard(); const a = analyses.find(x => x.result_id === resultId); if (a && a.rewrites_used > 0) a.rewrites_used--; },
    async rateLimitHit(bucket, windowSeconds, limit) {
      guard();
      const w = Math.floor(Date.now() / 1000 / windowSeconds);
      const key = `${bucket}|${windowSeconds}|${w}`;
      const hits = (buckets.get(key) || 0) + 1;
      buckets.set(key, hits);
      return { allowed: hits <= limit, hits };
    },
    _authCodes: [],
    async insertAuthCode(c) { guard(); const row = { id: `ac_${seq++}`, created_at: now().toISOString(), attempts: 0, used_at: null, ...c }; this._authCodes.push(row); return clone(row); },
    async getLatestAuthCode(email) { guard(); const r = this._authCodes.filter(c => c.email === email).at(-1); return clone(r || null); },
    async authAttempt(id) { guard(); const c = this._authCodes.find(x => x.id === id); c.attempts++; return c.attempts; },
    async useAuthCode(id) { guard(); const c = this._authCodes.find(x => x.id === id); if (!c || c.used_at) return false; c.used_at = now().toISOString(); return true; },
    _envLabel: 'staging',
    async getEnvironmentLabel() { guard(); return this._envLabel; },
    async schemaCheck() { guard(); return true; },
    async listResultsForRetention({ freeBefore, paidExpiredBefore }) {
      guard();
      return {
        free: analyses.filter(a => !a.is_paid && a.results_data && a.date < freeBefore).map(a => a.result_id),
        paid: analyses.filter(a => a.is_paid && a.results_data && a.access_expires_at && a.access_expires_at < paidExpiredBefore).map(a => a.result_id),
      };
    },
    async clearResults(ids) { guard(); let n = 0; analyses.forEach(a => { if (ids.includes(a.result_id)) { Object.assign(a, RETENTION_CLEAR); n++; } }); return n; },
    async deleteOldUnpaidRecords(before) { guard(); const n = analyses.length; for (let i = analyses.length - 1; i >= 0; i--) { const a = analyses[i]; if (a.date < before && !a.is_paid && !a.purchase_id) analyses.splice(i, 1); } return n - analyses.length; },
    async deleteOldFlags(before) { guard(); const n = flags.length; for (let i = flags.length - 1; i >= 0; i--) if (flags[i].created_at < before) flags.splice(i, 1); return n - flags.length; },
    async cleanupRateLimits() { buckets.clear(); },
    async deleteExpiredResumes() { return 0; },
    async downloadResume() { return null; },
    async signResumeUrl() { return null; },
  };
}
