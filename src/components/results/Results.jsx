import { useState } from 'react'
import { motion } from 'framer-motion'
import ScoreDashboard from './ScoreDashboard'
import FirstImpression from './FirstImpression'
import HardTruth from './HardTruth'
import ATSRisk from './ATSRisk'
import ExecutivePresence from './ExecutivePresence'
import HiddenAdvantages from './HiddenAdvantages'
import IndustryGaps from './IndustryGaps'
import RewriteSuggestions from './RewriteSuggestions'
import NetworkingStrategy from './NetworkingStrategy'
import PositioningStrategy from './PositioningStrategy'
import LinkedInRewrite from './LinkedInRewrite'
import ThirtyDayPlan from './ThirtyDayPlan'
import LeadCapture from './LeadCapture'
import Disclaimer from '../Disclaimer'
import YourRoasts from './YourRoasts'

function SectionHeader({ num, title, amberAccent }) {
  return (
    <motion.div
      className="section-gap"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <div className="section-eyebrow">
        <div className="section-num">0{num}</div>
        <div className="section-line" />
      </div>
      <h2 className={`section-title ${amberAccent ? 'amber' : ''}`}>
        {title.split('|').map((part, i) =>
          i % 2 === 1 ? <em key={i}>{part}</em> : part
        )}
      </h2>
    </motion.div>
  )
}

export default function Results({ data, isPaid, resultId, accessExpiresAt, accessExpired, rewritesLeft, owner, onRoastAgain, onOpenReport, userEmail, onRewrite, onReset, onUpgrade, onFindReports }) {
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const accessUntil = accessExpiresAt
    ? new Date(accessExpiresAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })
    : null

  return (
    <motion.div
      key="results"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      {/* Print-only cover page */}
      <div className="print-cover">
        <div className="print-cover__brand">not ur regular hr</div>
        <div className="print-cover__title">Roast My Resume</div>
        <div className="print-cover__subtitle">Full Analysis Report</div>
        {userEmail && <div className="print-cover__email">{userEmail}</div>}
        <div className="print-cover__date">{new Date().toLocaleDateString('en-AU', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
      </div>

      <div className="results">

        {/* Dismissible AI context banner */}
        {!bannerDismissed && (
          <div className="ai-banner no-print">
            <p className="ai-banner__text">
              <span className="ai-banner__label">Roast the resume. Not the human.</span>
              An indicative assessment, written by AI and shaped by HR expertise. Check every suggestion reflects your real experience before you use it. Your score is a guide to improvement, not a measure of your professional worth.
            </p>
            <button className="ai-banner__close" onClick={() => setBannerDismissed(true)} aria-label="Dismiss">✕</button>
          </div>
        )}

        {isPaid && (
          <div className="no-print" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.4rem', marginBottom: '1.5rem' }}>
            <a className="btn btn--ghost" href={`/api/results/${resultId}/pdf`} download="resume-roast-report.pdf" style={{ fontSize: '0.85rem' }}>
              Download PDF report
            </a>
            <p className="pdf-hint">
              The PDF is yours to keep.{accessUntil ? ` This report stays online until ${accessUntil}.` : ''}
            </p>
          </div>
        )}

        {owner?.canRoast && (
          <div className="ai-banner no-print" style={{ alignItems: 'center' }}>
            <p className="ai-banner__text">
              <span className="ai-banner__label">Beta access</span>
              Unlimited full roasts until {new Date(owner.generationExpiresAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' })}. Made changes? Get roasted again.
            </p>
            <button className="btn btn--primary" style={{ whiteSpace: 'nowrap', fontSize: '0.85rem' }} onClick={onRoastAgain}>Roast another version →</button>
          </div>
        )}

        {owner?.canRoast && <YourRoasts currentId={resultId} onOpen={onOpenReport} />}

        {accessExpired && (
          <div className="ai-banner no-print">
            <p className="ai-banner__text">
              <span className="ai-banner__label">Online access ended</span>
              The full version of this report was available online for 90 days after it was generated. Check your email for your PDF copy, or{' '}
              <button className="link-button" onClick={onFindReports}>email me my report links</button>.
            </p>
          </div>
        )}

        {/* ── Section 1: The Score ── */}
        <SectionHeader num={1} title="The Hard|Truth" />

        <ScoreDashboard scores={data.scores} isPaid={isPaid} />

        {/* Top 3 issues - free teaser */}
        {data.topIssues?.length > 0 && (
          <motion.div
            className="card result-block"
            style={{ marginTop: '1rem' }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.05 }}
          >
            <div className="card-header" style={{ marginBottom: '1.25rem' }}>
              <div className="card-header__icon">⚠️</div>
              <div>
                <div className="card-header__title">Top 3 Issues Working Against You</div>
                <div className="card-header__sub">
                  {isPaid ? 'Full breakdown below' : 'Unlock the full report to see what\'s holding it back and how to fix it'}
                </div>
              </div>
            </div>
            <ol style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {data.topIssues.slice(0, 3).map((issue, i) => (
                <li key={i} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                  <span style={{
                    fontFamily: 'var(--mono)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: 'var(--accent)',
                    background: 'rgba(45,27,105,0.1)',
                    border: '2px solid var(--accent)',
                    borderRadius: '50%',
                    width: '24px',
                    height: '24px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '0.1rem',
                  }}>{i + 1}</span>
                  <span style={{ fontSize: '0.95rem', fontWeight: 600, lineHeight: 1.5, color: 'var(--text)' }}>{issue}</span>
                </li>
              ))}
            </ol>
          </motion.div>
        )}

        <div style={{ height: '1rem' }} />
        <FirstImpression data={data.firstImpression} isPaid={isPaid} />
        <div style={{ height: '1rem' }} />
        <ATSRisk data={data.atsRisk} isPaid={isPaid} />

        {/* HardTruth: always shown — free users see card 1 + blurred cards 2-4 */}
        {data.hardTruth && (
          <>
            <div style={{ height: '1rem' }} />
            <HardTruth data={data.hardTruth} isPaid={isPaid} onUpgrade={onUpgrade} />
          </>
        )}

        {/* ── Paid: full detail sections ── */}
        {isPaid && (
          <>
            <div style={{ height: '1rem' }} />
            <ExecutivePresence data={data.executivePresence} />
            <div style={{ height: '1rem' }} />
            <HiddenAdvantages data={data.hiddenAdvantages} />
            <div style={{ height: '1rem' }} />
            <IndustryGaps data={data.industryTranslation} />
            <div style={{ height: '1rem' }} />
            <RewriteSuggestions data={data.rewriteSuggestions} onRewrite={onRewrite} resultId={resultId} rewritesLeft={rewritesLeft} />
          </>
        )}

        {/* ── Section 2: Unfair Advantage Playbook ── */}
        {isPaid && (
          <>
            <SectionHeader num={2} title="The Unfair|Advantage Playbook" amberAccent />
            <NetworkingStrategy data={data.networkingStrategy} />
            <div style={{ height: '1rem' }} />
            <PositioningStrategy data={data.positioningStrategy} />
            {data.linkedInRewrite && (
              <>
                <div style={{ height: '1rem' }} />
                <LinkedInRewrite data={data.linkedInRewrite} />
              </>
            )}
            {data.thirtyDayPlan && (
              <>
                <div style={{ height: '1rem' }} />
                <ThirtyDayPlan data={data.thirtyDayPlan} />
              </>
            )}
          </>
        )}

        {/* Social proof line */}
        {!isPaid && (
          <p className="social-proof-line">
            Tested by HR professionals, founders and job seekers across Australia.
          </p>
        )}

        {/* Lead capture for free users */}
        {!isPaid && !accessExpired && <LeadCapture onUpgrade={onUpgrade} />}

        <div className="no-print" style={{ textAlign: 'center', marginTop: '4rem' }}>
          <button className="btn btn--ghost" onClick={onReset}>
            Roast another resume →
          </button>
        </div>
      </div>

      <Disclaimer />

      <footer className="footer no-print">
        <p>not ur regular hr - est. 2016 &copy; 2026 · built different. because you deserve better than a template.</p>
      </footer>
    </motion.div>
  )
}
