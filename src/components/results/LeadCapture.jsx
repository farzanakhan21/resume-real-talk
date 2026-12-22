import { useState } from 'react'
import { usePlan, priceLabel } from '../../usePlan'

const OFFERINGS = [
  ['The hard truth, in full', 'What recruiters actually see, the signals you\'re sending and where your experience gets lost'],
  ['Rewrites, before and after', 'Your weakest lines rewritten, plus the rewrite studio (15 per report)'],
  ['Executive presence and hidden advantages', 'Whether you read at the level you\'re aiming for, and what isn\'t coming through'],
  ['LinkedIn rewrite and positioning', 'Headline, about section and the words to own, ready to paste'],
  ['Networking and a 30-day plan', 'Who to contact, what to say, and the moves week by week'],
  ['Unlimited roasts during beta', 'Fix it, upload the new version, see your score move. Try different target roles'],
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
    <section className="up lead-capture-dark">
      <div className="up__intro">
        <p className="up__kicker">Beta offer</p>
        <h2 className="up__title">Get roasted. Make changes. Get roasted again.</h2>
        <p className="up__lede">You've seen the problem. The full report shows what's holding your resume back, why it matters to the people hiring, and exactly what to change first.</p>
      </div>
      <div className="up__grid">
        <ul className="up__list">
          {OFFERINGS.map(([title, desc]) => (
            <li key={title}><b>{title}</b><span>{desc}</span></li>
          ))}
        </ul>
        <div className="up__buy">
          <div className="up__price">{price}</div>
          <p className="up__price-sub">One payment. No subscription.</p>
          <p className="up__terms">{plan.generationWindowDays} days of unlimited full roasts. Each report online {plan.reportAccessDays} days, PDF yours to keep.</p>
          <label className="up__promo-label" htmlFor="promo">Promo code (optional)</label>
          <input
            id="promo"
            className="input"
            value={promoCode}
            onChange={e => { setPromoCode(e.target.value); setPromoError('') }}
            placeholder="Enter code"
            autoComplete="off"
            spellCheck={false}
          />
          {promoError && <p className="up__error" role="alert">{promoError}</p>}
          <button className="rm-btn rm-btn--primary up__cta btn--dark-primary" onClick={handlePay}>
            Unlock everything for {price}
          </button>
          <p className="up__fine">Beta offer, which may change for future purchases. Fair use: up to {plan.paceLimits.perHour} roasts an hour and {plan.paceLimits.perDay} a day, one at a time.</p>
        </div>
      </div>
    </section>
  )
}
