// The line is a closed loop: eight straight blocks on the sides of an octagon, joined by curved corners.
// Three.js axes: y is up. In a block's own frame x runs along the line (the way the train travels), and z points
// out of the ring, toward the street side and the viewer. Landmarks stand behind the track, toward the centre.
import * as THREE from 'three'
import { BLOCK_W, STATION_DX, TRACK_Z } from './layout.js'

export const N = 8
export const STEP = (Math.PI * 2) / N
// Apothem: far enough out that neighbouring blocks' inner corners just meet (half-width 32 at depth 22).
export const R = 100
export const HALF = BLOCK_W / 2

export const mod = (i) => ((i % N) + N) % N

// Block i's frame: origin on the ring, rotated so its +z faces out (angle i * 45 degrees).
export function blockFrame(i) {
  const a = mod(i) * STEP
  const u = new THREE.Vector2(Math.sin(a), Math.cos(a)) // outward, as (x, z)
  const t = new THREE.Vector2(Math.cos(a), -Math.sin(a)) // along the line
  return { a, u, t, origin: u.clone().multiplyScalar(R) }
}

// A point given in block i's frame (x along, z out), in world (x, z).
export function toWorld(i, x, z) {
  const { u, t, origin } = blockFrame(i)
  return new THREE.Vector2(origin.x + t.x * x + u.x * z, origin.y + t.y * x + u.y * z)
}

// The corner after block i: a quadratic Bezier from block i's end to block i+1's start on the track line,
// with its control point where the two straight tracks would meet. Gives the centreline at offset z.
function lineMeet(p, d, q, e) {
  // p + s d = q + r e
  const den = d.x * e.y - d.y * e.x
  const s = ((q.x - p.x) * e.y - (q.y - p.y) * e.x) / den
  return new THREE.Vector2(p.x + d.x * s, p.y + d.y * s)
}

export function corner(i) {
  const p0 = toWorld(i, HALF, TRACK_Z)
  const p2 = toWorld(i + 1, -HALF, TRACK_Z)
  const c = lineMeet(p0, blockFrame(i).t, p2, blockFrame(i + 1).t)
  const at = (s) => {
    const k = 1 - s
    return new THREE.Vector2(k * k * p0.x + 2 * k * s * c.x + s * s * p2.x, k * k * p0.y + 2 * k * s * c.y + s * s * p2.y)
  }
  const tan = (s) => new THREE.Vector2(
    2 * (1 - s) * (c.x - p0.x) + 2 * s * (p2.x - c.x),
    2 * (1 - s) * (c.y - p0.y) + 2 * s * (p2.y - c.y),
  ).normalize()
  return { p0, p2, c, at, tan }
}

// ---- the whole track as one closed path, measured by arc length
const SAMPLES = 24
const segs = [] // {start, len, kind, i}
let total = 0
const cornerLen = (() => {
  const k = corner(0)
  let len = 0
  let prev = k.at(0)
  for (let j = 1; j <= 64; j++) {
    const p = k.at(j / 64)
    len += p.distanceTo(prev)
    prev = p
  }
  return len
})()
const corners = Array.from({ length: N }, (_, i) => corner(i))
const cornerTable = corners.map((k) => {
  // arc length -> Bezier parameter, for even speed through the curve
  const t = [0]
  let prev = k.at(0)
  for (let j = 1; j <= SAMPLES; j++) {
    const p = k.at(j / SAMPLES)
    t.push(t[j - 1] + p.distanceTo(prev))
    prev = p
  }
  return t
})
for (let i = 0; i < N; i++) {
  segs.push({ start: total, len: BLOCK_W, kind: 'block', i })
  total += BLOCK_W
  segs.push({ start: total, len: cornerLen, kind: 'corner', i })
  total += cornerLen
}
export const LOOP = total
export const PERIOD = BLOCK_W + cornerLen // arc length from one station to the next

// Arc length of station i (its platform centre). Unbounded i keeps counting laps.
export const stationArc = (i) => Math.floor(i / N) * LOOP + segs[mod(i) * 2].start + HALF + STATION_DX
// A ride position p (a station index, fractional while moving) as an arc length.
export const arcOf = (p) => stationArc(0) + p * PERIOD

// Point and direction on the track at arc length s: { p: Vector2 (x, z), t: Vector2 unit }
export function trackAt(s) {
  s = ((s % LOOP) + LOOP) % LOOP
  let lo = 0
  let hi = segs.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (segs[mid].start <= s) lo = mid
    else hi = mid - 1
  }
  const g = segs[lo]
  const d = s - g.start
  if (g.kind === 'block') {
    const { t } = blockFrame(g.i)
    return { p: toWorld(g.i, -HALF + d, TRACK_Z), t: t.clone() }
  }
  const tbl = cornerTable[g.i]
  const scaled = (d / g.len) * tbl[SAMPLES]
  let j = 1
  while (j < SAMPLES && tbl[j] < scaled) j++
  const u = (j - 1 + (scaled - tbl[j - 1]) / Math.max(1e-6, tbl[j] - tbl[j - 1])) / SAMPLES
  const k = corners[g.i]
  return { p: k.at(u), t: k.tan(u) }
}

// Outward normal (x, z) for a direction along the line.
export const outward = (t) => new THREE.Vector2(-t.y, t.x)
