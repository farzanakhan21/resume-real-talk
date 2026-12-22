// Paid report PDF (pdfkit), Roast My Resume by nurhr design system:
// Newsreader for headings and quotes, DM Sans for body (both SIL OFL, in lib/fonts).
// Content and the 13 sections are unchanged; only layout and typography differ.
import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'node:url';

// Static paths so Vercel's file tracing bundles the fonts with the function
const FONTS = {
  serif: fileURLToPath(new URL('./fonts/newsreader-latin-500-normal.woff', import.meta.url)),
  serifReg: fileURLToPath(new URL('./fonts/newsreader-latin-400-normal.woff', import.meta.url)),
  serifItalic: fileURLToPath(new URL('./fonts/newsreader-latin-400-italic.woff', import.meta.url)),
  sans: fileURLToPath(new URL('./fonts/dm-sans-latin-400-normal.woff', import.meta.url)),
  sansMed: fileURLToPath(new URL('./fonts/dm-sans-latin-500-normal.woff', import.meta.url)),
  sansBold: fileURLToPath(new URL('./fonts/dm-sans-latin-600-normal.woff', import.meta.url)),
};

const REPLACEMENTS = [
  [/[\u2018\u2019\u201A\u2032]/g, "'"], [/[\u201C\u201D\u201E\u2033]/g, '"'],
  [/[\u2013\u2014\u2212]/g, '-'], [/[\u2192\u27F6\u279C\u2794]/g, '->'], [/\u2190/g, '<-'],
  [/\u2026/g, '...'], [/[\u2022\u25CF\u25AA]/g, '-'], [/\u00A0/g, ' '], [/[\u2713\u2714]/g, 'v'],
];
// Characters pdfkit's standard fonts can encode (Latin-1 plus the WinAnsi extras)
const WINANSI_EXTRA = new Set('\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178');

export function toWinAnsi(value) {
  let s = String(value ?? '');
  for (const [re, rep] of REPLACEMENTS) s = s.replace(re, rep);
  s = s.normalize('NFC');
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if ((c >= 0x20 && c <= 0x7E) || c === 0x0A || (c >= 0xA0 && c <= 0xFF) || WINANSI_EXTRA.has(ch)) out += ch;
    else if (c === 0x09) out += ' ';
    else {
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      out += /^[\x20-\x7E]+$/.test(base) ? base : '';
    }
  }
  return out;
}

function sanitizeDeep(v) {
  if (typeof v === 'string') return toWinAnsi(v);
  if (Array.isArray(v)) return v.map(sanitizeDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sanitizeDeep(x)]));
  return v;
}

// The embedded fonts cover Latin plus common punctuation. Map the rest so
// nothing prints as a missing-glyph box. Dashes become hyphens (house style).
function clean(value) {
  let s = String(value ?? '')
    .replace(/[\u2013\u2014\u2212]/g, '-').replace(/[\u2192\u27F6\u279C\u2794]/g, '->').replace(/\u2190/g, '<-')
    .replace(/[\u25CF\u25AA]/g, '-').replace(/\u00A0/g, ' ').replace(/[\u2713\u2714]/g, '').normalize('NFC');
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if ((c >= 0x20 && c <= 0x7E) || c === 0x0A || (c >= 0xA0 && c <= 0x17F) || (c >= 0x2010 && c <= 0x2027) || (c >= 0x2030 && c <= 0x203A) || c === 0x20AC) out += ch;
    else if (c === 0x09) out += ' ';
    else { const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); out += /^[\x20-\x7E]+$/.test(base) ? base : ''; }
  }
  return out;
}
function cleanDeep(v) {
  if (typeof v === 'string') return clean(v);
  if (Array.isArray(v)) return v.map(cleanDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cleanDeep(x)]));
  return v;
}

const C = { cream: '#F7F3EB', paper: '#FFFDF8', cream2: '#EFE8DA', plum: '#421D35', plumWash: '#EFE6EA', gold: '#B69A60', goldInk: '#765D2A', ink: '#282326', ink2: '#5E5559', ink3: '#6E656A', roast: '#BD3F35', roastWash: '#F6E4E0', line: '#E2DCD2' };
const scoreColour = (n) => (n >= 70 ? C.plum : n >= 50 ? C.goldInk : C.roast);

export function generateReportPDF(rawData, jobTitle) {
  const data = cleanDeep(rawData || {});
  jobTitle = clean(jobTitle);
  return new Promise((resolve, reject) => {
    const M = 56, PW = 595.28, PH = 841.89, W = PW - M * 2, TOP = 48, BOTTOM = PH - 52;
    const doc = new PDFDocument({
      size: 'A4', margins: { top: TOP, bottom: 40, left: M, right: M }, bufferPages: true,
      info: { Title: 'Roast My Resume report' + (jobTitle ? ' - ' + jobTitle : ''), Author: 'not ur regular hr' },
    });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    for (const [k, f] of Object.entries(FONTS)) doc.registerFont(k, f);

    const ensure = (h) => { if (doc.y + h > BOTTOM) doc.addPage(); };
    const gap = (n) => { doc.y += n; };
    const text = (t, font, size, color, opts = {}) => doc.font(font).fontSize(size).fillColor(color).text(t, opts.x ?? M, opts.y ?? doc.y, { width: opts.width ?? W, lineGap: opts.lineGap ?? 2.5, ...opts.o });

    // Section heading: gold number, serif title, hairline. Never left alone at a page foot.
    let secNo = 0;
    const section = (title, sub) => {
      secNo += 1;
      ensure(100);
      if (doc.y > TOP + 10) gap(8);
      doc.moveTo(M, doc.y).lineTo(M + W, doc.y).lineWidth(0.6).strokeColor(C.line).stroke();
      gap(9);
      const y = doc.y;
      text(String(secNo).padStart(2, '0'), 'serifReg', 11, C.goldInk, { width: 28, y: y + 5 });
      text(title, 'serif', 20, C.ink, { x: M + 30, y, width: W - 30, lineGap: 0 });
      if (sub) text(sub, 'sans', 9, C.ink3, { x: M + 30, width: W - 30 });
      gap(7);
    };
    // Height to reserve so a short block is never split (long ones may flow over)
    const keepH = (t, font, size, width) => { const h = doc.font(font).fontSize(size).heightOfString(t, { width, lineGap: 3 }); return h <= 110 ? h : 48; };
    const label = (t, next = 40) => { ensure(next); text(t.toUpperCase(), 'sansBold', 7.5, C.ink3, { o: { characterSpacing: 0.8 } }); gap(2); };
    const para = (t, size = 9.8) => { if (!t) return; ensure(keepH(t, 'sans', size, W)); text(t, 'sans', size, C.ink, { lineGap: 2.5 }); gap(5); };
    const quote = (t, size = 11.5) => {
      if (!t) return;
      const h = doc.font('serifItalic').fontSize(size).heightOfString(t, { width: W - 16, lineGap: 3 });
      ensure(h + 10);
      const y = doc.y;
      doc.rect(M, y + 2, 1.6, h - 2).fill(C.gold);
      text(t, 'serifItalic', size, C.ink, { x: M + 14, y, width: W - 16, lineGap: 3 });
      gap(6);
    };
    const bullets = (items, color = C.gold) => {
      (items || []).forEach((t) => {
        const h = doc.font('sans').fontSize(9.5).heightOfString(t, { width: W - 16, lineGap: 2.5 });
        ensure(h + 6);
        const y = doc.y;
        doc.circle(M + 3, y + 5.5, 1.8).fill(color);
        text(t, 'sans', 9.5, C.ink, { x: M + 14, y, width: W - 16 });
        gap(2.5);
      });
      gap(4);
    };
    const tags = (items) => { if (items?.length) { para(items.join('   ·   '), 9.5); } };

    // ── Cover band ──
    doc.rect(0, 0, PW, 158).fill(C.plum);
    doc.font('sansBold').fontSize(15).fillColor(C.cream).text('n', M, 34, { continued: true }).fillColor(C.gold).text('urhr');
    doc.font('serifReg').fontSize(11).fillColor(C.cream).text('Roast My Resume', M + 54, 37);
    doc.font('sans').fontSize(9).fillColor(C.gold).text('Full report', M, 66);
    doc.font('serif').fontSize(28).fillColor(C.cream).text(jobTitle ? 'Your roast for ' + jobTitle : 'Your roast', M, 85, { width: W, lineGap: 0 });
    doc.font('sans').fontSize(9).fillColor('#D9CFD5').text(new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) + '   ·   Generated by AI, informed by Farzana Khan\u2019s HR expertise', M, 129, { width: W });
    doc.y = 180;

    // ── Score ──
    const sc = data.scores || {};
    if (sc.overall != null) {
      const y = doc.y;
      text('OVERALL SCORE', 'sansBold', 7.5, C.ink3, { o: { characterSpacing: 0.8 } });
      doc.font('serif').fontSize(68).fillColor(scoreColour(sc.overall)).text(String(sc.overall), M, y + 12, { lineGap: 0 });
      const numW = doc.font('serif').fontSize(68).widthOfString(String(sc.overall));
      doc.font('serifReg').fontSize(16).fillColor(C.ink3).text('/100', M + numW + 4, y + 54, { lineBreak: false });
      if (sc.brutalOneLiner) {
        const h = doc.font('serif').fontSize(15).heightOfString(sc.brutalOneLiner, { width: W - 190, lineGap: 2 });
        doc.rect(M + 180, y + 18, 1.6, h).fill(C.roast);
        text(sc.brutalOneLiner, 'serif', 15, C.plum, { x: M + 192, y: y + 16, width: W - 192, lineGap: 2 });
        doc.y = Math.max(doc.y, y + 88);
      }
      gap(4);
    }
    const dims = [
      ['ATS compatibility', sc.atsCompatibility], ['Executive presence', sc.executivePresence], ['Clarity', sc.clarity],
      ['Strategic positioning', sc.strategicPositioning], ['Credibility signals', sc.credibilitySignals],
      ['Impact evidence', sc.impactEvidence], ['Industry translation', sc.industryTranslation],
    ].filter(([, d]) => d && d.score != null);
    if (dims.length) {
      section('Your score', 'Seven signals a hiring manager reads, scored out of 100');
      dims.forEach(([l, d]) => {
        const ih = d.insight ? doc.font('sans').fontSize(8.6).heightOfString(d.insight, { width: W - 190, lineGap: 2 }) : 10;
        ensure(ih + 14);
        const y = doc.y;
        text(l, 'sansMed', 9.5, C.ink, { y, width: 150 });
        doc.roundedRect(M + 190, y + 4, W - 230, 4, 2).fill(C.cream2);
        doc.roundedRect(M + 190, y + 4, Math.max(4, (W - 230) * d.score / 100), 4, 2).fill(scoreColour(d.score));
        text(String(d.score), 'sansBold', 9.5, scoreColour(d.score), { x: M + W - 30, y, width: 30, o: { align: 'right' } });
        if (d.insight) text(d.insight, 'sans', 8.6, C.ink2, { x: M + 190, y: y + 13, width: W - 190, lineGap: 2 });
        doc.y = Math.max(doc.y, y + 16) + 5;
      });
    }

    if (data.topIssues?.length) {
      section('Top three issues', 'What\'s working against you, in priority order');
      data.topIssues.slice(0, 3).forEach((t, i) => {
        const h = doc.font('serifReg').fontSize(13).heightOfString(t, { width: W - 30, lineGap: 2 });
        ensure(h + 14);
        const y = doc.y;
        text(String(i + 1), 'serif', 16, C.roast, { y: y - 2, width: 24 });
        text(t, 'serifReg', 13, C.ink, { x: M + 30, y, width: W - 30, lineGap: 2 });
        gap(5);
        doc.moveTo(M, doc.y).lineTo(M + W, doc.y).lineWidth(0.5).strokeColor(C.line).stroke();
        gap(7);
      });
    }

    const fi = data.firstImpression;
    if (fi) {
      section('First impression', 'What happens in the first six seconds');
      if (fi.headline) { ensure(30); text(fi.headline, 'serif', 16, C.plum); gap(8); }
      quote(fi.sixSecondRead);
      if (fi.immediateSignals?.length) { label('What\'s landing'); bullets(fi.immediateSignals, C.plum); }
      if (fi.visualGaps?.length) { label('What\'s missing'); bullets(fi.visualGaps, C.roast); }
      if (fi.hirabilityVerdict) { label('Verdict', 20 + keepH(fi.hirabilityVerdict, 'sans', 9.8, W)); para(fi.hirabilityVerdict); }
    }

    const ats = data.atsRisk;
    if (ats) {
      section('ATS risk', 'Will automated systems filter you out before a human sees you?');
      if (ats.riskLevel) { ensure(24); text('Risk level: ' + ats.riskLevel, 'sansBold', 10.5, ats.riskLevel === 'Low' ? C.plum : ats.riskLevel === 'Medium' ? C.goldInk : C.roast); gap(8); }
      if (ats.keywordGaps?.length) { label('Keyword gaps'); tags(ats.keywordGaps); }
      if (ats.formattingIssues?.length) { label('Formatting issues'); bullets(ats.formattingIssues, C.roast); }
      if (ats.quickFixes?.length) { label('Quick fixes'); bullets(ats.quickFixes, C.plum); }
    }

    const ht = data.hardTruth;
    if (ht) {
      section('The hard truth', 'What\'s really going on beneath the score');
      if (ht.coreDisconnect) { label('The core disconnect', 20 + keepH(ht.coreDisconnect, 'sans', 10.5, W)); para(ht.coreDisconnect, 10.5); }
      if (ht.whatRecruitersActuallySee) { label('What recruiters actually see', 26 + keepH(ht.whatRecruitersActuallySee, 'serifItalic', 11.5, W - 16)); quote(ht.whatRecruitersActuallySee); }
      if (ht.unintentionalSignals?.length) { label('Unintentional signals'); bullets(ht.unintentionalSignals, C.roast); }
      if (ht.whereExperienceGetsLost) { label('Where your experience gets lost', 20 + keepH(ht.whereExperienceGetsLost, 'sans', 9.8, W)); para(ht.whereExperienceGetsLost); }
    }

    const ep = data.executivePresence;
    if (ep) {
      section('Executive presence', 'Whether you read at the level you\'re aiming for');
      if (ep.presenceRating) { ensure(24); text('Rating: ' + ep.presenceRating, 'sansBold', 10.5, C.plum); gap(8); }
      para(ep.languageAnalysis);
      if (ep.presenceSignals?.length) { label('What signals leadership'); bullets(ep.presenceSignals, C.plum); }
      if (ep.presenceGaps?.length) { label('What\'s undermining it'); bullets(ep.presenceGaps, C.roast); }
      if (ep.repositioningAdvice) { label('How to position it better', 26 + keepH(ep.repositioningAdvice, 'serifItalic', 11, W - 16)); quote(ep.repositioningAdvice, 11); }
    }

    const ha = data.hiddenAdvantages;
    if (ha) {
      section('Hidden advantages', 'What makes you different that isn\'t coming through on paper');
      if (ha.overlookedStrengths?.length) { label('Overlooked strengths'); bullets(ha.overlookedStrengths); }
      if (ha.uniquePositioning) { label('Your unique positioning', 26 + keepH(ha.uniquePositioning, 'serifItalic', 11, W - 16)); quote(ha.uniquePositioning, 11); }
      if (ha.howToAmplify?.length) { label('How to amplify them'); bullets(ha.howToAmplify, C.plum); }
    }

    const it = data.industryTranslation;
    if (it) {
      section('Industry translation', 'Where your experience gets lost between industries');
      if (it.translationGaps?.length) { label('Where you lose the reader'); bullets(it.translationGaps, C.roast); }
      if (it.languageToAdopt?.length) { label('Language to adopt'); tags(it.languageToAdopt); }
      if (it.reframingSuggestions?.length) { label('How to reframe it'); bullets(it.reframingSuggestions, C.plum); }
    }

    if (data.rewriteSuggestions?.length) {
      const colW = (W - 12) / 2, pad = 10;
      const pairH = (rw) => Math.max(doc.font('sans').fontSize(9.2).heightOfString(rw.originalText || '', { width: colW - pad * 2, lineGap: 2.5 }), doc.font('sansMed').fontSize(9.2).heightOfString(rw.direction || '', { width: colW - pad * 2, lineGap: 2.5 })) + 92;
      ensure(pairH(data.rewriteSuggestions[0]) + 62);
      section('Rewrite suggestions', 'Your highest-impact lines, before and after');
      data.rewriteSuggestions.slice(0, 5).forEach((rw) => {
        const before = rw.originalText || '', after = rw.direction || '';
        const hb = doc.font('sans').fontSize(9.2).heightOfString(before, { width: colW - pad * 2, lineGap: 2.5 });
        const ha2 = doc.font('sansMed').fontSize(9.2).heightOfString(after, { width: colW - pad * 2, lineGap: 2.5 });
        const boxH = Math.max(hb, ha2) + 32;
        ensure(boxH + 60);
        text(rw.section || 'Suggestion', 'serif', 12.5, C.ink); gap(1);
        if (rw.issue) { text(rw.issue, 'sans', 8.8, C.ink3); }
        gap(6);
        const y = doc.y;
        doc.roundedRect(M, y, colW, boxH, 5).fill(C.cream);
        doc.roundedRect(M + colW + 12, y, colW, boxH, 5).lineWidth(0.8).fillAndStroke(C.paper, '#C9B8C2');
        text('BEFORE', 'sansBold', 7, C.roast, { x: M + pad, y: y + 10, width: colW - pad * 2, o: { characterSpacing: 0.8 } });
        text(before, 'sans', 9.2, C.ink2, { x: M + pad, y: y + 22, width: colW - pad * 2, o: { strike: false } });
        text('AFTER', 'sansBold', 7, C.plum, { x: M + colW + 12 + pad, y: y + 10, width: colW - pad * 2, o: { characterSpacing: 0.8 } });
        text(after, 'sansMed', 9.2, C.ink, { x: M + colW + 12 + pad, y: y + 22, width: colW - pad * 2 });
        doc.y = y + boxH + 8;
        if (rw.whyItHurts) {
          ensure(24);
          doc.font('sansBold').fontSize(8.8).fillColor(C.roast).text('Why it hurts: ', M, doc.y, { continued: true, width: W, lineGap: 2.5 })
             .font('sans').fillColor(C.ink2).text(rw.whyItHurts);
        }
        gap(10);
      });
    }

    const ns = data.networkingStrategy;
    if (ns) {
      section('Networking strategy', 'Who to contact, where to show up, what to say');
      if (ns.targetTitles?.length) { label('Who to connect with'); bullets(ns.targetTitles, C.plum); }
      para(ns.approachStrategy);
      if (ns.communities?.length) { label('Communities to join'); bullets(ns.communities); }
      if (ns.events?.length) { label('Events to attend'); bullets(ns.events); }
      if (ns.connectionTemplate) { label('Ready-to-send connection message', 26 + keepH(ns.connectionTemplate, 'serifItalic', 11, W - 16)); quote(ns.connectionTemplate, 11); }
    }

    const ps = data.positioningStrategy;
    if (ps) {
      section('Positioning strategy', 'Your narrative and the words to own');
      if (ps.narrativeAngle) { label('Your narrative', 20 + keepH(ps.narrativeAngle, 'sans', 10.5, W)); para(ps.narrativeAngle, 10.5); }
      if (ps.elevatorPitch) { label('Your elevator pitch', 26 + keepH(ps.elevatorPitch, 'serifItalic', 11.5, W - 16)); quote(ps.elevatorPitch, 11.5); }
      if (ps.linkedinHeadline) { label('LinkedIn headline'); ensure(24); text(ps.linkedinHeadline, 'sansBold', 10.5, C.plum); gap(8); }
      if (ps.keywordsToOwn?.length) { label('Keywords to own'); tags(ps.keywordsToOwn); }
    }

    const li = data.linkedInRewrite;
    if (li) {
      section('LinkedIn rewrite', 'Headline, about section and experience framing, ready to paste');
      if (li.headline) { label('Headline'); ensure(24); text(li.headline, 'sansBold', 10.5, C.plum); gap(8); }
      if (li.aboutSection) { label('About section', 20 + keepH(li.aboutSection, 'sans', 9.8, W)); para(li.aboutSection); }
      if (li.experienceFraming) { label('Experience framing', 20 + keepH(li.experienceFraming, 'sans', 9.8, W)); para(li.experienceFraming); }
      if (li.featuredSection) { label('Featured section', 20 + keepH(li.featuredSection, 'sans', 9.8, W)); para(li.featuredSection); }
    }

    const plan = data.thirtyDayPlan;
    if (plan) {
      // Keep the whole plan on one page whenever it fits on one
      const tasksHeight = (tasks) => (tasks || []).reduce((t, x) => t + doc.font('sans').fontSize(9.5).heightOfString(x, { width: W - 80, lineGap: 2.5 }) + 4, 0);
      const planH = 70 + ['week1', 'week2', 'week3', 'week4'].reduce((t, k) => t + (plan[k] ? tasksHeight(plan[k].tasks) + 30 : 0), 0);
      if (planH <= BOTTOM - TOP) ensure(planH);
      section('30-day plan', 'The moves, week by week');
      ['week1', 'week2', 'week3', 'week4'].forEach((wk, i) => {
        const week = plan[wk];
        if (!week) return;
        ensure(tasksHeight(week.tasks) + 34);
        const y = doc.y;
        text('Week ' + (i + 1), 'sansBold', 8, C.goldInk, { y: y + 3, width: 60 });
        text(week.title || '', 'serif', 13, C.ink, { x: M + 64, y, width: W - 64 });
        gap(4);
        (week.tasks || []).forEach((t) => {
          const h = doc.font('sans').fontSize(9.5).heightOfString(t, { width: W - 80, lineGap: 2.5 });
          ensure(h + 6);
          const ty = doc.y;
          doc.circle(M + 70, ty + 5.5, 1.8).fill(C.gold);
          text(t, 'sans', 9.5, C.ink, { x: M + 80, y: ty, width: W - 80 });
          gap(4);
        });
        gap(6);
      });
    }

    // Closing note
    ensure(76);
    gap(6);
    doc.moveTo(M, doc.y).lineTo(M + W, doc.y).lineWidth(0.6).strokeColor(C.line).stroke();
    gap(12);
    text('Roast the resume. Not the human.', 'serif', 12, C.plum); gap(4);
    text('An indicative assessment, generated by AI and informed by Farzana Khan\u2019s HR expertise. Check that any suggested wording accurately reflects your own experience, qualifications and achievements. Your score is a guide to improvement, not a measure of your professional worth, and does not guarantee hiring outcomes.', 'sans', 8.2, C.ink3, { lineGap: 2 });

    // Running footer on every page
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const y = PH - 34;
      doc.moveTo(M, y - 8).lineTo(M + W, y - 8).lineWidth(0.5).strokeColor(C.line).stroke();
      doc.font('sans').fontSize(7.5).fillColor(C.ink3)
         .text('Roast My Resume by nurhr' + (jobTitle ? '  ·  ' + jobTitle : ''), M, y, { width: W - 60, lineBreak: false, height: 10 });
      doc.text(String(i + 1) + ' / ' + range.count, M + W - 60, y, { width: 60, align: 'right', lineBreak: false, height: 10 });
    }
    doc.end();
  });
}
