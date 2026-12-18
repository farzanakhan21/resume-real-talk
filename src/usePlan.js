import { useEffect, useState } from 'react'

// Current offer from the server (price comes from Stripe). Falls back to the
// beta defaults so the UI never shows nothing.
const FALLBACK = { priceCents: 2999, currency: 'aud', generationWindowDays: 30, unlimited: true, reportAccessDays: 90, paceLimits: { perHour: 5, perDay: 10 }, rewritesPerReport: 15 }
let cache = null

export function usePlan() {
  const [plan, setPlan] = useState(cache || FALLBACK)
  useEffect(() => {
    if (cache) return
    fetch('/api/plan').then(r => r.json()).then(p => { if (p && p.priceCents) { cache = p; setPlan(p) } }).catch(() => {})
  }, [])
  return plan
}

export function priceLabel(plan) {
  const amount = (plan.priceCents / 100).toFixed(plan.priceCents % 100 ? 2 : 0)
  return `$${amount} ${String(plan.currency || 'aud').toUpperCase()}`
}
