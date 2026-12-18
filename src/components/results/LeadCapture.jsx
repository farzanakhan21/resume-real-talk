import { useState } from 'react'
import { motion } from 'framer-motion'
import { usePlan, priceLabel } from '../../usePlan'

const OFFERINGS = [
  { icon: '🔍', title: 'Hard Truth + Core Disconnect', desc: 'What\'s most likely holding you back - not what you want to hear, what you need to' },
  { icon: '✏️', title: 'Rewrite Suggestions', desc: 'Your weakest sections, plus rewrite studio (15 per report) for ready-to-edit versions' },
  { icon: '🎖️', title: 'Executive Presence Analysis', desc: 'Why you might be underselling seniority without realising it' },
  { icon: '✦', title: 'Hidden Competitive Advantages', desc: 'What makes you different that isn\'t coming through on paper' },
  { icon: '💼', title: 'LinkedIn Profile Rewrite', desc: 'Headline, about section, and experience framing - ready to paste' },
  { icon: '📈', title: '30-Day Visibility Sprint', desc: 'Exact moves, week by week, to get noticed before you even apply' },
  { icon: '🔁', title: 'Unlimited Roasts (Beta)', desc: 'Fix it, upload the new version, see your score move. Try different target roles' },
]

export default function LeadCapture({ onUpgrade }) {
  const plan = usePlan()
  const price = priceLabel(plan)
  const [promoCode, setPromoCode] = useState('')
  const [promoError, setPromoError] = useState('')

  const handlePay = async () => {
    setPromoError('')
    const err = await onUpgrade(promoCode)
    if (err) setPromoError(err)
  }

  return (
    <motion.div
      className="lead-capture-dark"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
    >
      <div className="lead-label">you've seen the problem. here's the fix.</div>
      <div className="lead-label">beta perk</div>
      <h2>Get roasted. Make changes. Get roasted again.</h2>
      <p className="lead-price-note">Enjoy {plan.generationWindowDays} days of unlimited full resume roasts during beta. One payment. No subscription.</p>
      <p className="lead-sub">
        You know something is off. The full report shows what's holding your resume back, why it matters to the people hiring, and what to change first.
      </p>

      <div className="lead-grid">
        {OFFERINGS.map(({ icon, title, desc }) => (
          <div key={title} className="lead-item">
            <div className="lead-item__icon">{icon}</div>
            <div className="lead-item__text">
              <strong>{title}</strong>
              {desc}
            </div>
          </div>
        ))}
      </div>

      {/* Promo code field */}
      <div style={{ marginBottom: '1rem' }}>
        <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(250,248,244,0.5)', marginBottom: '0.45rem' }}>
          Got a promo code?
        </label>
        <input
          className="input"
          style={{ background: 'rgba(250,248,244,0.08)', border: '2px solid rgba(250,248,244,0.15)', color: 'var(--text-on-dark)', fontSize: '0.9rem' }}
          value={promoCode}
          onChange={e => { setPromoCode(e.target.value); setPromoError('') }}
          placeholder="Enter code"
          autoComplete="off"
          spellCheck={false}
        />
        {promoError && (
          <p style={{ fontSize: '0.78rem', color: '#F87171', marginTop: '0.4rem', fontWeight: 600 }}>
            {promoError}
          </p>
        )}
      </div>

      <button className="btn--dark-primary" onClick={handlePay}>
        Unlock everything for {price} →
      </button>
      <p className="lead-price-note">
        One-time payment · No subscription · {plan.generationWindowDays} days unlimited roasts · each report online {plan.reportAccessDays} days, PDF yours to keep · beta offer · fair use: up to {plan.paceLimits.perHour} roasts an hour and {plan.paceLimits.perDay} a day, one at a time
      </p>
    </motion.div>
  )
}
