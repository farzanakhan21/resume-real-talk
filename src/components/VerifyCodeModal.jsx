import { useState } from 'react'
import { motion } from 'framer-motion'
import { apiJson } from '../utils'

// Shown when a paying customer roasts on a device we haven't seen: we email
// a 6-digit code to prove it's really them (stops anyone who only knows
// their email from using their access).
export default function VerifyCodeModal({ email, onVerified, onClose }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [resent, setResent] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    const { ok, json } = await apiJson('/api/auth/verify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code }),
    })
    setBusy(false)
    if (ok) onVerified()
    else setError(json.error || "That code didn't match.")
  }

  const resend = async () => {
    await apiJson('/api/auth/send-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
    setResent(true)
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div className="modal" initial={{ opacity: 0, scale: 0.95, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 16 }} transition={{ duration: 0.25 }}>
        <button className="modal__close" onClick={onClose} aria-label="Close">✕</button>
        <div className="modal__badge">quick check</div>
        <h2>Is it really you?</h2>
        <p>You've got beta access on <strong>{email}</strong>. We've just emailed a 6-digit code there - pop it in and your roast starts straight away. You'll only need to do this once on this device.</p>
        <form onSubmit={submit} noValidate>
          <div className="field">
            <input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" autoFocus
              style={{ letterSpacing: '0.4em', fontSize: '1.3rem', textAlign: 'center' }} />
          </div>
          {error && <div className="error-msg" style={{ marginBottom: '1rem' }}>{error}</div>}
          <button type="submit" className="btn btn--primary" disabled={busy || code.length !== 6}>
            {busy ? 'Checking...' : 'Confirm and roast'} <span className="btn-arrow">→</span>
          </button>
        </form>
        <p style={{ fontSize: '0.8rem', marginTop: '1rem' }}>
          {resent ? 'New code sent - check your inbox (and spam).' : <>No email? <button className="link-button" onClick={resend}>Send a new code</button></>}
        </p>
      </motion.div>
    </div>
  )
}
