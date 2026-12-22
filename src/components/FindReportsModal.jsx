import { useState } from 'react'
import { motion } from 'framer-motion'
import { apiJson } from '../utils'

// "Find my reports": emails the links to every report for an address.
// Same response whether or not the email has reports.
export default function FindReportsModal({ initialEmail = '', onClose }) {
  const [email, setEmail] = useState(initialEmail)
  const [status, setStatus] = useState('idle') // idle | sending | sent
  const [message, setMessage] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email.trim() || !email.includes('@')) return setMessage("That doesn't look like an email address.")
    setStatus('sending'); setMessage('')
    const { ok, json } = await apiJson('/api/access-link', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }),
    })
    if (ok) { setStatus('sent'); setMessage(json.message) } else { setStatus('idle'); setMessage(json.error) }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        role="dialog" aria-modal="true" aria-label="My reports" className="modal"
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 16 }}
        transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
      >
        <button className="modal__close" onClick={onClose} aria-label="Close">✕</button>
        <div className="modal__badge">my reports</div>
        <h2>Get your report links</h2>
        <p>Enter the email you used and we'll send you a link to every report, so you can open them on any device.</p>
        {status === 'sent' ? (
          <p style={{ fontWeight: 600 }}>{message}</p>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <input className="input" type="email" aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" autoFocus required />
            </div>
            {message && <div className="error-msg" style={{ marginBottom: '1rem' }}>{message}</div>}
            <button type="submit" className="btn btn--primary" disabled={status === 'sending'}>
              {status === 'sending' ? 'Sending...' : 'Email me my reports'} <span className="btn-arrow">→</span>
            </button>
          </form>
        )}
      </motion.div>
    </div>
  )
}
