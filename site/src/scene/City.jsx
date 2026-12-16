import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { District } from './Districts.jsx'
import { Corners, Park } from './Corners.jsx'
import World from './World.jsx'
import { allMaterials, getModel, materialCount } from './model.js'
import { prepareDoors } from './doors.js'
import { arcOf, blockFrame, HALF, mod, outward, trackAt } from './ring.js'

// if the file can't be fetched (say, a new deploy replaced it while the page was open), night simply has no glow
const NightFx = lazy(() => import('./NightFx.jsx').catch(() => ({ default: () => null })))

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const CAR_OFFSETS = [-9.6, 0, 9.6] // car centres relative to the train's middle, back to front
const ORIGIN = new THREE.Vector3()

// Day and night: everything the lighting fades between.
const DAY = { bg: new THREE.Color('#f1e2c8'), sky: new THREE.Color('#fff1d6'), ground: new THREE.Color('#8a6a4a'), hemi: 1.1, sun: new THREE.Color('#ffdcae'), sunI: 3, env: 0.35 }
const NIGHT = { bg: new THREE.Color('#0a1224'), sky: new THREE.Color('#4a5f9a'), ground: new THREE.Color('#141018'), hemi: 0.5, sun: new THREE.Color('#9fb4ff'), sunI: 0.8, env: 0.08 }
// how much brighter each glowing material gets at night (multiplies its own emissive strength)
const GLOW = { glassLit: 3.2, lampGlow: 2.5, headlight: 4, redCross: 2.5 }

// Moves `progress` (a ride position: station index, fractional while moving, counting on past the
// last station around the loop) toward `target`, steers the train's cars along the track, and flies
// the camera to each station's view. Once settled, the visitor can drag to look around.
function Ride({ progress, target, train, onArrive, reduce, cardOpen, overview, night, low }) {
  const { camera, size, scene, invalidate } = useThree()
  const controls = useRef()
  const tween = useRef(null)
  const settled = useRef(false)
  const pad = useRef(0)
  const padY = useRef(0)
  const awake = useRef(false)
  // doors open a moment after the train stops, and close as it sets off
  const doors = useMemo(() => (train ? prepareDoors(train) : null), [train])
  const door = useRef({ v: 0, still: 0 })
  const look = useMemo(() => new THREE.Vector3(), [])
  const want = useMemo(() => new THREE.Vector3(), [])
  const sun = useRef()
  const hemi = useRef()
  const head = useRef()
  const headTarget = useMemo(() => new THREE.Object3D(), [])
  const fogColor = useMemo(() => new THREE.Color(), [])

  useEffect(() => {
    settled.current = false
    const from = progress.current
    if (from === target) return
    const dur = reduce ? 0.01 : Math.min(6, 2.4 + 0.9 * Math.abs(target - from))
    tween.current = { from, to: target, t: 0, dur }
    invalidate()
  }, [target, progress, reduce, invalidate])
  // anything that moves the camera wakes the render loop (it only draws when something changes)
  useEffect(() => { settled.current = false; invalidate() }, [overview, cardOpen, size.width, size.height, invalidate])
  // a slow device gets a smaller shadow map
  useEffect(() => {
    const L = sun.current
    if (!L) return
    const n = low ? 1024 : 2048
    if (L.shadow.mapSize.x === n) return
    L.shadow.mapSize.set(n, n)
    L.shadow.map?.dispose()
    L.shadow.map = null
    invalidate()
  }, [low, invalidate])

  // the headlight rides on the leading car
  useEffect(() => {
    const lead = train?.getObjectByName('Car2')
    if (!lead || !head.current) return
    lead.add(head.current)
    lead.add(headTarget)
    head.current.position.set(5.6, 8.0, 0)
    headTarget.position.set(40, 6.2, 0)
    head.current.target = headTarget
  }, [train, headTarget])

  useFrame((state, delta) => {
    // the loop sleeps between changes, so the first frame after a pause reports the whole pause:
    // count it as one ordinary frame (later frames keep their real length, so slow devices keep pace)
    const dt = awake.current ? Math.min(delta, 0.25) : Math.min(delta, 1 / 60)
    const tw = tween.current
    if (tw) {
      tw.t = Math.min(1, tw.t + dt / tw.dur)
      progress.current = tw.from + (tw.to - tw.from) * ease(tw.t)
      if (tw.t >= 1) {
        tween.current = null
        onArrive(tw.to)
      }
    }
    const s = arcOf(progress.current)
    if (train) {
      for (const car of train.children) {
        const k = +car.name.slice(3)
        if (!(k >= 0)) continue
        const { p, t } = trackAt(s + CAR_OFFSETS[k])
        car.position.set(p.x, 0, p.y)
        car.rotation.set(0, Math.atan2(-t.y, t.x), 0)
      }
    }

    // The station is framed in the free part of the screen: beside the card on wide screens, above
    // the card and the board on phones. The camera's view is shifted (a view offset) rather than
    // turned, and its aspect matches the shifted frame so nothing is stretched.
    const wide = size.width > 700
    const portrait = size.width < size.height
    const flat = size.height <= 500 && size.width > size.height // a phone on its side: a narrower card
    const cardW = flat ? 300 + 24 : (size.width <= 960 ? 360 : 420) + 32
    const padWant = wide && cardOpen && !overview ? cardW : 0
    // on phones the card and the board take about 240 px at the bottom (the board alone, about 120)
    const padYWant = !wide && portrait && !overview ? (cardOpen ? 240 : 120) : 0
    const follow = reduce ? 1 : 1 - Math.exp(-dt * 6)
    pad.current += (padWant - pad.current) * follow
    if (Math.abs(padWant - pad.current) < 0.5) pad.current = padWant
    padY.current += (padYWant - padY.current) * follow
    if (Math.abs(padYWant - padY.current) < 0.5) padY.current = padYWant
    const W = size.width
    const H = size.height
    if (pad.current > 0.5 || padY.current > 0.5) {
      camera.aspect = (W + pad.current) / (H + padY.current)
      camera.setViewOffset(W + pad.current, H + padY.current, pad.current, padY.current, W, H)
    } else if (camera.view?.enabled || Math.abs(camera.aspect - W / H) > 1e-4) {
      camera.aspect = W / H
      camera.clearViewOffset()
    }

    const { p, t } = trackAt(s)
    const n = outward(t)
    // On a tall screen, back off just enough that about 40 units (the train and its platform) span
    // the screen's width: the full width of the block would leave everything small.
    const fullAspect = (W + pad.current) / (H + padY.current)
    const k = portrait ? Math.max(1, 40 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * fullAspect) / 69.4) : 1
    if (overview) {
      // a tall phone screen is narrow, so the whole ring needs a camera much further back
      look.set(0, portrait ? -30 : 0, 0)
      const d = portrait ? 300 : 190
      want.set(n.x * d, portrait ? 640 : 270, n.y * d)
    } else {
      look.set(p.x + t.x * 2 + n.x * 0.6, -2, p.y + t.y * 2 + n.y * 0.6)
      want.set(look.x + (-20 * t.x + 48 * n.x) * k, look.y + 46 * k, look.z + (-20 * t.y + 48 * n.y) * k)
    }
    const c = controls.current
    if (!settled.current) {
      camera.position.lerp(want, reduce ? 1 : 1 - Math.exp(-dt * (overview ? 3 : 5)))
      camera.lookAt(look)
      if (c) { c.enabled = false; c.target.copy(look) }
      if (!tween.current && camera.position.distanceTo(want) < 0.4) {
        camera.position.copy(want)
        camera.lookAt(look)
        settled.current = true
        if (c) {
          const az = Math.atan2(want.x - look.x, want.z - look.z)
          const polar = Math.acos((want.y - look.y) / want.distanceTo(look))
          c.minAzimuthAngle = overview ? -Infinity : az - 1.1
          c.maxAzimuthAngle = overview ? Infinity : az + 1.1
          c.minPolarAngle = Math.max(0.12, polar - 0.6)
          c.maxPolarAngle = Math.min(1.35, polar + 0.45)
          const dist = want.distanceTo(look)
          c.minDistance = overview ? 120 : Math.min(28, dist * 0.4)
          c.maxDistance = overview ? 900 : Math.max(120, dist * 1.4)
          c.enabled = true
          c.update()
        }
      }
    }

    // sun (or moon) from the front left of the view; its shadow box covers the station, or the whole loop
    const f = night.current
    const L = sun.current
    if (L) {
      if (overview) L.position.set(-120, 220, 140)
      else L.position.set(look.x - 40 * t.x + 45 * n.x, 60, look.z - 40 * t.y + 45 * n.y)
      L.target.position.copy(overview ? ORIGIN : look)
      L.target.updateMatrixWorld()
      const box = overview ? 150 : 55
      const cam = L.shadow.camera
      if (cam.right !== box) {
        cam.left = -box; cam.right = box; cam.top = box; cam.bottom = -box; cam.far = overview ? 500 : 200
        cam.updateProjectionMatrix()
      }
      // the bias grows with the size of a shadow texel: the whole-loop box on a phone's smaller map
      // would otherwise let the flat park shadow itself in stripes
      const texel = (box * 2) / L.shadow.mapSize.x
      const nb = 0.55 * texel
      if (L.shadow.normalBias !== nb) {
        L.shadow.normalBias = nb
        L.shadow.bias = overview ? -0.0012 : -0.0004
      }
      L.color.copy(DAY.sun).lerp(NIGHT.sun, f)
      L.intensity = DAY.sunI + (NIGHT.sunI - DAY.sunI) * f
    }
    // keep the depth range tight: from far away the near plane moves out, so a phone's depth buffer
    // still tells the lawn from the ground under it
    const nearWant = Math.min(12, Math.max(0.5, camera.position.distanceTo(look) * 0.025))
    if (Math.abs(camera.near - nearWant) > 0.05 * nearWant) {
      camera.near = nearWant
      camera.updateProjectionMatrix()
    }
    if (hemi.current) {
      hemi.current.color.copy(DAY.sky).lerp(NIGHT.sky, f)
      hemi.current.groundColor.copy(DAY.ground).lerp(NIGHT.ground, f)
      hemi.current.intensity = DAY.hemi + (NIGHT.hemi - DAY.hemi) * f
    }
    if (head.current) {
      head.current.intensity = 900 * f
      head.current.visible = f > 0.02
    }
    let doorMoving = false
    if (doors) {
      const dr = door.current
      dr.still = tween.current || overview ? 0 : dr.still + dt
      const goal = !reduce && dr.still > 0.7 ? 1 : 0
      const v = goal > dr.v ? Math.min(goal, dr.v + dt * 1.6) : Math.max(goal, dr.v - dt * 3)
      doorMoving = v !== dr.v || (dr.v < 1 && dr.still > 0 && dr.still <= 0.7 && !reduce) // moving, or about to open
      dr.v = v
      doors.uniform.value = v * v * (3 - 2 * v)
      doors.inside.emissiveIntensity = 0.1 + 1.4 * f
    }
    awake.current = !!(tween.current || !settled.current || pad.current !== padWant || padY.current !== padYWant || doorMoving)
    if (awake.current) state.invalidate()
    fogColor.copy(DAY.bg).lerp(NIGHT.bg, f)
    if (scene.background?.isColor) scene.background.copy(fogColor)
    if (scene.fog) scene.fog.color.copy(fogColor)
    scene.environmentIntensity = DAY.env + (NIGHT.env - DAY.env) * f
  })

  return (
    <>
      <OrbitControls ref={controls} enabled={false} enablePan={false} enableDamping />
      <hemisphereLight ref={hemi} args={['#fff1d6', '#8a6a4a', 1.1]} />
      <directionalLight ref={sun} intensity={3} color="#ffdcae" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} />
      <spotLight ref={head} color="#fff2d0" angle={0.42} penumbra={0.6} distance={90} decay={1.6} intensity={0} />
    </>
  )
}

function Environment() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.35
    return () => { env.dispose(); pmrem.dispose() }
  }, [gl, scene])
  return null
}

// Fades `night` (0 day .. 1 night) toward the chosen mode and sets the glow of lit windows, lamps
// and headlights to match. Materials keep their daytime strength in userData.
function NightCycle({ isNight, night, reduce }) {
  const invalidate = useThree((s) => s.invalidate)
  const seen = useRef('')
  const fading = useRef(false)
  useEffect(() => { invalidate() }, [isNight, invalidate])
  useFrame((state, delta) => {
    const dt = fading.current ? Math.min(delta, 0.25) : Math.min(delta, 1 / 60)
    const goal = isNight ? 1 : 0
    // nothing to do once the fade is over, unless a model brought new materials
    const key = `${night.current}:${materialCount()}`
    if (night.current === goal && seen.current === key) return
    seen.current = key
    night.current += (goal - night.current) * (reduce ? 1 : 1 - Math.exp(-dt * 2.5))
    if (Math.abs(goal - night.current) < 0.002) night.current = goal
    fading.current = night.current !== goal
    state.invalidate()
    const f = night.current
    for (const m of allMaterials()) {
      if (!m.emissive) continue
      const ud = m.userData
      if (ud.dayEI === undefined) ud.dayEI = m.emissiveIntensity
      if (GLOW[m.name]) m.emissiveIntensity = ud.dayEI * (1 + (GLOW[m.name] - 1) * f)
      else if (m.name === 'street_lamp_01_bulb') { m.emissive.set('#ffc46b'); m.emissiveIntensity = 9 * f }
      else if (m.name === 'street_lamp_01_glass') { m.emissive.set('#ffd08a'); m.emissiveIntensity = 5 * f }
      else if (m.name === 'trainGlass') { m.emissive.set('#ffe9bf'); m.emissiveIntensity = 1.5 * f }
    }
  })
  return null
}

// Watches how fast frames draw while something moves; if a device keeps falling under ~24 fps,
// it asks once for the light version (lower resolution, smaller shadows, no glow pass). The first
// seconds don't count: shaders and textures are still being set up then, on every device.
function Pace({ onSlow, ready }) {
  const run = useRef({ n: 0, t: 0, bad: 0, done: false, since: 0 })
  useFrame((_, dt) => {
    const r = run.current
    if (r.done || !ready || dt > 0.25) return // a frame after a pause says nothing about speed
    r.since += dt
    if (r.since < 6) return
    r.n += 1
    r.t += dt
    if (r.n < 60) return
    const slow = r.t / r.n > 1 / 24
    r.bad = slow ? r.bad + 1 : 0
    r.n = 0
    r.t = 0
    if (r.bad >= 3) { r.done = true; onSlow() }
  })
  return null
}

// Before the curtain lifts: once the first models are in the scene, have the GPU prepare every
// shader they need (in the background where the browser can), so the first frames don't stall.
function Warmup({ go, onDone }) {
  const { gl, scene, camera, invalidate } = useThree()
  const done = useRef(false)
  useEffect(() => {
    if (!go || done.current) return
    let live = true
    // two frames for the loaded models to be placed in the scene
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!live) return
      const compile = gl.compileAsync ? gl.compileAsync(scene, camera) : Promise.resolve(gl.compile(scene, camera))
      // never hold the page back for long: past 2.5 s the city shows and finishes preparing as it goes
      const cap = new Promise((r) => setTimeout(r, 2500))
      Promise.race([compile.catch(() => {}), cap]).then(() => {
        if (!live) return
        done.current = true
        invalidate()
        requestAnimationFrame(() => live && onDone())
      })
    }))
    return () => { live = false }
  }, [go, gl, scene, camera, invalidate, onDone])
  return null
}

// In the whole-city view each block is one big target: tap it to ride there.
function PickBlock({ onSelect }) {
  return (
    <mesh position={[0, 16, -2]}
      onClick={(e) => { e.stopPropagation(); if (e.delta < 8) onSelect() }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = '' }}>
      <boxGeometry args={[HALF * 2, 32, 40]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

export default function City({ stops, progress, target, onArrive, onPick, onSelect, ready, warm, onWarm, reduce, cardOpen, overview, isNight, low, onSlow, active }) {
  const [train, setTrain] = useState(null)
  const night = useRef(isNight ? 1 : 0)
  useEffect(() => {
    let live = true
    const load = () => getModel('train').then((s) => live && setTrain(s.userData.train), () => live && setTimeout(load, 3000))
    load()
    return () => { live = false }
  }, [])
  // the station the visit starts at loads first (the page waits for it); once it is up, its
  // neighbours, then the rest of the loop in the background
  const here = mod(target)
  const [near, setNear] = useState(() => new Set([here]))
  const [all, setAll] = useState(false)
  useEffect(() => {
    setNear((prev) => new Set([...prev, here, ...(ready ? [mod(here - 1), mod(here + 1)] : [])]))
  }, [here, ready])
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => setAll(true), overview ? 0 : 2500) // the whole city in view: all of it now
    return () => clearTimeout(t)
  }, [ready, overview])
  // the glow pass and the stars come on as night falls, and go once the day is back
  const [dark, setDark] = useState(isNight)
  useEffect(() => {
    const t = setTimeout(() => setDark(isNight), isNight ? 0 : 900)
    return () => clearTimeout(t)
  }, [isNight])
  return (
    <>
      <color attach="background" args={['#f1e2c8']} />
      <fog attach="fog" args={['#f1e2c8', 500, 1500]} />
      <Environment />
      <NightCycle isNight={isNight} night={night} reduce={reduce} />
      <Warmup go={warm && !!train} onDone={onWarm} />
      {!low && <Pace onSlow={onSlow} ready={ready} />}
      {dark && <Stars radius={420} depth={120} count={low ? 1200 : 2500} factor={7} saturation={0} fade speed={0.4} />}
      <Ride progress={progress} target={target} train={train} onArrive={onArrive} reduce={reduce} cardOpen={cardOpen} overview={overview} night={night} low={low} />
      {stops.map((s, i) => {
        const { a, origin } = blockFrame(i)
        return (
          <group key={s.id} position={[origin.x, 0, origin.y]} rotation={[0, a, 0]}>
            <District stop={s} onPick={(item) => onPick(i, item)} load={all || near.has(i)} night={night} active={i === here && !overview ? active : null} />
            {overview && <PickBlock onSelect={() => onSelect(i)} />}
          </group>
        )
      })}
      <World night={night} active reduce={reduce} />
      <Corners />
      <Park onTrophy={() => onSelect(stops.findIndex((x) => x.id === 'ailab'))} />
      {train && <primitive object={train} />}
      {dark && !low && <Suspense fallback={null}><NightFx /></Suspense>}
    </>
  )
}
