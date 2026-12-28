// The cities across the water and the bridges to them. The bridges are made here from the loop's own materials
// and always there; each city is a model of its own (blender/build_city.py) that is fetched only when someone
// asks to go, and shown only while the train is there: until then plain towers hold its place (Skyline.jsx).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BLOCK_W, DECK_Y, TRACK_Z, palette } from './layout.js'
import { outward } from './ring.js'
import { BRIDGE_LEN, CITY, CITY_BLOCKS, bend, cityToWorld, straight, turnOf } from './branch.js'
import { PLANS } from './cityPlans.js'
import { Traffic } from './Traffic.jsx'
import { band, rect, sweep, useSharedMaterials } from './Corners.jsx'
import { Label } from './Kit.jsx'
import { LampPools } from './Districts.jsx'
import { Screen, StationNames } from './Displays.jsx'
import { addLeaves } from './foliage.js'
import { getModel } from './model.js'

const RAIL = DECK_Y + 0.95

// `from`: the stations (block numbers) that have a city
export function Bridges({ from }) {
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
  return from.map((f) => (
    <group key={f} rotation={[0, turnOf(f), 0]}>
      {parts.map(([m, g]) => <mesh key={m} geometry={g} material={mats[m]} castShadow receiveShadow raycast={() => {}} />)}
    </group>
  ))
}

// ---- the cities themselves

// Things running through a city's glass tubes: events, sheets of paper, medicine
function Flow({ flow, moving }) {
  const ref = useRef()
  const clock = useRef(0)
  const { each, routes, colors, size, lane, speed, block } = flow
  const { paths, geo, mat } = useMemo(() => ({
    paths: routes.map((r) => {
      const pts = r.map((q) => new THREE.Vector3(...q))
      const at = [0]
      for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + pts[i].distanceTo(pts[i - 1]))
      return { pts, at, len: at[at.length - 1] }
    }),
    geo: new THREE.BoxGeometry(1, 1, 1),
    mat: new THREE.MeshBasicMaterial({ toneMapped: false }),
  }), [routes])
  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  const placed = useRef(false)
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), d: new THREE.Vector3(), s: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0) }), [])
  useEffect(() => {
    const c = new THREE.Color()
    for (let i = 0; i < each * routes.length; i++) ref.current.setColorAt(i, c.set(colors[Math.floor(i / each)]))
    ref.current.instanceColor.needsUpdate = true
  }, [each, routes, colors])
  useFrame((state, dt) => {
    if (!moving && placed.current) return
    placed.current = true
    if (moving) clock.current += Math.min(dt, 0.1)
    const { m, q, p, d, s, x } = tmp
    paths.forEach((path, l) => {
      for (let i = 0; i < each; i++) {
        const run = ((clock.current * (speed + l * 0.4)) + (i / each) * path.len) % path.len
        let j = 1
        while (path.at[j] < run) j++
        const [a, b] = [path.pts[j - 1], path.pts[j]]
        d.copy(b).sub(a)
        p.copy(a).addScaledVector(d, (run - path.at[j - 1]) / (path.at[j] - path.at[j - 1]))
        q.setFromUnitVectors(x, d.normalize())
        s.set(...(lane && p.x > lane[0] && p.x < lane[1] ? lane[2] : size))
        ref.current.setMatrixAt(l * each + i, m.compose(p, q, s))
      }
    })
    ref.current.instanceMatrix.needsUpdate = true
    if (moving) state.invalidate()
  })
  return <instancedMesh ref={ref} position={[block * BLOCK_W, 0, 0]} args={[geo, mat, each * routes.length]} frustumCulled={false} raycast={() => {}} />
}

// `id`, `from`: the city's station. `shown`: the train is there, or on the way there or back. Says when the city
// is on the GPU and ready to visit.
export function CityScene({ id, from, shown, night, low, reduce, onReady }) {
  const { gl, scene, camera, invalidate } = useThree()
  const [parts, setParts] = useState(null)
  const [made, setMade] = useState(false)
  const group = useRef()
  useEffect(() => {
    let live = true
    Promise.all([getModel('kit'), getModel(`${id}city`)]).then(([kit, own]) => {
      if (live) setParts({ kits: Array.from({ length: CITY_BLOCKS }, () => kit.clone(true)), lamps: kit.userData.lamps, own })
    }, () => {}) // the page has asked for the same files and says so if they fail
    return () => { live = false }
  }, [id])
  useEffect(() => {
    if (!parts) return
    let live = true
    const compile = gl.compileAsync ? gl.compileAsync(group.current, camera, scene) : Promise.resolve()
    const cap = new Promise((r) => setTimeout(r, 2500))
    Promise.race([compile.catch(() => {}), cap]).then(() => {
      if (!live) return
      setMade(true)
      onReady(id)
      invalidate()
    })
    return () => { live = false }
  }, [parts, gl, scene, camera, invalidate, onReady, id])
  useEffect(() => {
    if (!made || low) return
    parts.kits.forEach((k) => addLeaves(k, 'kit'))
    addLeaves(parts.own, `${id}city`)
    invalidate()
  }, [made, low, parts, id, invalidate])
  useEffect(() => {
    group.current?.traverse((o) => { if (o.name === 'leafCards') o.visible = !low })
  }, [low, made])
  if (!parts) return null
  const plan = PLANS[id]
  const live = shown && made
  return (
    <group rotation={[0, turnOf(from), 0]}>
    <group ref={group} visible={live} position={[CITY.x, 0, CITY.z]} rotation={[0, CITY.turn, 0]}>
      <primitive object={parts.own} />
      {parts.kits.map((k, i) => (
        <group key={i} position={[i * BLOCK_W, 0, 0]}>
          <primitive object={k} />
          <LampPools lamps={parts.lamps} night={night} />
        </group>
      ))}
      {plan.signs.map(([no, name, color], i) => <group key={no} position={[i * BLOCK_W, 0, 0]}><StationNames no={no} name={name} color={color} /></group>)}
      {plan.screens.map(([b, x, y, z, w, h, ...say], i) => <Screen key={i} position={[b * BLOCK_W + x, y, z]} w={w} h={h} say={say} />)}
      {live && plan.flows.map((f, i) => <Flow key={i} flow={f} moving={!reduce} />)}
    </group>
    </group>
  )
}

function streetOf(from) {
  const a = cityToWorld(from, -BLOCK_W / 2, TRACK_Z)
  const t = cityToWorld(from, BLOCK_W / 2, TRACK_Z).sub(a).normalize()
  return { len: BLOCK_W * CITY_BLOCKS, at: (s) => ({ p: a.clone().addScaledVector(t, s), t }) }
}

// The city's traffic stands outside its turned group: the street is given in the world's own coordinates
export const CityTraffic = ({ from, night, reduce }) => {
  const street = useMemo(() => streetOf(from), [from])
  return <Traffic night={night} active reduce={reduce} street={street} />
}

// In the whole-city view: a name over the city, and a tap to go there
export function CitySign({ from, label, color, onSelect }) {
  const hand = {
    onClick: (e) => { e.stopPropagation(); if (e.delta < 8) onSelect() },
    onPointerOver: (e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' },
    onPointerOut: () => { document.body.style.cursor = '' },
  }
  useEffect(() => () => { document.body.style.cursor = '' }, [])
  return (
    <group rotation={[0, turnOf(from), 0]}>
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
        <Label size={7} position={[0, 0, 0.3]} fog={false}>{label}</Label>
        <mesh position={[0, -6.4, 0.2]} raycast={() => {}}><planeGeometry args={[62, 1.2]} /><meshBasicMaterial color={palette[color]} toneMapped={false} fog={false} /></mesh>
      </Billboard>
    </group>
    </group>
  )
}
