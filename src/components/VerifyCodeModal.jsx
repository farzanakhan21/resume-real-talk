import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { apiJson } from '../utils'

// Confirms the person controls the purchase email before account features
// (repeat roasts, unlocking reports with beta access). Paying never does this
// on its own. who = { email } or { resultId, maskedEmail }.
export default function VerifyCodeModal({ who, reason = 'roast', autoSend = false, onVerified, onClose }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [resent, setResent] = useState(false)
  const shown = who.email || who.maskedEmail || 'your email'
  const target = who.email ? { email: who.email } : { resultId: who.resultId }

  const send = () => apiJson('/api/auth/send-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(target) })
  useEffect(() => { if (autoSend) send() // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    const { ok, json } = await apiJson('/api/auth/verify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...target, code }),
    })
    setBusy(false)
    if (ok) onVerified()
    else setError(json.error || "That code didn't match.")
  }

  const intro = reason === 'payment'
    ? <>Payment confirmed. To switch on your 30 days of unlimited roasts on this device, enter the 6-digit code we've emailed to <strong>{shown}</strong>. You only need to do this once per device.</>
    : reason === 'unlock'
      ? <>This report belongs to an account with beta access. We've emailed a 6-digit code to <strong>{shown}</strong> - enter it to unlock this report at no charge.</>
      : <>You've got beta access on <strong>{shown}</strong>. We've just emailed a 6-digit code there - pop it in and your roast starts straight away. You'll only need to do this once on this device.</>

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div role="dialog" aria-modal="true" aria-label="Confirm your email" className="modal" initial={{ opacity: 0, scale: 0.95, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 16 }} transition={{ duration: 0.25 }}>
        <button className="modal__close" onClick={onClose} aria-label="Close">✕</button>
        <div className="modal__badge">quick check</div>
        <h2>{reason === 'payment' ? 'One last step' : 'Is it really you?'}</h2>
        <p>{intro}</p>
        <form onSubmit={submit} noValidate>
          <div className="field">
            <input className="input" aria-label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" autoFocus
              aria-label="6-digit code" style={{ letterSpacing: '0.4em', fontSize: '1.3rem', textAlign: 'center' }} />
          </div>
          {error && <div className="error-msg" role="alert" style={{ marginBottom: '1rem' }}>{error}</div>}
          <button type="submit" className="btn btn--primary" disabled={busy || code.length !== 6}>
            {busy ? 'Checking...' : reason === 'roast' ? 'Confirm and roast' : 'Confirm'} <span className="btn-arrow">→</span>
          </button>
        </form>
        <p style={{ fontSize: '0.8rem', marginTop: '1rem' }}>
          {resent ? 'New code sent - check your inbox (and spam).' : <>No email? <button className="link-button" onClick={async () => { await send(); setResent(true) }}>Send a new code</button></>}
          {reason === 'payment' && <><br />Your report is ready either way - you can close this and do it later.</>}
        </p>
      </motion.div>
    </div>
  )
}
