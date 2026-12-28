// The curved pieces between blocks, and the park in the middle of the loop. Built here rather than in
// Blender because their shape follows from the ring; they reuse the Blender kit's own materials.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { getModel, material } from './model.js'
import { N, R, corner, outward } from './ring.js'
import { DECK_Y, TRACK_Z } from './layout.js'
import { Label } from './Kit.jsx'
import { Lawn, ParkTrees } from './Nature.jsx'
import { MIRROR_LAYER, makeMirror, waterMaterial } from './water.js'

// The inner edge of the corner stops short of the block's back edge: the curve is too tight there
// (the park underneath fills the sliver).
const INNER = TRACK_Z - 17.5

// A band of the corner between offsets z0 and z1 (block frame: z out of the ring) at height y,
// with optional walls hanging down from its inner and outer edges. UVs in world units / tile.
export function band(k, z0, z1, y, { tile = 4, outer, inner } = {}) {
  const STEPS = k.steps ?? 20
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

// A cross-section ([offset from the track's middle, height], going round) swept along the corner
export function sweep(k, profile, { tile = 6, closed = true } = {}) {
  const STEPS = k.steps ?? 20
  const pos = []
  const uv = []
  const idx = []
  const n = closed ? profile.length : profile.length - 1
  let run = 0
  for (let j = 0; j < STEPS; j++) {
    const rows = [j / STEPS, (j + 1) / STEPS].map((s) => {
      const p = k.at(s)
      const o = outward(k.tan(s))
      return profile.map(([d, y]) => [p.x + o.x * d, y, p.y + o.y * d])
    })
    const len = k.at(j / STEPS).distanceTo(k.at((j + 1) / STEPS))
    let round = 0
    for (let i = 0; i < n; i++) {
      const [a, b] = [profile[i], profile[(i + 1) % profile.length]]
      const wide = Math.hypot(b[0] - a[0], b[1] - a[1])
      const base = pos.length / 3
      const [A, B, C, D] = [rows[0][i], rows[0][(i + 1) % profile.length], rows[1][(i + 1) % profile.length], rows[1][i]]
      pos.push(...A, ...B, ...C, ...D)
      uv.push(run / tile, round / tile, run / tile, (round + wide) / tile, (run + len) / tile, (round + wide) / tile, (run + len) / tile, round / tile)
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      round += wide
    }
    run += len
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
export const rect = (d0, d1, y0, y1) => [[d1, y0], [d1, y1], [d0, y1], [d0, y0]]
const NAMES = { grass: '#47602f', quay: '#77736c', quayCap: '#a29d94', pave: '#8f8b84', asphalt: '#3b3b3d', concrete: '#a9a49c', concreteDark: '#8b867e', gravel: '#7f7a73', rail: '#c3c6ca', railSide: '#5b463a', steel: '#a9adb3', steelDark: '#33373c', concreteSleeper: '#8f8b84', lineWhite: '#d9d7d0', tactile: '#c99a2e', rubber: '#1b1c1e', ledWarm: '#ffe2b8', tailLight: '#c22a1c' }

// Every corner is the same shape turned 45 degrees: one piece, one mesh per material, drawn eight times.
// The sections match blender/build_block.py (its y is minus our z).
export function useSharedMaterials() {
  const [mats, setMats] = useState(null)
  useEffect(() => {
    let live = true
    getModel('kit').then(() => {
      if (live) setMats(Object.fromEntries(Object.entries(NAMES).map(([n, c]) => [n, material(n) || new THREE.MeshStandardMaterial({ color: c })])))
    }, () => {})
    return () => { live = false }
  }, [])
  return mats
}

function useCornerParts() {
  const mats = useSharedMaterials()
  const parts = useMemo(() => {
    const k = corner(0)
    const by = {}
    const add = (m, g) => (by[m] ||= []).push(g)
    const T = TRACK_Z
    const RAIL = DECK_Y + 0.95
    const at = (z0, z1, y0, y1) => rect(z0 - T, z1 - T, y0, y1) // offsets given in the block's own z
    add('grass', band(k, INNER, 22, 0.3, { tile: 4 }))
    add('quay', sweep(k, [[23 - T, -2.4], [23 - T, -0.06], [22 - T, -0.06]], { closed: false }))
    add('quayCap', sweep(k, at(22.1, 23.1, -0.2, 0.34)))
    add('pave', band(k, -5.9, 3.4, 0.42, { tile: 4 }))
    add('pave', band(k, 11.6, 15.65, 0.42, { tile: 4, outer: 0.12 }))
    add('asphalt', band(k, 3.4, 11.6, 0.42, { tile: 4 }))
    for (const z of [3.4, 11.6]) add('concrete', sweep(k, at(z - 0.13, z + 0.13, 0.28, 0.5)))
    for (const z of [2.9, 12.35]) add('tactile', band(k, z - 0.17, z + 0.17, 0.432, { tile: 1 }))
    for (const z of [3.95, 11.05]) add('lineWhite', band(k, z - 0.05, z + 0.05, 0.428, { tile: 1 }))
    // the box girder, parapets, trackbed, rails and overhead line
    add('concrete', sweep(k, [[1.25, 4.72], [1.75, 5.85], [3, 6.18], [3, 6.45], [-3, 6.45], [-3, 6.18], [-1.75, 5.85], [-1.25, 4.72]]))
    for (const d of [-2.85, 2.85]) {
      add('concreteDark', sweep(k, rect(d - 0.13, d + 0.13, 6.45, 7.18), { tile: 5 }))
      add('concrete', sweep(k, rect(d - 0.17, d + 0.17, 7.18, 7.24)))
      add('steel', sweep(k, rect(d - 0.03, d + 0.03, 7.43, 7.49)))
    }
    add('gravel', band(k, T - 1.5, T + 1.5, 6.66, { tile: 1.6, outer: 0.21, inner: 0.21 }))
    for (const d of [-0.72, 0.72]) {
      add('railSide', sweep(k, rect(d - 0.05, d + 0.05, 6.78, RAIL - 0.004)))
      add('rail', sweep(k, rect(d - 0.04, d + 0.04, RAIL - 0.02, RAIL)))
    }
    for (const y of [RAIL + 3.66, RAIL + 4.5]) add('steelDark', sweep(k, rect(-0.013, 0.013, y - 0.013, y + 0.013)))
    // pieces set along the curve
    const put = (m, g, s, off, y) => {
      const p = k.at(s)
      const t = k.tan(s)
      const n = outward(t)
      const q = new THREE.Matrix4().makeRotationY(Math.atan2(-t.y, t.x)).setPosition(p.x + n.x * off, y, p.y + n.y * off)
      add(m, g.applyMatrix4(q))
    }
    for (let j = 0; j < 19; j++) put('concreteSleeper', new THREE.BoxGeometry(0.3, 0.16, 2.3), (j + 0.5) / 19, 0, 6.69)
    for (const s of [0.2, 0.5, 0.8]) put('lineWhite', new THREE.BoxGeometry(2, 0.012, 0.12), s, 7.5 - T, 0.424)
    put('concrete', new THREE.CylinderGeometry(0.74, 0.74, 3.9, 32), 0.5, 0, 2.25)
    put('concrete', new THREE.CylinderGeometry(1.7, 0.74, 0.75, 32), 0.5, 0, 3.95)
    put('concrete', new THREE.BoxGeometry(1.42, 0.3, 3.5), 0.5, 0, 4.36)
    put('concreteDark', new THREE.CylinderGeometry(1.15, 1.15, 0.35, 32), 0.5, 0, 0.55)
    for (const e of [-0.85, 0.85]) put('rubber', new THREE.BoxGeometry(0.5, 0.24, 0.42), 0.5, e, 4.6)
    put('steel', new THREE.BoxGeometry(0.2, 5, 0.2), 0.5, 2.72, 8.95)
    put('steel', new THREE.BoxGeometry(0.07, 0.07, 2.72), 0.5, 1.36, RAIL + 4.5)
    put('steel', new THREE.BoxGeometry(0.06, 0.06, 3), 0.5, 1.2, RAIL + 3.86)
    const merged = Object.entries(by).map(([m, gs]) => {
      const flat = gs.map((g) => { const f = g.index ? g.toNonIndexed() : g; return f })
      const g = mergeGeometries(flat)
      gs.forEach((x) => x.dispose())
      return [m, g]
    })
    return merged
  }, [])
  useEffect(() => () => parts.forEach(([, g]) => g.dispose()), [parts])
  return mats && { parts, mats }
}

const FLAT = ['grass', 'asphalt', 'pave', 'lineWhite', 'tactile']
export function Corners() {
  const made = useCornerParts()
  if (!made) return null
  // corner 0 joins block 0 to block 1; corner i is the same piece turned by i * 45 degrees
  return Array.from({ length: N }, (_, i) => (
    <group key={i} rotation={[0, i * (Math.PI * 2) / N, 0]}>
      {made.parts.map(([m, g]) => <mesh key={m} geometry={g} material={made.mats[m]} receiveShadow castShadow={!FLAT.includes(m)} />)}
    </group>
  ))
}

// ---- the park in the middle of the loop: a lawn, a lake with an island sign, and trees
// Where the lakeside view stands: this way from the middle of the park, looking across at the trophy with
// the evening sun low beside it
export const LAKESIDE = (() => {
  const a = Math.atan2(0.85, -0.53) - 0.33
  return { x: Math.sin(a), z: Math.cos(a) }
})()

export const TREES = (() => {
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
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d9a53a', metalness: 0.45, roughness: 0.35, emissive: '#5a3a00', emissiveIntensity: 0.25 }), [])
  const ink = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1d2126', roughness: 0.5 }), [])
  const plate = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e6dfd0', roughness: 0.6 }), [])
  // a cream plaque on four of the plinth's eight faces: the result on two, the city's name on two
  const result = (
    <>
      <Label size={0.95} position={[0, 0.62, 0]} color="#1d2126">2nd</Label>
      <Label size={0.42} position={[0, -0.05, 0]} color="#b8452e">in India</Label>
      <Label size={0.21} position={[0, -0.62, 0]} color="#5a4a3e" maxWidth={2} textAlign="center" lineHeight={1.15}>Google Build with AI 2026</Label>
    </>
  )
  const name = (
    <>
      <Label size={0.58} position={[0, 0.35, 0]} color="#1d2126">SURESH</Label>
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
              <Label size={1.45} position={[0, 0.02, 0.08]} color="#1d2126">2</Label>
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
    color: '#2c5a68', lake: true, tile: 13, strength: 0.16, fresnel: 3,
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

export const PARK = R - 22 + 1.5 // the lawn's apothem: it reaches just under the blocks' back edges

export function Park({ onTrophy, low }) {
  // what the lake reflects (small lettering is left out)
  const mirrored = useRef()
  useLayoutEffect(() => {
    mirrored.current.traverse((o) => { if (o.isMesh && o.text === undefined) o.layers.enable(MIRROR_LAYER) })
  }, [])
  const apothem = PARK
  const radius = apothem / Math.cos(Math.PI / N)
  return (
    <group>
      <Lawn radius={radius} sides={N} />
      <ParkTrees trees={TREES} low={low} />
      <mesh position={[0, -1.1, 0]} rotation={[0, Math.PI / N, 0]}>
        <cylinderGeometry args={[radius, radius, 2.4, N]} />
        <meshStandardMaterial color="#77736c" roughness={0.7} />
      </mesh>
      {/* lake with a stone rim */}
      <mesh position={[0, 0.26, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[27, 29, 64]} />
        <meshStandardMaterial color="#9c978f" roughness={0.9} />
      </mesh>
      <Lake low={low} />
      <group ref={mirrored}>
      {/* island with the trophy: 2nd in India at Google Build with AI 2026 */}
      <mesh position={[0, 0.5, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[11.5, 12.5, 0.8, 40]} />
        <meshStandardMaterial color="#47602f" roughness={0.95} />
      </mesh>
      <Trophy onClick={onTrophy} />
      </group>
    </group>
  )
}
