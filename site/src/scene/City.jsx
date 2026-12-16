import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { District } from './Districts.jsx'
import { Viaduct } from './Kit.jsx'
import { BLOCK_W, SPACING, districtX } from './layout.js'

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

// Moves `progress` (a station index, fractional while moving) toward `target`, the train along with it,
// and flies the camera to a fixed view of each station. Once the camera has settled, the visitor can
// drag to look around the station (orbit and zoom within limits); the next ride brings the camera back.
const AZ = Math.atan2(-20, 48) // the station view's direction, for the look-around limits
const POLAR = Math.atan2(Math.hypot(20, 48), 46)

function Ride({ progress, target, train, onArrive, reduce }) {
  const { camera, size } = useThree()
  const controls = useRef()
  const tween = useRef(null)
  const settled = useRef(false)
  const look = useMemo(() => new THREE.Vector3(), [])
  const want = useMemo(() => new THREE.Vector3(), [])
  const sun = useRef()

  useEffect(() => {
    settled.current = false
    const from = progress.current
    if (from === target) return
    const dur = reduce ? 0.01 : Math.min(5, 2.2 + 0.9 * Math.abs(target - from))
    tween.current = { from, to: target, t: 0, dur }
  }, [target, progress, reduce])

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
    const p = progress.current
    if (train) train.position.x = p * SPACING
    const x = p * SPACING - 6
    const portrait = size.width < size.height
    const k = portrait ? 1.75 : 1
    // on wide screens the side panel covers the right, so frame the station a little to the right of centre
    const shift = size.width > 900 ? 10 : 0
    // on phones the panel covers the lower half, so aim lower and the city sits in the top half
    look.set(x + 2 + shift, portrait ? -16 : -2, -2)
    want.set(look.x - 20 * k, look.y + 46 * k, look.z + 48 * k)
    const c = controls.current
    if (!settled.current) {
      // frame-rate independent glide toward the station view
      camera.position.lerp(want, reduce ? 1 : 1 - Math.exp(-dt * 5))
      camera.lookAt(look)
      if (c) { c.enabled = false; c.target.copy(look) }
      if (!tween.current && camera.position.distanceTo(want) < 0.4) {
        camera.position.copy(want)
        camera.lookAt(look)
        settled.current = true
        if (c) { c.enabled = true; c.update() }
      }
    }
    if (sun.current) {
      sun.current.position.set(x - 40, 60, 45)
      sun.current.target.position.set(x, 0, 0)
      sun.current.target.updateMatrixWorld()
    }
  })

  return (
    <>
    <OrbitControls
      ref={controls}
      enabled={false}
      enablePan={false}
      enableDamping
      minDistance={28}
      maxDistance={120}
      minAzimuthAngle={AZ - 1.1}
      maxAzimuthAngle={AZ + 1.1}
      minPolarAngle={Math.max(0.15, POLAR - 0.6)}
      maxPolarAngle={Math.min(1.35, POLAR + 0.45)}
    />
    <directionalLight
      ref={sun}
      intensity={3}
      color="#ffdcae"
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-50}
      shadow-camera-right={50}
      shadow-camera-top={50}
      shadow-camera-bottom={-50}
      shadow-camera-far={200}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
    />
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

export default function City({ stops, progress, target, onArrive, onPick, onReady, reduce }) {
  const [train, setTrain] = useState(null)
  const onTrain = useCallback((t) => { setTrain(t); onReady?.() }, [onReady])
  // load the blocks around where the ride is going first (and Akrivia, which carries the train),
  // then the rest of the line in the background
  const [near, setNear] = useState(() => new Set([1]))
  const [all, setAll] = useState(false)
  useEffect(() => {
    setNear((prev) => new Set([...prev, target - 1, target, target + 1]))
  }, [target])
  useEffect(() => {
    if (!train) return
    const t = setTimeout(() => setAll(true), 2500)
    return () => clearTimeout(t)
  }, [train])
  return (
    <>
      <color attach="background" args={['#f1e2c8']} />
      <fog attach="fog" args={['#f1e2c8', 120, 300]} />
      <hemisphereLight args={['#fff1d6', '#8a6a4a', 1.1]} />
      <Environment />
      <Ride progress={progress} target={target} train={train} onArrive={onArrive} reduce={reduce} />
      {stops.map((s, i) => (
        <group key={s.id} position={[districtX(i), 0, 0]}>
          <District stop={s} onPick={(item) => onPick(i, item)} onTrain={s.id === 'akrivia' ? onTrain : undefined} load={all || near.has(i)} />
        </group>
      ))}
      {/* viaduct spans across the gaps between blocks */}
      {stops.slice(1).map((s, i) => (
        <group key={s.id} position={[districtX(i) + BLOCK_W / 2, 0, 0]}>
          <Viaduct x0={0} x1={SPACING - BLOCK_W} piers={false} />
        </group>
      ))}
      {train && <primitive object={train} />}
    </>
  )
}
