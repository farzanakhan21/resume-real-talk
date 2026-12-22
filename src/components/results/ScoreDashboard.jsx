import { scoreColor, scoreLabel } from '../../utils'
import AtsTooltip from './AtsTooltip'

const DIMENSIONS = [
  { key: 'atsCompatibility', label: 'ATS Compatibility', atsLabel: true },
  { key: 'executivePresence', label: 'Executive Presence' },
  { key: 'clarity', label: 'Clarity' },
  { key: 'strategicPositioning', label: 'Strategic Positioning' },
  { key: 'credibilitySignals', label: 'Credibility Signals' },
  { key: 'impactEvidence', label: 'Impact Evidence' },
  { key: 'industryTranslation', label: 'Industry Translation' },
]

export default function ScoreDashboard({ scores, isPaid }) {
  const overall = scores.overall
  const color = scoreColor(overall)

  return (
    <div className="card result-block">
      <div className={`score-hero${isPaid ? ' score-hero--full' : ''}`}>
        <div className="score-hero__read">
          <div>
          <div className="score-big-label">Overall Score</div>
          <div className="score-big" style={{ color }}>{overall}<span className="score-big__of">/100</span></div>
          <div className="score-big__label">{scoreLabel(overall)}</div>
          </div>
          {scores.brutalOneLiner && (
            <div className="score-brutal-liner">{scores.brutalOneLiner}</div>
          )}
        </div>
        <div className="score-hero__dims">
          <div className="score-dimensions">
            {DIMENSIONS.map(({ key, label, atsLabel }) => {
              const dim = scores[key]
              const sc = dim?.score ?? 0
              const c = scoreColor(sc)
              return (
                <div key={key} className="score-row">
                  <div className="score-dim">
                    <div className="score-dim__label">
                      {atsLabel ? <><AtsTooltip /> Compatibility</> : label}
                    </div>
                    <div className="score-dim__bar-wrap">
                      <div className="score-dim__bar" style={{ background: c, width: `${sc}%` }} />
                    </div>
                    <div className="score-dim__num" style={{ color: c }}>{sc}</div>
                  </div>
                  {isPaid && dim?.insight && (
                    <div className="score-dim__insight">{dim.insight}</div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
