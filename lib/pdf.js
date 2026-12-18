// Paid report PDF (pdfkit). Extracted verbatim from server.js; design unchanged.
// Added: text is mapped to the WinAnsi character set the built-in Helvetica
// font supports, so arrows, emoji and smart punctuation don't print as garbage.
import PDFDocument from 'pdfkit';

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

export function generateReportPDF(rawData, jobTitle) {
  const data = sanitizeDeep(rawData);
  jobTitle = toWinAnsi(jobTitle);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 50, size: 'A4',
      info: { Title: 'Resume Roast Report - not ur regular hr', Author: 'not ur regular hr' },
    });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const PURPLE = '#2D1B69';
    const BLACK = '#0A0A0A';
    const GREY = '#666666';
    const W = 495;

    const hdr = (title, color) => {
      color = color || PURPLE;
      if (doc.y > 700) doc.addPage();
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(color).text(title, { characterSpacing: 0.8 });
      doc.moveDown(0.15);
      doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor(color).lineWidth(1.5).stroke();
      doc.lineWidth(1);
      doc.moveDown(0.75);
    };
    const lbl = (text) => {
      doc.font('Helvetica-Bold').fontSize(8).fillColor(GREY).text(text.toUpperCase(), { characterSpacing: 0.5 });
      doc.moveDown(0.15);
    };
    const bod = (text, size) => {
      size = size || 10;
      doc.font('Helvetica').fontSize(size).fillColor(BLACK).text(text, { width: W, lineGap: 2 });
      doc.moveDown(0.55);
    };
    const bul = (text) => {
      doc.font('Helvetica').fontSize(9.5).fillColor(BLACK)
         .text('•  ' + text, { width: W - 10, indent: 10, lineGap: 1 });
      doc.moveDown(0.2);
    };
    const pg = () => { if (doc.y > 700) doc.addPage(); };

    // Cover header
    doc.rect(0, 0, 595, 75).fill(PURPLE);
    doc.fillColor('#FFFFFF').font('Helvetica').fontSize(9).text('not ur regular hr', 50, 22, { width: W });
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(20).text('roast my resume', 50, 38, { width: W });
    doc.y = 95;

    doc.font('Helvetica').fontSize(9).fillColor(GREY)
       .text('TARGET ROLE: ' + (jobTitle || 'Not specified'), { characterSpacing: 0.8 });
    doc.moveDown(0.5);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#E5E5E5').stroke();
    doc.moveDown(1);

    // Overall score
    const score = data.scores && data.scores.overall != null ? data.scores.overall : null;
    if (score != null) {
      doc.font('Helvetica-Bold').fontSize(64).fillColor(PURPLE).text(String(score), { align: 'center' });
      doc.font('Helvetica').fontSize(13).fillColor(GREY).text('out of 100', { align: 'center' });
      doc.moveDown(0.4);
    }
    if (data.scores && data.scores.brutalOneLiner) {
      doc.font('Helvetica-Oblique').fontSize(11.5).fillColor(BLACK)
         .text('"' + data.scores.brutalOneLiner + '"', { align: 'center', width: W });
    }
    doc.moveDown(1.5);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#E5E5E5').stroke();
    doc.moveDown(1);

    // Score breakdown
    var cats = [
      ['ATS Compatibility', data.scores && data.scores.atsCompatibility && data.scores.atsCompatibility.score, data.scores && data.scores.atsCompatibility && data.scores.atsCompatibility.insight],
      ['Executive Presence', data.scores && data.scores.executivePresence && data.scores.executivePresence.score, data.scores && data.scores.executivePresence && data.scores.executivePresence.insight],
      ['Clarity', data.scores && data.scores.clarity && data.scores.clarity.score, data.scores && data.scores.clarity && data.scores.clarity.insight],
      ['Strategic Positioning', data.scores && data.scores.strategicPositioning && data.scores.strategicPositioning.score, data.scores && data.scores.strategicPositioning && data.scores.strategicPositioning.insight],
      ['Credibility Signals', data.scores && data.scores.credibilitySignals && data.scores.credibilitySignals.score, data.scores && data.scores.credibilitySignals && data.scores.credibilitySignals.insight],
      ['Impact Evidence', data.scores && data.scores.impactEvidence && data.scores.impactEvidence.score, data.scores && data.scores.impactEvidence && data.scores.impactEvidence.insight],
      ['Industry Translation', data.scores && data.scores.industryTranslation && data.scores.industryTranslation.score, data.scores && data.scores.industryTranslation && data.scores.industryTranslation.insight],
    ].filter(function(c) { return c[1] != null; });

    if (cats.length) {
      hdr('01  SCORE BREAKDOWN');
      cats.forEach(function(c) {
        var label = c[0], val = c[1];
        var y = doc.y;
        doc.font('Helvetica').fontSize(10).fillColor(BLACK).text(label, 50, y, { width: 240 });
        doc.font('Helvetica-Bold').fontSize(10).fillColor(PURPLE).text(val + '/100', 380, y, { width: 80, align: 'right' });
        var barY = y + 15;
        doc.rect(50, barY, W, 4).fillColor('#F0EDE8').fill();
        doc.rect(50, barY, Math.round((val / 100) * W), 4).fillColor(PURPLE).fill();
        doc.y = barY + 14;
        if (c[2]) { doc.font('Helvetica').fontSize(8.5).fillColor(GREY).text(c[2], 50, doc.y, { width: W, lineGap: 1 }); }
        doc.moveDown(0.3);
      });
      doc.moveDown(0.5);
    }

    if (data.topIssues && data.topIssues.length) {
      hdr('02  TOP ISSUES', '#DC2626');
      data.topIssues.slice(0, 3).forEach(function(issue, i) {
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#DC2626').text((i + 1) + '.  ', { continued: true });
        doc.font('Helvetica').fontSize(9.5).fillColor(BLACK).text(issue, { lineGap: 1 });
        doc.moveDown(0.4);
      });
      doc.moveDown(0.4);
    }

    if (data.firstImpression) {
      pg(); hdr('03  FIRST IMPRESSION');
      var fi = data.firstImpression;
      if (fi.headline) { doc.font('Helvetica-Bold').fontSize(13).fillColor(PURPLE).text('"' + fi.headline + '"'); doc.moveDown(0.5); }
      if (fi.sixSecondRead) { lbl('What your recruiter actually thinks:'); bod(fi.sixSecondRead); }
      if (fi.immediateSignals && fi.immediateSignals.length) { lbl("What's landing:"); fi.immediateSignals.forEach(bul); doc.moveDown(0.3); }
      if (fi.visualGaps && fi.visualGaps.length) { lbl("What's missing:"); fi.visualGaps.forEach(bul); doc.moveDown(0.3); }
      if (fi.hirabilityVerdict) { lbl('Hireability verdict:'); bod(fi.hirabilityVerdict); }
    }

    if (data.atsRisk) {
      pg(); hdr('04  ATS RISK');
      var ats = data.atsRisk;
      if (ats.riskLevel) {
        var rc = ats.riskLevel === 'Low' ? '#16A34A' : ats.riskLevel === 'Medium' ? '#D97706' : '#DC2626';
        doc.font('Helvetica-Bold').fontSize(12).fillColor(rc).text('Risk Level: ' + ats.riskLevel); doc.moveDown(0.5);
      }
      if (ats.keywordGaps && ats.keywordGaps.length) { lbl('Keyword gaps:'); ats.keywordGaps.forEach(bul); doc.moveDown(0.2); }
      if (ats.formattingIssues && ats.formattingIssues.length) { lbl('Formatting issues:'); ats.formattingIssues.forEach(bul); doc.moveDown(0.2); }
      if (ats.quickFixes && ats.quickFixes.length) { lbl('Quick fixes:'); ats.quickFixes.forEach(bul); }
      doc.moveDown(0.5);
    }

    if (data.hardTruth) {
      pg(); hdr('05  HARD TRUTH');
      var ht = data.hardTruth;
      if (ht.coreDisconnect) { lbl('Core disconnect:'); bod(ht.coreDisconnect); }
      if (ht.whatRecruitersActuallySee) { lbl('What recruiters actually see:'); bod(ht.whatRecruitersActuallySee); }
      if (ht.whereExperienceGetsLost) { lbl('Where your experience gets lost:'); bod(ht.whereExperienceGetsLost); }
      if (ht.unintentionalSignals && ht.unintentionalSignals.length) { lbl('Unintentional signals:'); ht.unintentionalSignals.forEach(bul); }
      doc.moveDown(0.5);
    }

    if (data.executivePresence) {
      pg(); hdr('06  EXECUTIVE PRESENCE');
      var ep = data.executivePresence;
      if (ep.presenceRating) { doc.font('Helvetica-Bold').fontSize(12).fillColor(PURPLE).text('Rating: ' + ep.presenceRating); doc.moveDown(0.5); }
      if (ep.languageAnalysis) { lbl('Language analysis:'); bod(ep.languageAnalysis); }
      if (ep.presenceSignals && ep.presenceSignals.length) { lbl('Signals working for you:'); ep.presenceSignals.forEach(bul); doc.moveDown(0.3); }
      if (ep.presenceGaps && ep.presenceGaps.length) { lbl('Gaps to address:'); ep.presenceGaps.forEach(bul); doc.moveDown(0.3); }
      if (ep.repositioningAdvice) { lbl('How to fix it:'); bod(ep.repositioningAdvice); }
      doc.moveDown(0.5);
    }

    if (data.hiddenAdvantages) {
      pg(); hdr('07  HIDDEN ADVANTAGES');
      var ha = data.hiddenAdvantages;
      if (ha.uniquePositioning) { lbl('Your unique positioning:'); bod(ha.uniquePositioning); }
      if (ha.overlookedStrengths && ha.overlookedStrengths.length) { lbl('Overlooked strengths:'); ha.overlookedStrengths.forEach(bul); doc.moveDown(0.3); }
      if (ha.howToAmplify && ha.howToAmplify.length) { lbl('How to amplify them:'); ha.howToAmplify.forEach(bul); }
      doc.moveDown(0.5);
    }

    if (data.industryTranslation) {
      pg(); hdr('08  INDUSTRY TRANSLATION GAPS');
      var it = data.industryTranslation;
      if (it.translationGaps && it.translationGaps.length) { lbl('Where you lose the reader:'); it.translationGaps.forEach(bul); doc.moveDown(0.3); }
      if (it.languageToAdopt && it.languageToAdopt.length) { lbl('Language to adopt:'); it.languageToAdopt.forEach(bul); doc.moveDown(0.3); }
      if (it.reframingSuggestions && it.reframingSuggestions.length) { lbl('How to reframe:'); it.reframingSuggestions.forEach(bul); }
      doc.moveDown(0.5);
    }

    if (data.rewriteSuggestions && data.rewriteSuggestions.length) {
      pg(); hdr('09  REWRITE SUGGESTIONS');
      data.rewriteSuggestions.slice(0, 5).forEach(function(rw, i) {
        pg();
        doc.font('Helvetica-Bold').fontSize(10).fillColor(PURPLE).text(rw.section || ('Suggestion ' + (i + 1)));
        doc.moveDown(0.3);
        if (rw.originalText) {
          lbl('Original:');
          doc.font('Helvetica-Oblique').fontSize(9).fillColor('#555555').text('"' + rw.originalText + '"', { width: W });
          doc.moveDown(0.3);
        }
        if (rw.issue) { lbl('Issue:'); bod(rw.issue, 9.5); }
        if (rw.whyItHurts) { lbl('Why it hurts:'); bod(rw.whyItHurts, 9.5); }
        if (rw.direction) { lbl('Direction:'); bod(rw.direction, 9.5); }
        if (i < data.rewriteSuggestions.length - 1) {
          doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#F0EDE8').stroke();
          doc.moveDown(0.6);
        }
      });
      doc.moveDown(0.5);
    }

    if (data.networkingStrategy) {
      pg(); hdr('10  NETWORKING STRATEGY');
      var ns = data.networkingStrategy;
      if (ns.approachStrategy) { lbl('Your approach:'); bod(ns.approachStrategy); }
      if (ns.targetTitles && ns.targetTitles.length) { lbl('Who to target:'); ns.targetTitles.forEach(bul); doc.moveDown(0.3); }
      if (ns.connectionTemplate) {
        lbl('Connection message template:');
        doc.font('Helvetica-Oblique').fontSize(9.5).fillColor('#555555').text('"' + ns.connectionTemplate + '"', { width: W });
        doc.moveDown(0.3);
      }
      if (ns.communities && ns.communities.length) { lbl('Communities to join:'); ns.communities.forEach(bul); doc.moveDown(0.3); }
      if (ns.events && ns.events.length) { lbl('Events to attend:'); ns.events.forEach(bul); }
      doc.moveDown(0.5);
    }

    if (data.positioningStrategy) {
      pg(); hdr('11  POSITIONING STRATEGY');
      var ps = data.positioningStrategy;
      if (ps.narrativeAngle) { lbl('Your narrative angle:'); bod(ps.narrativeAngle); }
      if (ps.elevatorPitch) {
        lbl('Your elevator pitch:');
        doc.font('Helvetica-Oblique').fontSize(10.5).fillColor(BLACK).text('"' + ps.elevatorPitch + '"', { width: W });
        doc.moveDown(0.5);
      }
      if (ps.linkedinHeadline) {
        lbl('LinkedIn headline:');
        doc.font('Helvetica-Bold').fontSize(10.5).fillColor(PURPLE).text(ps.linkedinHeadline, { width: W });
        doc.moveDown(0.4);
      }
      if (ps.keywordsToOwn && ps.keywordsToOwn.length) {
        lbl('Keywords to own:');
        doc.font('Helvetica').fontSize(10).fillColor(BLACK).text(ps.keywordsToOwn.join('  ·  '), { width: W });
        doc.moveDown(0.4);
      }
      doc.moveDown(0.3);
    }

    if (data.linkedInRewrite) {
      pg(); hdr('12  LINKEDIN PROFILE REWRITE');
      var li = data.linkedInRewrite;
      if (li.headline) { lbl('Headline:'); doc.font('Helvetica-Bold').fontSize(11).fillColor(PURPLE).text(li.headline, { width: W }); doc.moveDown(0.4); }
      if (li.aboutSection) { lbl('About section:'); bod(li.aboutSection); }
      if (li.experienceFraming) { lbl('Experience framing:'); bod(li.experienceFraming); }
      if (li.featuredSection) { lbl('Featured section:'); bod(li.featuredSection); }
      doc.moveDown(0.3);
    }

    if (data.thirtyDayPlan) {
      pg(); hdr('13  30-DAY VISIBILITY SPRINT');
      var plan = data.thirtyDayPlan;
      ['week1','week2','week3','week4'].forEach(function(wk) {
        var week = plan[wk];
        if (!week) return;
        doc.font('Helvetica-Bold').fontSize(10).fillColor(PURPLE)
           .text(wk.replace('week', 'Week ') + (week.title ? '  -  ' + week.title : ''));
        doc.moveDown(0.2);
        (week.tasks || []).forEach(bul);
        doc.moveDown(0.5);
      });
    }

    // Footer
    doc.moveDown(1.5);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#E5E5E5').stroke();
    doc.moveDown(0.5);
    doc.font('Helvetica').fontSize(8).fillColor('#AAAAAA')
       .text('not ur regular hr - est. 2016 · built different. because you deserve better than a template.', { align: 'center', width: W });
    doc.moveDown(0.4);
    doc.font('Helvetica').fontSize(7.5).fillColor('#AAAAAA')
       .text('Roast the resume. Not the human. An indicative assessment, generated by AI and informed by HR expertise. Check that any suggested wording accurately reflects your own experience, qualifications and achievements. Your score is a guide to improvement, not a measure of your professional worth, and does not guarantee hiring outcomes.', { align: 'center', width: W });

    doc.end();
  });
}
