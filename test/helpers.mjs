// Test doubles for Anthropic, Stripe and Resend + a running app.
import Stripe from 'stripe';
import PDFDocument from 'pdfkit';
import { createApp } from '../server.js';
import { createMemoryDb } from '../lib/db.js';
import { signCustomerSession } from '../lib/security.js';
export const SESSION_SECRET = 'test-session-secret';

export const WEBHOOK_SECRET = 'whsec_test_secret';
const realStripe = new Stripe('sk_test_dummy'); // only used for offline webhook signing

export function samplePdf(text = 'Jane Citizen. People & Culture Manager at Acme Hotels 2019-2025. Led HR for 300 staff, cut turnover 35% and saved $2M (A$). Built onboarding program, ran payroll, managed ER cases.') {
  return new Promise((resolve) => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.text(text);
    doc.end();
  });
}

const SECTION_FIXTURES = {
  scores: { overall: 52, brutalOneLiner: 'Duty list, zero numbers', atsCompatibility: { score: 60, insight: 'PAID-INSIGHT ats' }, executivePresence: { score: 40, insight: 'PAID-INSIGHT ep' }, clarity: { score: 55, insight: 'PAID-INSIGHT c' }, strategicPositioning: { score: 45, insight: 'x' }, credibilitySignals: { score: 50, insight: 'x' }, impactEvidence: { score: 48, insight: 'x' }, industryTranslation: { score: 58, insight: 'x' } },
  topIssues: ['Issue one', 'Issue two', 'Issue three'],
  firstImpression: { headline: 'Solid but invisible', sixSecondRead: 'I see an HR generalist.', immediateSignals: ['PAID-signal'], visualGaps: ['PAID-gap'], hirabilityVerdict: 'PAID-verdict' },
  executivePresence: { presenceRating: 'Developing', languageAnalysis: 'PAID-ep', presenceSignals: ['a'], presenceGaps: ['b'], repositioningAdvice: 'c' },
  atsRisk: { riskLevel: 'Medium', keywordGaps: ['PAID-kw'], formattingIssues: ['PAID-fmt'], quickFixes: ['PAID-fix'] },
  hardTruth: { coreDisconnect: 'FREE core disconnect', whatRecruitersActuallySee: 'PAID-SECRET recruiters see', unintentionalSignals: ['PAID-SECRET signal'], whereExperienceGetsLost: 'PAID-SECRET lost' },
  hiddenAdvantages: { overlookedStrengths: ['PAID-x'], uniquePositioning: 'PAID-x', howToAmplify: ['PAID-x'] },
  industryTranslation: { translationGaps: ['PAID-x'], languageToAdopt: ['PAID-x'], reframingSuggestions: ['PAID-x'] },
  rewriteSuggestions: [1, 2, 3, 4, 5].map(i => ({ section: `Section ${i}`, originalText: `orig ${i}`, issue: 'PAID-issue', whyItHurts: 'PAID-why', direction: 'PAID-dir' })),
  networkingStrategy: { targetTitles: ['PAID-x'], approachStrategy: 'PAID-x', communities: ['PAID-x'], events: ['PAID-x'], connectionTemplate: 'PAID-x' },
  positioningStrategy: { narrativeAngle: 'PAID-x', linkedinHeadline: 'PAID-LINKEDIN-HEADLINE', elevatorPitch: 'PAID-x', keywordsToOwn: ['PAID-x'] },
  linkedInRewrite: { headline: 'PAID-LI', aboutSection: 'PAID-LI', experienceFraming: 'PAID-LI', featuredSection: 'PAID-LI' },
  thirtyDayPlan: { week1: { title: 'PAID-W1', tasks: ['a'] }, week2: { title: 'W2', tasks: ['a'] }, week3: { title: 'W3', tasks: ['a'] }, week4: { title: 'W4', tasks: ['a'] } },
};

export function fakeAnthropic() {
  const calls = [];
  const state = { failAll: false, failTimes: 0, failMode: 'overloaded', truncateOnce: false, badJsonOnce: false };
  const api = {
    calls, state,
    messages: {
      async create(req) {
        calls.push(req);
        const content = req.messages[0].content;
        if (state.failAll) { const e = new Error('upstream exploded'); e.status = 500; throw e; }
        if (state.failTimes > 0) {
          state.failTimes--;
          const e = new Error(state.failMode === 'overloaded' ? 'Overloaded' : 'boom');
          e.status = state.failMode === 'overloaded' ? 529 : 500;
          throw e;
        }
        const usage = { input_tokens: Math.round(content.length / 4), output_tokens: 700 };
        if (/Rewrite the following resume section/.test(content)) {
          return { stop_reason: 'end_turn', usage, content: [{ text: JSON.stringify({ ats: 'A', executive: 'E', startup: 'S', concise: 'C' }) }] };
        }
        const m = content.match(/return ONLY the following section\(s\) of the full report: ([^.]+)\./);
        const keys = m[1].split(',').map(s => s.trim());
        if (state.truncateOnce && keys.includes('thirtyDayPlan')) { state.truncateOnce = false; return { stop_reason: 'max_tokens', usage, content: [{ text: '{"thirtyDayPlan": {' }] }; }
        if (state.badJsonOnce && keys.includes('scores')) { state.badJsonOnce = false; return { stop_reason: 'end_turn', usage, content: [{ text: 'sorry, here you go' }] }; }
        const out = Object.fromEntries(keys.map(k => [k, SECTION_FIXTURES[k]]));
        return { stop_reason: 'end_turn', usage, content: [{ text: JSON.stringify(out) }] };
      },
    },
  };
  return api;
}

export function fakeStripe() {
  const sessions = new Map();
  let n = 0;
  return {
    sessions,
    webhooks: realStripe.webhooks,
    prices: { async retrieve(id) { return { id, unit_amount: 2999, currency: 'aud' }; } },
    promotionCodes: {
      async list({ code }) { return { data: ['FREE100', 'CAREERBESTIE'].includes(code) ? [{ id: `promo_${code}`, code }] : [] }; },
      async retrieve(id) { return { id, code: String(id).replace(/^promo_/, '') }; },
    },
    checkout: {
      sessions: {
        async create(params) {
          const id = `cs_test_${++n}abc`;
          const s = { id, url: `https://checkout.stripe.test/${id}`, status: 'open', payment_status: 'unpaid', customer_email: params.customer_email, metadata: params.metadata || {}, amount_total: params.discounts ? 0 : 2999, currency: 'aud', created: Math.floor(Date.now() / 1000), discounts: params.discounts ? [{ promotion_code: { id: params.discounts[0].promotion_code, code: String(params.discounts[0].promotion_code).replace(/^promo_/, '') } }] : [], _params: params };
          sessions.set(id, s);
          return s;
        },
        async retrieve(id) {
          const s = sessions.get(id);
          if (!s) { const e = new Error('No such checkout.session'); e.status = 404; throw e; }
          return JSON.parse(JSON.stringify(s));
        },
      },
    },
    complete(id) {
      const s = sessions.get(id);
      s.status = 'complete';
      s.payment_status = s.amount_total === 0 ? 'no_payment_required' : 'paid';
      return s;
    },
    // Old-frontend style session (no kind/result_id metadata)
    addLegacySession(email, createdSecondsAgo = 60) {
      const id = `cs_test_${++n}legacy`;
      sessions.set(id, { id, status: 'complete', payment_status: 'paid', customer_email: email, metadata: { email }, amount_total: 2999, currency: 'aud', created: Math.floor(Date.now() / 1000) - createdSecondsAgo, discounts: [] });
      return id;
    },
  };
}

export function signedWebhook(payloadObj) {
  const payload = JSON.stringify(payloadObj);
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  return { payload, header };
}

export function fakeResend() {
  const sent = [];
  const audience = [];
  return {
    sent, audience,
    emails: { async send(msg) { sent.push(msg); return { data: { id: `em_${sent.length}` } }; } },
    contacts: { async create(c) { audience.push(c); return { data: { id: 'c' } }; } },
  };
}

const quietLog = { log() {}, warn() {}, error() {} };

export async function startApp(opts = {}) {
  const db = opts.db || createMemoryDb();
  const anthropic = opts.anthropic || fakeAnthropic();
  const stripe = opts.stripe || fakeStripe();
  const resend = opts.resend || fakeResend();
  const app = createApp({
    db, anthropic, stripe, resend, serveStatic: false, insecureCookies: true, log: opts.verbose ? console : quietLog,
    config: {
      IS_PRODUCTION: true, STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, STRIPE_PRICE_ID: 'price_test', APP_URL: 'https://roast.noturregularhr.com',
      ADMIN_PASSWORD: 'admin-pass', CRON_SECRET: 'cron-secret', RESEND_FROM: 'roast <hi@noturregularhr.com>', SESSION_SECRET,
      ...(opts.config || {}),
    },
  });
  const server = await new Promise(r => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  let ipCounter = 0;
  const call = async (method, path, { json, form, headers = {}, ip, cookie } = {}) => {
    const h = { 'x-forwarded-for': ip || `10.0.0.${(ipCounter++ % 200) + 1}`, ...headers };
    if (cookie) h.cookie = cookie;
    let body;
    if (json !== undefined) { body = JSON.stringify(json); h['Content-Type'] = 'application/json'; }
    if (form) body = form;
    const res = await fetch(base + path, { method, headers: h, body, redirect: 'manual' });
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : (type.includes('pdf') ? Buffer.from(await res.arrayBuffer()) : await res.text());
    const setCookie = (res.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).find(c => c.startsWith('rmr_auth=') && c.length > 10) || null;
    return { status: res.status, data, headers: res.headers, setCookie };
  };
  // Sign a customer in the way a real one would: request a code, read it from their inbox
  const lastCode = (email) => resend.sent.filter(m => m.to === email && /is your roast my resume code/.test(m.subject)).at(-1)?.subject.split(' ')[0];
  const signIn = async (email) => {
    await call('POST', '/api/auth/send-code', { json: { email } });
    const r = await call('POST', '/api/auth/verify', { json: { email, code: lastCode(email) } });
    if (r.status !== 200) throw new Error('signIn failed ' + JSON.stringify(r.data));
    return r.setCookie;
  };
  // A valid session for someone else (e.g. another real customer)
  const sessionFor = (email) => `rmr_auth=${signCustomerSession(email, SESSION_SECRET, 86400000)}`;
  const analyze = async (email, { pdf, ip, consent = false, fields = {}, cookie } = {}) => {
    const fd = new FormData();
    fd.append('resume', new Blob([pdf || await samplePdf(fields.resumeText)], { type: 'application/pdf' }), 'resume.pdf');
    delete fields.resumeText;
    const f = { jobTitle: 'HR Manager', industry: 'Hospitality', company: 'Accor', roleCategory: 'people-hr', careerSituation: 'Employed, exploring', timeframe: '3-6 months', email, marketingConsent: String(consent), ...fields };
    for (const [k, v] of Object.entries(f)) fd.append(k, v);
    return call('POST', '/api/analyze', { form: fd, ip, cookie });
  };
  const close = () => new Promise(r => server.close(r));
  return { app, db, anthropic, stripe, resend, base, call, analyze, signIn, sessionFor, lastCode, close };
}
