export default function LandingFooter({ onNavigate, onFindReports }) {
  const scrollToAbout = () => {
    if (window.location.pathname === '/') {
      const el = document.getElementById('lp-about')
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      onNavigate('/')
      setTimeout(() => {
        const el = document.getElementById('lp-about')
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 400)
    }
  }

  return (
    <footer className="lp-footer">
      <div className="lp-footer__inner">
        <div className="lp-footer__logo">
          <span className="rm-wordmark"><span className="rm-wordmark__n">n</span>urhr</span>
        </div>
        <div className="lp-footer__links">
          <button onClick={() => onNavigate('/faq')}>FAQs</button>
          <button onClick={scrollToAbout}>About</button>
          <button onClick={() => onNavigate('/privacy')}>Privacy</button>
          {onFindReports && <button onClick={onFindReports}>My reports</button>}
          <button onClick={() => onNavigate('/terms')}>Terms</button>
        </div>
        <div className="lp-footer__tag">
          Roast the resume. Not the human.
        </div>
      </div>
    </footer>
  )
}
