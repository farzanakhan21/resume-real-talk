import { motion } from 'framer-motion'
import LandingNav from './landing/LandingNav'
import LandingFooter from './landing/LandingFooter'

export default function TermsPage({ onNavigate, onFindReports }) {
  return (
    <motion.div
      key="terms"
      className="lp-faq-page"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      <LandingNav onNavigate={onNavigate} onFindReports={onFindReports} />

      {/* Purple hero header */}
      <div className="lp-faq-hero">
        <span className="lp-section-tag lp-section-tag--gold">✦ legal</span>
        <h1 className="lp-faq-hero__title">Terms &amp; Conditions</h1>
      </div>

      {/* Cream body */}
      <div className="lp-faq-body">
        <div className="lp-faq-body__inner lp-terms">

          <p className="lp-terms__meta">Roast My Resume by NURHR - Last updated: December 2026</p>

          <div className="lp-terms__section">
            <h2>1. Acceptance of Terms</h2>
            <p>By accessing or using Roast My Resume you agree to be bound by these Terms and Conditions. If you do not agree, please do not use the service.</p>
          </div>

          <div className="lp-terms__section">
            <h2>2. About the Service</h2>
            <p>Roast My Resume provides AI-powered resume and LinkedIn profile analysis. Results represent perception-based feedback drawn from HR expertise and are not guaranteed hiring outcomes. This service is not a recruitment agency, career counselling service, or provider of professional legal or financial advice.</p>
          </div>

          <div className="lp-terms__section">
            <h2>3. Your Data</h2>
            <p>How we collect, use, store and delete your personal information is set out in our <a href="/privacy">Privacy Policy</a>. In short:</p>
            <ul>
              <li>Your resume text is used only to generate your analysis. We do not keep the resume file</li>
              <li>Free reports are available for 30 days. Paid reports are available for 90 days from when they are generated or unlocked</li>
              <li>Your email address is used to deliver your results and anything about your purchase. Marketing emails are only sent if you opt in</li>
              <li>We never sell your data</li>
            </ul>
          </div>
          <div className="lp-terms__section">
            <h2>4. Your Rights</h2>
            <p>You can ask to access, correct or delete your personal information at any time. Email <a href="mailto:farzana@noturregularhr.com">farzana@noturregularhr.com</a>.</p>
          </div>
          <div className="lp-terms__section">
            <h2>5. Payment, Access and Refunds</h2>
            <ul>
              <li>All payments are processed securely via Stripe. It is a one-time payment, not a subscription, and nothing renews</li>
              <li><strong>Beta offer:</strong> a purchase gives you unlimited full roasts for 30 days from the date of payment, for the email address used at checkout. Buying from a report also unlocks that report</li>
              <li>Each full report stays available online for 90 days from when it is generated (or unlocked). Downloaded PDFs are yours to keep</li>
              <li>Unlimited means no cap on the total number of roasts in your 30 days. It is for your own personal career development. Using it to analyse other people's resumes, sharing your access, or automated or bulk use is not permitted</li>
              <li>To keep the service fast and fair, roasts run one at a time and at a steady pace (up to 5 per hour and 10 per day). Rewrite studio allows 15 rewrites per report. We may pause access while we look into clearly unusual activity, and will contact you if we do</li>
              <li>On a new device we may email you a 6-digit code to confirm it is you before running a paid roast</li>
              <li>If an analysis fails to generate, it does not count</li>
              <li>The beta offer and pricing may change for future purchases. Changes never reduce what you have already bought</li>
              <li>If your report does not arrive, is missing sections, or is not as described, contact <a href="mailto:farzana@noturregularhr.com">farzana@noturregularhr.com</a> and we will put it right. Depending on the problem, that may be a fix, a fresh roast or a refund - and where the problem is major, you can choose a refund</li>
              <li>Nothing in these terms excludes, restricts or modifies any right or remedy you have under the Australian Consumer Law</li>
            </ul>
          </div>
          <div className="lp-terms__section">
            <h2>6. Ownership and Use of Your Report</h2>
            <ul>
              <li>You keep ownership of your resume and any other content you upload</li>
              <li>You may use, copy, adapt and include your personalised report, rewrite suggestions, LinkedIn recommendations and outreach messages in your own resume, profiles, applications and job search, in any way you like</li>
              <li>NURHR owns the Roast My Resume software, brand, methodology and assessment framework. &copy; 2026 NURHR</li>
              <li>You may not resell the service, offer it to others commercially, or copy or reproduce the software, methodology or framework without our written permission</li>
            </ul>
          </div>
          <div className="lp-terms__section">
            <h2>7. Disclaimer</h2>
            <p>Results are indicative assessments generated by AI and informed by HR expertise. They are a guide to improvement, not an objective measure of your professional worth, and we make no guarantee that using them will lead to interviews, employment or any other outcome. Check that any suggested wording accurately reflects your own experience, qualifications and achievements before you use it.</p>
          </div>

          <div className="lp-terms__section">
            <h2>8. Limitation of Liability</h2>
            <p>To the fullest extent permitted by law, NURHR is not liable for any direct, indirect, or consequential loss arising from use of this service, reliance on results, or any employment or career decisions made based on the analysis provided. Nothing in this clause limits any right or remedy you have under the Australian Consumer Law.</p>
          </div>

          <div className="lp-terms__section">
            <h2>9. Changes to These Terms</h2>
            <p>We may update these terms from time to time, and the date at the top of this page shows the latest version. Changes apply to purchases made after the update. They never reduce what you have already bought - each purchase keeps the access, roasts and report periods that applied when you paid.</p>
          </div>

          <div className="lp-terms__section">
            <h2>10. Governing Law</h2>
            <p>These terms are governed by the laws of New South Wales, Australia.</p>
          </div>

          <div className="lp-terms__section">
            <h2>11. Contact</h2>
            <p>For any questions regarding these terms email <a href="mailto:farzana@noturregularhr.com">farzana@noturregularhr.com</a></p>
          </div>

        </div>
      </div>

      <LandingFooter onNavigate={onNavigate} onFindReports={onFindReports} />
    </motion.div>
  )
}
