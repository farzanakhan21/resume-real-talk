import { motion } from 'framer-motion'
import LandingNav from './landing/LandingNav'
import LandingFooter from './landing/LandingFooter'

// Plain-English privacy policy. Keep this in step with what the code does:
// server.js (/api/analyze, retention cron), lib/emails.js, index.html (GA).
export default function PrivacyPage({ onNavigate, onFindReports }) {
  return (
    <motion.div
      key="privacy"
      className="lp-faq-page"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      <LandingNav onNavigate={onNavigate} onFindReports={onFindReports} />
      <div className="lp-faq-hero">
        <span className="lp-section-tag lp-section-tag--gold">✦ legal</span>
        <h1 className="lp-faq-hero__title">Privacy Policy</h1>
      </div>
      <div className="lp-faq-body">
        <div className="lp-faq-body__inner lp-terms">
          <p className="lp-terms__meta">Roast My Resume by NURHR - Last updated: December 2026</p>

          <div className="lp-terms__section">
            <h2>1. What we collect</h2>
            <ul>
              <li><strong>Your email address</strong> - to send your report and anything about your purchase</li>
              <li><strong>The role details you enter</strong> - target job title, company, industry, career situation and timeframe</li>
              <li><strong>Your resume</strong> - we read the text from your PDF to write your report. We do not keep the file</li>
              <li><strong>Your report</strong> - the analysis we generate, which can quote parts of your resume</li>
              <li><strong>Payment details</strong> - handled by Stripe. We see the amount, date and any promo code, never your card number</li>
              <li><strong>Usage records</strong> - for each roast: the date, target role, scores and AI processing cost, plus three things we use to keep the beta fair and accurate: a one-way scrambled code of your network address, a similarity code of your resume text (so we only compare scores between versions of the same resume, and can spot one paid account being used for many different people), and the numbers and figures that appear in your resume (so suggested wording only uses figures you gave us). Unusual patterns are reviewed by a person, never decided automatically</li>
              <li><strong>Website analytics</strong> - Google Analytics records how the site is used (pages viewed, device, approximate location). Report links, payment references, email addresses and query strings are removed before anything is sent, and we never send your resume, report, scores or target role</li>
            </ul>
          </div>

          <div className="lp-terms__section">
            <h2>2. How we use it</h2>
            <ul>
              <li>To write and deliver your report, and to let you open it again from your link</li>
              <li>To enforce one free roast per email address and to give paying customers what they bought</li>
              <li>To prevent abuse and keep the beta fair (rate limits and the usage records above)</li>
              <li>To confirm you own the email address before we switch on account features such as repeat roasts or report history. Paying alone doesn't do this - we email you a one-time code, stored only in scrambled form, which expires after 10 minutes</li>
              <li>To send marketing emails, <strong>only if you tick the opt-in box</strong>. It's optional, unticked by default, and not needed to use the service. You can unsubscribe from any marketing email</li>
            </ul>
            <p>We never sell your data, and we don't use it for advertising.</p>
          </div>

          <div className="lp-terms__section">
            <h2>3. Who processes it for us</h2>
            <p>We use these service providers to run Roast My Resume. Our database is hosted in Singapore, and most of our providers are based in the United States, so your information will be stored and processed outside Australia.</p>
            <ul>
              <li><strong>Anthropic</strong> - AI that writes your report from your resume text. Anthropic doesn't use it to train its models and, under its standard terms, deletes it within 30 days unless the law or a safety review requires otherwise</li>
              <li><strong>Supabase</strong> - database where your report and account details are stored, hosted in Singapore</li>
              <li><strong>Vercel</strong> - website and server hosting. Server logs are kept for a short period</li>
              <li><strong>Stripe</strong> - payment processing. Stripe keeps payment records as required by financial regulations</li>
              <li><strong>Resend</strong> - sending emails (and our marketing list, if you opt in). Copies of sent emails are kept for 30 days</li>
              <li><strong>Google Analytics</strong> - website usage statistics</li>
            </ul>
          </div>

          <div className="lp-terms__section">
            <h2>4. How long we keep it</h2>
            <ul>
              <li><strong>Resume file</strong> - not kept</li>
              <li><strong>Free reports</strong> - available for 30 days after your roast, then deleted</li>
              <li><strong>Paid reports</strong> - online for 90 days from when each one is generated or unlocked, then deleted. Your PDF copy is yours to keep</li>
              <li><strong>Career details and fairness codes</strong> - your target role, industry, situation, timeframe, network-address code, similarity code and resume figures are deleted together with the report they belong to</li>
              <li><strong>Records of unusual activity</strong> - deleted after 12 months</li>
              <li><strong>Sign-in codes and rate-limit counters</strong> - deleted within 1-2 days</li>
              <li><strong>Basic record of a free roast</strong> (email, date and scores, with no report or resume content) - kept so the free roast can't be reused, then deleted after 24 months</li>
              <li><strong>Purchase records</strong> (email, amount, date and what was bought) - kept for 5 years for tax and accounting purposes</li>
              <li><strong>Our December 2026 changeover</strong> - before our update, resume files were kept for 90 days. We're holding older files, reports and usage records only while we check that every past customer received their full report, then deleting them on the schedule above - by 31 March 2027 at the latest. Expired reports can't be opened in the meantime</li>
            </ul>
            <p>You can ask us to delete your information sooner, except where the law requires us to keep it.</p>
          </div>

          <div className="lp-terms__section">
            <h2>5. Your rights</h2>
            <p>You can ask to access, correct or delete your personal information, or withdraw marketing consent, at any time. Email <a href="mailto:farzana@noturregularhr.com">farzana@noturregularhr.com</a> and we'll respond within 30 days. If you're not happy with how we handle your request, you can contact the Office of the Australian Information Commissioner (oaic.gov.au).</p>
          </div>

          <div className="lp-terms__section">
            <h2>6. Security</h2>
            <p>We take reasonable steps to protect your information: data is encrypted in transit, our database is not publicly accessible, and report links are long random codes. No system is completely secure, though. Anyone who has your report link can open that report, so share it only with people you trust. Your other reports and account history need an emailed code.</p>
          </div>

          <div className="lp-terms__section">
            <h2>7. Contact</h2>
            <p>Farzana Khan, NURHR - <a href="mailto:farzana@noturregularhr.com">farzana@noturregularhr.com</a></p>
          </div>
        </div>
      </div>
      <LandingFooter onNavigate={onNavigate} onFindReports={onFindReports} />
    </motion.div>
  )
}
