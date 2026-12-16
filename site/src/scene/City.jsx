import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Stars } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { District } from './Districts.jsx'
import { Corners, Park } from './Corners.jsx'
import { allMaterials } from './model.js'
import { arcOf, blockFrame, mod, outward, trackAt } from './ring.js'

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
function Ride({ progress, target, train, onArrive, reduce, cardOpen, overview, night }) {
  const { camera, size, scene } = useThree()
  const controls = useRef()
  const tween = useRef(null)
  const settled = useRef(false)
  const pad = useRef(0)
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
  }, [target, progress, reduce])
  useEffect(() => { settled.current = false }, [overview])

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

  useFrame((state, dt) => {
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
    const padWant = wide && cardOpen && !overview ? (size.width <= 960 ? 360 : 420) + 32 : 0
    pad.current += (padWant - pad.current) * (reduce ? 1 : 1 - Math.exp(-dt * 6))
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
  useFrame((_, dt) => {
    const goal = isNight ? 1 : 0
    night.current += (goal - night.current) * (reduce ? 1 : 1 - Math.exp(-dt * 2.5))
    if (Math.abs(goal - night.current) < 0.002) night.current = goal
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

export default function City({ stops, progress, target, onArrive, onPick, onReady, reduce, cardOpen, overview, isNight }) {
  const [train, setTrain] = useState(null)
  const night = useRef(isNight ? 1 : 0)
  const onTrain = useCallback((t) => { setTrain(t); onReady?.() }, [onReady])
  // load the blocks around where the ride is going first (and Akrivia, which carries the train),
  // then the rest of the loop in the background
  const [near, setNear] = useState(() => new Set([1]))
  const [all, setAll] = useState(false)
  const here = mod(target)
  useEffect(() => {
    setNear((prev) => new Set([...prev, mod(here - 1), here, mod(here + 1)]))
  }, [here])
  useEffect(() => {
    if (!train) return
    const t = setTimeout(() => setAll(true), 2500)
    return () => clearTimeout(t)
  }, [train])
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
      {dark && <Stars radius={420} depth={120} count={2500} factor={7} saturation={0} fade speed={0.4} />}
      <Ride progress={progress} target={target} train={train} onArrive={onArrive} reduce={reduce} cardOpen={cardOpen} overview={overview} night={night} />
      {stops.map((s, i) => {
        const { a, origin } = blockFrame(i)
        return (
          <group key={s.id} position={[origin.x, 0, origin.y]} rotation={[0, a, 0]}>
            <District stop={s} onPick={(item) => onPick(i, item)} onTrain={s.id === 'akrivia' ? onTrain : undefined} load={all || near.has(i)} night={night} />
          </group>
        )
      })}
      <Corners />
      <Park />
      {train && <primitive object={train} />}
      {dark && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={0.85} luminanceSmoothing={0.2} intensity={1.1} radius={0.7} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  )
}
