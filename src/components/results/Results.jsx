import { useEffect, useState } from 'react'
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
import { usePlan, priceLabel } from '../../usePlan'

// The 13 report sections, in order. `free` sections are shown on the free report.
// `single` sections are one card: the section heading replaces the card's own title.
const SECTIONS = [
  { id: 'score', title: 'Your score', sub: 'Seven signals a hiring manager reads, scored out of 100', free: true, group: 'The read' },
  { id: 'issues', title: 'Top three issues', sub: 'What\'s working against you, in priority order', free: true, group: 'The read' },
  { id: 'first', title: 'First impression', sub: 'What happens in the first six seconds', free: true, single: true, group: 'The read' },
  { id: 'ats', title: 'ATS risk', sub: 'Will automated systems filter you out before a human sees you?', free: true, group: 'The read' },
  { id: 'truth', title: 'The hard truth', sub: 'What\'s really going on beneath the score', free: true, group: 'The read' },
  { id: 'presence', title: 'Executive presence', sub: 'Whether you read at the level you\'re aiming for', single: true, group: 'The detail' },
  { id: 'advantages', title: 'Hidden advantages', sub: 'What makes you different that isn\'t coming through on paper', single: true, group: 'The detail' },
  { id: 'industry', title: 'Industry translation', sub: 'Where your experience gets lost between industries', single: true, group: 'The detail' },
  { id: 'rewrites', title: 'Rewrite suggestions', sub: 'Your highest-impact lines, before and after', group: 'The detail' },
  { id: 'networking', title: 'Networking strategy', sub: 'Who to contact, where to show up, what to say', group: 'The playbook' },
  { id: 'positioning', title: 'Positioning strategy', sub: 'Your narrative and the words to own', group: 'The playbook' },
  { id: 'linkedin', title: 'LinkedIn rewrite', sub: 'Headline, about section and experience framing, ready to paste', single: true, group: 'The playbook' },
  { id: 'plan', title: '30-day plan', sub: 'The moves, week by week', single: true, group: 'The playbook' },
]

const fmtDate = (d, opts = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(d).toLocaleDateString('en-AU', opts)

function Section({ n, s, children }) {
  return (
    <section id={`sec-${s.id}`} className={`rp-sec${s.single ? ' rp-sec--single' : ''}`} aria-labelledby={`h-${s.id}`}>
      <header className="rp-sec__head">
        <span className="rp-sec__num">{String(n).padStart(2, '0')}</span>
        <div>
          <h2 id={`h-${s.id}`} className="rp-sec__title">{s.title}</h2>
          <p className="rp-sec__sub">{s.sub}</p>
        </div>
      </header>
      {children}
    </section>
  )
}

export default function Results({ data, isPaid, resultId, jobTitle, accessExpiresAt, accessExpired, rewritesLeft, owner, onRoastAgain, onOpenReport, userEmail, onRewrite, onReset, onUpgrade, onFindReports }) {
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [active, setActive] = useState('score')
  const price = priceLabel(usePlan())
  const accessUntil = accessExpiresAt ? fmtDate(accessExpiresAt) : null

  const visible = SECTIONS.filter(s => isPaid || s.free)
  const content = {
    score: <ScoreDashboard scores={data.scores} isPaid={isPaid} />,
    issues: data.topIssues?.length > 0 && (
      <ol className="rp-issues">
        {data.topIssues.slice(0, 3).map((issue, i) => (
          <li key={i}><span className="rp-issues__n">{i + 1}</span><span className="rp-issues__t">{issue}</span></li>
        ))}
      </ol>
    ),
    first: data.firstImpression && <FirstImpression data={data.firstImpression} isPaid={isPaid} />,
    ats: data.atsRisk && <ATSRisk data={data.atsRisk} isPaid={isPaid} />,
    truth: data.hardTruth && <HardTruth data={data.hardTruth} isPaid={isPaid} onUnlock={() => go('upgrade')} />,
    presence: data.executivePresence && <ExecutivePresence data={data.executivePresence} />,
    advantages: data.hiddenAdvantages && <HiddenAdvantages data={data.hiddenAdvantages} />,
    industry: data.industryTranslation && <IndustryGaps data={data.industryTranslation} />,
    rewrites: data.rewriteSuggestions && <RewriteSuggestions data={data.rewriteSuggestions} onRewrite={onRewrite} resultId={resultId} rewritesLeft={rewritesLeft} />,
    networking: data.networkingStrategy && <NetworkingStrategy data={data.networkingStrategy} />,
    positioning: data.positioningStrategy && <PositioningStrategy data={data.positioningStrategy} />,
    linkedin: data.linkedInRewrite && <LinkedInRewrite data={data.linkedInRewrite} />,
    plan: data.thirtyDayPlan && <ThirtyDayPlan data={data.thirtyDayPlan} />,
  }

  // Highlight the section being read in the navigation
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entries) => {
      const hit = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (hit) setActive(hit.target.id.replace('sec-', ''))
    }, { rootMargin: '-120px 0px -60% 0px' })
    document.querySelectorAll('.rp-sec').forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [isPaid, resultId])

  const go = (id) => {
    const el = document.getElementById(`sec-${id}`) || document.getElementById('rp-upgrade')
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 88, behavior: 'smooth' })
  }

  const groups = ['The read', 'The detail', 'The playbook']

  return (
    <div className="rp">
      {/* Print-only cover page */}
      <div className="print-cover">
        <div className="print-cover__brand">not ur regular hr</div>
        <div className="print-cover__title">Roast My Resume</div>
        <div className="print-cover__subtitle">Full Analysis Report</div>
        {userEmail && <div className="print-cover__email">{userEmail}</div>}
        <div className="print-cover__date">{fmtDate(new Date())}</div>
      </div>

      <header className="rp-head no-print">
        <div className="rp-head__inner">
          <div>
            <p className="rp-head__kicker">{isPaid ? 'Full report' : 'Free roast'}</p>
            <h1 className="rp-head__title">{jobTitle ? <>Your roast for <span>{jobTitle}</span></> : 'Your roast'}</h1>
            {isPaid && accessUntil && <p className="rp-head__meta">This report stays online until {accessUntil}. The PDF is yours to keep.</p>}
          </div>
          <div className="rp-head__actions">
            {isPaid && (
              <a className="rm-btn rm-btn--ghost" href={`/api/results/${resultId}/pdf`} download="resume-roast-report.pdf">Download PDF report</a>
            )}
            {owner?.canRoast && (
              <button className="rm-btn rm-btn--primary" onClick={onRoastAgain}>Roast another version</button>
            )}
          </div>
        </div>
      </header>

      <div className="rp-grid">
        <aside className="rp-side no-print" aria-label="Report sections">
          <nav className="rp-nav">
            {groups.map(g => (
              <div key={g} className="rp-nav__group">
                <p className="rp-nav__label">{g}</p>
                <ol>
                  {SECTIONS.filter(s => s.group === g).map((s) => {
                    const n = SECTIONS.indexOf(s) + 1
                    const locked = !isPaid && !s.free
                    return (
                      <li key={s.id}>
                        <button className={`rp-nav__item${active === s.id ? ' is-on' : ''}${locked ? ' is-locked' : ''}`} onClick={() => go(locked ? 'upgrade' : s.id)}>
                          <span className="rp-nav__n">{String(n).padStart(2, '0')}</span>
                          <span className="rp-nav__t">{s.title}</span>
                          {locked && <span className="rp-nav__lock">Full report</span>}
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </div>
            ))}
          </nav>

          {owner?.canRoast && (
            <div className="rp-access">
              <p className="rp-access__label">Beta access</p>
              <p className="rp-access__text">Unlimited full roasts until {fmtDate(owner.generationExpiresAt, { day: 'numeric', month: 'long' })}. Made changes? Get roasted again.</p>
            </div>
          )}
          {owner?.canRoast && (
            <button className="rp-side__link link-button" onClick={() => document.getElementById('rp-roasts')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Past roasts and score history</button>
          )}
          <button className="rp-side__link link-button" onClick={onFindReports}>Email me my report links</button>
        </aside>

        <main className="rp-main">
          {!bannerDismissed && (
            <div className="rp-note no-print">
              <p>
                <b>Roast the resume. Not the human.</b> Generated by AI, informed by Farzana Khan's HR expertise. Check every suggestion reflects your real experience before you use it.
                <span className={`rp-note__more${noteOpen ? ' is-open' : ''}`}> This is an indicative assessment. Your score is a guide to improvement, not a measure of your professional worth.</span>
                <button type="button" className="rp-note__toggle link-button" aria-expanded={noteOpen} onClick={() => setNoteOpen(o => !o)}>{noteOpen ? 'Less' : 'More'}</button>
              </p>
              <button type="button" className="rp-note__close" onClick={() => setBannerDismissed(true)} aria-label="Close this note">Close</button>
            </div>
          )}

          {accessExpired && (
            <div className="rp-note rp-note--warn no-print">
              <p><b>Online access ended.</b> The full version of this report was available online for 90 days after it was generated. Check your email for your PDF copy, or{' '}
                <button className="link-button" onClick={onFindReports}>email me my report links</button>.</p>
            </div>
          )}

          {visible.map((s) => content[s.id] ? (
            <Section key={s.id} n={SECTIONS.indexOf(s) + 1} s={s}>
              {content[s.id]}
              {s.id === 'issues' && !isPaid && !accessExpired && (
                <p className="rp-nudge no-print">
                  <span>That's what's wrong. The full report shows why, and what to write instead.</span>
                  <button type="button" className="rm-link" onClick={() => go('upgrade')}>See the full report, {price}</button>
                </p>
              )}
            </Section>
          ) : null)}

          {!isPaid && !accessExpired && (
            <div id="rp-upgrade">
              <LeadCapture onUpgrade={onUpgrade} />
            </div>
          )}

          {owner?.canRoast && (
            <section id="rp-roasts" className="rp-sec rp-roasts no-print">
              <header className="rp-sec__head"><div><h2 className="rp-sec__title">Score history</h2><p className="rp-sec__sub">Every version you've roasted, with your score each time</p></div></header>
              <YourRoasts currentId={resultId} onOpen={onOpenReport} />
            </section>
          )}

          <div className="rp-end no-print">
            <button className="rm-btn rm-btn--ghost" onClick={onReset}>Roast another resume</button>
          </div>
          <Disclaimer />
        </main>
      </div>

      <footer className="footer no-print">
        <p>not ur regular hr · est. 2016 · © 2026 · because you deserve better than a template.</p>
      </footer>
    </div>
  )
}
