export default function RewriteSuggestions({ data, onRewrite, resultId, rewritesLeft }) {
  return (
    <div className="rw">
      {typeof rewritesLeft === 'number' && (
        <p className="rw__meta">Rewrite studio: {rewritesLeft} rewrite{rewritesLeft === 1 ? '' : 's'} left for this report. Each gives you four ready-to-edit versions.</p>
      )}
      {data?.map((item, i) => (
        <article key={i} className="rw-item">
          <header className="rw-item__head">
            <div>
              <h3 className="rw-item__section">{item.section}</h3>
              {item.issue && <p className="rw-item__issue">{item.issue}</p>}
            </div>
            <button
              className="btn--outline-amber"
              disabled={rewritesLeft === 0}
              onClick={() => onRewrite({ resultId, index: i, section: item.section })}
            >
              Open in rewrite studio
            </button>
          </header>
          <div className="rm-ba">
            <div className="rm-ba__col rm-ba__col--before">
              <span>Before</span>
              <p>{item.originalText}</p>
            </div>
            <div className="rm-ba__col rm-ba__col--after">
              <span>After</span>
              <p>{item.direction}</p>
            </div>
          </div>
          {item.whyItHurts && <p className="rw-item__why"><b>Why it hurts:</b> {item.whyItHurts}</p>}
        </article>
      ))}
    </div>
  )
}
