import { useState } from 'react'
import { usePlan, priceLabel } from '../../usePlan'
// One fictional example everywhere: homepage, sample report and sample PDF share these scores
import { scores as SAMPLE } from '../../../scripts/sample-report.json'

const SAMPLE_BARS = [['Clarity', SAMPLE.clarity.score], ['Strategic positioning', SAMPLE.strategicPositioning.score], ['Impact evidence', SAMPLE.impactEvidence.score]]

const scrollToForm = () => document.getElementById('roast-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

// The 13 sections of the full report, in report order
export const REPORT_SECTIONS = [
  'Score and breakdown', 'Top three issues', 'First impression', 'ATS risk', 'The hard truth',
  'Executive presence', 'Hidden advantages', 'Industry translation', 'Rewrite suggestions',
  'Networking strategy', 'Positioning strategy', 'LinkedIn rewrite', '30-day plan',
]

const WHO = [
  ['Job hunting', 'Applying and hearing nothing back. Not sure if it\'s your resume, your profile, or the system.'],
  ['Employed but stuck', 'You\'re good at what you do. Nobody outside your company seems to know it yet.'],
  ['Career pivot', 'Changing industries or roles and not sure how to reposition your experience.'],
  ['Levelling up', 'Ready for the next step but not getting shortlisted for the roles you know you\'re ready for.'],
  ['Exploring', 'Not sure what\'s next yet - but you want to know how you\'re being perceived right now.'],
  ['Just curious', 'Everything\'s fine - but what if you\'re leaving opportunities on the table without knowing it?'],
]

// Verbatim quotes, except the entry marked 'paraphrased': shown without quote marks and labelled
const QUOTES = [
  ['I made immediate changes to my profile.', 'Michelle G.'],
  ['Got properly roasted and glad I paid for the analysis.', 'Cat H.'],
  ['The market needs something more refreshingly honest and actionable.', 'Sofia S.'],
  ['Unintentional signal is spot on.', 'May K.'],
  ['I was so curious from the roast, I deffs would pay for the full report.', 'Dinel P.'],
  ['I did like its feedback. I think it\'s right that I need more examples. Thank you!!', 'Jodie S.'],
  ['You rarely get your resume properly reviewed unless you personally know someone in HR or recruitment.', 'Sharon Z.', 'paraphrased'],
]

function Hero({ onFindReports }) {
  return (
    <section className="rm-hero">
      <div className="rm-wrap rm-hero__grid">
        <div className="rm-hero__copy">
          <p className="rm-kicker">Roast My Resume by Farzana Khan</p>
          <h1 className="rm-hero__title">Your resume is lying to you.</h1>
          <p className="rm-hero__lede">
            Find out what recruiters actually see - and what to do about it. An honest, AI-generated read of your resume, informed by the HR expertise of someone who's sat on every side of the hiring table.
          </p>
          <div className="rm-hero__actions">
            <button className="rm-btn rm-btn--primary rm-btn--lg" onClick={scrollToForm}>Get my free roast</button>
            <span className="rm-hero__note">Free. One roast per email. No card.</span>
          </div>
          <p className="rm-hero__returning">Already been roasted? <button type="button" className="rm-link" onClick={onFindReports}>My reports</button></p>
          <p className="rm-hero__tagline">Not a scanner. A roast.</p>
        </div>

        <figure className="rm-sample" aria-label="Example of an annotated resume and roast score">
          <div className="rm-paper">
            <div className="rm-paper__name">Alex Morgan</div>
            <div className="rm-paper__role">People &amp; Culture Manager</div>
            <div className="rm-paper__rule" />
            <div className="rm-paper__label">Experience</div>
            <p className="rm-paper__line"><b>HR Business Partner</b> · Retail group · 2021 - Present</p>
            <p className="rm-paper__line"><mark className="rm-mark">Responsible for</mark> employee relations and policy across 12 sites</p>
            <p className="rm-paper__line">Supported leaders through a restructure</p>
            <p className="rm-paper__line"><mark className="rm-mark">Passionate</mark> about culture and engagement</p>
            <p className="rm-paper__line rm-paper__line--muted">Coordinated onboarding and training calendars</p>
            <div className="rm-paper__label">Skills</div>
            <p className="rm-paper__line rm-paper__line--muted">Stakeholder management · Workday · Coaching</p>
            <span className="rm-note rm-note--one">duty, not impact</span>
            <span className="rm-note rm-note--two">says nothing a hiring manager can test</span>
          </div>
          <div className="rm-scorecard">
            <div className="rm-scorecard__label">Overall score</div>
            <div className="rm-scorecard__num">{SAMPLE.overall}<span>/100</span></div>
            <p className="rm-scorecard__line">"{SAMPLE.brutalOneLiner}"</p>
            <div className="rm-scorecard__bars">
              {SAMPLE_BARS.map(([l, v]) => (
                <div key={l} className="rm-mini"><span>{l}</span><i style={{ '--v': `${v}%` }} className={v < 50 ? 'low' : ''} /><b>{v}</b></div>
              ))}
            </div>
          </div>
          <figcaption className="rm-sample__cap">Example roast, sample resume</figcaption>
        </figure>
      </div>
    </section>
  )
}

function NotAScanner() {
  return (
    <section className="rm-section" id="lp-what">
      <div className="rm-wrap">
        <p className="rm-kicker">Why it's different</p>
        <h2 className="rm-h2">Not a scanner. A roast.</h2>
        <p className="rm-lede">Scanners count keywords. Hiring managers make a judgement in six seconds, and that judgement is what decides whether you get the call.</p>
        <div className="rm-compare">
          <div className="rm-compare__col">
            <h3>An ATS scanner tells you</h3>
            <ul>
              <li>A keyword match percentage</li>
              <li>Formatting warnings</li>
              <li>A generic score with generic tips</li>
            </ul>
          </div>
          <div className="rm-compare__col rm-compare__col--us">
            <h3>Your roast tells you</h3>
            <ul>
              <li>What a recruiter is likely to take away in the first six seconds</li>
              <li>The signals you're sending without meaning to</li>
              <li>Where your real experience gets lost, and why</li>
              <li>Your weakest lines, rewritten and ready to paste</li>
              <li>Who to contact next and what to say to them</li>
            </ul>
          </div>
        </div>
        <p className="rm-how"><b>How it works:</b> your roast is generated by AI. The questions it asks, what it looks for and how it judges your resume are built on Farzana's 10+ years in HR. She doesn't review each resume personally.</p>
      </div>
    </section>
  )
}

function SamplePreview() {
  return (
    <section className="rm-section rm-section--tint">
      <div className="rm-wrap">
        <p className="rm-kicker">Inside the full report</p>
        <h2 className="rm-h2">Thirteen sections. One honest read.</h2>
        <p className="rm-lede">A report you work through, not a wall of text. Every finding is tied to a line in your resume, and every fix comes with wording you can use.</p>
        <div className="rm-mock" role="group" aria-label="Sample report preview">
          <aside className="rm-mock__side">
            <div className="rm-mock__score">{SAMPLE.overall}<span>/100</span></div>
            <ol>
              {REPORT_SECTIONS.map((s, i) => <li key={s} className={i === 8 ? 'on' : ''}>{s}</li>)}
            </ol>
          </aside>
          <div className="rm-mock__main">
            <p className="rm-mock__eyebrow">09 · Rewrite suggestions</p>
            <h3 className="rm-mock__title">Experience, HR Business Partner</h3>
            <div className="rm-ba">
              <div className="rm-ba__col rm-ba__col--before">
                <span>Before</span>
                <p>Responsible for employee relations and policy across 12 sites.</p>
              </div>
              <div className="rm-ba__col rm-ba__col--after">
                <span>After</span>
                <p>Led employee relations across 12 sites, resolving [add number] cases a year and rewriting the policy suite leaders now use.</p>
              </div>
            </div>
            <p className="rm-mock__why"><b>Why it hurts:</b> "responsible for" tells a hiring manager what you were asked to do, not what changed because you did it.</p>
            <div className="rm-mock__more">
              <div><span>Rewrite studio</span><p>Four ready-to-edit versions of any line: ATS-optimised, executive, startup and ultra-concise.</p></div>
              <div><span>Score history</span><p>Roast the next version and see what moved, for the same resume and role.</p></div>
            </div>
          </div>
        </div>
        <p className="rm-sample__cap">Sample report, example content</p>
      </div>
    </section>
  )
}

function Pricing() {
  const plan = usePlan()
  const price = priceLabel(plan)
  return (
    <section className="rm-section" id="pricing">
      <div className="rm-wrap">
        <p className="rm-kicker">Pricing</p>
        <h2 className="rm-h2">Start free. Go deeper when you're ready.</h2>
        <div className="rm-pricing">
          <div className="rm-plan">
            <h3>Free roast</h3>
            <div className="rm-plan__price">$0</div>
            <p className="rm-plan__sub">One per email</p>
            <ul>
              <li>Overall score and seven-part breakdown</li>
              <li>Your top three issues</li>
              <li>First impression and ATS risk</li>
              <li>The core disconnect</li>
            </ul>
            <button className="rm-btn rm-btn--ghost" onClick={scrollToForm}>Get my free roast</button>
          </div>
          <div className="rm-plan rm-plan--full">
            <p className="rm-plan__flag">Beta offer</p>
            <h3>Full report and beta access</h3>
            <div className="rm-plan__price">{price}</div>
            <p className="rm-plan__sub">One payment. No subscription.</p>
            <ul>
              <li>All 13 sections, including rewrites, LinkedIn and a 30-day plan</li>
              <li>{plan.generationWindowDays} days of unlimited full roasts: fix it, upload again, see your score move</li>
              <li>Rewrite studio, {plan.rewritesPerReport} rewrites per report</li>
              <li>Each report online for {plan.reportAccessDays} days, PDF yours to keep</li>
            </ul>
            <button className="rm-btn rm-btn--primary" onClick={scrollToForm}>Start with a free roast</button>
            <p className="rm-plan__fine">Unlock from your free report. Fair use: up to {plan.paceLimits.perHour} roasts an hour and {plan.paceLimits.perDay} a day, one at a time. Beta pricing, which may change for future purchases.</p>
          </div>
        </div>
      </div>
    </section>
  )
}

function Who() {
  return (
    <section className="rm-section rm-section--tint">
      <div className="rm-wrap">
        <p className="rm-kicker">Who it's for</p>
        <h2 className="rm-h2">If one of these is you, keep reading.</h2>
        <dl className="rm-who">
          {WHO.map(([t, b]) => (<div key={t}><dt>{t}</dt><dd>{b}</dd></div>))}
        </dl>
      </div>
    </section>
  )
}

function Founder() {
  const [open, setOpen] = useState(false)
  return (
    <section className="rm-section" id="lp-about">
      <div className="rm-wrap rm-founder">
        <div className="rm-founder__person">
          <img src="/farzana-headshot.webp" alt="Farzana Khan" className="rm-founder__img" />
          <p className="rm-founder__name">Farzana Khan</p>
          <p className="rm-founder__role">Founder, not ur regular hr. 10+ years in HR.</p>
        </div>
        <div className="rm-founder__story">
          <p className="rm-kicker">Created by</p>
          <h2 className="rm-h2">why trust me with your resume?</h2>
          <p className="rm-founder__lead">because i've been on both sides of the table - and neither one is what you think.</p>
          <p>I sent hundreds of applications during the pandemic - through the hiring freeze, into the hiring frenzy. Got hundreds of interviews. Had multiple offers on the table at once. And still accepted the wrong job.</p>
          <p>I've said the wrong thing in interviews. I've walked out knowing I just cost myself the job. I've been discriminated against. Been told I was too young. Too experienced. Too little or too much.</p>
          {open && (
            <>
              <p>And now I know better.</p>
              <p>I've written my own redundancy letter. I've quit without anything lined up. I've worked under leaders who made me better and leaders who made me doubt everything - and I know exactly what both do to the way you show up on paper.</p>
              <p>It didn't happen all at once. But somewhere between the fear and the figuring it out, something quietly left. The anxiety about callbacks. The second-guessing after every interview. The dread of being told no.</p>
              <p>Jobs started coming to me. I stopped applying. I learned how to negotiate with confidence, how to read a room, how to know before the call ends whether I'm getting the offer.</p>
              <p>I can't remember the last time I updated my resume.</p>
              <p>And then I turned down my dream job offer - to back myself instead.</p>
              <p>That decision changed everything about how I see careers, confidence, and what people are actually worth.</p>
              <p>So when I built this roast, I didn't give it a checklist. I put every version of myself into it - the desperate one, the wrong-decision one, the one who finally figured it out, and spends every day figuring it out again.</p>
              <p>That's your roast.</p>
            </>
          )}
          <div className="rm-founder__links">
            <button className="rm-link" onClick={() => setOpen(o => !o)}>{open ? 'Show less' : 'Read the full story'}</button>
            <a className="rm-link" href="https://www.noturregularhr.com/#/careers">Work with me 1:1</a>
          </div>
        </div>
      </div>
    </section>
  )
}

function Proof() {
  return (
    <section className="rm-section rm-section--tint">
      <div className="rm-wrap">
        <p className="rm-kicker">Real user reactions</p>
        <h2 className="rm-h2">From people who've been roasted.</h2>
        <div className="rm-quotes">
          {QUOTES.map(([q, who, paraphrased]) => paraphrased ? (
            <div key={who} className="rm-quote"><p>{q}</p><cite>{who}<span className="rm-quote__how">Paraphrased from a conversation</span></cite></div>
          ) : (
            <blockquote key={who} className="rm-quote"><p>"{q}"</p><cite>{who}</cite></blockquote>
          ))}
        </div>
      </div>
    </section>
  )
}

export default function Landing({ onFindReports }) {
  return (
    <>
      <Hero onFindReports={onFindReports} />
      <NotAScanner />
      <SamplePreview />
      <Pricing />
      <Who />
      <Founder />
      <Proof />
    </>
  )
}
