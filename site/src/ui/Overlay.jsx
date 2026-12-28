import { useEffect, useRef, useState } from 'react'
import { build, cities, cityOf, cityStop, firstStop, profile } from '../data.js'
import Story, { Flow } from './Story.jsx'

/* global __BUILD_DATE__ */
const updated = typeof __BUILD_DATE__ === 'undefined' ? null : new Date(__BUILD_DATE__)

// Sound and the links. On wide screens they sit in the top bar; on phones they fold into a ☰ menu.
function Extras({ sound, toggleSound, weather, nextWeather }) {
  const [open, setOpen] = useState(false)
  const ref = useRef()
  useEffect(() => {
    if (!open) return
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div className="extras-wrap" ref={ref}>
      <button className="pill menu-btn" aria-expanded={open} aria-controls="extras" aria-label="More: weather, sound, résumé, LinkedIn, 3D supermarket, skip the ride" onClick={() => setOpen(!open)}>
        {open ? '×' : '☰'}
      </button>
      <div id="extras" className={`extras ${open ? 'open' : ''}`}>
        <button className="pill" onClick={nextWeather} aria-label={NEXT_WEATHER[weather].to} title={NEXT_WEATHER[weather].to}>
          {NEXT_WEATHER[weather].icon}<span className="menu-text"> {NEXT_WEATHER[weather].to}</span><span className="bar-text"> {NEXT_WEATHER[weather].label}</span>
        </button>
        <button className={`pill ${sound ? 'on' : ''}`} aria-pressed={sound} onClick={toggleSound} aria-label="Train sounds" title={sound ? 'Train sounds are on' : 'Train sounds are off'}>
          ♪<span className="menu-text"> Sound {sound ? 'on' : 'off'}</span><span className="bar-text"> Sound</span>
        </button>
        <a href={profile.resume} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>Résumé</a>
        <a href={profile.linkedin} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>LinkedIn</a>
        <a className="wide-only" href={profile.store} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>3D supermarket ↗</a>
        <a href={profile.portfolio} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>Classic site ↗</a>
      </div>
    </div>
  )
}

// "Open to roles": at the Entrance and the Checkout
function Hiring() {
  const h = profile.hiring
  return (
    <section className="hiring" aria-label="Open to roles">
      <p className="hiring-head"><i aria-hidden="true" /> {h.headline}</p>
      <ul>{h.details.map((d) => <li key={d}>{d}</li>)}</ul>
      <p className="hiring-links">
        <a className="btn" href={`mailto:${profile.email}`}>Email me</a>
        <a className="btn ghosted" href={profile.resume} target="_blank" rel="noreferrer">Résumé</a>
      </p>
    </section>
  )
}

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

function Contact({ restart }) {
  return (
    <div className="contact">
      <button className="btn again" onClick={restart}>↺ Ride again from the start</button>
      <a className="btn" href={`mailto:${profile.email}`}>Email</a>
      <a className="btn" href={profile.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
      <a className="btn" href={profile.resume} target="_blank" rel="noreferrer">Résumé</a>
      <a className="btn" href={profile.github} target="_blank" rel="noreferrer">GitHub</a>
      <p className="small">{profile.email}</p>
    </div>
  )
}

function Items({ stop, picked, setPicked, onFocusItem }) {
  const [story, setStory] = useState(null)
  if (!stop.items.length) return null
  return (
    <ul className="items">
      {stop.items.map((it, i) => {
        const open = picked === i
        return (
          <li key={i} className={open ? 'open' : ''}>
            <button aria-expanded={open} onClick={() => setPicked(open ? null : i)}
              onFocus={() => onFocusItem(i)} onBlur={() => onFocusItem(null)} onMouseEnter={() => onFocusItem(i)} onMouseLeave={() => onFocusItem(null)}>
              <span>{it.tag}</span>
              <b>{it.price}</b>
            </button>
            {open && (
              <div className="detail">
                {it.role && <p className="small">{it.role}</p>}
                <p>{it.text}</p>
                {it.story && <button className="btn story-open" onClick={() => setStory(it.story)}>Read the case study →</button>}
              </div>
            )}
          </li>
        )
      })}
      {story && <Story story={story} color={stop.color} onClose={() => setStory(null)} />}
    </ul>
  )
}

// The way to the station's city, on its card
function CityLink({ city, visit, busy, failed, loaded }) {
  return (
    <div className="city-link">
      <button className="btn" onClick={() => visit(city)} aria-disabled={busy}>
        {busy ? (loaded < 1 ? `Opening the line… ${Math.round(loaded * 100)}%` : 'Getting the city ready…') : failed ? 'Try the city again' : 'Explore this city →'}
      </button>
      <p className="small" role="status">{failed ? 'The city didn’t arrive. Check your connection and try again.' : `Optional: cross the bridge for ${city.about} in three stops.`}</p>
    </div>
  )
}

function Photos({ photos }) {
  return (
    <div className="photos">
      {photos.map((p) => (
        <figure key={p.src}>
          <img src={p.src} alt={p.caption} loading="lazy" />
          <figcaption>{p.caption}</figcaption>
        </figure>
      ))}
    </div>
  )
}

function Install({ text }) {
  return (
    <div className="code">
      <pre>{text}</pre>
      <Copy text={text} />
    </div>
  )
}

// One stop of a city: a part of its story, in words
function CityPanel({ n, color, onHide, openCity, leave }) {
  const [open, setOpen] = useState(false)
  const city = cityOf(n)
  const stop = cityStop(n)
  const k = city.stops.indexOf(stop)
  const next = city.stops[k + 1]
  return (
    <article id="card" tabIndex={-1} className={`panel c-${color} ${open ? 'open' : ''}`} aria-live="polite">
      <button className="hide" onClick={onHide} aria-label="Hide the card" title="Hide card">›</button>
      <p className="kicker">{city.label} · Stop {k + 1} of {city.stops.length}</p>
      <h1>{stop.title}</h1>
      <button className="more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'Details'}</button>
      <div className="rest">
        {stop.text?.map((t) => <p key={t}>{t}</p>)}
        {stop.flow && <Flow flow={stop.flow} />}
        {stop.list && <ul className="design">{stop.list.map((t) => <li key={t}>{t}</li>)}</ul>}
        {stop.result && <dl className="results">{stop.result.map(([k, v]) => <div key={v}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        {stop.photos && <Photos photos={stop.photos} />}
        {stop.link && <p><a className="btn" href={stop.link.href} target="_blank" rel="noreferrer">{stop.link.label}</a></p>}
        {stop.install && <Install text={stop.install} />}
      </div>
      <p className="city-next">
        {next && <button className="btn" onClick={() => openCity(n + 1)}>Next: {next.title} →</button>}
        <button className="btn ghosted" onClick={leave}>← Back to the island</button>
      </p>
    </article>
  )
}

function Panel({ stop, picked, setPicked, onHide, restart, onFocusItem, cityLink }) {
  // on phones the panel opens as a short card; "Details" unfolds the rest (always open on wider screens)
  const [open, setOpen] = useState(picked !== null)
  return (
    <article id="card" tabIndex={-1} className={`panel c-${stop.color} ${open || picked !== null ? 'open' : ''}`} aria-live="polite">
      <button className="hide" onClick={onHide} aria-label="Hide the station card" title="Hide card">›</button>
      <p className="kicker">{stop.kicker}</p>
      <h1>{stop.title}</h1>
      {stop.role && <p className="role">{stop.role}</p>}
      {cityLink}
      <button className="more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'Details'}</button>
      <div className="rest">
      <p>{stop.summary}</p>
      {stop.photos && <Photos photos={stop.photos} />}
      {(stop.id === 'entrance' || stop.checkout) && <Hiring />}
      <Items stop={stop} picked={picked} setPicked={setPicked} onFocusItem={onFocusItem} />
      {stop.link && (
        <p><a className="btn" href={stop.link.href} target="_blank" rel="noreferrer">{stop.link.label}</a></p>
      )}
      {stop.install && <Install text={stop.install} />}
      {stop.checkout && <Contact restart={restart} />}
      {stop.id === 'entrance' && <p className="small">Prefer to read? Open the <a href={profile.portfolio} target="_blank" rel="noreferrer">classic site</a>, or <a href={profile.store} target="_blank" rel="noreferrer">walk the same career through a 3D supermarket</a>.</p>}
      {stop.id === 'entrance' && (
        <div className="build">
          <h2>{build.title}</h2>
          <dl>
            {build.lines.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
            {updated && (
              <div><dt>Last updated</dt><dd>{updated.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
            )}
          </dl>
        </div>
      )}
      </div>
    </article>
  )
}

// The time-of-day button names what a press brings, by the current mode (day, sunset, night)
const SunsetIcon = (
  <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" style={{ verticalAlign: '-1px' }}>
    <path d="M1 11h14M4 8a4 4 0 0 1 8 0zM8 1v1M2 3.5l.8.7M14 3.5l-.8.7" />
  </svg>
)
const NEXT_MODE = [
  { icon: SunsetIcon, label: 'Sunset' },
  { icon: '☾', label: 'Night' },
  { icon: '☀', label: 'Day' },
]

// The weather button likewise: from clear, rain and snow
const icon = (d) => (
  <svg className="icon" width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)
const CLOUD = 'M4.5 8.5a3 3 0 0 1 0-6 3.8 3.8 0 0 1 7-.2 3.1 3.1 0 0 1 0 6.2z'
const NEXT_WEATHER = [
  { icon: icon(`${CLOUD}M5 11l-.8 2M8.4 11l-.8 2M11.8 11l-.8 2`), label: 'Rain', to: 'Switch to rain' },
  { icon: icon('M8 1v12M2.8 4l10.4 6M13.2 4L2.8 10M6.4 2L8 3.4 9.6 2M6.4 12L8 10.6 9.6 12'), label: 'Snow', to: 'Switch to snow' },
  { icon: icon('M4.5 12.5a3 3 0 0 1 0-6 3.8 3.8 0 0 1 7-.2 3.1 3.1 0 0 1 0 6.2zM12 1v.6M8.6 2.2l.4.5M15.2 2.4l-.5.4'), label: 'Clear', to: 'Switch to clear weather' },
]

export default function Overlay({ stops, here, at, picked, setPicked, go, step, playing, setPlaying, ready, loaded, failed, retry, sound, toggleSound, tip, hideTip, cardOpen, setCardOpen, overview, setOverview, lakeside, setLakeside, mode, nextMode, weather, nextWeather, restart, onFocusItem, city, openCity, visit, cityBusy, cityFailed, cityLoaded }) {
  const inCity = city > 0
  const town = cityOf(city)
  const line = inCity ? town.stops : stops // the stops on the map
  const now = inCity ? line.indexOf(cityStop(city)) : here
  const stop = inCity ? { ...line[now], color: stops[here].color } : stops[here]
  const next = inCity ? line[now + 1] || stops[here] : stops[(here + 1) % stops.length]
  const way = !inCity && cities.find((c) => c.from === stop.id) // this station's city, if it has one
  const leave = () => go(here) // home over the bridge
  const moving = at === null
  return (
    <>
      <button className="skip" onClick={() => { setCardOpen(true); requestAnimationFrame(() => document.getElementById('card')?.focus()) }}>Skip to the station details</button>
      <header className="top">
        <a className="brand" href="#entrance" onClick={(e) => { e.preventDefault(); restart() }}>
          <span className="logo">LS</span> Suresh <small>Metro</small>
        </a>
        <nav>
          {(here !== 0 || overview) && (
            <button className="pill" onClick={restart} title="Ride back to the Entrance" aria-label="Start over">↺<span className="pill-text"> Start over</span></button>
          )}
          <button className={`pill ${overview ? 'on' : ''}`} aria-pressed={overview} onClick={() => setOverview(!overview)}>
            {overview ? 'Back to station' : 'Whole city'}
          </button>
          <button className="pill" onClick={nextMode} aria-label={`Switch to ${NEXT_MODE[mode].label.toLowerCase()}`} title={`Switch to ${NEXT_MODE[mode].label.toLowerCase()}`}>
            {NEXT_MODE[mode].icon}<span className="pill-text"> {NEXT_MODE[mode].label}</span>
          </button>
          <Extras sound={sound} toggleSound={toggleSound} weather={weather} nextWeather={nextWeather} />
        </nav>
      </header>

      {!moving && !overview && cardOpen && inCity && <CityPanel key={stop.id} n={city} color={stop.color} onHide={() => setCardOpen(false)} openCity={openCity} leave={leave} />}
      {!moving && !overview && cardOpen && !inCity && <Panel key={stop.id} stop={stop} picked={picked} setPicked={setPicked} onHide={() => setCardOpen(false)} restart={restart} onFocusItem={onFocusItem}
        cityLink={way && <CityLink city={way} visit={visit} busy={cityBusy === way.from} failed={cityFailed === way.from} loaded={cityLoaded} />} />}
      {!moving && !overview && !cardOpen && (
        <button className={`tab c-${stop.color}`} onClick={() => setCardOpen(true)}>
          <span>‹</span> {stop.no} · {stop.label}
        </button>
      )}

      <nav className={`display ${lakeside ? 'at-lake' : ''}`} aria-label="Metro">
        <div className="trips">
        {overview && ready && (
          <button className="pill lakeside" aria-pressed={lakeside} onClick={() => setLakeside(!lakeside)}>
            {lakeside ? 'Back to the whole city' : 'Lakeside view'}
          </button>
        )}
        {overview && ready && !lakeside && cities.map((c) => (
          <button key={c.from} className="pill lakeside" onClick={() => visit(c)}>{c.label} →</button>
        ))}
        </div>
        <ol className="map">
          {inCity && (
            <li className={`c-${stop.color}`}><button onClick={leave} title="Back to the island" aria-label="Back to the island"><i /><span>Island</span></button></li>
          )}
          {line.map((s, i) => (
            <li key={s.id} className={`${i === now ? 'here' : ''} c-${s.color || stop.color}`}>
              <button onClick={() => (inCity ? openCity(firstStop(town) + i) : go(i))} aria-current={i === now ? 'location' : undefined} title={`${s.no} · ${s.label}`} aria-label={`${s.no} · ${s.label}`}>
                <i />
                <span>{s.label}</span>
              </button>
            </li>
          ))}
          {!inCity && <li className="loop" aria-hidden="true"><span>↻</span></li>}
        </ol>
        {tip && (
          <div className="tip" role="note">
            <span>Press <b>▶</b> to ride to the next chapter<span className="tip-more">, or <b>Auto</b> for the whole tour</span>.</span>
            <button onClick={hideTip} aria-label="Dismiss the tip">×</button>
          </div>
        )}
        <div className="board">
          <button className="arrow" onClick={() => step(-1)} aria-label="Previous station">◀</button>
          <div className="slots" role="status">
            <div className={`slot c-${stop.color}`}>
              <span>{overview ? 'Train at' : moving ? 'Next stop' : 'Now at'}</span>
              <b>{stop.no} · {stop.label}</b>
            </div>
            <div className="slot then">
              <span>{moving ? 'Then' : 'Next'}</span>
              <b>{next.no} · {next.label}{!inCity && here === stops.length - 1 ? ' ↻' : ''}</b>
            </div>
          </div>
          <button className="arrow go" onClick={() => step(1)} aria-label="Next station">▶</button>
          {inCity ? <button className="auto" onClick={leave} aria-label="Back to the island">↩<span className="auto-label"> Back to island</span><span className="auto-short"> Island</span></button> : <button className="auto" aria-pressed={playing} aria-label={playing ? 'Pause the ride' : 'Auto ride'} onClick={() => setPlaying(!playing)}>
            {playing ? '❚❚' : '▶'}<span className="auto-label">{playing ? ' Pause' : ' Auto ride'}</span><span className="auto-short">{playing ? '' : ' Auto'}</span>
          </button>}
        </div>
        {!moving && <p className="hint">{lakeside ? 'Drag to look across the lake' : overview ? 'Drag to turn the city · pick a station to ride there' : 'Drag the city to look around'}</p>}
      </nav>

      <div className={`loading ${ready ? 'done' : ''}`} aria-hidden={ready}>
        <div>
          <span className="logo big">LS</span>
          {failed ? (
            <>
              <p>The city didn’t arrive. Check your connection and try again.</p>
              <p className="retry">
                <button className="btn" onClick={retry}>Try again</button>
                <a className="btn ghosted" href={profile.portfolio} target="_blank" rel="noreferrer">Open the classic site</a>
              </p>
            </>
          ) : (
            <>
              <p>Building the city…</p>
              <div className="bar" role="progressbar" aria-label="Loading the city" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(loaded * 100)}>
                <i style={{ width: `${Math.max(4, loaded * 100)}%` }} />
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
