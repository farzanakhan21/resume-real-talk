import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

export default function PaywallModal({ email, onClose, onUpgrade, loading, onFindReports }) {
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
          className="modal"
          style={{ maxWidth: 520 }}
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
        >
          <button className="modal__close" onClick={onClose}>✕</button>
          <div className="modal__badge">you've been roasted before</div>
          <div className="modal__badge">beta pricing</div>
          <h2>Once is free. Twice is <s>$79</s> $29.99.</h2>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontFamily: 'var(--mono)' }}>
            price increases as the product grows.
          </p>
          <p>
            You've already had your free roast. Get a full roast of your resume - LinkedIn rewrite, 30-day visibility plan, rewrite suggestions and a PDF that's yours to keep.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.75rem' }}>
            {[
              { icon: '📄', text: 'Full analysis report - online for 90 days, PDF yours to keep' },
              { icon: '💼', text: 'LinkedIn profile rewrite - headline, about, experience' },
              { icon: '📈', text: '30-day visibility sprint - week-by-week action plan' },
              { icon: '🎯', text: '5 targeted rewrite suggestions with rewrite studio' },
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
              {loading ? 'Redirecting...' : 'Unlock for $29.99 AUD →'}
            </button>
            <button className="btn btn--ghost" onClick={onClose} style={{ flexShrink: 0 }}>
              Not now
            </button>
          </div>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.75rem', fontFamily: 'var(--mono)' }}>
            One-time payment · Secure checkout via Stripe · Instant access
          </p>
          <p style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.35rem' }}>
            Something not right with your report? Email farzana@noturregularhr.com and we'll fix it, re-run it or refund you.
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
