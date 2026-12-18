import { motion } from 'framer-motion'
import LandingNav from './landing/LandingNav'
import LandingFooter from './landing/LandingFooter'

export default function TermsPage({ onNavigate }) {
  return (
    <motion.div
      key="terms"
      className="lp-faq-page"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      <LandingNav onNavigate={onNavigate} />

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
              <li>Free reports are stored for 90 days. Paid reports are stored for 90 days from when they are generated</li>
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
              <li>To keep the service fast and fair, roasts run one at a time and at a steady pace (currently up to 5 per hour and 20 per day). Rewrite studio allows 15 rewrites per report. We may pause access while we look into clearly unusual activity, and will contact you if we do</li>
              <li>On a new device we may email you a 6-digit code to confirm it is you before running a paid roast</li>
              <li>If an analysis fails to generate, it does not count</li>
              <li>The beta offer and pricing may change for future purchases. Changes never reduce what you have already bought</li>
              <li>If your report does not arrive, is missing sections, or is not as described, contact <a href="mailto:farzana@noturregularhr.com">farzana@noturregularhr.com</a> and we will fix it, re-run it or refund you</li>
              <li>Nothing in these terms excludes, restricts or modifies any right or remedy you have under the Australian Consumer Law</li>
            </ul>
          </div>
          <div className="lp-terms__section">
            <h2>6. Intellectual Property</h2>
            <p>All content, copy, methodology, brand assets, and software including Roast My Resume and NURHR are owned by NURHR and protected under applicable copyright law. &copy; 2026 NURHR. You may not reproduce, redistribute, or repurpose any content without written permission.</p>
          </div>

          <div className="lp-terms__section">
            <h2>7. Disclaimer</h2>
            <p>Roast My Resume is provided as is. While we take care to deliver accurate and useful analysis, NURHR makes no guarantee that implementing feedback will result in employment, interviews, or any specific career outcome. Results are perception-based and generated by AI informed by HR expertise.</p>
          </div>

          <div className="lp-terms__section">
            <h2>8. Limitation of Liability</h2>
            <p>To the fullest extent permitted by law, NURHR is not liable for any direct, indirect, or consequential loss arising from use of this service, reliance on results, or any employment or career decisions made based on the analysis provided.</p>
          </div>

          <div className="lp-terms__section">
            <h2>9. Changes to These Terms</h2>
            <p>We may update these terms at any time. The date at the top of this page reflects the most recent update. Continued use of the service following any changes constitutes acceptance of the updated terms.</p>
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

      <LandingFooter onNavigate={onNavigate} />
    </motion.div>
  )
}
