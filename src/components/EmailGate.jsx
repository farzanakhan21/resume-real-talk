import { useState } from 'react'
import { motion } from 'framer-motion'

export default function EmailGate({ onSubmit, onClose, initialEmail = '' }) {
  const [email, setEmail] = useState(initialEmail)
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!email.trim() || !email.includes('@')) return setError('That doesn\'t look like an email address.')
    setError('')
    onSubmit(email.trim(), consent)
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        role="dialog" aria-modal="true" aria-label="Where should we send your roast?" className="modal"
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 16 }}
        transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
      >
        <button className="modal__close" onClick={onClose}>✕</button>
        <div className="modal__badge" style={{ background: 'var(--purple)' }}>almost there</div>
        <h2>Where should we send your roast?</h2>
        <p>Drop your email and we'll fire it straight to you. We only use it to send your report and anything about your purchase.</p>
        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <input
              className="input"
              aria-label="Email address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              autoFocus
              required
            />
          </div>
          <label style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 1rem', cursor: 'pointer', lineHeight: 1.5 }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: '0.2rem' }} />
            <span>Also send me occasional career tips and updates from not ur regular hr. Unsubscribe anytime.</span>
          </label>
          {error && <div className="error-msg" style={{ marginBottom: '1rem' }}>{error}</div>}
          <button type="submit" className="btn btn--primary" style={{ background: 'var(--purple)' }}>
            Roast me <span className="btn-arrow">→</span>
          </button>
        </form>
      </motion.div>
    </div>
  )
}
