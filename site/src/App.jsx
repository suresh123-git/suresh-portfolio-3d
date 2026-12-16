import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import City from './scene/City.jsx'
import Overlay from './ui/Overlay.jsx'
import { profile, stops } from './data.js'

const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

const COUNT = stops.length
const wrap = (i) => ((i % COUNT) + COUNT) % COUNT
const savedTheme = () => {
  try { const v = localStorage.getItem('metro-theme'); if (v) return v === 'night' } catch { /* private mode */ }
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches
}
const fromHash = () => {
  const i = stops.findIndex((s) => '#' + s.id === location.hash)
  return i < 0 ? 0 : i
}

export default function App() {
  const start = useRef(fromHash()).current
  // The line is a loop, so the ride position keeps counting past the last station (8 is the
  // Entrance again, one lap on); the station is the position modulo the number of stations.
  const progress = useRef(start)
  const [target, setTarget] = useState(start)
  const here = wrap(target)
  const [at, setAt] = useState(start) // the station the train stands at, or null while moving
  const [picked, setPicked] = useState(null) // index of the open item at the current station
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [cardOpen, setCardOpen] = useState(true)
  const [overview, setOverview] = useState(false)
  const [night, setNight] = useState(savedTheme)
  const [webgl] = useState(hasWebGL)

  useEffect(() => {
    document.documentElement.dataset.theme = night ? 'night' : 'day'
  }, [night])
  const toggleNight = useCallback(() => setNight((v) => {
    try { localStorage.setItem('metro-theme', v ? 'day' : 'night') } catch { /* private mode */ }
    return !v
  }), [])

  const moveBy = useCallback((d, keepPlaying) => {
    setOverview(false)
    setPicked(null)
    if (!keepPlaying) setPlaying(false)
    if (d === 0) return
    setAt(null)
    setTarget((t) => t + d)
  }, [])
  // go to station i the short way round the loop
  const go = useCallback((i, keepPlaying = false) => {
    let d = wrap(i - wrap(target))
    if (d > COUNT / 2) d -= COUNT
    moveBy(d, keepPlaying)
  }, [target, moveBy])
  const step = useCallback((d) => moveBy(d, false), [moveBy])
  // Start over: back to the Entrance (the short way round), with the card open and auto ride off
  const restart = useCallback(() => {
    setCardOpen(true)
    go(0)
  }, [go])

  const onReady = useCallback(() => setReady(true), [])

  const onArrive = useCallback((p) => {
    setAt(wrap(p))
    history.replaceState(null, '', '#' + stops[wrap(p)].id)
  }, [])

  const onPick = useCallback((i, item) => {
    if (typeof item === 'string') {
      const links = { email: `mailto:${profile.email}`, linkedin: profile.linkedin, resume: profile.resume, github: profile.github }
      window.open(links[item], '_blank', 'noopener')
      return
    }
    setPlaying(false)
    go(i)
    setCardOpen(true)
    setPicked(item) // after go(), which clears it
  }, [go])

  // Auto ride: wait at each station, then move on, round and round the loop.
  useEffect(() => {
    if (!playing || at === null) return
    const id = setTimeout(() => moveBy(1, true), 4500)
    return () => clearTimeout(id)
  }, [playing, at, moveBy])

  // Keyboard: the arrow keys ride one station, Escape closes an open item.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, button, a')) return
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
      if (e.key === 'Escape') { setPicked(null); setOverview(false) }
      if (e.key === 'Home') { e.preventDefault(); restart() }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [step, restart])

  if (!webgl) {
    return (
      <main className="nogl">
        <h1>Lingala Suresh</h1>
        <p>This 3D portfolio needs WebGL, which this browser has turned off.</p>
        <p><a href={profile.portfolio}>Open the classic portfolio</a></p>
      </main>
    )
  }

  return (
    <>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 40, near: 0.5, far: 2000, position: [-20, 300, 260] }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.95 }}
      >
        <Suspense fallback={null}>
          <City stops={stops} progress={progress} target={target} onArrive={onArrive} onPick={onPick} onReady={onReady} reduce={reduceMotion}
            cardOpen={cardOpen} overview={overview} isNight={night} />
        </Suspense>
      </Canvas>
      <Overlay
        stops={stops}
        here={here}
        at={at}
        picked={picked}
        setPicked={setPicked}
        go={go}
        step={step}
        playing={playing}
        setPlaying={(v) => { setPlaying(v); if (v) setOverview(false) }}
        ready={ready}
        cardOpen={cardOpen}
        setCardOpen={setCardOpen}
        overview={overview}
        setOverview={setOverview}
        night={night}
        toggleNight={toggleNight}
        restart={restart}
      />
    </>
  )
}
