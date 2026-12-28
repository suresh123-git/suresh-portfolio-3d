// The park's trees, grass and flowers, and the grass on the current station's lawns.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { dispose, grow, lawnMask, later, leafCards, patchFoliage, random, scatter } from './foliage.js'
import { getModel, material } from './model.js'
import { MIRROR_LAYER, rippleTexture } from './water.js'

// grass gets wet without puddles (weather.js)
const soft = (m) => { m.defines.SOFT = 1; return m }

const COLORS = ['#4c6b33', '#5f7f3d', '#3d5a2e'].map((c) => new THREE.Color(c))

// three lumpy clumps, like the trees in the Blender models
function crownShape(detail) {
  const rnd = random(31)
  const pos = []
  const nrm = []
  for (const [x, y, z, r] of [[0.25, 2.2, 0.1, 1.15], [-0.35, 2.85, 0.2, 1.2], [0.1, 3.5, -0.25, 0.95]]) {
    const g = new THREE.IcosahedronGeometry(r, detail)
    const p = g.attributes.position
    const v = new THREE.Vector3()
    const k = rnd() * 9
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const n = v.clone().normalize()
      v.multiplyScalar(1 + 0.09 * Math.sin(n.x * 7 + k) * Math.sin(n.y * 6 + k * 2) + 0.06 * Math.sin(n.z * 11 + k))
      pos.push(v.x + x, v.y + y, v.z + z)
      nrm.push(n.x, n.y, n.z)
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  out.setIndex(pos.map((_, i) => i).slice(0, pos.length / 3))
  return out
}

const place = (m, q, [x, z, s, shade]) => m.compose(new THREE.Vector3(x, 0.2, z), q.setFromAxisAngle(UP, shade * 40), new THREE.Vector3(s, s, s))
const UP = new THREE.Vector3(0, 1, 0)

// `trees`: [x, z, size, shade 0..1]
export function ParkTrees({ trees, low }) {
  const parts = useMemo(() => {
    const trunk = new THREE.CylinderGeometry(0.17, 0.25, 1.8, 8).translate(0, 0.9, 0)
    const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.9 })
    crownMat.name = 'leaf1' // the same dark inside and light through the leaves as the models' crowns
    patchFoliage(crownMat)
    const crowns = new THREE.InstancedMesh(crownShape(low ? 1 : 2), crownMat, trees.length)
    const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: '#4b3a2c', roughness: 0.9 }), trees.length)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    trees.forEach((t, i) => {
      place(m, q, t)
      crowns.setMatrixAt(i, m)
      crowns.setColorAt(i, COLORS[Math.floor(t[3] * 3)])
      trunks.setMatrixAt(i, m)
    })
    for (const o of [crowns, trunks]) {
      o.castShadow = o.receiveShadow = true
      o.raycast = () => {}
      o.layers.enable(MIRROR_LAYER)
      o.computeBoundingSphere()
    }
    return [trunks, crowns]
  }, [trees, low])
  useEffect(() => () => parts.forEach(dispose), [parts])
  return parts.map((o, i) => <primitive key={i} object={o} />)
}

export function ParkLeaves({ trees }) {
  const leaves = useMemo(() => {
    const base = [] // one tree's worth of leaves, used on every tree turned its own way
    scatter(crownShape(2), new THREE.Matrix4(), 13, random(71), () => true, (p, n) => base.push({ p, n }))
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const spots = []
    for (const t of trees) {
      place(m, q, t)
      const color = COLORS[Math.floor(t[3] * 3)]
      for (const o of base) spots.push({ p: o.p.clone().applyMatrix4(m), n: o.n.clone().applyQuaternion(q), size: 0.7 * Math.sqrt(t[2]), color })
    }
    const mesh = leafCards(spots, 150)
    mesh.layers.enable(MIRROR_LAYER)
    return mesh
  }, [trees])
  useEffect(() => () => dispose(leaves), [leaves])
  return <primitive object={leaves} />
}

const LAKE_RIM = 29.8
// Grass and flowers on the park lawn. They sink into it with distance, so from high above there is
// nothing to draw.
export function ParkLawn({ apothem }) {
  const parts = useMemo(() => {
    const rnd = random(13)
    const inside = (x, z) => {
      for (let k = 0; k < 8; k++) if (x * Math.sin(k * Math.PI / 4) + z * Math.cos(k * Math.PI / 4) > apothem) return false
      return x * x + z * z > LAKE_RIM * LAKE_RIM
    }
    const tufts = []
    const add = (n, radius) => {
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2
        const r = radius(rnd())
        const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]
        if (inside(x, z)) tufts.push([x, 0.2, z])
      }
    }
    add(5000, (u) => LAKE_RIM + u * u * 16) // thicker round the lake, where the lakeside view looks
    add(13000, (u) => Math.sqrt(LAKE_RIM ** 2 + u * (84 ** 2 - LAKE_RIM ** 2)))
    // flowers stand in patches of one colour
    const flowers = []
    for (let i = 0; i < 80; i++) {
      const a = rnd() * Math.PI * 2
      const r = i < 34 ? LAKE_RIM + 1.5 + rnd() * 5 : 34 + rnd() * 42
      const kind = Math.floor(rnd() * 5)
      for (let j = 0; j < 14; j++) {
        const b = rnd() * Math.PI * 2
        const d = Math.sqrt(rnd()) * 2
        const [x, z] = [Math.sin(a) * r + Math.sin(b) * d, Math.cos(a) * r + Math.cos(b) * d]
        if (inside(x, z)) flowers.push([x, 0.2, z, kind])
      }
    }
    return [grow(tufts, { size: 0.75, far: 105, seed: 5 }), grow(flowers, { flower: true, size: 0.95, far: 110, seed: 9 })]
  }, [apothem])
  useEffect(() => () => parts.forEach(dispose), [parts])
  useFrame(({ camera }) => {
    const near = camera.position.length() < 175
    for (const o of parts) o.visible = near
  })
  return parts.map((o, i) => <primitive key={i} object={o} />)
}

// Grass on the lawns of one station's block (`block`: a ref to its group). Planted at once where the
// train is, and in a quiet moment at the stations next to it. Only drawn with the camera nearby.
const SEEN = 125
export function StationGrass({ block, here }) {
  const { gl, invalidate } = useThree()
  const [plants, setPlants] = useState(null)
  const [due, setDue] = useState(false)
  useEffect(() => later(() => setDue(true)), [])
  const group = useRef()
  const at = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    if (group.current) group.current.visible = at.setFromMatrixPosition(block.current.matrixWorld).distanceTo(camera.position) < SEEN + 38
  })
  useEffect(() => {
    if (plants || !(here || due)) return
    const grows = lawnMask(gl, block.current)
    const rnd = random(29)
    const spots = []
    for (let i = 0; i < 11000; i++) {
      const [x, z] = [(rnd() - 0.5) * 64, (rnd() - 0.5) * 44]
      if (grows(x, z)) spots.push([x, 0.3, z])
    }
    if (!spots.length) return
    const flowers = []
    for (let i = 0; i < 16; i++) {
      const [x, , z] = spots[Math.floor(rnd() * spots.length)]
      for (let j = 0; j < 9; j++) {
        const [a, b] = [x + (rnd() - 0.5) * 2.4, z + (rnd() - 0.5) * 2.4]
        if (grows(a, b)) flowers.push([a, 0.3, b, i])
      }
    }
    setPlants([
      grow(spots, { size: 0.55, far: SEEN, seed: 17, tint: 0.62 }),
      grow(flowers, { flower: true, size: 0.75, far: SEEN, seed: 23 }),
    ])
    invalidate()
  }, [here, due, plants, gl, block, invalidate])
  useEffect(() => () => plants?.forEach(dispose), [plants])
  return plants && <group ref={group}>{plants.map((o, i) => <primitive key={i} object={o} />)}</group>
}

// The park's lawn: the street kit's grass once it is here (a flat green until then), in lighter and
// darker drifts so the pattern doesn't repeat when seen from above.
export function Lawn({ radius, sides }) {
  const [mat, setMat] = useState(() => soft(new THREE.MeshStandardMaterial({ color: '#47602f', roughness: 0.95 })))
  useEffect(() => {
    let live = true
    getModel('kit').then(() => {
      const kit = material('grass')
      if (!live || !kit?.map) return
      const m = soft(new THREE.MeshStandardMaterial({ map: kit.map, normalMap: kit.normalMap, normalScale: kit.normalScale, roughness: 0.95, color: new THREE.Color(2.3, 2.1, 1.8) }))
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uNoise = { value: rippleTexture() }
        shader.vertexShader = 'varying vec2 vGround;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGround = position.xy;')
        shader.fragmentShader = 'varying vec2 vGround;\nuniform sampler2D uNoise;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  float drift = texture2D(uNoise, vGround / 61.0).a * 0.6 + texture2D(uNoise, vGround.yx / 23.0).a * 0.4;
  diffuseColor.rgb *= mix(vec3(0.72, 0.8, 0.75), vec3(1.22, 1.14, 1.0), drift);`)
      }
      m.customProgramCacheKey = () => 'park-lawn'
      setMat(m)
    }, () => {})
    return () => { live = false }
  }, [])
  const geo = useMemo(() => {
    const g = new THREE.CircleGeometry(radius, sides)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, g.attributes.position.getX(i) / 4, g.attributes.position.getY(i) / 4)
    return g
  }, [radius, sides])
  return <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, Math.PI / sides]} geometry={geo} material={mat} receiveShadow />
}
