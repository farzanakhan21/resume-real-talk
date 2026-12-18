// Small security helpers: admin session cookies, constant-time compares,
// client IP, rate limiting.
import { createHmac, timingSafeEqual, createHash, randomInt } from 'crypto';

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

// ── Customer email verification ──────────────────────────────────────────────
// Paid generation requires proof the person controls the purchase email:
// a one-time code (server.js: random, hashed, single use, expiring) or a
// checkout on an email with no other history. Both set a signed, HttpOnly
// cookie "rmr_auth" (email + expiry).
const keyFor = (purpose, secret) => createHash('sha256').update(`rmr-${purpose}:${secret}`).digest();

export function signCustomerSession(email, secret, ttlMs, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ e: email, x: now + ttlMs })).toString('base64url');
  const sig = createHmac('sha256', keyFor('session', secret)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyCustomerSession(token, secret, now = Date.now()) {
  if (!token || !secret) return null;
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return null;
  const expected = createHmac('sha256', keyFor('session', secret)).update(payload).digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return x > now ? e : null;
  } catch { return null; }
}

// One-way keyed hashes for abuse detection (not reversible without the secret)
export function keyedHash(value, secret, purpose = 'hash') {
  return createHmac('sha256', keyFor(purpose, secret)).update(String(value || '')).digest('hex').slice(0, 24);
}

// Coarse network id: IPv4 /24 or IPv6 /48, so one household/office counts once
export function ipPrefix(ip) {
  const s = String(ip || '').replace(/^::ffff:/, '');
  if (s.includes('.')) return s.split('.').slice(0, 3).join('.');
  return s.split(':').slice(0, 3).join(':');
}

// Fingerprint of WHO a resume belongs to: the first few lines (normally name
// and contact details), letters only. Used to spot one purchase being used
// for many different people's resumes. Only a keyed hash is stored.
export function resumeOwnerFingerprint(text, secret) {
  const head = String(text || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 2).join(' ')
    .toLowerCase().replace(/[^a-z]/g, '').slice(0, 40);
  return head.length >= 4 ? keyedHash(head, secret, 'resume-owner') : null;
}

// Random one-time code + keyed hash for storage (codes are never stored in plain text)
export function newOneTimeCode() { return String(randomInt(0, 1000000)).padStart(6, '0'); }
export function hashOneTimeCode(email, code, secret) { return keyedHash(`${email}|${code}`, secret, 'otp'); }
