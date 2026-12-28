import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

// A case study: problem, design, a small flow diagram and the results, in a modal dialog.
export function Flow({ flow }) {
  return (
    <ol className="flow" aria-label="How it fits together">
      {flow.map((col, i) => (
        <li key={i} className="flow-col">
          {col.map((n) => {
            const [title, sub] = n.split('|')
            return (
              <span key={n} className="flow-node">
                <b>{title}</b>
                {sub && <small>{sub}</small>}
              </span>
            )
          })}
        </li>
      ))}
    </ol>
  )
}

export default function Story({ story, color, onClose }) {
  const ref = useRef()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal?.()
    return () => d?.open && d.close()
  }, [])
  return createPortal(
    <dialog ref={ref} className={`story c-${color}`} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-labelledby="story-title">
      <div className="story-in">
        <button className="hide" onClick={onClose} aria-label="Close the case study">×</button>
        <p className="kicker">{story.kicker}</p>
        <h1 id="story-title">{story.title}</h1>
        <h2>The problem</h2>
        {story.problem.map((t) => <p key={t}>{t}</p>)}
        <h2>The design</h2>
        <Flow flow={story.flow} />
        <ul className="design">{story.design.map((t) => <li key={t}>{t}</li>)}</ul>
        <h2>The result</h2>
        <dl className="results">
          {story.result.map(([k, v]) => (
            <div key={v}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
      </div>
    </dialog>,
    document.body,
  )
}
