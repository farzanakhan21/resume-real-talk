import { motion } from 'framer-motion'
import LandingNav from './landing/LandingNav'
import LandingFooter from './landing/LandingFooter'

// Plain-English privacy policy. Keep this in step with what the code does:
// server.js (/api/analyze, retention cron), lib/emails.js, index.html (GA).
export default function PrivacyPage({ onNavigate }) {
  return (
    <motion.div
      key="privacy"
      className="lp-faq-page"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      <LandingNav onNavigate={onNavigate} />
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
              <li><strong>Usage data</strong> - Google Analytics records how the site is used (pages viewed, device, approximate location). We never send your resume, report, scores or target role to Google Analytics</li>
              <li><strong>Usage records</strong> - for each roast: the date, target role, score, AI processing cost, a scrambled code of your network address, a scrambled code made from the top of your resume (normally your name), and a scrambled similarity code of the resume text. The codes can't be turned back into your address or name. We use them to spot shared accounts and bulk use, to show score changes only between versions of the same resume, and to understand how people use the beta</li>
            </ul>
          </div>

          <div className="lp-terms__section">
            <h2>2. How we use it</h2>
            <ul>
              <li>To write and deliver your report, and to let you open it again from your unique link</li>
              <li>To enforce one free roast per email address and to give paying customers what they bought</li>
              <li>To prevent abuse and keep the beta fair (rate limits by IP address, and the usage records above). Unusual patterns are reviewed by a person, never decided automatically</li>
              <li>To confirm it's you before a paid roast on a new device (we email a one-time code, which we store only in scrambled form and which expires after 10 minutes)</li>
              <li>To send marketing emails, <strong>only if you tick the opt-in box</strong>. You can unsubscribe from any marketing email</li>
            </ul>
            <p>We never sell your data, and we don't use it for advertising.</p>
          </div>

          <div className="lp-terms__section">
            <h2>3. Who processes it for us</h2>
            <p>We use these service providers to run Roast My Resume. Some are based overseas (mainly the United States), so your information may be stored or processed outside Australia.</p>
            <ul>
              <li><strong>Anthropic</strong> - AI that writes your report from your resume text</li>
              <li><strong>Supabase</strong> - database where your report and account details are stored</li>
              <li><strong>Vercel</strong> - website and server hosting</li>
              <li><strong>Stripe</strong> - payment processing</li>
              <li><strong>Resend</strong> - sending emails (and our marketing list, if you opt in)</li>
              <li><strong>Google Analytics</strong> - website usage statistics</li>
            </ul>
          </div>

          <div className="lp-terms__section">
            <h2>4. How long we keep it</h2>
            <ul>
              <li><strong>Resume file</strong> - not kept. Resume files uploaded before our December 2026 update are kept only while we check that every past customer received their full report, then deleted - by 31 March 2027 at the latest</li>
              <li><strong>Free reports</strong> - available for 30 days after your roast, then deleted</li>
              <li><strong>Paid reports</strong> - online for 90 days from when each one is generated, then deleted. Your PDF copy is yours to keep</li>
              <li><strong>Our December 2026 changeover</strong> - before automatic deletion starts, we're checking that every past customer received their full report. Deletion of older reports and files starts once that check is done, by 31 March 2027 at the latest. Until then, expired reports can't be opened</li>
              <li><strong>Usage records and purchase details</strong> - kept for as long as needed to run and account for the service, then deleted or anonymised. You can ask us to delete them sooner unless the law requires us to keep payment records</li>
              <li><strong>Email address and basic record</strong> (date, target role, industry, whether you paid) - kept so the free roast can't be reused and so we have a record of purchases, until you ask us to delete it. We may need to keep payment records for longer where the law requires it</li>
            </ul>
          </div>

          <div className="lp-terms__section">
            <h2>5. Your rights</h2>
            <p>You can ask to access, correct or delete your personal information, or withdraw marketing consent, at any time. Email <a href="mailto:farzana@noturregularhr.com">farzana@noturregularhr.com</a> and we'll respond within 30 days. If you're not happy with how we handle your request, you can contact the Office of the Australian Information Commissioner (oaic.gov.au).</p>
          </div>

          <div className="lp-terms__section">
            <h2>6. Security</h2>
            <p>Data is encrypted in transit, our database is not publicly accessible, and report links are long random codes that can't be guessed. Anyone you share your report link with can open it, so treat it like a password.</p>
          </div>

          <div className="lp-terms__section">
            <h2>7. Contact</h2>
            <p>Farzana Khan, NURHR - <a href="mailto:farzana@noturregularhr.com">farzana@noturregularhr.com</a></p>
          </div>
        </div>
      </div>
      <LandingFooter onNavigate={onNavigate} />
    </motion.div>
  )
}
