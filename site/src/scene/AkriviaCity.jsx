// Akrivia city and the bridge to it. The bridge is made here from the loop's own materials and always there;
// the city is a model of its own (blender/build_city.py) that is fetched only when someone asks to go.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BLOCK_W, DECK_Y, TRACK_Z } from './layout.js'
import { outward } from './ring.js'
import { BRIDGE_LEN, CITY, CITY_BLOCKS, bend, straight } from './branch.js'
import { band, rect, sweep, useSharedMaterials } from './Corners.jsx'
import { Label } from './Kit.jsx'
import { LampPools } from './Districts.jsx'
import { Screen } from './Displays.jsx'
import { addLeaves } from './foliage.js'
import { getModel } from './model.js'

const RAIL = DECK_Y + 0.95
const SEA_BED = -8

export function Bridge() {
  const mats = useSharedMaterials()
  const parts = useMemo(() => {
    const by = {}
    const add = (m, g) => (by[m] ||= []).push(g.index ? g.toNonIndexed() : g)
    const put = (k, m, g, s, off, y) => {
      const p = k.at(s)
      const t = k.tan(s)
      const n = outward(t)
      add(m, g.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(-t.y, t.x)).setPosition(p.x + n.x * off, y, p.y + n.y * off)))
    }
    const pier = (k, s) => {
      put(k, 'concrete', new THREE.CylinderGeometry(0.85, 0.95, 12, 24), s, 0, -1.8)
      put(k, 'concrete', new THREE.CylinderGeometry(1.7, 0.85, 0.8, 24), s, 0, 4.0)
      put(k, 'concrete', new THREE.BoxGeometry(1.5, 0.34, 3.6), s, 0, 4.55)
    }
    for (const k of [bend, straight]) {
      // a hair lower than the loop's own deck, where the two overlap at the junction
      const j = k === bend ? 0.012 : 0
      add('concrete', sweep(k, [[1.25, 4.72], [1.75, 5.85], [3, 6.18], [3, 6.45 - j], [-3, 6.45 - j], [-3, 6.18], [-1.75, 5.85], [-1.25, 4.72]]))
      for (const d of [-2.85, 2.85]) {
        add('concreteDark', sweep(k, rect(d - 0.13, d + 0.13, 6.4, 7.1), { tile: 5 }))
        add('steel', sweep(k, rect(d - 0.04, d + 0.04, 7.4, 7.48)))
      }
      add('gravel', band(k, TRACK_Z - 1.5, TRACK_Z + 1.5, 6.66 - j, { tile: 1.6, outer: 0.21, inner: 0.21 }))
      for (const d of [-0.72, 0.72]) add('rail', sweep(k, rect(d - 0.04, d + 0.04, 6.76, RAIL - j)))
      for (const y of [RAIL + 3.66, RAIL + 4.5]) add('steelDark', sweep(k, rect(-0.013, 0.013, y - 0.013, y + 0.013)))
      const len = k === bend ? 48 : BRIDGE_LEN
      const ties = Math.round(len / 0.95)
      for (let i = 0; i < ties; i++) put(k, 'concreteSleeper', new THREE.BoxGeometry(0.3, 0.16, 2.3), (i + 0.5) / ties, 0, 6.69 - j)
      const masts = Math.round(len / 24)
      for (let i = 0; i < masts; i++) {
        const s = (i + 0.5) / masts
        put(k, 'steel', new THREE.BoxGeometry(0.2, 5, 0.2), s, 2.72, 8.95)
        put(k, 'steel', new THREE.BoxGeometry(0.07, 0.07, 2.72), s, 1.36, RAIL + 4.5)
      }
      const lamps = Math.round(len / 9)
      for (let i = 0; i < lamps; i++) for (const d of [-2.68, 2.68]) put(k, 'ledWarm', new THREE.BoxGeometry(1.1, 0.07, 0.05), (i + 0.5) / lamps, d, 6.95)
    }
    pier(bend, 0.55)
    // a cable-stayed crossing: two tall frames, the deck hung from them on fans of cables
    const towers = [0.3, 0.7]
    for (const s of [0.04, 0.96]) pier(straight, s)
    for (const s of towers) {
      for (const d of [-4.1, 4.1]) {
        put(straight, 'concrete', new THREE.CylinderGeometry(0.55, 1.0, 46, 6), s, d, 15)
        put(straight, 'concreteDark', new THREE.CylinderGeometry(2.1, 2.4, 2.6, 24), s, d, -1.2)
      }
      for (const y of [4.3, 24, 34]) put(straight, 'concrete', new THREE.BoxGeometry(1.2, y > 30 ? 1.4 : 1, 8.4), s, 0, y)
      for (const d of [-4.1, 4.1]) put(straight, 'tailLight', new THREE.SphereGeometry(0.22, 10, 8), s, d, 38.3)
      const at = straight.at(s)
      const n = outward(straight.tan())
      const t = straight.tan()
      for (const d of [-1, 1]) for (const way of [-1, 1]) for (let i = 0; i < 7; i++) {
        const reach = 5.4 * (i + 1)
        const a = new THREE.Vector3(at.x + n.x * 4.1 * d, 23 + i * 2.1, at.y + n.y * 4.1 * d)
        const b = new THREE.Vector3(at.x + t.x * reach * way + n.x * 3.05 * d, 6.4, at.y + t.y * reach * way + n.y * 3.05 * d)
        const g = new THREE.CylinderGeometry(0.055, 0.055, a.distanceTo(b), 5, 1, true)
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize())
        add('steel', g.applyMatrix4(new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1))))
      }
    }
    return Object.entries(by).map(([m, gs]) => {
      const g = mergeGeometries(gs)
      gs.forEach((x) => x.dispose())
      return [m, g]
    })
  }, [])
  useEffect(() => () => parts.forEach(([, g]) => g.dispose()), [parts])
  if (!mats) return null
  return parts.map(([m, g]) => <mesh key={m} geometry={g} material={mats[m]} castShadow receiveShadow raycast={() => {}} />)
}

// ---- the city itself

// The three lanes and the pipes to and from them, in the hub block's frame (as in blender/build_city.py,
// whose y is minus our z). Events run in from the producers, along a lane in order, and out to the consumers.
const v = (x, y, z) => new THREE.Vector3(x, z, -y)
const ROUTES = [
  [v(-23, 20, 13.6), v(-17, 21, 13.6), v(9, 21, 13.6), v(14, 19, 13.6)],
  [v(-23.5, 30, 17.4), v(-20, 24, 17.4), v(-17, 21, 17.4), v(9, 21, 17.4), v(13, 23, 17.4), v(17.5, 28, 17.4)],
  [v(-23.5, 30, 21.2), v(-20, 24, 21.2), v(-17, 21, 21.2), v(9, 21, 21.2), v(12, 25, 21.2), v(22, 38, 21.2)],
]
const LANE_COLORS = ['#ff9d2e', '#16c4b0', '#4c93ff']
const EACH = 16 // events on a lane

function Events({ moving }) {
  const ref = useRef()
  const clock = useRef(0)
  const { paths, geo, mat } = useMemo(() => ({
    paths: ROUTES.map((pts) => {
      const at = [0]
      for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + pts[i].distanceTo(pts[i - 1]))
      return { pts, at, len: at[at.length - 1] }
    }),
    geo: new THREE.BoxGeometry(1, 1, 1),
    mat: new THREE.MeshBasicMaterial({ toneMapped: false }),
  }), [])
  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  const placed = useRef(false)
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), d: new THREE.Vector3(), s: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0) }), [])
  useEffect(() => {
    const c = new THREE.Color()
    for (let i = 0; i < EACH * 3; i++) ref.current.setColorAt(i, c.set(LANE_COLORS[Math.floor(i / EACH)]))
    ref.current.instanceColor.needsUpdate = true
  }, [])
  useFrame((state, dt) => {
    if (!moving && placed.current) return
    placed.current = true
    if (moving) clock.current += Math.min(dt, 0.1)
    const { m, q, p, d, s, x } = tmp
    paths.forEach((path, l) => {
      for (let i = 0; i < EACH; i++) {
        const run = ((clock.current * (3.1 + l * 0.5)) + (i / EACH) * path.len) % path.len
        let j = 1
        while (path.at[j] < run) j++
        const [a, b] = [path.pts[j - 1], path.pts[j]]
        d.copy(b).sub(a)
        p.copy(a).addScaledVector(d, (run - path.at[j - 1]) / (path.at[j] - path.at[j - 1]))
        q.setFromUnitVectors(x, d.normalize())
        const lane = p.x > -17 && p.x < 9 // on the lane an event is a block of the log; in a pipe, a pulse
        if (lane) s.set(1.5, 1.2, 0.9)
        else s.set(1.1, 0.42, 0.42)
        ref.current.setMatrixAt(l * EACH + i, m.compose(p, q, s))
      }
    })
    ref.current.instanceMatrix.needsUpdate = true
    if (moving) state.invalidate()
  })
  return <instancedMesh ref={ref} args={[geo, mat, EACH * 3]} frustumCulled={false} raycast={() => {}} />
}

// screens: block, x, y, z (the front of the housing), width, height and what they say
const SCREENS = [
  [0, -4, 21.5, -17.1, 14, 6, 'One deploy for everything', 'Express.js monolith', 'Every release shipped the whole platform', '#ff8a6b'],
  [1, -4, 26.2, -19, 17, 3.8, 'Partitioned · durable · replayable', 'Kafka topics', '', '#5fdccd'],
  [1, -26.5, 12.4, -15.9, 6.4, 2.2, 'Producer', 'Biometric devices', '', '#ffffff'],
  [1, -27.5, 23.2, -27.4, 7.2, 2.4, 'Producer', 'Microservices', '', '#ffffff'],
  [1, 17.5, 11.6, -14.9, 6.4, 2.2, 'Consumer', 'Scheduling', '', '#ffffff'],
  [1, 21, 19, -24.9, 6.4, 2.2, 'Consumer', 'Other services', '', '#ffffff'],
  [1, 26, 24.8, -35.4, 7.2, 2.4, 'Consumer', 'New: replays all', '', '#ffffff'],
  [2, -19, 18.8, -15.28, 9.4, 5.4, 'deployment time', '-40%', 'after the move to microservices', '#ffcb66'],
  [2, -7.5, 25.8, -19.28, 9.4, 5.4, 'transactions a day', '100K+', 'synced through events', '#ffcb66'],
  [2, 4, 20.8, -15.28, 9.4, 5.4, 'of scheduling workflows', '95%', 'automated', '#ffcb66'],
  [2, 15.5, 27.8, -19.28, 9.4, 5.4, 'API responses', '<200 ms', 'indexes and Redis caching', '#ffcb66'],
]

// `stop`: the city stop the train is at or riding to (0: none). Says when it is on the GPU and ready to visit.
export function AkriviaCity({ stop, night, low, reduce, onReady }) {
  const { gl, scene, camera, invalidate } = useThree()
  const [parts, setParts] = useState(null)
  const [shown, setShown] = useState(false)
  const group = useRef()
  useEffect(() => {
    let live = true
    Promise.all([getModel('kit'), getModel('akriviacity')]).then(([kit, own]) => {
      if (live) setParts({ kits: Array.from({ length: CITY_BLOCKS }, () => kit.clone(true)), lamps: kit.userData.lamps, own })
    }, () => {}) // the page has asked for the same files and says so if they fail
    return () => { live = false }
  }, [])
  useEffect(() => {
    if (!parts) return
    let live = true
    const compile = gl.compileAsync ? gl.compileAsync(group.current, camera, scene) : Promise.resolve()
    const cap = new Promise((r) => setTimeout(r, 2500))
    Promise.race([compile.catch(() => {}), cap]).then(() => {
      if (!live) return
      setShown(true)
      onReady()
      invalidate()
    })
    return () => { live = false }
  }, [parts, gl, scene, camera, invalidate, onReady])
  useEffect(() => {
    if (!shown || low) return
    parts.kits.forEach((k) => addLeaves(k, 'kit'))
    addLeaves(parts.own, 'akriviacity')
    invalidate()
  }, [shown, low, parts, invalidate])
  useEffect(() => {
    group.current?.traverse((o) => { if (o.name === 'leafCards') o.visible = !low })
  }, [low, shown])
  if (!parts) return null
  return (
    <group ref={group} visible={shown} position={[CITY.x, 0, CITY.z]} rotation={[0, CITY.turn, 0]}>
      <primitive object={parts.own} />
      {parts.kits.map((k, i) => (
        <group key={i} position={[i * BLOCK_W, 0, 0]}>
          <primitive object={k} />
          <LampPools lamps={parts.lamps} night={night} />
        </group>
      ))}
      {SCREENS.map(([b, x, y, z, w, h, ...say], i) => <Screen key={i} position={[b * BLOCK_W + x, y, z]} w={w} h={h} say={say} />)}
      <group position={[BLOCK_W, 0, 0]}><Events moving={stop > 0 && !reduce} /></group>
    </group>
  )
}

// In the whole-city view: a name over the city, and a tap to go there
export function CitySign({ onSelect }) {
  const hand = {
    onClick: (e) => { e.stopPropagation(); if (e.delta < 8) onSelect() },
    onPointerOver: (e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' },
    onPointerOut: () => { document.body.style.cursor = '' },
  }
  useEffect(() => () => { document.body.style.cursor = '' }, [])
  return (
    <group position={[CITY.x, 0, CITY.z]} rotation={[0, CITY.turn, 0]}>
      <mesh position={[BLOCK_W, 22, -8]} {...hand}>
        <boxGeometry args={[BLOCK_W * 3, 46, 80]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <Billboard position={[0, 62, 0]}>
        <mesh {...hand}>
          <planeGeometry args={[62, 14]} />
          <meshBasicMaterial color="#10201f" transparent opacity={0.86} toneMapped={false} fog={false} />
        </mesh>
        <Label size={7} position={[0, 0, 0.3]} fog={false}>Akrivia city</Label>
      </Billboard>
    </group>
  )
}
