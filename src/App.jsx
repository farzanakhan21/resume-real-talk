import { useState, useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Header from './components/Header'
import TermsPage from './components/TermsPage'
import PrivacyPage from './components/PrivacyPage'
import LandingNav from './components/landing/LandingNav'
import LandingHero from './components/landing/LandingHero'
import LandingWho from './components/landing/LandingWho'
import LandingWhat from './components/landing/LandingWhat'
import LandingProof from './components/landing/LandingProof'
import LandingCTA from './components/landing/LandingCTA'
import LandingFooter from './components/landing/LandingFooter'
import LandingAbout from './components/landing/LandingAbout'
import LandingProofBar from './components/landing/LandingProofBar'
import FAQPage from './components/FAQPage'
import MultiStepForm from './components/MultiStepForm'
import EmailGate from './components/EmailGate'
import LoadingScreen from './components/LoadingScreen'
import Results from './components/results/Results'
import RewriteModal from './components/RewriteModal'
import PaywallModal from './components/PaywallModal'
import FindReportsModal from './components/FindReportsModal'
import VerifyCodeModal from './components/VerifyCodeModal'
import { apiJson } from './utils'

const RESULTS_PATH = /^\/results\/([0-9a-f-]{36})$/i
const SESSION_KEY = 'nrhr_session' // only remembers WHICH report - never report data or paid status

export default function App() {
  const [view, setView] = useState('home') // 'home' | 'loading' | 'results' | 'faq' | 'terms' | 'privacy'
  const [emailGateOpen, setEmailGateOpen] = useState(false)
  const [paywallOpen, setPaywallOpen] = useState(false)
  const [findReportsOpen, setFindReportsOpen] = useState(false)
  const [pendingData, setPendingData] = useState(null)
  const [report, setReport] = useState(null) // { results, isPaid, accessExpiresAt, accessExpired, jobTitle, rewritesLeft }
  const [resultId, setResultId] = useState(null)
  const [rewriteTarget, setRewriteTarget] = useState(null)
  const [globalError, setGlobalError] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [paymentBanner, setPaymentBanner] = useState(null) // { kind: 'credit' | 'error', email }
  const [verifyFor, setVerifyFor] = useState(null) // { who, reason, autoSend, then } awaiting a code

  const trackPageView = (path) => {
    if (typeof window.gtag === 'function') window.gtag('event', 'page_view', { page_path: path })
  }

  const showResults = (id, data, { push = true, replace = false } = {}) => {
    setResultId(id)
    setReport(data)
    setView('results')
    const path = `/results/${id}`
    if (replace) window.history.replaceState({}, '', path)
    else if (push && window.location.pathname !== path) window.history.pushState({}, '', path)
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ resultId: id })) } catch {}
    window.scrollTo({ top: 0 })
  }

  // Always ask the server: it decides what this viewer may see.
  const loadResult = async (id, opts = {}) => {
    const { ok, json } = await apiJson(`/api/results/${id}`)
    if (ok && json.results) {
      showResults(id, {
        results: json.results, isPaid: !!json.isPaid, accessExpiresAt: json.accessExpiresAt,
        accessExpired: !!json.accessExpired, jobTitle: json.jobTitle || '', rewritesLeft: json.rewritesLeft || 0,
        owner: json.owner || null,
      }, opts)
      return true
    }
    return false
  }

  const navigateTo = (path) => {
    if (path === '/about') {
      window.history.pushState({}, '', '/')
      setView('home')
      window.scrollTo({ top: 0 })
      setTimeout(() => document.getElementById('lp-about')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400)
      trackPageView('/about')
      return
    }
    window.history.pushState({}, '', path)
    if (path === '/faq') setView('faq')
    else if (path === '/terms') setView('terms')
    else if (path === '/privacy') setView('privacy')
    else setView('home')
    window.scrollTo({ top: 0 })
    trackPageView(path)
  }

  useEffect(() => {
    // gtag('config') in index.html already sends the first page_view
    const p = window.location.pathname
    if (p === '/faq') { setView('faq'); return }
    if (p === '/terms') { setView('terms'); return }
    if (p === '/privacy') { setView('privacy'); return }
    if (p === '/about') {
      window.history.replaceState({}, '', '/')
      setTimeout(() => document.getElementById('lp-about')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 500)
    }

    const params = new URLSearchParams(window.location.search)
    const payment = params.get('payment')
    const sessionId = params.get('session_id')
    const resultsMatch = p.match(RESULTS_PATH)

    if (payment === 'success' && sessionId) {
      window.history.replaceState({}, '', '/')
      apiJson(`/api/verify-payment?session_id=${encodeURIComponent(sessionId)}`).then(async ({ json }) => {
        if (json.paid) {
          if (typeof window.gtag === 'function') window.gtag('event', 'purchase', { currency: 'AUD' })
          setUserEmail(json.email || '')
          // Paying doesn't prove the email is yours: confirm it once to switch on repeat roasts
          const confirmEmail = (then) => { if (!json.signedIn && json.email) setVerifyFor({ who: { email: json.email }, reason: 'payment', autoSend: true, then }) }
          if (json.resultId && await loadResult(json.resultId, { replace: true })) { confirmEmail(() => loadResult(json.resultId, { push: false })); return }
          setPaymentBanner({ kind: 'credit', email: json.email || '' })
          confirmEmail(() => {})
          setTimeout(() => document.getElementById('roast-form')?.scrollIntoView({ behavior: 'smooth' }), 300)
        } else {
          setPaymentBanner({ kind: 'error' })
        }
      })
    } else if (resultsMatch) {
      if (payment === 'cancelled') window.history.replaceState({}, '', p)
      loadResult(resultsMatch[1], { push: false }).then(found => {
        if (!found) { window.history.replaceState({}, '', '/'); setGlobalError('That report link has expired or does not exist.') }
      })
    } else if (payment === 'cancelled') {
      window.history.replaceState({}, '', '/')
    }

    const handlePopState = () => {
      const path = window.location.pathname
      const m = path.match(RESULTS_PATH)
      if (m) { loadResult(m[1], { push: false }); return }
      if (path === '/faq') setView('faq')
      else if (path === '/terms') setView('terms')
      else if (path === '/privacy') setView('privacy')
      else setView('home')
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleFormSubmit = (formData) => {
    setPendingData(formData)
    setEmailGateOpen(true)
  }

  const handleEmailSubmit = async (email, marketingConsent) => {
    setEmailGateOpen(false)
    setUserEmail(email)
    setView('loading')
    setGlobalError('')

    try {
      const fd = new FormData()
      fd.append('resume', pendingData.file)
      fd.append('jobTitle', pendingData.jobTitle)
      if (!import.meta.env.PROD && new URLSearchParams(window.location.search).get('test') === 'paid') {
        fd.append('testPaid', 'true')
      }
      fd.append('careerSituation', pendingData.careerSituation || '')
      fd.append('timeframe', pendingData.timeframe || '')
      fd.append('roleCategory', pendingData.roleCategory)
      fd.append('industry', pendingData.industry || '')
      fd.append('department', pendingData.department || '')
      fd.append('company', pendingData.company || '')
      fd.append('previousIndustry', pendingData.previousIndustry || '')
      fd.append('email', email)
      fd.append('marketingConsent', marketingConsent ? 'true' : 'false')

      const { ok, json } = await apiJson('/api/analyze', { method: 'POST', body: fd })

      if (json.paywalled) {
        setView('home')
        setPaywallOpen(true)
        return
      }
      if (json.verifyEmail) {
        setView('home')
        setVerifyFor({ who: { email }, reason: 'roast', autoSend: false, then: () => handleEmailSubmit(email, marketingConsent) })
        return
      }
      if (!ok || !json.success) throw new Error(json.error || 'Analysis failed. Please try again.')

      setPaymentBanner(null)
      showResults(json.resultId, {
        results: json.data, isPaid: !!json.isPaid, accessExpiresAt: json.accessExpiresAt,
        accessExpired: false, jobTitle: json.jobTitle || pendingData.jobTitle || '', rewritesLeft: json.rewritesLeft || 0,
        owner: json.owner || null,
      })
      if (typeof window.gtag === 'function') window.gtag('event', 'roast_complete', { plan: json.isPaid ? 'paid' : 'free' })
    } catch (err) {
      setGlobalError(err.message)
      setView('home')
      setTimeout(() => document.getElementById('roast-form')?.scrollIntoView({ behavior: 'smooth' }), 300)
    }
  }

  // From a report: pay for THAT report (works from the emailed link, any device).
  // From the paywall: pay by email for a full roast.
  const handleUpgrade = async (promoCode = '') => {
    setCheckoutLoading(true)
    if (typeof window.gtag === 'function') window.gtag('event', 'begin_checkout', { currency: 'AUD' })
    const body = view === 'results' && resultId
      ? { resultId, promoCode: promoCode.trim() }
      : { email: userEmail, promoCode: promoCode.trim() }
    const { json } = await apiJson('/api/create-checkout', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (json.url) { window.location.href = json.url; return null }
    setCheckoutLoading(false)
    if (json.verifyEmail && json.resultId) {
      setVerifyFor({ who: { resultId: json.resultId, maskedEmail: json.maskedEmail }, reason: 'unlock', autoSend: true, then: () => handleUpgrade(promoCode) })
      return null
    }
    if (json.alreadyPaid) {
      setPaywallOpen(false)
      if (json.resultId) { await loadResult(json.resultId, { push: false }); return null }
      setPaymentBanner({ kind: 'credit', email: userEmail })
      return null
    }
    return json.error || 'Could not start checkout. Please try again.'
  }

  // Beta: go straight back to the form to roast another version
  const handleRoastAgain = () => {
    const email = report?.owner?.email || userEmail
    if (email) setUserEmail(email)
    setPaymentBanner({ kind: 'again', email })
    window.history.pushState({}, '', '/')
    setView('home')
    setTimeout(() => document.getElementById('roast-form')?.scrollIntoView({ behavior: 'smooth' }), 350)
  }

  const handleReset = () => {
    try { sessionStorage.removeItem(SESSION_KEY) } catch {}
    window.history.pushState({}, '', '/')
    setView('home')
    setReport(null)
    setResultId(null)
    setPendingData(null)
    setGlobalError('')
    setPaymentBanner(null)
    window.scrollTo({ top: 0 })
  }

  return (
    <>
      {view !== 'home' && view !== 'faq' && view !== 'about' && view !== 'terms' && view !== 'privacy' && <Header view={view} onNavigate={navigateTo} />}

      <AnimatePresence>
        {view === 'home' && (
          <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
            <LandingNav onNavigate={navigateTo} />
            <LandingHero />
            <LandingProofBar />
            <LandingWho />
            <LandingCTA />
            <LandingAbout />
            <LandingWhat />
            <LandingProof />

            {/* ── Form section: purple header + cream body ── */}
            <div id="roast-form" className="lp-form-hero">
              <div className="lp-form-hero__inner">
                <span className="lp-section-tag lp-section-tag--gold">roast my resume</span>
                <h2 className="lp-form-hero__title">Let's find out what's really going on.</h2>
              </div>
            </div>
            <div className="lp-form-body">
              <div className="lp-form-body__inner">
                {paymentBanner?.kind === 'credit' && (
                  <div className="lp-form-confirmed">
                    <span className="lp-form-confirmed__icon">✓</span>
                    <div>
                      <p className="lp-form-confirmed__title">Payment confirmed - you're in.</p>
                      <p className="lp-form-confirmed__sub">
                        Upload your resume below using {paymentBanner.email ? <strong>{paymentBanner.email}</strong> : 'the email you paid with'} and you'll get the full report with PDF. Works on any device. If a roast fails, it doesn't use up your purchase.
                      </p>
                    </div>
                  </div>
                )}
                {paymentBanner?.kind === 'again' && (
                  <div className="lp-form-confirmed">
                    <span className="lp-form-confirmed__icon">↻</span>
                    <div>
                      <p className="lp-form-confirmed__title">Ready for the next version.</p>
                      <p className="lp-form-confirmed__sub">Upload your new version (or try a different target role). Your beta access covers it.</p>
                    </div>
                  </div>
                )}
                {paymentBanner?.kind === 'error' && (
                  <div className="lp-form-confirmed">
                    <span className="lp-form-confirmed__icon">!</span>
                    <div>
                      <p className="lp-form-confirmed__title">We couldn't confirm your payment yet.</p>
                      <p className="lp-form-confirmed__sub">
                        If you were charged, your purchase is safe. <button className="link-button" onClick={() => setFindReportsOpen(true)}>Email me my reports</button> or contact farzana@noturregularhr.com.
                      </p>
                    </div>
                  </div>
                )}
                <div className="lp-form-wrap">
                  <MultiStepForm onSubmit={handleFormSubmit} error={globalError} />
                </div>
              </div>
            </div>
            <LandingFooter onNavigate={navigateTo} onFindReports={() => setFindReportsOpen(true)} />
          </motion.div>
        )}

        {view === 'faq' && <FAQPage key="faq" onNavigate={navigateTo} />}
        {view === 'terms' && <TermsPage key="terms" onNavigate={navigateTo} />}
        {view === 'privacy' && <PrivacyPage key="privacy" onNavigate={navigateTo} />}

        {view === 'loading' && <LoadingScreen key="loading" />}

        {view === 'results' && report && (
          <Results
            key="results"
            data={report.results}
            isPaid={report.isPaid}
            resultId={resultId}
            accessExpiresAt={report.accessExpiresAt}
            accessExpired={report.accessExpired}
            rewritesLeft={report.rewritesLeft}
            owner={report.owner}
            onRoastAgain={handleRoastAgain}
            onOpenReport={(id) => loadResult(id)}
            userEmail={userEmail}
            onRewrite={setRewriteTarget}
            onReset={handleReset}
            onUpgrade={handleUpgrade}
            onFindReports={() => setFindReportsOpen(true)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {emailGateOpen && (
          <EmailGate
            initialEmail={paymentBanner?.email || userEmail}
            onSubmit={handleEmailSubmit}
            onClose={() => setEmailGateOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {paywallOpen && (
          <PaywallModal
            email={userEmail}
            loading={checkoutLoading}
            onUpgrade={handleUpgrade}
            onClose={() => setPaywallOpen(false)}
            onFindReports={() => { setPaywallOpen(false); setFindReportsOpen(true) }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {verifyFor && (
          <VerifyCodeModal
            who={verifyFor.who}
            reason={verifyFor.reason}
            autoSend={verifyFor.autoSend}
            onClose={() => setVerifyFor(null)}
            onVerified={() => { const v = verifyFor; setVerifyFor(null); v.then?.() }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {findReportsOpen && (
          <FindReportsModal initialEmail={userEmail} onClose={() => setFindReportsOpen(false)} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {rewriteTarget && (
          <RewriteModal
            target={rewriteTarget}
            onClose={() => setRewriteTarget(null)}
            onRewritesLeft={(n) => setReport(r => (r ? { ...r, rewritesLeft: n } : r))}
          />
        )}
      </AnimatePresence>

      {view !== 'results' && view !== 'home' && view !== 'faq' && view !== 'terms' && view !== 'privacy' && (
        <footer className="footer">
          <p>not ur regular hr - est. 2016 &copy; 2026 · built different. because you deserve better than a template.</p>
          <p className="footer__links">
            <button className="footer__link" onClick={() => navigateTo('/faq')}>FAQs</button>
            <button className="footer__link" onClick={() => navigateTo('/about')}>About</button>
          </p>
        </footer>
      )}
    </>
  )
}
