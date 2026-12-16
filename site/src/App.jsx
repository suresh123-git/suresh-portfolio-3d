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

const last = stops.length - 1
const fromHash = () => {
  const i = stops.findIndex((s) => '#' + s.id === location.hash)
  return i < 0 ? 0 : i
}

export default function App() {
  const start = useRef(fromHash()).current
  const progress = useRef(start)
  const [target, setTarget] = useState(start)
  const [at, setAt] = useState(start) // the station the train stands at, or null while moving
  const [picked, setPicked] = useState(null) // index of the open item at the current station
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [webgl] = useState(hasWebGL)

  const go = useCallback((i, keepPlaying = false) => {
    const n = Math.max(0, Math.min(last, i))
    if (!keepPlaying) setPlaying(false)
    setPicked(null)
    setTarget((t) => {
      if (t !== n) setAt(null)
      return n
    })
  }, [])
  const step = useCallback((d) => setTarget((t) => {
    const n = Math.max(0, Math.min(last, t + d))
    if (n !== t) { setAt(null); setPicked(null); setPlaying(false) }
    return n
  }), [])

  const onReady = useCallback(() => setReady(true), [])

  const onArrive = useCallback((i) => {
    setAt(i)
    history.replaceState(null, '', '#' + stops[i].id)
  }, [])

  const onPick = useCallback((i, item) => {
    if (typeof item === 'string') {
      const links = { email: `mailto:${profile.email}`, linkedin: profile.linkedin, resume: profile.resume, github: profile.github }
      window.open(links[item], '_blank', 'noopener')
      return
    }
    setPlaying(false)
    if (i !== target) go(i)
    setPicked(item) // after go(), which clears it
  }, [go, target])

  // Auto ride: wait at each station, then move on; stop at the terminus.
  useEffect(() => {
    if (!playing || at === null) return
    if (at >= last) { setPlaying(false); return }
    const id = setTimeout(() => go(at + 1, true), 4500)
    return () => clearTimeout(id)
  }, [playing, at, go])

  // One station per gesture: wheel, swipe, keys.
  useEffect(() => {
    let lock = 0
    const gesture = (d) => {
      const now = performance.now()
      if (now < lock) return
      lock = now + 900
      step(d)
    }
    const onWheel = (e) => {
      if (e.target.closest?.('.panel')) return
      if (Math.abs(e.deltaY) > 12) gesture(e.deltaY > 0 ? 1 : -1)
    }
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea')) return
      if (['ArrowDown', 'ArrowRight', 'PageDown', ' ', 's', 'd'].includes(e.key)) { e.preventDefault(); gesture(1) }
      if (['ArrowUp', 'ArrowLeft', 'PageUp', 'w', 'a'].includes(e.key)) { e.preventDefault(); gesture(-1) }
      if (e.key === 'Escape') setPicked(null)
    }
    let t0 = null
    const onDown = (e) => { if (e.target.tagName === 'CANVAS') t0 = { x: e.clientX, y: e.clientY } }
    const onUp = (e) => {
      if (!t0) return
      const dx = e.clientX - t0.x
      const dy = e.clientY - t0.y
      t0 = null
      const d = Math.abs(dx) > Math.abs(dy) ? -dx : -dy
      if (Math.abs(d) > 50) gesture(d > 0 ? 1 : -1)
    }
    addEventListener('wheel', onWheel, { passive: true })
    addEventListener('keydown', onKey)
    addEventListener('pointerdown', onDown)
    addEventListener('pointerup', onUp)
    return () => {
      removeEventListener('wheel', onWheel)
      removeEventListener('keydown', onKey)
      removeEventListener('pointerdown', onDown)
      removeEventListener('pointerup', onUp)
    }
  }, [step])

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
        camera={{ fov: 40, near: 0.5, far: 600, position: [-20, 46, 46] }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.95 }}
      >
        <Suspense fallback={null}>
          <City stops={stops} progress={progress} target={target} onArrive={onArrive} onPick={onPick} onReady={onReady} reduce={reduceMotion} />
        </Suspense>
      </Canvas>
      <Overlay
        stops={stops}
        target={target}
        at={at}
        picked={picked}
        setPicked={setPicked}
        go={go}
        playing={playing}
        setPlaying={(v) => { setPlaying(v); if (v && at === last) go(0, true) }}
        ready={ready}
      />
    </>
  )
}
