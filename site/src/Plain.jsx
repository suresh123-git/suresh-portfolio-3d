import { useEffect, useState } from 'react'
import { build, profile, stops } from './data.js'
import Story from './ui/Story.jsx'

// The whole portfolio on one page, for readers in a hurry, slow phones and browsers without WebGL.
// It does not load three.js or any model.
export default function Plain({ reason }) {
  const [story, setStory] = useState(null)
  useEffect(() => {
    document.documentElement.dataset.theme = 'day'
    document.body.classList.add('plain-body')
    return () => document.body.classList.remove('plain-body')
  }, [])
  const h = profile.hiring
  return (
    <main className="plain">
      <header className="plain-top">
        <span className="logo">LS</span>
        <div>
          <h1>{profile.fullName}</h1>
          <p className="role">{stops[0].role}</p>
        </div>
      </header>
      {reason ? <p className="note">{reason}</p> : <p className="note">The text version. <a href="./">Ride the metro instead</a> for the 3D city.</p>}
      <section className="hiring">
        <p className="hiring-head"><i aria-hidden="true" /> {h.headline}</p>
        <ul>{h.details.map((d) => <li key={d}>{d}</li>)}</ul>
        <p className="hiring-links">
          <a className="btn" href={`mailto:${profile.email}`}>Email me</a>
          <a className="btn ghosted" href={profile.resume} target="_blank" rel="noreferrer">Résumé</a>
          <a className="btn ghosted" href={profile.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
          <a className="btn ghosted" href={profile.github} target="_blank" rel="noreferrer">GitHub</a>
        </p>
      </section>
      <nav className="plain-toc" aria-label="Sections">
        {stops.slice(1).map((s) => <a key={s.id} href={`#p-${s.id}`}>{s.label}</a>)}
      </nav>
      {stops.map((s) => (
        <section key={s.id} id={`p-${s.id}`} className={`plain-stop c-${s.color}`}>
          <p className="kicker">{s.kicker}</p>
          <h2>{s.title}</h2>
          {s.role && <p className="role">{s.role}</p>}
          <p>{s.summary}</p>
          {s.photos && (
            <div className="photos">
              {s.photos.map((p) => (
                <figure key={p.src}><img src={p.src} alt={p.caption} loading="lazy" /><figcaption>{p.caption}</figcaption></figure>
              ))}
            </div>
          )}
          {s.items.length > 0 && (
            <dl className="plain-items">
              {s.items.map((it) => (
                <div key={it.tag}>
                  <dt>{it.tag} <b>{it.price}</b></dt>
                  <dd>
                    {it.role && <span className="small">{it.role}<br /></span>}
                    {it.text}
                    {it.story && <><br /><button className="link" onClick={() => setStory({ story: it.story, color: s.color })}>Read the case study →</button></>}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {s.link && <p><a href={s.link.href} target="_blank" rel="noreferrer">{s.link.label}</a></p>}
          {s.install && <pre className="code"><code>{s.install}</code></pre>}
        </section>
      ))}
      <footer className="plain-foot">
        <p>{build.title}: {build.lines.map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>
        <p><a href="./">Ride the metro</a> · <a href={profile.portfolio} target="_blank" rel="noreferrer">Classic portfolio</a> · <a href={profile.store} target="_blank" rel="noreferrer">3D supermarket</a> · <a href={`mailto:${profile.email}`}>{profile.email}</a></p>
      </footer>
      {story && <Story story={story.story} color={story.color} onClose={() => setStory(null)} />}
    </main>
  )
}
