// The branch lines to the cities: each leaves the loop at the end of its station's block, crosses the water on
// a bridge and runs straight through its city. Distances are measured along it from the station's platform.
// All are one shape, worked out here for the Akrivia block and turned by whole blocks for the others.
import * as THREE from 'three'
import { BLOCK_W, STATION_DX, TRACK_Z } from './layout.js'
import { HALF, STEP, arcOf, blockFrame, outward, toWorld, trackAt } from './ring.js'

export const FROM = 2 // the block the shape is worked out for
const deg = Math.PI / 180
const BEND = 26 // how far either side of its corner the curve reaches
const SHORE = 216 // from the curve's corner to the city's edge
export const CITY_BLOCKS = 3

const p0 = toWorld(FROM, HALF, TRACK_Z)
const t0 = blockFrame(FROM).t
const e = new THREE.Vector2(Math.sin(112 * deg), Math.cos(112 * deg)) // straight out from the island
const c = p0.clone().addScaledVector(t0, BEND)
const p2 = c.clone().addScaledVector(e, BEND)
const side = outward(e)

const bendAt = (s) => {
  const k = 1 - s
  return new THREE.Vector2(k * k * p0.x + 2 * k * s * c.x + s * s * p2.x, k * k * p0.y + 2 * k * s * c.y + s * s * p2.y)
}
const bendTan = (s) => new THREE.Vector2(
  (1 - s) * (c.x - p0.x) + s * (p2.x - c.x), (1 - s) * (c.y - p0.y) + s * (p2.y - c.y)).normalize()
const TABLE = (() => {
  const t = [0]
  for (let j = 1; j <= 32; j++) t.push(t[j - 1] + bendAt(j / 32).distanceTo(bendAt((j - 1) / 32)))
  return t
})()
const BEND_LEN = TABLE[32]
export const LEAVES = HALF - STATION_DX // where the branch leaves the block
const STRAIGHT = LEAVES + BEND_LEN
export const BRIDGE_LEN = SHORE - BEND // the straight part over the water
const CITY_AT = STRAIGHT + BRIDGE_LEN // the first city block's near edge

// The two pieces as Corners.jsx sweeps them: a point and a direction for s in 0..1
export const bend = { at: bendAt, tan: bendTan, steps: 14 }
export const straight = { at: (s) => p2.clone().addScaledVector(e, BRIDGE_LEN * s), tan: () => e.clone(), steps: 24 }

// Where the stops are: 0 is Akrivia itself, then the middle of each city platform
export const STOPS = [0, ...Array.from({ length: CITY_BLOCKS }, (_, i) => CITY_AT + HALF + STATION_DX + i * BLOCK_W)]

export const turnOf = (from) => (from - FROM) * STEP
function turned(q, a) {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return new THREE.Vector2(q.x * c + q.y * s, q.y * c - q.x * s)
}
// Point and direction at distance d along the branch from station `from`
export function branchAt(from, d) {
  if (d <= LEAVES) return trackAt(arcOf(from) + d)
  const { p, t } = beyond(d)
  const a = turnOf(from)
  return { p: turned(p, a), t: turned(t, a) }
}
function beyond(d) {
  if (d >= STRAIGHT) return { p: p2.clone().addScaledVector(e, d - STRAIGHT), t: e.clone() }
  const want = d - LEAVES
  let j = 1
  while (j < 32 && TABLE[j] < want) j++
  const s = (j - 1 + (want - TABLE[j - 1]) / (TABLE[j] - TABLE[j - 1])) / 32
  return { p: bendAt(s), t: bendTan(s) }
}

// The city's own frame: x along the line, z toward the viewer, its origin in the middle of the first block
export const CITY = (() => {
  const o = c.clone().addScaledVector(e, SHORE + HALF).addScaledVector(side, -TRACK_Z)
  return { x: o.x, z: o.y, turn: Math.atan2(-e.y, e.x) }
})()
export const cityToWorld = (from, x, z) => turned(new THREE.Vector2(CITY.x + e.x * x + side.x * z, CITY.z + e.y * x + side.y * z), turnOf(from))
// is this spot inside the ground the city of station `from` needs?
export function inCity(from, x, z) {
  const q = turned(new THREE.Vector2(x, z), -turnOf(from))
  const dx = q.x - CITY.x
  const dz = q.y - CITY.z
  const u = dx * e.x + dz * e.y
  const v = dx * side.x + dz * side.y
  return u > -60 && u < 200 && v > -72 && v < 88
}

const smooth = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k) }
// 0 at the stops, 1 well out on the bridge
export const crossing = (d) => smooth((d - 26) / 60) * smooth((STOPS[1] - 24 - d) / 60)
