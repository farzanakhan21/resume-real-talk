// Transactional email builders. Each returns { subject, html, attachments? }.
// Sending happens in server.js. HTML extracted from server.js; design unchanged.
// These are TRANSACTIONAL only (results, receipts, access links) - marketing
// goes through the Resend audience, and only with explicit consent.
import { generateReportPDF } from './pdf.js';

export function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function extractFirstName(email) {
  const local = String(email || '').split('@')[0];
  const first = local.split(/[._\-+]/)[0];
  if (first && first.length >= 2 && /^[a-zA-Z]+$/.test(first)) {
    return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  }
  return null;
}

export function formatDate(d) {
  return new Date(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Sydney' });
}

const shell = (inner) => '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
  + '<body style="margin:0;padding:0;background:#F7F7F5;font-family:\'Helvetica Neue\',Helvetica,Arial,sans-serif;color:#0A0A0A;">'
  + '<table width="100%" cellpadding="0" cellspacing="0" style="background:#F7F7F5;padding:40px 20px;"><tr><td align="center">'
  + '<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">'
  + '<tr><td style="background:#0A0A0A;border-radius:12px 12px 0 0;padding:28px 36px;">'
  + '<p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#2D1B69;font-family:monospace;">not ur regular hr</p>'
  + '<p style="margin:6px 0 0;font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:-0.02em;">roast my resume</p>'
  + '</td></tr>'
  + '<tr><td style="background:#FFFFFF;padding:40px 36px 36px;border-left:1px solid #E8E8E4;border-right:1px solid #E8E8E4;border-bottom:1px solid #E8E8E4;border-radius:0 0 12px 12px;">'
  + inner
  + '<p style="margin:0 0 2px;font-size:15px;font-weight:700;color:#0A0A0A;">farzana</p>'
  + '<p style="margin:0 0 36px;font-size:10px;letter-spacing:0.13em;text-transform:uppercase;color:#2D1B69;font-family:monospace;">not ur regular hr</p>'
  + '<p style="margin:0;font-size:11px;color:#9CA3AF;border-top:1px solid #E5E7EB;padding-top:20px;">built different. because you deserve better than a template.</p>'
  + '</td></tr></table></td></tr></table></body></html>';

const P = (t) => '<p style="margin:0 0 22px;font-size:15px;color:#0A0A0A;line-height:1.75;">' + t + '</p>';

// "Find my reports" email. links = [{ url, jobTitle, date, isPaid, accessUntil }]
export function buildAccessLinksEmail({ to, links }) {
  const firstName = escHtml(extractFirstName(to) || 'there');
  const rows = links.map(l => '<tr><td style="padding:12px 0;border-bottom:1px solid #F0EDE8;">'
    + '<a href="' + escHtml(l.url) + '" style="color:#2D1B69;font-weight:700;font-size:14px;">' + escHtml(l.jobTitle || 'your report') + ' &rarr;</a>'
    + '<div style="font-size:12px;color:#888;margin-top:4px;">' + escHtml(formatDate(l.date)) + ' &middot; '
    + (l.isPaid ? 'full report' + (l.accessUntil ? ' &middot; online until ' + escHtml(formatDate(l.accessUntil)) : '') : 'free roast') + '</div>'
    + '</td></tr>').join('');
  const html = shell(P('hey ' + firstName + ',') + P('here are your roast my resume reports. each link opens your report on any device.')
    + '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">' + rows + '</table>'
    + '<p style="margin:0 0 28px;font-size:13px;color:#888;line-height:1.7;">didn\'t ask for this? you can ignore it - nobody can see your reports without these links.</p>');
  return { subject: 'your roast my resume reports', html };
}

export function buildFreeResultsEmail({ to, data, resultUrl, appUrl }) {
  const firstName = escHtml(extractFirstName(to) || 'there');
  const score = (data.scores && data.scores.overall != null) ? data.scores.overall : '-';
  // Escape all AI-generated fields before HTML interpolation
  const oneLiner = escHtml((data.scores && data.scores.brutalOneLiner) || '');
  const topIssues = (data.topIssues || []).map(escHtml);
  const sixSecondRead = escHtml((data.firstImpression && data.firstImpression.sixSecondRead) || '');
  const scoreColor = typeof score === 'number' ? (score >= 70 ? '#16A34A' : score >= 50 ? '#D97706' : '#DC2626') : '#2D1B69';

  const cats = [
    ['ATS Compatibility', data.scores && data.scores.atsCompatibility && data.scores.atsCompatibility.score],
    ['Executive Presence', data.scores && data.scores.executivePresence && data.scores.executivePresence.score],
    ['Clarity', data.scores && data.scores.clarity && data.scores.clarity.score],
    ['Strategic Positioning', data.scores && data.scores.strategicPositioning && data.scores.strategicPositioning.score],
    ['Credibility Signals', data.scores && data.scores.credibilitySignals && data.scores.credibilitySignals.score],
    ['Impact Evidence', data.scores && data.scores.impactEvidence && data.scores.impactEvidence.score],
    ['Industry Translation', data.scores && data.scores.industryTranslation && data.scores.industryTranslation.score],
  ].filter(function(c) { return c[1] != null; });

  const issueRows = topIssues.slice(0, 3).map(function(issue, i) {
    return '<tr><td style="padding:10px 14px;border-bottom:1px solid #F0EDE8;vertical-align:middle;">'
      + '<span style="font-family:monospace;font-size:11px;font-weight:700;color:#2D1B69;background:rgba(45,27,105,0.1);border:2px solid #2D1B69;border-radius:50%;width:20px;height:20px;display:inline-block;text-align:center;line-height:18px;margin-right:10px;vertical-align:middle;">' + (i+1) + '</span>'
      + '<span style="font-size:14px;font-weight:600;color:#0A0A0A;vertical-align:middle;">' + issue + '</span>'
      + '</td></tr>';
  }).join('');

  const catRows = cats.map(function(c) {
    return '<tr><td style="padding:7px 0;border-bottom:1px solid #F0EDE8;">'
      + '<table width="100%" cellpadding="0" cellspacing="0"><tr>'
      + '<td style="font-size:13px;color:#0A0A0A;">' + c[0] + '</td>'
      + '<td style="font-size:13px;font-weight:700;color:#2D1B69;text-align:right;width:55px;">' + c[1] + '/100</td>'
      + '</tr></table>'
      + '</td></tr>';
  }).join('');

  const teaserItems = [
    ['🔍', 'Hard Truth &amp; Core Disconnect'],
    ['🎾', 'Executive Presence Analysis'],
    ['✦', 'Hidden Competitive Advantages'],
    ['🌍', 'Industry Translation Gaps'],
    ['✏', 'Rewrite Suggestions (copy-paste examples)'],
    ['🤝', 'Tailored Networking Strategy'],
    ['🎯', 'Positioning Strategy &amp; Elevator Pitch'],
    ['💼', 'LinkedIn Profile Rewrite'],
    ['📈', '30-Day Visibility Sprint'],
  ].map(function(t) {
    return '<tr><td style="padding:9px 16px;border-bottom:1px solid rgba(45,27,105,0.08);font-size:13px;color:#2D1B69;font-weight:600;">'
      + t[0] + ' &nbsp;' + t[1] + '</td></tr>';
  }).join('');

  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
    + '<body style="margin:0;padding:0;background:#F7F7F5;font-family:\'Helvetica Neue\',Helvetica,Arial,sans-serif;color:#0A0A0A;">'
    + '<table width="100%" cellpadding="0" cellspacing="0" style="background:#F7F7F5;padding:40px 20px;"><tr><td align="center">'
    + '<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">'
    + '<tr><td style="background:#0A0A0A;border-radius:12px 12px 0 0;padding:28px 36px;">'
    + '<p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#2D1B69;font-family:monospace;">not ur regular hr</p>'
    + '<p style="margin:6px 0 0;font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:-0.02em;">roast my resume</p>'
    + '</td></tr>'
    + '<tr><td style="background:#FFFFFF;padding:40px 36px 36px;border-left:1px solid #E8E8E4;border-right:1px solid #E8E8E4;border-bottom:1px solid #E8E8E4;border-radius:0 0 12px 12px;">'
    + '<p style="margin:0 0 28px;font-size:15px;color:#0A0A0A;line-height:1.75;">hey ' + firstName + ',</p>'
    + '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">'
    + '<tr><td style="background:#F7F4FF;border:2px solid #2D1B69;border-radius:10px;padding:24px;text-align:center;">'
    + '<p style="margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#888;">your resume score</p>'
    + '<p style="margin:0;font-size:64px;font-weight:800;color:' + scoreColor + ';line-height:1;">' + score + '</p>'
    + '<p style="margin:4px 0 0;font-size:13px;color:#888;">out of 100</p>'
    + (oneLiner ? '<p style="margin:16px 0 0;font-size:13px;font-style:italic;color:#2D1B69;line-height:1.5;">&ldquo;' + oneLiner + '&rdquo;</p>' : '')
    + '</td></tr></table>'
    + (issueRows ? '<p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#888;">the top ' + Math.min(topIssues.length, 3) + ' issues working against you</p>'
      + '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">' + issueRows + '</table>' : '')
    + (sixSecondRead ? '<p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#888;">what your recruiter actually thinks</p>'
      + '<p style="margin:0 0 28px;font-size:14px;color:#0A0A0A;line-height:1.7;padding:14px 16px;background:#F7F7F5;border-left:3px solid #2D1B69;border-radius:0 6px 6px 0;">' + sixSecondRead + '</p>' : '')
    + (catRows ? '<p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#888;">your score breakdown</p>'
      + '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">' + catRows + '</table>' : '')
    + '<p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#888;">what the full report unlocks</p>'
    + '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;background:#F7F4FF;border:1px solid rgba(45,27,105,0.15);border-radius:8px;overflow:hidden;">'
    + teaserItems + '</table>'
    + '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;"><tr><td align="center">'
    + '<a href="' + (resultUrl || appUrl) + '" style="display:inline-block;background:#2D1B69;color:#FFFFFF;text-decoration:none;padding:16px 36px;border-radius:8px;font-size:15px;font-weight:700;letter-spacing:-0.01em;">Get your full report &rarr; $29.99 AUD</a>'
    + '</td></tr></table>'
    + '<p style="margin:32px 0 6px;font-size:14px;font-weight:700;color:#0A0A0A;line-height:1.7;">one quick favour - got 2 minutes?</p>'
    + '<p style="margin:0 0 14px;font-size:14px;color:#0A0A0A;line-height:1.7;">I\'m currently in beta and your feedback genuinely shapes what gets built next. I\'d love to know what landed, what didn\'t, and yes - you can roast me back.</p>'
    + '<p style="margin:0 0 20px;"><a href="https://tally.so/r/rjYkJv" style="color:#2D1B69;font-size:14px;font-weight:700;text-decoration:underline;">https://tally.so/r/rjYkJv</a></p>'
    + '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;"><tr><td>'
    + '<a href="https://tally.so/r/rjYkJv" style="display:inline-block;background:#F7F4FF;color:#2D1B69;text-decoration:none;padding:12px 28px;border-radius:8px;font-size:14px;font-weight:700;border:2px solid #2D1B69;letter-spacing:-0.01em;">roast me back &rarr;</a>'
    + '</td></tr></table>'
    + '<p style="margin:0 0 28px;font-size:14px;color:#0A0A0A;">- Farzana</p>'
    + '<p style="margin:0 0 2px;font-size:15px;font-weight:700;color:#0A0A0A;letter-spacing:-0.01em;">farzana</p>'
    + '<p style="margin:0 0 28px;font-size:10px;letter-spacing:0.13em;text-transform:uppercase;color:#2D1B69;font-family:monospace;">not ur regular hr</p>'
    + '<p style="margin:0;font-size:11px;color:#9CA3AF;letter-spacing:0.04em;border-top:1px solid #E5E7EB;padding-top:20px;">built different. because you deserve better than a template.</p>'
    + '</td></tr></table></td></tr></table></body></html>';

  return { subject: 'your resume score: ' + score + '/100 - here\'s what\'s holding you back', html };
}

export async function buildPaidResultsEmail({ to, jobTitle, data, resultUrl, accessUntil }) {
  const firstName = escHtml(extractFirstName(to) || 'there');
  const accessLine = accessUntil ? 'your report stays online until ' + escHtml(formatDate(accessUntil)) + '. the PDF is yours to keep forever.' : 'the PDF is yours to keep forever.';

  let pdfBuffer = null;
  try {
    pdfBuffer = await generateReportPDF(data, jobTitle);
    console.log('[Email] PDF generated, bytes:', pdfBuffer.length);
  } catch (err) {
    console.error('[Email] PDF generation failed:', err.message);
  }

  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
    + '<body style="margin:0;padding:0;background:#F7F7F5;font-family:\'Helvetica Neue\',Helvetica,Arial,sans-serif;color:#0A0A0A;">'
    + '<table width="100%" cellpadding="0" cellspacing="0" style="background:#F7F7F5;padding:40px 20px;"><tr><td align="center">'
    + '<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">'
    + '<tr><td style="background:#0A0A0A;border-radius:12px 12px 0 0;padding:28px 36px;">'
    + '<p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#2D1B69;font-family:monospace;">not ur regular hr</p>'
    + '<p style="margin:6px 0 0;font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:-0.02em;">roast my resume</p>'
    + '</td></tr>'
    + '<tr><td style="background:#FFFFFF;padding:40px 36px 36px;border-left:1px solid #E8E8E4;border-right:1px solid #E8E8E4;border-bottom:1px solid #E8E8E4;border-radius:0 0 12px 12px;">'
    + '<p style="margin:0 0 22px;font-size:15px;color:#0A0A0A;line-height:1.75;">hey ' + firstName + ',</p>'
    + '<p style="margin:0 0 22px;font-size:15px;color:#0A0A0A;line-height:1.75;">I built this tool because most career advice is generic. vague. written for everyone, which means it helps no one.</p>'
    + '<p style="margin:0 0 22px;font-size:15px;color:#0A0A0A;line-height:1.75;">this is the advice I\'d give you if you were my friend. your full report is attached to this email - everything we found, everything to fix, and a clear plan to do it.</p>'
    + '<p style="margin:0 0 22px;font-size:15px;color:#0A0A0A;line-height:1.75;">' + accessLine + '</p>'
    + (resultUrl ? '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;"><tr><td align="center"><a href="' + escHtml(resultUrl) + '" style="display:inline-block;background:#2D1B69;color:#FFFFFF;text-decoration:none;padding:14px 32px;border-radius:8px;font-size:14px;font-weight:700;">view your full report online &rarr;</a></td></tr></table>' : '')
    + '<p style="margin:0 0 22px;font-size:15px;color:#0A0A0A;line-height:1.75;">what did the feedback bring up for you? anything you\'re going to change?</p>'
    + '<p style="margin:0 0 36px;font-size:15px;color:#0A0A0A;line-height:1.75;">hit reply - I read and respond to every single one.</p>'
    + (!pdfBuffer ? '<p style="margin:0 0 22px;font-size:13px;color:#888;line-height:1.75;">the PDF didn\'t attach this time - download it from your report page using the button above.</p>' : '')
    + '<p style="margin:0 0 2px;font-size:15px;font-weight:700;color:#0A0A0A;letter-spacing:-0.01em;">farzana</p>'
    + '<p style="margin:0 0 36px;font-size:10px;letter-spacing:0.13em;text-transform:uppercase;color:#2D1B69;font-family:monospace;">not ur regular hr</p>'
    + '<p style="margin:0;font-size:11px;color:#9CA3AF;letter-spacing:0.04em;border-top:1px solid #E5E7EB;padding-top:24px;">built different. because you deserve better than a template.</p>'
    + '</td></tr></table></td></tr></table></body></html>';

  const out = { subject: 'your full resume roast report - save this', html };
  if (pdfBuffer) out.attachments = [{ filename: 'resume-roast-report.pdf', content: pdfBuffer }];
  return out;
}

export function buildCreditConfirmEmail({ to, appUrl, accessUntil, credits }) {
  const firstName = escHtml(extractFirstName(to) || 'there');
  const n = credits || 1;

  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
    + '<body style="margin:0;padding:0;background:#F7F7F5;font-family:\'Helvetica Neue\',Helvetica,Arial,sans-serif;color:#0A0A0A;">'
    + '<table width="100%" cellpadding="0" cellspacing="0" style="background:#F7F7F5;padding:40px 20px;"><tr><td align="center">'
    + '<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">'
    + '<tr><td style="background:#0A0A0A;border-radius:12px 12px 0 0;padding:28px 36px;">'
    + '<p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#2D1B69;font-family:monospace;">not ur regular hr</p>'
    + '<p style="margin:6px 0 0;font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:-0.02em;">roast my resume</p>'
    + '</td></tr>'
    + '<tr><td style="background:#FFFFFF;padding:40px 36px 36px;border-left:1px solid #E8E8E4;border-right:1px solid #E8E8E4;border-bottom:1px solid #E8E8E4;border-radius:0 0 12px 12px;">'
    + '<p style="margin:0 0 22px;font-size:15px;color:#0A0A0A;line-height:1.75;">hey ' + firstName + ',</p>'
    + '<p style="margin:0 0 22px;font-size:15px;color:#0A0A0A;line-height:1.75;">you\'re in. payment confirmed.</p>'
        + '<p style="margin:0 0 22px;font-size:15px;color:#0A0A0A;line-height:1.75;">upload your resume with this email address and you\'ll get the full report straight away' + (n > 1 ? ' (you have ' + n + ' full roasts to use)' : '') + ', any device, any browser. if a roast ever fails, it doesn\'t use up your purchase - just try again.' + (accessUntil ? ' your purchase is valid until ' + escHtml(formatDate(accessUntil)) + '.' : '') + '</p>'
    + '<p style="margin:0 0 12px;font-size:13px;color:#888;">your full report includes:</p>'
    + '<ul style="margin:0 0 28px;padding-left:20px;color:#0A0A0A;font-size:13px;line-height:2.1;">'
    + '<li>Hard Truth &amp; Core Disconnect</li>'
    + '<li>Executive Presence Analysis</li>'
    + '<li>Hidden Competitive Advantages</li>'
    + '<li>Industry Translation Gaps</li>'
    + '<li>Rewrite Suggestions with copy-paste examples</li>'
    + '<li>Networking Strategy</li>'
    + '<li>Positioning Strategy &amp; Elevator Pitch</li>'
    + '<li>LinkedIn Profile Rewrite</li>'
    + '<li>30-Day Visibility Sprint</li>'
    + '</ul>'
    + '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;"><tr><td align="center">'
    + '<a href="' + escHtml(appUrl) + '/#roast-form" style="display:inline-block;background:#2D1B69;color:#FFFFFF;text-decoration:none;padding:14px 32px;border-radius:8px;font-size:14px;font-weight:700;">upload your resume &rarr;</a>'
    + '</td></tr></table>'
    + '<p style="margin:0 0 2px;font-size:15px;font-weight:700;color:#0A0A0A;">farzana</p>'
    + '<p style="margin:0 0 36px;font-size:10px;letter-spacing:0.13em;text-transform:uppercase;color:#2D1B69;font-family:monospace;">not ur regular hr</p>'
    + '<p style="margin:0;font-size:11px;color:#9CA3AF;border-top:1px solid #E5E7EB;padding-top:20px;">built different. because you deserve better than a template.</p>'
    + '</td></tr></table></td></tr></table></body></html>';

  return { subject: 'you\'re in - upload your resume for your full report', html };
}
