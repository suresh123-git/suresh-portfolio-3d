import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Stars } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { District } from './Districts.jsx'
import { Corners, Park } from './Corners.jsx'
import { allMaterials, getModel, materialCount } from './model.js'
import { arcOf, blockFrame, HALF, mod, outward, trackAt } from './ring.js'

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
  const awake = useRef(false)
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

    // on wide screens the camera frames the station in the space beside the station card
    const wide = size.width > 700
    const flat = size.height <= 500 && size.width > size.height // a phone on its side: a narrower card
    const cardW = flat ? 300 + 24 : (size.width <= 960 ? 360 : 420) + 32
    const padWant = wide && cardOpen && !overview ? cardW : 0
    pad.current += (padWant - pad.current) * (reduce ? 1 : 1 - Math.exp(-dt * 6))
    if (Math.abs(padWant - pad.current) < 0.5) pad.current = padWant
    if (pad.current > 0.5) camera.setViewOffset(size.width + pad.current, size.height, pad.current, 0, size.width, size.height)
    else if (camera.view?.enabled) camera.clearViewOffset()

    const { p, t } = trackAt(s)
    const n = outward(t)
    const portrait = size.width < size.height
    const k = portrait ? 1.75 : 1
    if (overview) {
      // a tall phone screen is narrow, so the whole ring needs a camera much further back
      look.set(0, portrait ? -30 : 0, 0)
      const d = portrait ? 300 : 190
      want.set(n.x * d, portrait ? 640 : 270, n.y * d)
    } else {
      // on phones the card covers the lower half, so aim lower and the city sits in the top half
      look.set(p.x + t.x * 2 + n.x * 0.6, portrait ? -16 : -2, p.y + t.y * 2 + n.y * 0.6)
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
          c.minDistance = overview ? 120 : 28
          c.maxDistance = overview ? 900 : 120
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
      L.color.copy(DAY.sun).lerp(NIGHT.sun, f)
      L.intensity = DAY.sunI + (NIGHT.sunI - DAY.sunI) * f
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
    awake.current = !!(tween.current || !settled.current || pad.current !== padWant)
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

// Watches how fast frames draw while something moves; if a device keeps falling under ~30 fps,
// it asks once for the light version (lower resolution, smaller shadows, no glow pass).
function Pace({ onSlow }) {
  const run = useRef({ n: 0, t: 0, bad: 0, done: false })
  useFrame((_, dt) => {
    const r = run.current
    if (r.done || dt > 0.25) return // a frame after a pause says nothing about speed
    r.n += 1
    r.t += dt
    if (r.n < 60) return
    const slow = r.t / r.n > 1 / 30
    r.bad = slow ? r.bad + 1 : 0
    r.n = 0
    r.t = 0
    if (r.bad >= 2) { r.done = true; onSlow() }
  })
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

export default function City({ stops, progress, target, onArrive, onPick, onSelect, ready, reduce, cardOpen, overview, isNight, low, onSlow }) {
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
    const t = setTimeout(() => setAll(true), 2500)
    return () => clearTimeout(t)
  }, [ready])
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
      {!low && <Pace onSlow={onSlow} />}
      {dark && <Stars radius={420} depth={120} count={low ? 1200 : 2500} factor={7} saturation={0} fade speed={0.4} />}
      <Ride progress={progress} target={target} train={train} onArrive={onArrive} reduce={reduce} cardOpen={cardOpen} overview={overview} night={night} low={low} />
      {stops.map((s, i) => {
        const { a, origin } = blockFrame(i)
        return (
          <group key={s.id} position={[origin.x, 0, origin.y]} rotation={[0, a, 0]}>
            <District stop={s} onPick={(item) => onPick(i, item)} load={all || near.has(i)} night={night} />
            {overview && <PickBlock onSelect={() => onSelect(i)} />}
          </group>
        )
      })}
      <Corners />
      <Park />
      {train && <primitive object={train} />}
      {dark && !low && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={0.85} luminanceSmoothing={0.2} intensity={1.1} radius={0.7} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  )
}
