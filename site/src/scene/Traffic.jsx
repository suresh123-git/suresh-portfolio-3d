// Traffic on both lanes of the ring road: saloons, SUVs, three-wheelers and a bus. Each kind is one body
// shape, one glasshouse, wheels and lights, drawn as instances, so the whole street is a dozen draw calls.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LOOP, outward, trackAt } from './ring.js'
import { TRACK_Z } from './layout.js'

const LANES = [
  { off: 5.5 - TRACK_Z, dir: 1 }, // the lane nearer the viaduct runs with the train
  { off: 9.0 - TRACK_Z, dir: -1 },
]

// A body seen from the side ([x, y] points, front at +x), extruded to its width; the edges are rounded off
// and the top drawn in a little.
function hull(points, width, bevel, narrow = 0, from = 0) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 4 })
  g.translate(0, 0, -(width - 2 * bevel) / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) > from) p.setZ(i, p.getZ(i) * (1 - narrow * (p.getY(i) - from)))
  g.computeVertexNormals()
  g.deleteAttribute('uv')
  return g
}
const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z); g.deleteAttribute('uv'); return g.toNonIndexed() }
const wheels = (xs, r, half) => mergeGeometries(xs.flatMap((x) => [1, -1].map((s) => {
  const g = new THREE.CylinderGeometry(r, r, 0.17, 18).rotateX(Math.PI / 2).translate(x, r, s * half)
  g.deleteAttribute('uv')
  return g.toNonIndexed()
})))

const KINDS = {
  saloon: {
    n: 9, colors: ['#e9eaec', '#1c1f24', '#8d9298', '#6e1f1c', '#24405f', '#c9c6bf'], speed: 8,
    body: () => hull([[-1.2, 0.2], [1.18, 0.2], [1.22, 0.42], [1.1, 0.5], [0.55, 0.56], [-0.75, 0.58], [-1.16, 0.55], [-1.23, 0.4]], 0.98, 0.06),
    roof: () => hull([[0.62, 0.52], [0.2, 0.8], [-0.52, 0.82], [-0.98, 0.54]], 0.9, 0.05, 0.6, 0.55),
    cap: () => box(0.62, 0.03, 0.66, -0.16, 0.82, 0),
    wheel: () => wheels([-0.74, 0.76], 0.18, 0.43), front: [1.2, 0.42, 0.33], rear: [-1.21, 0.47, 0.35],
  },
  suv: {
    n: 6, colors: ['#f0f0ee', '#23272c', '#4b5a4a', '#9b3b28', '#5f6a78'], speed: 7,
    body: () => hull([[-1.2, 0.26], [1.2, 0.26], [1.24, 0.58], [1.12, 0.68], [0.6, 0.72], [-1.2, 0.72], [-1.24, 0.55]], 1.04, 0.06),
    roof: () => hull([[0.66, 0.68], [0.34, 1.0], [-1.02, 1.02], [-1.18, 0.7]], 0.96, 0.05, 0.4, 0.7),
    cap: () => box(1.22, 0.035, 0.76, -0.36, 1.02, 0),
    wheel: () => wheels([-0.76, 0.78], 0.22, 0.45), front: [1.22, 0.56, 0.36], rear: [-1.23, 0.62, 0.42],
  },
  auto: {
    n: 5, colors: ['#d8a21c'], speed: 6,
    body: () => hull([[-0.75, 0.2], [0.6, 0.2], [0.78, 0.4], [0.72, 0.56], [0.45, 0.6], [0.3, 0.42], [-0.3, 0.42], [-0.72, 0.62]], 0.78, 0.05),
    roof: () => hull([[0.62, 0.56], [0.44, 0.96], [0.34, 0.96], [0.5, 0.56]], 0.7, 0.03),
    cap: () => mergeGeometries([box(1.25, 0.06, 0.8, -0.14, 0.99, 0), box(0.06, 0.45, 0.76, -0.72, 0.78, 0)]),
    wheel: () => wheels([-0.5], 0.16, 0.34), front: [0.78, 0.42, 0.0], rear: [-0.76, 0.42, 0.3],
  },
  bus: {
    n: 2, colors: ['#a8352a', '#1f6a66'], speed: 6,
    body: () => hull([[-3.1, 0.26], [3.1, 0.26], [3.14, 0.9], [-3.12, 0.9]], 1.24, 0.05),
    roof: () => hull([[3.1, 0.88], [3.02, 1.42], [-3.06, 1.42], [-3.1, 0.88]], 1.2, 0.03),
    cap: () => box(6.12, 0.2, 1.22, -0.02, 1.52, 0),
    wheel: () => wheels([-1.9, 2.0], 0.26, 0.53), front: [3.13, 0.5, 0.42], rear: [-3.13, 0.6, 0.46],
  },
}

// `street` ({ len, at }): a straight stretch instead of the ring; cars come and go at its ends
export function Traffic({ night, active, reduce, street }) {
  const { fleet, meshes, glow, geos, mats } = useMemo(() => {
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.45, envMapIntensity: 1.3 })
    const glass = new THREE.MeshStandardMaterial({ color: '#0c1116', roughness: 0.06, metalness: 0.1, envMapIntensity: 1.6 })
    const tyre = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.8 })
    const front = new THREE.MeshStandardMaterial({ color: '#e8ecf2', emissive: new THREE.Color('#fff0d8'), emissiveIntensity: 0, roughness: 0.2 })
    const rear = new THREE.MeshStandardMaterial({ color: '#7d1a14', emissive: new THREE.Color('#ff2212'), emissiveIntensity: 0, roughness: 0.3 })
    const names = Object.keys(KINDS)
    const many = (k) => (street ? Math.max(1, Math.round(KINDS[k].n * 0.34)) : KINDS[k].n)
    const length = street ? street.len : LOOP
    // deal the kinds out evenly along both lanes, at slightly uneven distances
    const order = names.flatMap((k) => Array.from({ length: many(k) }, (_, i) => ({ kind: k, i, key: (i + 0.5) / many(k) + names.indexOf(k) * 0.013 }))).sort((a, b) => a.key - b.key)
    const fleet = order.map((c, j) => {
      const lane = LANES[j % 2]
      const row = Math.floor(j / 2)
      return { ...c, lane, s: (row + (j % 2) * 0.5 + Math.sin(j * 7.1) * 0.22) * (length / Math.ceil(order.length / 2)), speed: 7 }
    })
    const c = new THREE.Color()
    const meshes = []
    const geos = []
    for (const k of names) {
      const K = KINDS[k]
      const lamp = (at, w) => mergeGeometries((at[2] ? [at[2], -at[2]] : [0]).map((z) => box(0.05, 0.09, w, at[0], at[1], z)))
      const paintOf = [K.body(), K.cap()].map((g) => (g.index ? g.toNonIndexed() : g))
      const parts = [[mergeGeometries(paintOf), paint, true], [K.roof(), glass, true], [K.wheel(), tyre, false], [lamp(K.front, 0.22), front, false], [lamp(K.rear, 0.2), rear, false]]
      const own = parts.map(([g, m, shadow]) => {
        const o = new THREE.InstancedMesh(g, m, many(k))
        o.castShadow = shadow
        o.receiveShadow = shadow
        o.frustumCulled = false
        o.raycast = () => {}
        geos.push(g)
        return o
      })
      for (let i = 0; i < many(k); i++) own[0].setColorAt(i, c.set(K.colors[i % K.colors.length]))
      meshes.push(...own.map((o) => Object.assign(o, { userData: { kind: k } })))
    }
    return { fleet, meshes, geos, glow: { front, rear }, mats: [paint, glass, tyre, front, rear] }
  }, [street])
  useEffect(() => () => { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); meshes.forEach((m) => m.dispose()) }, [geos, mats, meshes])
  const placed = useRef(false)
  const seen = useRef(-1)
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1), size: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), [])
  useFrame((state, dt) => {
    const f = night.glow
    if (f !== seen.current) {
      seen.current = f
      glow.front.emissiveIntensity = 3.2 * f
      glow.rear.emissiveIntensity = 1.8 * f
    }
    const moving = active && !reduce
    if (!moving && placed.current) return
    const step = moving ? Math.min(dt, 0.1) : 0
    const { m, q, v, one, up, size } = tmp
    for (const car of fleet) {
      car.s += car.speed * car.lane.dir * step
      if (street) car.s = ((car.s % street.len) + street.len) % street.len
      const { p, t } = street ? street.at(car.s) : trackAt(car.s)
      const n = outward(t)
      v.set(p.x + n.x * car.lane.off, 0.42, p.y + n.y * car.lane.off)
      q.setFromAxisAngle(up, Math.atan2(-t.y, t.x) + (car.lane.dir < 0 ? Math.PI : 0))
      m.compose(v, q, street ? size.setScalar(Math.min(1, Math.max(0.001, Math.min(car.s, street.len - car.s) / 5))) : one)
      for (const o of meshes) if (o.userData.kind === car.kind) o.setMatrixAt(car.i, m)
    }
    for (const o of meshes) o.instanceMatrix.needsUpdate = true
    placed.current = true
    if (moving) state.invalidate()
  })
  return meshes.map((o, i) => <primitive key={i} object={o} />)
}
