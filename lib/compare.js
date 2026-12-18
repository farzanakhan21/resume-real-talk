// When is a score change between two roasts meaningful?
// Only when it's the same person, the same target role and a revised version
// of the same resume. We store:
//   role_key        - normalised target job title
//   doc_fingerprint - keyed hash of the resume header (who it belongs to)
//   doc_simhash     - 64-bit similarity hash of the resume text, built from
//                     keyed hashes of word triples (not reversible to text)
import { createHmac, createHash } from 'crypto';

export function roleKey(jobTitle) {
  return String(jobTitle || '').toLowerCase()
    .replace(/\bsr\.?\b/g, 'senior').replace(/\bjr\.?\b/g, 'junior').replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function simhash(text, secret) {
  const words = String(text || '').toLowerCase().replace(/[^a-z0-9$%]+/g, ' ').split(' ').filter(Boolean);
  if (words.length < 10) return null;
  const key = createHash('sha256').update('rmr-simhash:' + secret).digest();
  const v = new Array(64).fill(0);
  for (let i = 0; i + 2 < words.length; i++) {
    const h = createHmac('sha256', key).update(words[i] + ' ' + words[i + 1] + ' ' + words[i + 2]).digest();
    for (let b = 0; b < 64; b++) v[b] += (h[b >> 3] >> (b & 7)) & 1 ? 1 : -1;
  }
  let out = 0n;
  for (let b = 0; b < 64; b++) if (v[b] > 0) out |= 1n << BigInt(b);
  return out.toString(16).padStart(16, '0');
}

export function hamming(a, b) {
  if (!a || !b) return 64;
  let x = BigInt('0x' + a) ^ BigInt('0x' + b);
  let n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

// Edited versions of a resume typically land well under this; unrelated
// resumes sit around 32 (random). Tuned on test resumes - see test/compare.test.mjs.
export const SAME_RESUME_MAX_DISTANCE = 22;

// Why two roasts can or can't be compared
export function comparability(prev, cur) {
  if (!prev) return 'first';
  if ((prev.role_key || '') !== (cur.role_key || '')) return 'different_role';
  if (prev.doc_fingerprint && cur.doc_fingerprint && prev.doc_fingerprint !== cur.doc_fingerprint) return 'different_resume';
  if (hamming(prev.doc_simhash, cur.doc_simhash) > SAME_RESUME_MAX_DISTANCE) return 'different_resume';
  return 'comparable';
}

// rows oldest-first; each gets { comparison, delta, comparedTo } against the
// most recent earlier roast for the same role (or the previous roast).
export function annotateComparisons(rows) {
  const lastByRole = new Map();
  return rows.map((r, i) => {
    const prevSameRole = lastByRole.get(r.role_key || '') || null;
    const prev = prevSameRole || (i > 0 ? rows[i - 1] : null);
    const comparison = comparability(prev, r);
    const delta = comparison === 'comparable' && Number.isFinite(prev.overall_score) && Number.isFinite(r.overall_score)
      ? r.overall_score - prev.overall_score : null;
    lastByRole.set(r.role_key || '', r);
    return { ...r, comparison, delta, comparedTo: comparison === 'comparable' ? prev.result_id : null };
  });
}
