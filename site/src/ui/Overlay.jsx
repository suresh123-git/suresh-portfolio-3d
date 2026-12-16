import { useState } from 'react'
import { build, profile } from '../data.js'

function Copy({ text }) {
  const [done, setDone] = useState(false)
  return (
    <button
      className="ghost"
      onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500) }, () => {})}
    >
      {done ? 'Copied' : 'Copy'}
    </button>
  )
}

function Contact() {
  return (
    <div className="contact">
      <a className="btn" href={`mailto:${profile.email}`}>Email</a>
      <a className="btn" href={profile.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
      <a className="btn" href={profile.resume} target="_blank" rel="noreferrer">Résumé</a>
      <a className="btn" href={profile.github} target="_blank" rel="noreferrer">GitHub</a>
      <p className="small">{profile.email}</p>
    </div>
  )
}

function Items({ stop, picked, setPicked }) {
  if (!stop.items.length) return null
  return (
    <ul className="items">
      {stop.items.map((it, i) => {
        const open = picked === i
        return (
          <li key={i} className={open ? 'open' : ''}>
            <button aria-expanded={open} onClick={() => setPicked(open ? null : i)}>
              <span>{it.tag}</span>
              <b>{it.price}</b>
            </button>
            {open && (
              <div className="detail">
                {it.role && <p className="small">{it.role}</p>}
                <p>{it.text}</p>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Panel({ stop, picked, setPicked }) {
  // on phones the panel opens as a short card; "Details" unfolds the rest (always open on wider screens)
  const [open, setOpen] = useState(picked !== null)
  return (
    <article className={`panel c-${stop.color} ${open || picked !== null ? 'open' : ''}`} aria-live="polite">
      <p className="kicker">{stop.kicker}</p>
      <h1>{stop.title}</h1>
      {stop.role && <p className="role">{stop.role}</p>}
      <button className="more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'Details'}</button>
      <div className="rest">
      <p>{stop.summary}</p>
      {stop.photos && (
        <div className="photos">
          {stop.photos.map((p) => (
            <figure key={p.src}>
              <img src={p.src} alt={p.caption} loading="lazy" />
              <figcaption>{p.caption}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <Items stop={stop} picked={picked} setPicked={setPicked} />
      {stop.link && (
        <p><a className="btn" href={stop.link.href} target="_blank" rel="noreferrer">{stop.link.label}</a></p>
      )}
      {stop.install && (
        <div className="code">
          <pre>{stop.install}</pre>
          <Copy text={stop.install} />
        </div>
      )}
      {stop.checkout && <Contact />}
      {stop.id === 'entrance' && (
        <div className="build">
          <h2>{build.title}</h2>
          <dl>
            {build.lines.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </div>
      )}
      </div>
    </article>
  )
}

export default function Overlay({ stops, target, at, picked, setPicked, go, step, playing, setPlaying, ready }) {
  const stop = stops[target]
  const next = stops[target + 1]
  const moving = at === null
  return (
    <>
      <header className="top">
        <a className="brand" href="#entrance" onClick={(e) => { e.preventDefault(); go(0) }}>
          <span className="logo">M</span> Suresh <small>Metro</small>
        </a>
        <nav>
          <a href={profile.resume} target="_blank" rel="noreferrer">Résumé</a>
          <a href={profile.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
          <a href={profile.portfolio} target="_blank" rel="noreferrer">Classic site</a>
        </nav>
      </header>

      {!moving && <Panel key={stop.id} stop={stop} picked={picked} setPicked={setPicked} />}

      <nav className="display" aria-label="Metro">
        <ol className="map">
          {stops.map((s, i) => (
            <li key={s.id} className={`${i === target ? 'here' : ''} ${i < target ? 'past' : ''} c-${s.color}`}>
              <button onClick={() => go(i)} aria-current={i === target ? 'location' : undefined} title={`${s.no} · ${s.label}`}>
                <i />
                <span>{s.label}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="board">
          <button className="arrow" onClick={() => step(-1)} disabled={target === 0} aria-label="Previous station">◀</button>
          <div className="slots" role="status">
            <div className={`slot c-${stop.color}`}>
              <span>{moving ? 'Next stop' : 'Now at'}</span>
              <b>{stop.no} · {stop.label}</b>
            </div>
            <div className="slot then">
              <span>{moving ? 'Then' : 'Next'}</span>
              <b>{next ? `${next.no} · ${next.label}` : 'End of the line'}</b>
            </div>
          </div>
          <button className="arrow go" onClick={() => step(1)} disabled={target === stops.length - 1} aria-label="Next station">▶</button>
          <button className="auto" aria-pressed={playing} onClick={() => setPlaying(!playing)}>
            {playing ? '❚❚ Pause' : '▶ Auto ride'}
          </button>
        </div>
        {!moving && <p className="hint">Drag the city to look around</p>}
      </nav>

      <div className={`loading ${ready ? 'done' : ''}`} aria-hidden={ready}>
        <div>
          <span className="logo big">M</span>
          <p>Building the city…</p>
        </div>
      </div>
    </>
  )
}
