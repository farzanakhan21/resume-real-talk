export const ROLE_CATEGORIES = [
  { id: 'consulting', label: 'Consulting / Advisory' },
  { id: 'data', label: 'Data & Analytics Lead' },
  { id: 'engineering', label: 'Engineering Lead / CTO' },
  { id: 'ea-cos', label: 'Executive Assistant / Chief of Staff' },
  { id: 'finance', label: 'Finance / Strategy' },
  { id: 'general-manager', label: 'General Manager / Site Lead' },
  { id: 'talent-head', label: 'Head of Talent / Recruitment Lead' },
  { id: 'people-hr', label: 'HR Director / Chief People Officer' },
  { id: 'ld-od', label: 'L&D / Organisational Development Lead' },
  { id: 'marketing', label: 'Marketing Lead / CMO' },
  { id: 'operations', label: 'Operations Manager / COO' },
  { id: 'people-culture', label: 'People & Culture Lead / HR Business Partner' },
  { id: 'product', label: 'Product Manager / CPO' },
  { id: 'sales', label: 'Sales / Business Development' },
  { id: 'founder', label: 'Startup Founder / CEO' },
  { id: 'talent', label: 'Talent Acquisition Lead' },
  { id: 'custom', label: 'Other: I\'ll describe my role below' },
];

export const scoreColor = (score) => {
  if (score >= 80) return '#6B4A7A';
  if (score >= 65) return '#9B7AAA';
  if (score >= 50) return '#D4A84B';
  return '#B33A2A';
};

export const scoreLabel = (score) => {
  if (score >= 85) return 'Exceptional';
  if (score >= 70) return 'Strong';
  if (score >= 55) return 'Developing';
  if (score >= 40) return 'Needs Work';
  return 'Critical';
};

export const riskColor = (level) => {
  const map = { Low: '#6B4A7A', Medium: '#D4A84B', High: '#B33A2A', Critical: '#B33A2A' };
  return map[level] || 'var(--text-tertiary)';
};

export const copyToClipboard = async (text, onSuccess) => {
  try {
    await navigator.clipboard.writeText(text);
    onSuccess?.();
  } catch {
    const el = document.createElement('textarea');
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    onSuccess?.();
  }
};

// fetch + JSON that never throws on non-JSON responses (e.g. Vercel's plain-text
// 413 "Request Entity Too Large", or an HTML 502 page).
export async function apiJson(url, options) {
  let res
  try {
    res = await fetch(url, options)
  } catch {
    return { ok: false, status: 0, json: { error: "Couldn't reach the server. Check your connection and try again." } }
  }
  let json
  try {
    json = await res.json()
  } catch {
    const msg = res.status === 413
      ? 'That PDF is too big to upload. Export it again with smaller images (under 4MB) and try again.'
      : res.status === 504
        ? 'That took too long on our side. This did not use up your roast - please try again.'
        : 'Something went wrong on our side. Please try again.'
    json = { error: msg }
  }
  return { ok: res.ok, status: res.status, json }
}
