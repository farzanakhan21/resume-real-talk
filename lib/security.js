// Small security helpers: admin session cookies, constant-time compares,
// client IP, rate limiting.
import { createHmac, timingSafeEqual, createHash } from 'crypto';

export function safeEqual(a, b) {
  const ha = createHash('sha256').update(String(a ?? '')).digest();
  const hb = createHash('sha256').update(String(b ?? '')).digest();
  return timingSafeEqual(ha, hb) && String(a ?? '').length === String(b ?? '').length;
}

// Stateless admin session: "<expiresMs>.<hmac>". Key derives from the admin
// password, so changing ADMIN_PASSWORD logs every session out. Works across
// serverless instances (the old in-memory Map did not).
const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;
const adminKey = (password) => createHash('sha256').update('rmr-admin-session:' + password).digest();

export function signAdminSession(password, now = Date.now()) {
  const exp = String(now + ADMIN_SESSION_MS);
  const sig = createHmac('sha256', adminKey(password)).update(exp).digest('hex');
  return `${exp}.${sig}`;
}

export function verifyAdminSession(token, password, now = Date.now()) {
  if (!token || !password) return false;
  const [exp, sig] = String(token).split('.');
  if (!exp || !sig || Number(exp) < now) return false;
  const expected = createHmac('sha256', adminKey(password)).update(exp).digest('hex');
  return safeEqual(sig, expected);
}

export function parseCookies(req) {
  const cookies = {};
  const header = req.headers.cookie;
  if (!header) return cookies;
  header.split(';').forEach(part => {
    const [key, ...vals] = part.trim().split('=');
    try { cookies[key.trim()] = decodeURIComponent(vals.join('=')); } catch { /* ignore bad cookie */ }
  });
  return cookies;
}

export function clientIp(req) {
  const h = req.headers;
  const first = (v) => String(v || '').split(',')[0].trim();
  return first(h['x-vercel-forwarded-for']) || first(h['x-real-ip']) || first(h['x-forwarded-for']) || req.socket?.remoteAddress || 'unknown';
}

// rules: [{ bucket, windowSeconds, limit }]. Returns { ok, retryAfter }.
// Throws if the store is unavailable - callers fail closed on AI endpoints.
export async function checkRateLimits(db, rules) {
  for (const r of rules) {
    const { allowed } = await db.rateLimitHit(r.bucket, r.windowSeconds, r.limit);
    if (!allowed) return { ok: false, retryAfter: r.windowSeconds, bucket: r.bucket };
  }
  return { ok: true };
}
