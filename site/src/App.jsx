import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import City from './scene/City.jsx'
import Overlay from './ui/Overlay.jsx'
import { cityOf, cityStop, cityStopFor, firstStop, profile, stationFor, stops } from './data.js'
import { MODES, TONE } from './scene/daylight.js'
import { WEATHER } from './scene/weather.js'
import { getModel, onProgress, progressOf } from './scene/model.js'
import { modelsFor } from './scene/files.js'
import { announceHere, announceNext, chime, setSound, soundOn, setRain, startRumble, stopRumble, voiceStations } from './sound.js'

voiceStations(stops.map((s) => s.id))

// phones and tablets that can't keep up drop to 1.5 pixels per point, still sharp enough to read
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

const COUNT = stops.length
const wrap = (i) => ((i % COUNT) + COUNT) % COUNT
// the time of day: an index into MODES (day, sunset, night)
const savedTheme = () => {
  try { const i = MODES.indexOf(localStorage.getItem('metro-theme')); if (i >= 0) return i } catch { /* private mode */ }
  return MODES.length - 1 // a first visit opens at night
}
const seenTip = () => {
  try { return localStorage.getItem('metro-tip') === 'seen' } catch { return false }
}
const fromHash = () => stops.indexOf(stationFor(location.hash))
const blockOf = (city) => stops.findIndex((s) => s.id === city.from)
// a city borrows its materials from the first ones
const cityBase = (city) => ['kit', 'block01', ...(city.from === 'akrivia' ? [] : [city.from])]
const cityModels = (city) => [...cityBase(city), `${city.from}city`]

export default function App() {
  const start = useRef(fromHash()).current
  const startCity = useRef(cityStopFor(location.hash)).current
  const cityAsked = useRef(new Set())
  // The line is a loop, so the ride position keeps counting past the last station (8 is the
  // Entrance again, one lap on); the station is the position modulo the number of stations.
  const progress = useRef(start)
  const [target, setTarget] = useState(start)
  const targetRef = useRef(start) // the latest target, for announcing the next station at once
  targetRef.current = target
  const here = wrap(target)
  const [at, setAt] = useState(start) // the station the train stands at, or null while moving
  const [picked, setPicked] = useState(null) // index of the open item at the current station
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  const [warm, setWarm] = useState(false) // the first models are in; the GPU gets ready, then the page shows
  const onWarm = useCallback(() => setReady(true), [])
  const [loaded, setLoaded] = useState(0) // 0..1, the models the first view needs
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [low, setLow] = useState(() => /[?&]lite\b/.test(window.location.search)) // ?lite forces the lighter picture
  const [sound, setSoundState] = useState(soundOn)
  const [tip, setTip] = useState(() => !seenTip())
  const [focusItem, setFocusItem] = useState(null) // the card item under the pointer or keyboard focus
  const [cardOpen, setCardOpen] = useState(true)
  // a visit opens on the whole city, unless its link names a station (such as #stack)
  const [overview, setOverview] = useState(() => location.hash.slice(1) !== stationFor(location.hash).id && !cityStopFor(location.hash))
  // the cities across the water: the number of the stop the train is at or riding to (0: it is on the island)
  const branch = useRef(0)
  const [city, setCity] = useState(0)
  const cityRef = useRef(0)
  cityRef.current = city
  const [cityWant, setCityWant] = useState(0) // asked for, while the city is still on its way
  const cityWantRef = useRef(0)
  cityWantRef.current = cityWant
  const [citiesOpen, setCitiesOpen] = useState([]) // whose models are here, by station
  const [citiesUp, setCitiesUp] = useState([]) // and ready to be seen
  const [citiesSeen, setCitiesSeen] = useState([]) // the one the train is in, and the one it is leaving
  const [cityLoaded, setCityLoaded] = useState(0)
  const [cityFailed, setCityFailed] = useState(null) // the station whose city didn't arrive
  const onCityReady = useCallback((id) => setCitiesUp((l) => [...l, id]), [])
  // the low view across the lake, opened from the whole-city view
  const [lakeside, setLakeside] = useState(false)
  useEffect(() => { if (!overview) setLakeside(false) }, [overview])
  const lakesideRef = useRef(false)
  lakesideRef.current = lakeside
  const [mode, setMode] = useState(savedTheme)

  // The first view needs the train and the station the visit starts at (about 2.6 MB, already on their
  // way: see main.jsx); the rest of the city follows in the background once the page is up.
  useEffect(() => {
    const names = ['train', ...modelsFor(stops[start].id)]
    let live = true
    const off = onProgress(() => live && setLoaded(progressOf(names)))
    setFailed(false)
    Promise.all(names.map((n) => getModel(n))).then(
      () => live && setWarm(true),
      () => live && setFailed(true),
    )
    return () => { live = false; off() }
  }, [start, attempt])
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const toggleSound = useCallback(() => setSoundState((v) => { setSound(!v); return !v }), [])
  const hideTip = useCallback(() => {
    setTip(false)
    try { localStorage.setItem('metro-tip', 'seen') } catch { /* private mode */ }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = MODES[mode]
  }, [mode])
  const nextMode = useCallback(() => setMode((m) => {
    const next = (m + 1) % MODES.length
    try { localStorage.setItem('metro-theme', MODES[next]) } catch { /* private mode */ }
    return next
  }), [])

  // every visit starts in clear weather
  const [weather, setWeather] = useState(0)
  const nextWeather = useCallback(() => setWeather((w) => (w + 1) % WEATHER.length), [])
  useEffect(() => { setRain(WEATHER[weather] === 'rain') }, [weather])

  const moveBy = useCallback((d, keepPlaying) => {
    setOverview(false)
    setPicked(null)
    setFocusItem(null)
    if (!keepPlaying) setPlaying(false)
    setCityWant(0)
    const home = cityRef.current > 0
    if (home) { setCity(0); cityRef.current = 0 }
    if (d === 0 && !home) return
    hideTip()
    setAt(null)
    setTarget((t) => t + d)
    startRumble()
    announceNext(stops[wrap(targetRef.current + d)].id)
    targetRef.current += d
  }, [hideTip])
  // go to station i the short way round the loop
  const go = useCallback((i, keepPlaying = false) => {
    let d = wrap(i - wrap(target))
    if (d > COUNT / 2) d -= COUNT
    moveBy(d, keepPlaying)
  }, [target, moveBy])
  // To a stop in a city. The first time, its model is fetched before the train sets off.
  const openCity = useCallback((n) => {
    setOverview(false)
    setCardOpen(true)
    setPlaying(false)
    setPicked(null)
    setFocusItem(null)
    hideTip()
    setCityFailed(null)
    if (cityRef.current === n) return
    setCityWant(n)
    const { from } = cityOf(n)
    const names = cityModels(cityOf(n))
    setCityLoaded(progressOf(names))
    if (cityAsked.current.has(from)) return
    cityAsked.current.add(from)
    const off = onProgress(() => cityOf(cityWantRef.current)?.from === from && setCityLoaded(progressOf(names)))
    // the city's own materials have no pictures, so they must find the others already there
    getModel(`${from}city`, cityBase(cityOf(n))).then(
      () => setCitiesOpen((l) => [...l, from]),
      () => {
        cityAsked.current.delete(from)
        if (cityOf(cityWantRef.current)?.from !== from) return
        setCityWant(0)
        setCityFailed(from)
      },
    ).finally(off)
  }, [hideTip])
  useEffect(() => {
    const to = cityOf(cityWant)
    if (!to || !citiesUp.includes(to.from) || !ready) return
    setCitiesSeen((l) => [...new Set([...l, to.from])])
    let d = wrap(blockOf(to) - wrap(targetRef.current))
    if (d > COUNT / 2) d -= COUNT
    setCityWant(0)
    setAt(null)
    targetRef.current += d
    setTarget(targetRef.current)
    setCity(cityWant)
    startRumble()
  }, [cityWant, citiesUp, ready])
  // a link to a city stop: from its station's platform, once the page is up
  useEffect(() => { if (ready && startCity) openCity(startCity) }, [ready, startCity, openCity])
  const step = useCallback((d) => {
    const n = cityRef.current + d
    if (cityRef.current && cityOf(n) === cityOf(cityRef.current)) openCity(n)
    else moveBy(cityRef.current ? 0 : d, false)
  }, [moveBy, openCity])
  // Start over: back to the Entrance (the short way round), with the card open and auto ride off
  const restart = useCallback(() => {
    setCardOpen(true)
    go(0)
  }, [go])


  // Each station the visitor rides to is a page in the browser's history, so Back rides back.
  // Auto ride and rides started by Back itself replace the entry instead of adding one.
  const playingRef = useRef(false)
  playingRef.current = playing
  const popping = useRef(false)
  const onArrive = useCallback((p, c = 0) => {
    setAt(wrap(p))
    stopRumble()
    chime()
    setCitiesSeen(c ? [cityOf(c).from] : [])
    if (!c) announceHere(stops[wrap(p)].id)
    const hash = '#' + (c ? cityStop(c) : stops[wrap(p)]).id
    if (location.hash === hash) { popping.current = false; return }
    if (popping.current || playingRef.current) history.replaceState(null, '', hash)
    else history.pushState(null, '', hash)
    popping.current = false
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

  const goRef = useRef(go)
  const hereRef = useRef(here)
  hereRef.current = here
  goRef.current = go
  const openCityRef = useRef(openCity)
  openCityRef.current = openCity
  useEffect(() => {
    const onPop = () => {
      const i = fromHash()
      const c = cityStopFor(location.hash)
      popping.current = i !== hereRef.current || c !== cityRef.current
      setCardOpen(true)
      if (c) openCityRef.current(c)
      else goRef.current(i)
    }
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])

  const visit = useCallback((c) => openCity(cityOf(cityRef.current) === c ? cityRef.current : firstStop(c)), [openCity])
  // the whole-city view: tap a block to ride there
  const onSelect = useCallback((i) => { setCardOpen(true); go(i) }, [go])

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
      if (e.key === 'Escape') { setPicked(null); if (lakesideRef.current) setLakeside(false); else setOverview(false) }
      if (e.key === 'Home') { e.preventDefault(); restart() }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [step, restart])

  return (
    <>
      <Canvas
        shadows="percentage"
        frameloop="demand"
        dpr={low ? (coarse ? 1.5 : [1, 1.25]) : [1, 2]}
        camera={{ fov: 40, near: 0.5, far: 2000, position: [-20, 300, 260] }}
        gl={{ antialias: true, ...TONE }}
      >
        <Suspense fallback={null}>
          <City stops={stops} progress={progress} target={target} onArrive={onArrive} onPick={onPick} onSelect={onSelect} ready={ready} warm={warm} onWarm={onWarm} active={at === null ? null : focusItem ?? picked} reduce={reduceMotion}
            cardOpen={cardOpen} overview={overview} lakeside={overview && lakeside} mode={mode} weather={WEATHER[weather]} low={low} onSlow={() => setLow(true)}
            branch={branch} city={city} citiesOpen={citiesOpen} citiesSeen={citiesSeen} onCityReady={onCityReady} onCity={visit} />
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
        loaded={loaded}
        failed={failed}
        retry={retry}
        sound={sound}
        toggleSound={toggleSound}
        tip={tip && ready && at !== null && !overview}
        hideTip={hideTip}
        onFocusItem={setFocusItem}
        cardOpen={cardOpen}
        setCardOpen={setCardOpen}
        overview={overview}
        setOverview={setOverview}
        lakeside={overview && lakeside}
        setLakeside={setLakeside}
        mode={mode}
        nextMode={nextMode}
        weather={weather}
        nextWeather={nextWeather}
        restart={restart}
        city={city}
        openCity={openCity}
        visit={visit}
        cityBusy={cityOf(cityWant)?.from}
        cityFailed={cityFailed}
        cityLoaded={cityLoaded}
      />
    </>
  )
}
