// The curved pieces between blocks, and the park in the middle of the loop. Built here rather than in
// Blender because their shape follows from the ring; they reuse the Blender kit's own materials.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { getModel, material } from './model.js'
import { N, R, corner, outward } from './ring.js'
import { DECK_Y, TRACK_Z } from './layout.js'
import { Label } from './Kit.jsx'
import { MIRROR_LAYER, makeMirror, waterMaterial } from './water.js'

const STEPS = 20
// The inner edge of the corner stops short of the block's back edge: the curve is too tight there
// (the park underneath fills the sliver).
const INNER = TRACK_Z - 17.5

// A band of the corner between offsets z0 and z1 (block frame: z out of the ring) at height y,
// with optional walls hanging down from its inner and outer edges. UVs in world units / tile.
function band(k, z0, z1, y, { tile = 4, outer, inner } = {}) {
  const pos = []
  const uv = []
  const idx = []
  const rows = []
  for (let j = 0; j <= STEPS; j++) {
    const s = j / STEPS
    const p = k.at(s)
    const n = outward(k.tan(s))
    const a = p.clone().addScaledVector(n, z0 - TRACK_Z)
    const b = p.clone().addScaledVector(n, z1 - TRACK_Z)
    rows.push([a, b])
  }
  const quad = (v0, v1, v2, v3) => {
    // v0..v3 around a quad; two triangles
    const base = pos.length / 3
    for (const v of [v0, v1, v2, v3]) { pos.push(v[0], v[1], v[2]); uv.push(v[3], v[4]) }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  for (let j = 0; j < STEPS; j++) {
    const [a0, b0] = rows[j]
    const [a1, b1] = rows[j + 1]
    const v = (q) => [q.x, y, q.y, q.x / tile, q.y / tile]
    quad(v(a0), v(a1), v(b1), v(b0))
    const wall = (p0, p1, depth) => {
      const d0 = 0
      const d1 = p0.distanceTo(p1) / tile
      quad([p0.x, y, p0.y, d0, y / tile], [p0.x, y - depth, p0.y, d0, (y - depth) / tile],
        [p1.x, y - depth, p1.y, d1, (y - depth) / tile], [p1.x, y, p1.y, d1, y / tile])
    }
    if (outer) wall(b0, b1, outer)
    if (inner) wall(a1, a0, inner)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // make the top face up: flip the winding if it came out facing down
  const nrm = g.getAttribute('normal')
  if (nrm.getY(0) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    g.setIndex(idx)
    g.computeVertexNormals()
  }
  return g
}

// Every corner is the same shape turned 45 degrees, so build one (corner 0) and rotate copies.
function useCornerParts() {
  const [mats, setMats] = useState(null)
  useEffect(() => {
    let live = true
    getModel('kit').then(() => {
      if (!live) return
      const m = (n, fallback) => material(n) || new THREE.MeshStandardMaterial({ color: fallback })
      setMats({
        grass: m('grass', '#5e9e3e'), wood: m('wood', '#7a4a2a'), pave: m('pave', '#d9cbb0'), asphalt: m('asphalt', '#4a4540'),
        concrete: m('concrete', '#e8e2d8'), concreteDark: m('concreteDark', '#c8bdb0'), gravel: m('gravel', '#b8ad9f'),
        rail: m('rail', '#6c6f73'), sleeper: m('woodDark', '#5a3d26'), line: m('lineWhite', '#f7f2e6'),
      })
    })
    return () => { live = false }
  }, [])
  const parts = useMemo(() => {
    const k = corner(0)
    const D = DECK_Y
    const list = [
      ['grass', band(k, INNER, 22, 0.3, { tile: 4, outer: 0.3 })],
      ['wood', band(k, 22, 23, 0.0, { tile: 8, outer: 2.4 })],
      ['pave', band(k, 1, 3.5, 0.4, { tile: 3 })],
      ['asphalt', band(k, 3.5, 11.5, 0.42, { tile: 3 })],
      ['pave', band(k, 11.5, 15.65, 0.4, { tile: 3 })],
      ['concrete', band(k, -5.6, 0.4, D + 0.45, { tile: 5, outer: 0.9, inner: 0.9 })],
      ['gravel', band(k, -4.1, -1.1, D + 0.65, { tile: 1.6, outer: 0.2, inner: 0.2 })],
      ['concreteDark', band(k, 0.075, 0.425, D + 1.15, { tile: 5, outer: 0.8, inner: 0.8 })],
      ['concreteDark', band(k, -5.625, -5.275, D + 1.15, { tile: 5, outer: 0.8, inner: 0.8 })],
    ]
    for (const dz of [-0.72, 0.72]) list.push(['rail', band(k, TRACK_Z + dz - 0.07, TRACK_Z + dz + 0.07, D + 0.95, { tile: 1, outer: 0.18, inner: 0.18 })])
    // sleepers, road dashes and a pier, placed along the curve
    const sleepers = []
    const dashes = []
    for (let j = 0; j <= 18; j++) {
      const s = (j + 0.5) / 19
      const p = k.at(s)
      const t = k.tan(s)
      sleepers.push({ p, a: Math.atan2(-t.y, t.x) })
    }
    for (const s of [0.25, 0.75]) {
      const n = outward(k.tan(s))
      const p = k.at(s).clone().addScaledVector(n, 7.5 - TRACK_Z)
      const t = k.tan(s)
      dashes.push({ p, a: Math.atan2(-t.y, t.x) })
    }
    const mid = k.at(0.5)
    const midT = k.tan(0.5)
    return { list, sleepers, dashes, pier: { p: mid, a: Math.atan2(-midT.y, midT.x) } }
  }, [])
  return mats && { ...parts, mats }
}

function Corner({ parts, angle }) {
  const { list, sleepers, dashes, pier, mats } = parts
  return (
    <group rotation={[0, angle, 0]}>
      {list.map(([m, g], i) => <mesh key={i} geometry={g} material={mats[m]} receiveShadow castShadow={m !== 'grass' && m !== 'asphalt'} />)}
      {sleepers.map(({ p, a }, i) => (
        <mesh key={i} position={[p.x, DECK_Y + 0.71, p.y]} rotation={[0, a, 0]} material={mats.sleeper} receiveShadow>
          <boxGeometry args={[0.35, 0.12, 2.6]} />
        </mesh>
      ))}
      {dashes.map(({ p, a }, i) => (
        <mesh key={i} position={[p.x, 0.44, p.y]} rotation={[0, a, 0]} material={mats.line}>
          <boxGeometry args={[2, 0.02, 0.2]} />
        </mesh>
      ))}
      <group position={[pier.p.x, 0, pier.p.y]} rotation={[0, pier.a, 0]}>
        <mesh position={[0, (DECK_Y - 0.3) / 2 + 0.3, 0]} material={mats.concrete} castShadow receiveShadow>
          <boxGeometry args={[1.3, DECK_Y - 0.3, 2.4]} />
        </mesh>
        <mesh position={[0, DECK_Y - 0.7, 0]} material={mats.concreteDark} castShadow>
          <boxGeometry args={[2.0, 0.6, 5.2]} />
        </mesh>
      </group>
    </group>
  )
}

export function Corners() {
  const parts = useCornerParts()
  if (!parts) return null
  // corner 0 joins block 0 to block 1; corner i is the same piece turned by i * 45 degrees
  return Array.from({ length: N }, (_, i) => <Corner key={i} parts={parts} angle={i * (Math.PI * 2) / N} />)
}

// ---- the park in the middle of the loop: a lawn, a lake with an island sign, and trees
// Where the lakeside view stands: this way from the middle of the park, looking across at the trophy with
// the evening sun low beside it
export const LAKESIDE = (() => {
  const a = Math.atan2(0.85, -0.53) - 0.33
  return { x: Math.sin(a), z: Math.cos(a) }
})()

const TREES = (() => {
  const out = []
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let k = 0; k < 70; k++) {
    const a = rnd() * Math.PI * 2
    const r = 40 + rnd() * 32
    let x = Math.cos(a) * r
    let z = Math.sin(a) * r
    // keep the view across the lake open: a tree standing in its line steps aside
    const ahead = x * LAKESIDE.x + z * LAKESIDE.z
    const aside = x * LAKESIDE.z - z * LAKESIDE.x
    if (ahead > 0 && Math.abs(aside) < 11) {
      const step = (aside < 0 ? -11 : 11) - aside
      x += LAKESIDE.z * step
      z -= LAKESIDE.x * step
    }
    out.push([x, z, 1 + rnd() * 0.9, rnd()])
  }
  return out
})()

// A silver cup on a plinth in the middle of the park, for the national runner-up place at Google
// Build with AI: Code for Communities 2026. Two faces of the plinth carry the result, two the city's
// name. Tap it to ride to the AI Lab station, which tells the story.
const CUP = [
  [0, 0], [0.75, 0], [0.8, 0.35], [0.55, 0.8], [0.38, 1.4], [0.38, 2.4], [0.85, 2.65], [0.85, 2.85],
  [0.4, 3.1], [0.45, 3.4], [1.3, 3.75], [2.2, 4.5], [2.75, 5.7], [2.95, 7.0], [3.05, 7.6], [2.9, 7.65], [2.75, 7.1],
].map(([x, y]) => new THREE.Vector2(x, y))
const PLINTH_R = 3.4
// the bowl widens by about 0.46 per unit of height there, so its surface faces slightly down
const MEDAL_TILT = Math.atan(0.46)
const FACE = PLINTH_R * Math.cos(Math.PI / 8) // distance from the centre to an octagon face

function Trophy({ onClick }) {
  const silver = useMemo(() => new THREE.MeshStandardMaterial({ color: '#dfe3ea', metalness: 1, roughness: 0.18, envMapIntensity: 1.6, side: THREE.DoubleSide }), [])
  // brighter and less mirror-like than real gold, so the "2" on it reads from far away
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffc93c', metalness: 0.45, roughness: 0.35, emissive: '#5a3a00', emissiveIntensity: 0.25 }), [])
  const ink = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b1d16', roughness: 0.5 }), [])
  const plate = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fdf6e3', roughness: 0.6 }), [])
  // a cream plaque on four of the plinth's eight faces: the result on two, the city's name on two
  const result = (
    <>
      <Label size={0.95} position={[0, 0.62, 0]} color="#2b1d16">2nd</Label>
      <Label size={0.42} position={[0, -0.05, 0]} color="#e0472a">in India</Label>
      <Label size={0.21} position={[0, -0.62, 0]} color="#5a4a3e" maxWidth={2} textAlign="center" lineHeight={1.15}>Google Build with AI 2026</Label>
    </>
  )
  const name = (
    <>
      <Label size={0.58} position={[0, 0.35, 0]} color="#2b1d16">SURESH</Label>
      <Label size={0.3} position={[0, -0.35, 0]} color="#0f9b8e">METRO CITY</Label>
    </>
  )
  const faces = [[0, result], [Math.PI, result], [Math.PI / 2, name], [-Math.PI / 2, name]]
  return (
    <group position={[0, 0.9, 0]} scale={2.6}
      onClick={(e) => { e.stopPropagation(); if (e.delta < 8) onClick?.() }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = '' }}>
      {/* plinth: a straight dark octagon (flat faces, so the plaques sit flush) with a gold band */}
      <mesh position={[0, 1.7, 0]} rotation={[0, Math.PI / 8, 0]} material={ink} castShadow receiveShadow>
        <cylinderGeometry args={[PLINTH_R, PLINTH_R, 3.4, 8]} />
      </mesh>
      <mesh position={[0, 3.5, 0]} rotation={[0, Math.PI / 8, 0]} material={gold} castShadow>
        <cylinderGeometry args={[PLINTH_R - 0.3, PLINTH_R, 0.3, 8]} />
      </mesh>
      {faces.map(([ry, text], i) => (
        <group key={i} rotation={[0, ry, 0]}>
          <mesh position={[0, 1.75, FACE + 0.03]} material={plate}>
            <boxGeometry args={[2.3, 2.5, 0.06]} />
          </mesh>
          <group position={[0, 1.75, FACE + 0.07]}>{text}</group>
        </group>
      ))}
      {/* the cup */}
      <group position={[0, 3.65, 0]} scale={1.35}>
        <mesh material={silver} castShadow>
          <latheGeometry args={[CUP, 48]} />
        </mesh>
        {[1, -1].map((side) => (
          <mesh key={side} position={[side * 2.75, 5.5, 0]} rotation={[0, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2]} material={silver} castShadow>
            <torusGeometry args={[1.05, 0.2, 12, 24, Math.PI]} />
          </mesh>
        ))}
        {/* a gold "2" medallion on the front and back of the bowl, lying flat on its sloping side */}
        {[0, Math.PI].map((ry) => (
          <group key={ry} rotation={[0, ry, 0]}>
            <group position={[0, 5.15, 2.6]} rotation={[MEDAL_TILT, 0, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={gold}>
                <cylinderGeometry args={[1.05, 1.05, 0.14, 40]} />
              </mesh>
              <mesh position={[0, 0, 0.075]} material={ink}>
                <ringGeometry args={[0.88, 0.96, 40]} />
              </mesh>
              <Label size={1.45} position={[0, 0.02, 0.08]} color="#2b1d16">2</Label>
            </group>
          </group>
        ))}
      </group>
    </group>
  )
}

const LAKE_Y = 0.24

// The lake mirrors the trophy, the island, the trees and the sky. On slow devices, only the sky.
function Lake({ low }) {
  const mirror = useMemo(() => makeMirror(LAKE_Y, 27.5), [])
  const mat = useMemo(() => waterMaterial({
    color: '#3f8fb5', lake: true, tile: 13, strength: 0.16, fresnel: 3,
    foam: 'd = min(27.0 - length(w), length(w) - 12.2);',
  }), [])
  useEffect(() => () => { mirror.target.dispose(); mat.dispose() }, [mirror, mat])
  return (
    <mesh position={[0, LAKE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} receiveShadow
      onBeforeRender={(gl, scene, camera) => mirror.render(gl, scene, camera, mat.userData.uniforms, low)}>
      <circleGeometry args={[27.5, 64]} />
    </mesh>
  )
}

export function Park({ onTrophy, low }) {
  // what the lake reflects (small lettering is left out)
  const mirrored = useRef()
  useLayoutEffect(() => {
    mirrored.current.traverse((o) => { if (o.isMesh && o.text === undefined) o.layers.enable(MIRROR_LAYER) })
  }, [])
  const leafCols = ['#5f9e45', '#7bb24f', '#4a8a3c']
  const apothem = R - 22 + 1.5 // reaches just under the blocks' back edges
  const radius = apothem / Math.cos(Math.PI / N)
  return (
    <group>
      <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, Math.PI / N]} receiveShadow>
        <circleGeometry args={[radius, N]} />
        <meshStandardMaterial color="#5a9a3b" roughness={0.95} />
      </mesh>
      <mesh position={[0, -1.1, 0]} rotation={[0, Math.PI / N, 0]}>
        <cylinderGeometry args={[radius, radius, 2.4, N]} />
        <meshStandardMaterial color="#7a4a2a" roughness={0.7} />
      </mesh>
      {/* lake with a stone rim */}
      <mesh position={[0, 0.26, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[27, 29, 64]} />
        <meshStandardMaterial color="#d8d0c4" roughness={0.9} />
      </mesh>
      <Lake low={low} />
      <group ref={mirrored}>
      {/* island with the trophy: 2nd in India at Google Build with AI 2026 */}
      <mesh position={[0, 0.5, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[11.5, 12.5, 0.8, 40]} />
        <meshStandardMaterial color="#6aa84a" roughness={0.95} />
      </mesh>
      <Trophy onClick={onTrophy} />
      {TREES.map(([x, z, s, c], i) => (
        <group key={i} position={[x, 0.2, z]} scale={s}>
          <mesh position={[0, 0.9, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.25, 1.8, 8]} />
            <meshStandardMaterial color="#6b4a30" roughness={0.9} />
          </mesh>
          <mesh position={[0, 2.8, 0]} castShadow>
            <icosahedronGeometry args={[1.5, 1]} />
            <meshStandardMaterial color={leafCols[Math.floor(c * 3)]} roughness={0.9} flatShading />
          </mesh>
        </group>
      ))}
      </group>
    </group>
  )
}
