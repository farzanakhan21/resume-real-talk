import { useEffect, useState } from 'react'
import { apiJson } from '../../utils'

const fmt = (d) => new Date(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })

// Beta: a signed-in customer's roast history, so they can see their score move.
export default function YourRoasts({ currentId, onOpen }) {
  const [me, setMe] = useState(null)
  useEffect(() => { apiJson('/api/me').then(({ json }) => setMe(json)) }, [currentId])
  if (!me?.signedIn || !me.reports || me.reports.length < 2) return null
  const reports = [...me.reports].reverse() // oldest first
  return (
    <div className="rp-history no-print">
      <p className="rp-history__label">Your roasts</p>
      <ol className="rp-history__list">
        {reports.map((r) => {
          const label = r.comparison === 'comparable' && r.scoreChange !== null
            ? (r.scoreChange > 0 ? `+${r.scoreChange}` : String(r.scoreChange))
            : r.comparison === 'different_role' ? 'new role' : r.comparison === 'different_resume' ? 'new resume' : ''
          const tone = r.comparison === 'comparable' && r.scoreChange > 0 ? 'up' : r.comparison === 'comparable' && r.scoreChange < 0 ? 'down' : ''
          const current = r.resultId === currentId
          return (
            <li key={r.resultId} className={current ? 'is-current' : ''}>
              <button disabled={current} onClick={() => onOpen(r.resultId)} title={r.jobTitle}>
                <span className="rp-history__score">{r.score ?? '-'}</span>
                <span className="rp-history__body">
                  <span className="rp-history__role">{r.jobTitle}</span>
                  <span className="rp-history__date">{fmt(r.date)}{current ? ' · viewing' : ''}</span>
                </span>
                {label && <span className={`rp-history__delta rp-history__delta--${tone}`}>{label}</span>}
              </button>
            </li>
          )
        })}
      </ol>
      <p className="rp-history__note">Score changes compare versions of the same resume for the same role. A new role or a very different resume starts a fresh comparison.</p>
    </div>
  )
}
