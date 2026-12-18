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
    <div className="card result-block no-print" style={{ marginBottom: '1.5rem' }}>
      <div className="card-header" style={{ marginBottom: '1rem' }}>
        <div className="card-header__icon">📈</div>
        <div>
          <div className="card-header__title">Your roasts</div>
          <div className="card-header__sub">Every version you've uploaded - see what moved</div>
        </div>
      </div>
      <ol style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {reports.map((r, i) => {
          const prev = i > 0 ? reports[i - 1].score : null
          const delta = prev !== null && r.score !== null ? r.score - prev : null
          return (
            <li key={r.resultId} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.88rem', fontWeight: r.resultId === currentId ? 700 : 400 }}>
              <span style={{ fontFamily: 'var(--mono)', width: '3.2rem', color: 'var(--text-tertiary)' }}>{fmt(r.date)}</span>
              <span style={{ fontFamily: 'var(--mono)', fontWeight: 700, width: '2rem' }}>{r.score ?? '-'}</span>
              <span style={{ width: '2.6rem', fontFamily: 'var(--mono)', fontSize: '0.78rem', color: delta > 0 ? 'var(--green)' : delta < 0 ? 'var(--red)' : 'var(--text-tertiary)' }}>
                {delta === null ? '' : (delta > 0 ? `+${delta}` : delta)}
              </span>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.jobTitle}</span>
              {r.resultId !== currentId && <button className="link-button" onClick={() => onOpen(r.resultId)}>open</button>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
