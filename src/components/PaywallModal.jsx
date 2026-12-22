import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { usePlan, priceLabel } from '../usePlan'

export default function PaywallModal({ email, onClose, onUpgrade, loading, onFindReports }) {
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
    <AnimatePresence>
      <motion.div
        className="modal-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={e => e.target === e.currentTarget && onClose()}
      >
        <motion.div
          role="dialog" aria-modal="true" aria-label="Get the full report" className="modal"
          style={{ maxWidth: 520 }}
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
        >
          <button className="modal__close" onClick={onClose}>✕</button>
          <div className="modal__badge">you've been roasted before</div>
          <div className="modal__badge">beta perk</div>
          <h2>Get roasted. Make changes. Get roasted again.</h2>
          <p>
            You've had your free roast. Enjoy {plan.generationWindowDays} days of unlimited full resume roasts during beta. One payment. No subscription.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.75rem' }}>
            {[
              { icon: '🔁', text: `Unlimited full roasts for ${plan.generationWindowDays} days - upload new versions, test different target roles` },
              { icon: '📄', text: `Every roast is the full report: rewrite suggestions, LinkedIn rewrite, 30-day plan, plus ${plan.rewritesPerReport} rewrite studio requests per report` },
              { icon: '📈', text: 'Watch your score move between versions' },
              { icon: '🗂️', text: `Each report online for ${plan.reportAccessDays} days, PDF yours to keep` },
            ].map(({ icon, text }) => (
              <div key={text} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                <span style={{ flexShrink: 0 }}>{icon}</span>
                <span>{text}</span>
              </div>
            ))}
          </div>

          {/* Promo code field */}
          <div className="field" style={{ marginBottom: '1.25rem' }}>
            <label className="field__label" style={{ fontSize: '0.72rem' }}>Got a promo code?</label>
            <input
              className="input"
              aria-label="Promo code (optional)"
              style={{ fontSize: '0.9rem' }}
              value={promoCode}
              onChange={e => { setPromoCode(e.target.value); setPromoError('') }}
              placeholder="Enter code"
              autoComplete="off"
              spellCheck={false}
            />
            {promoError && (
              <p style={{ fontSize: '0.78rem', color: 'var(--red)', marginTop: '0.4rem', fontWeight: 600 }}>
                {promoError}
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              className="btn btn--primary"
              style={{ flex: 1, minWidth: 180 }}
              onClick={handlePay}
              disabled={loading}
            >
              {loading ? 'Redirecting...' : `Unlock for ${price} →`}
            </button>
            <button className="btn btn--ghost" onClick={onClose} style={{ flexShrink: 0 }}>
              Not now
            </button>
          </div>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.75rem', fontFamily: 'var(--mono)' }}>
            One-time payment · No subscription · Secure checkout via Stripe · Fair use: up to {plan.paceLimits.perHour} roasts an hour and {plan.paceLimits.perDay} a day, one at a time
          </p>
          <p style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.35rem' }}>
            Beta offer - it may change after beta, but what you buy stays yours. Something not right with your report? Email farzana@noturregularhr.com and we'll put it right - including a refund where that's your right.
          </p>
          {onFindReports && (
            <p style={{ fontSize: '0.75rem', marginTop: '0.5rem' }}>
              Already paid? <button className="link-button" onClick={onFindReports}>Email me my reports</button>
            </p>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
