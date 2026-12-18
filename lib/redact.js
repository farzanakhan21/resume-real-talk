// What an unpaid viewer is allowed to receive. This is the ONLY place that
// decides it - every response that carries report data for a non-entitled
// viewer must pass through redactForFree().
//
// The free UI shows: overall score + one-liner + dimension scores (no
// insights), top 3 issues, first impression headline + six-second read,
// ATS pass/at-risk, and the core disconnect. Three Hard Truth cards render
// blurred, so they get same-length filler text instead of the real content.

const FILLER = 'Unlock the full report to read this section. It is written specifically about your resume and the role you are targeting, with the exact language that is costing you and what to change.';

function filler(len) {
  const n = Math.max(60, Math.min(Number(len) || 0, 600));
  let s = '';
  while (s.length < n) s += (s ? ' ' : '') + FILLER;
  return s.slice(0, n);
}

const SCORE_KEYS = ['atsCompatibility', 'executivePresence', 'clarity', 'strategicPositioning', 'credibilitySignals', 'impactEvidence', 'industryTranslation'];

export function redactForFree(data) {
  if (!data || typeof data !== 'object') return data;
  const out = {};

  if (data.scores) {
    out.scores = { overall: data.scores.overall, brutalOneLiner: data.scores.brutalOneLiner };
    for (const k of SCORE_KEYS) {
      if (data.scores[k] && data.scores[k].score != null) out.scores[k] = { score: data.scores[k].score };
    }
  }
  if (Array.isArray(data.topIssues)) out.topIssues = data.topIssues.slice(0, 3);
  if (data.firstImpression) {
    out.firstImpression = { headline: data.firstImpression.headline, sixSecondRead: data.firstImpression.sixSecondRead };
  }
  if (data.atsRisk) out.atsRisk = { riskLevel: data.atsRisk.riskLevel };
  if (data.hardTruth) {
    const ht = data.hardTruth;
    out.hardTruth = {
      coreDisconnect: ht.coreDisconnect,
      whatRecruitersActuallySee: filler((ht.whatRecruitersActuallySee || '').length),
      unintentionalSignals: (ht.unintentionalSignals || []).map(s => filler(String(s).length)),
      whereExperienceGetsLost: filler((ht.whereExperienceGetsLost || '').length),
    };
  }
  return out;
}

// Paid-only top-level keys. Used by tests to prove nothing leaks.
export const PAID_ONLY_KEYS = [
  'executivePresence', 'hiddenAdvantages', 'industryTranslation', 'rewriteSuggestions',
  'networkingStrategy', 'positioningStrategy', 'linkedInRewrite', 'thirtyDayPlan',
];
