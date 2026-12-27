// Everything around the city: a sky with a horizon, the sea the city stands in, a sandy shore,
// far hills, a few sailing boats and a lighthouse, and the cars driving round the ring road.
// Day, sunset and night follow the same clock (`night`, see daylight.js) as the rest of the scene.
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { LOOP, N, outward, trackAt } from './ring.js'
import { TRACK_Z } from './layout.js'
import { INVERSE_ACES, SKY_GLSL, colors, fx, mixC, sky } from './daylight.js'
import { Mist } from './Mist.jsx'
import { MIRROR_LAYER, waterMaterial, waterTime } from './water.js'

const SEA_Y = -1.9
const CITY_EDGE = 123 // apothem of the city's outer edge (blocks are 44 deep, centred 100 out)

// [day, sunset, night]
const SKY = {
  top: colors('#8fc8ec', '#4d4a86', '#02040c'),
  mid: colors('#bcd4dc', '#c9718a', '#060b18'),
  horizon: colors('#f1e2c8', '#f0a57c', '#0a1224'),
}

// ---- sky: a gradient dome that follows the camera (so it is always "at infinity"), with the sun low
// over the horizon at sunset. `night.sunDir` is kept by the lighting in City.jsx.
function Sky({ night }) {
  const { camera } = useThree()
  const ref = useRef()
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { ...sky, uFx: fx },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uFx; varying vec3 vDir;
      ${INVERSE_ACES}
      ${SKY_GLSL}
      void main() {
        vec3 dir = normalize(vDir);
        vec3 col = skyColor(dir);
        col = mix(col, vec3(1.0, 0.93, 0.72), dusk * smoothstep(-0.02, 0.03, dir.y) * smoothstep(0.99915, 0.9994, dot(dir, sunDir)));
        if (uFx > 0.5) col = inverseACES(col);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  }), [])
  useLayoutEffect(() => { ref.current.layers.enable(MIRROR_LAYER) }, [])
  useFrame(() => {
    ref.current?.position.copy(camera.position)
    mixC(sky.top.value, SKY.top, night.t)
    mixC(sky.mid.value, SKY.mid, night.t)
    mixC(sky.horizon.value, SKY.horizon, night.t)
    sky.dusk.value = night.dusk
    sky.dark.value = night.current
    sky.sunDir.value.copy(night.sunDir)
  })
  return (
    <mesh ref={ref} material={mat} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[1900, 32, 16]} />
    </mesh>
  )
}

// A ring around the city, octagonal at the inside (it follows the city's edge) and round further
// out. `rings`: [apothem, y, colour] from the inside out.
function ringGeometry(rings, round = 1e9, soft = 0) {
  const SEG = 64
  const pos = []
  const col = []
  const idx = []
  const c = new THREE.Color()
  rings.forEach(([apo, y, colour], r) => {
    c.set(colour)
    for (let k = 0; k <= SEG; k++) {
      const phi = (k / SEG) * Math.PI * 2
      // distance to an octagon edge (faces centred on the blocks at multiples of 45°), blended to a
      // circle further out
      const sector = ((phi % (Math.PI * 2 / N)) + Math.PI * 2 / N) % (Math.PI * 2 / N) - Math.PI / N
      const oct = apo / Math.cos(sector)
      const w = Math.max(soft, Math.min(1, Math.max(0, (apo - CITY_EDGE - 24) / (round - CITY_EDGE - 24))))
      const rad = oct * (1 - w) + apo * w
      pos.push(Math.sin(phi) * rad, y, Math.cos(phi) * rad)
      col.push(c.r, c.g, c.b)
      if (r > 0 && k < SEG) {
        const a = (r - 1) * (SEG + 1) + k
        const b = r * (SEG + 1) + k
        idx.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// How far out from the waterline a point is: the sand meets the water about 12.4 out from the city's
// edge, on the same half-rounded octagon as ringGeometry draws.
const SHORELINE = `float sector = mod(atan(w.x, w.y), ${(Math.PI * 2 / N).toFixed(6)});
  d = length(w) / (0.45 / cos(sector - ${(Math.PI / N).toFixed(6)}) + 0.55) - ${(CITY_EDGE + 12.4).toFixed(1)};`

// Moves the water and the mist. They stand still for visitors who asked for less motion.
function Tide({ active, reduce }) {
  useFrame((state, dt) => { if (active && !reduce) waterTime.value += Math.min(dt, 0.1) })
  return null
}

function Sea({ night }) {
  // the shore slopes from just under the city's edge down into the water; the sea goes from shallow
  // turquoise near the shore to deep blue, and fades into the haze at the horizon
  const shore = useMemo(() => ringGeometry([
    [CITY_EDGE - 6, -0.4, '#e9d3a4'], [CITY_EDGE + 4, -0.9, '#e6cf9c'], [CITY_EDGE + 11, -1.7, '#dcc28c'], [CITY_EDGE + 16, -2.4, '#c9ae78'],
  ], 1e9, 0.55), [])
  const sea = useMemo(() => ringGeometry([
    [CITY_EDGE + 6, SEA_Y, '#79d3cf'], [CITY_EDGE + 24, SEA_Y, '#4fb8c4'], [CITY_EDGE + 70, SEA_Y, '#3b9cc0'],
    [CITY_EDGE + 200, SEA_Y, '#2f83b4'], [600, SEA_Y, '#2a76a8'], [2200, SEA_Y, '#2a76a8'],
  ], CITY_EDGE + 260, 0.55), [])
  const sand = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), [])
  const water = useMemo(() => waterMaterial({ vertexColors: true, foam: SHORELINE, tile: 26, strength: 0.3, fresnel: 5 }), [])
  const seen = useRef(-1)
  const seaTint = useMemo(() => [new THREE.Color('#ffffff'), new THREE.Color(2.5, 1.0, 0.9), new THREE.Color('#3a4f86')], []) // brighter than white at sunset: the water holds the sky's light
  const sandTint = useMemo(() => colors('#ffffff', '#ffe2cc', '#3c3c52'), [])
  useFrame(() => {
    if (night.t === seen.current) return
    seen.current = night.t
    mixC(water.color, seaTint, night.t)
    mixC(sand.color, sandTint, night.t)
  })
  return (
    <>
      <mesh geometry={shore} material={sand} receiveShadow />
      <mesh geometry={sea} material={water} receiveShadow />
    </>
  )
}

// ---- far hills, low-poly, hazed by the fog
function Hills() {
  const hills = useMemo(() => {
    const out = []
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rnd() * 0.2
      const r = 950 + rnd() * 350
      out.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, h: 50 + rnd() * 110, w: 120 + rnd() * 160, c: rnd() })
    }
    return out
  }, [])
  const cols = ['#7fa889', '#6f9a86', '#8fb091']
  return hills.map((h, i) => (
    <mesh key={i} position={[h.x, SEA_Y - 2 + h.h / 2, h.z]} rotation={[0, i, 0]}>
      <coneGeometry args={[h.w, h.h, 6, 1]} />
      <meshStandardMaterial color={cols[Math.floor(h.c * 3)]} roughness={1} flatShading />
    </mesh>
  ))
}

// ---- boats and a lighthouse
function sailShape() {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 5.5, 0, 3, 0, 0], 3))
  g.computeVertexNormals()
  return g
}

function Boats({ active, reduce }) {
  const boats = useMemo(() => [
    { r: 175, a: 0.4, speed: 0.012, color: '#ff5a36' },
    { r: 230, a: 2.3, speed: -0.009, color: '#0f9b8e' },
    { r: 300, a: 4.1, speed: 0.007, color: '#ffcf4d' },
    { r: 205, a: 5.2, speed: -0.011, color: '#7b4fd6' },
  ], [])
  const refs = useRef([])
  const sail = useMemo(sailShape, [])
  const t = useRef(0)
  useFrame((state, dt) => {
    if (active && !reduce) t.current += Math.min(dt, 0.1)
    boats.forEach((b, i) => {
      const o = refs.current[i]
      if (!o) return
      const a = b.a + t.current * b.speed
      o.position.set(Math.sin(a) * b.r, SEA_Y, Math.cos(a) * b.r)
      o.rotation.y = a + (b.speed > 0 ? Math.PI / 2 : -Math.PI / 2)
      o.rotation.z = Math.sin(t.current * 1.3 + i) * 0.04
    })
  })
  return boats.map((b, i) => (
    <group key={i} ref={(o) => (refs.current[i] = o)} scale={1.8}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[6, 1.2, 2.2]} />
        <meshStandardMaterial color="#fdf6e3" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.95, 0]}>
        <boxGeometry args={[6.1, 0.35, 2.3]} />
        <meshStandardMaterial color={b.color} roughness={0.6} />
      </mesh>
      <mesh position={[0.4, 3.9, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 6, 6]} />
        <meshStandardMaterial color="#5a4030" />
      </mesh>
      <mesh geometry={sail} position={[0.5, 1.3, 0]} castShadow>
        <meshStandardMaterial color="#ffffff" side={THREE.DoubleSide} roughness={0.8} />
      </mesh>
    </group>
  ))
}

function Lighthouse({ night }) {
  const lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff4d0', emissive: new THREE.Color('#ffd27a'), emissiveIntensity: 0.3, toneMapped: false }), [])
  const beamGeo = useMemo(() => {
    // bright at the lamp, fading to nothing at the far end (additive, so black = invisible)
    const g = new THREE.ConeGeometry(7, 72, 16, 6, true)
    const y = g.attributes.position
    const col = []
    for (let i = 0; i < y.count; i++) {
      const k = Math.pow((y.getY(i) + 36) / 72, 2)
      col.push(k, k, k)
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    return g
  }, [])
  const beam = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffe2a0', vertexColors: true, fog: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), [])
  const seen = useRef(-1)
  useFrame(() => {
    if (night.t === seen.current) return
    seen.current = night.t
    const f = night.current
    lamp.emissiveIntensity = 0.3 + 5 * night.glow
    beam.opacity = 0.3 * f
    beam.visible = f > 0.02
  })
  // on a rock off the shore, at the corner between the Entrance and Akrivia
  const a = Math.PI + Math.PI / N
  const r = 152
  const bands = [0, 1, 2, 3]
  return (
    <group position={[Math.sin(a) * r, SEA_Y, Math.cos(a) * r]} rotation={[0, a, 0]}>
      <mesh position={[0, 1.2, 0]} castShadow receiveShadow>
        <dodecahedronGeometry args={[6, 0]} />
        <meshStandardMaterial color="#8d8478" roughness={1} flatShading />
      </mesh>
      {bands.map((k) => (
        <mesh key={k} position={[0, 6 + k * 4, 0]} castShadow>
          <cylinderGeometry args={[2.2 - (k + 1) * 0.22, 2.2 - k * 0.22, 4, 20]} />
          <meshStandardMaterial color={k % 2 ? '#ff5a36' : '#fdf6e3'} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 22.5, 0]} material={lamp}>
        <cylinderGeometry args={[1.3, 1.3, 2, 12]} />
      </mesh>
      <mesh position={[0, 24.2, 0]} castShadow>
        <coneGeometry args={[1.8, 1.8, 12]} />
        <meshStandardMaterial color="#2b1d16" roughness={0.5} />
      </mesh>
      {/* a soft beam out to sea at night */}
      <mesh position={[0, 20.5, 36]} rotation={[-Math.PI / 2 - 0.05, 0, 0]} geometry={beamGeo} material={beam} />
    </group>
  )
}

// ---- traffic: small cars on both lanes of the ring road, drawn as instances (a few draw calls)
const LANES = [
  { off: 5.4 - TRACK_Z, dir: 1 }, // the lane nearer the viaduct runs with the train
  { off: 8.4 - TRACK_Z, dir: -1 },
]
const PER_LANE = 11
const CAR_COLORS = ['#ff5a36', '#0f9b8e', '#ffcf4d', '#7b4fd6', '#fdf6e3', '#3f6fb5', '#2b1d16', '#e8e2d6']

function Traffic({ night, active, reduce }) {
  const cars = useMemo(() => {
    const out = []
    LANES.forEach((lane, l) => {
      for (let i = 0; i < PER_LANE; i++) {
        out.push({ lane, s: (i + (l ? 0.5 : 0) + Math.sin(i * 7.1) * 0.25) * (LOOP / PER_LANE), speed: 7 + ((i * 37) % 5), color: CAR_COLORS[(i * 3 + l) % CAR_COLORS.length] })
      }
    })
    return out
  }, [])
  const body = useRef()
  const cabin = useRef()
  const front = useRef()
  const rear = useRef()
  const lights = useMemo(() => ({
    front: new THREE.MeshStandardMaterial({ color: '#fff8e0', emissive: new THREE.Color('#fff2c0'), emissiveIntensity: 0, toneMapped: false }),
    rear: new THREE.MeshStandardMaterial({ color: '#c0392b', emissive: new THREE.Color('#ff2a1a'), emissiveIntensity: 0, toneMapped: false }),
  }), [])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const part = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), [])
  const placed = useRef(false)
  const seen = useRef(-1)
  const colored = useRef(false)

  useFrame((state, dt) => {
    const f = night.glow
    if (f !== seen.current) {
      seen.current = f
      lights.front.emissiveIntensity = 4 * f
      lights.rear.emissiveIntensity = 3 * f
    }
    const moving = active && !reduce
    if (!moving && placed.current) return
    const step = moving ? Math.min(dt, 0.1) : 0
    const meshes = [body.current, cabin.current, front.current, rear.current]
    if (meshes.some((x) => !x)) return
    if (!colored.current) {
      const c = new THREE.Color()
      cars.forEach((car, i) => body.current.setColorAt(i, c.set(car.color)))
      body.current.instanceColor.needsUpdate = true
      colored.current = true
    }
    cars.forEach((car, i) => {
      car.s += car.speed * car.lane.dir * step
      const { p, t } = trackAt(car.s)
      const n = outward(t)
      v.set(p.x + n.x * car.lane.off, 0.42, p.y + n.y * car.lane.off)
      q.setFromAxisAngle(up, Math.atan2(-t.y, t.x) + (car.lane.dir < 0 ? Math.PI : 0))
      m.compose(v, q, one)
      body.current.setMatrixAt(i, part.makeTranslation(0, 0.38, 0).premultiply(m))
      cabin.current.setMatrixAt(i, part.makeTranslation(-0.1, 0.85, 0).premultiply(m))
      front.current.setMatrixAt(i, part.makeTranslation(1.12, 0.42, 0).premultiply(m))
      rear.current.setMatrixAt(i, part.makeTranslation(-1.12, 0.42, 0).premultiply(m))
    })
    for (const x of meshes) x.instanceMatrix.needsUpdate = true
    placed.current = true
    if (moving) state.invalidate()
  })
  const count = cars.length
  return (
    <group>
      <instancedMesh ref={body} args={[null, null, count]} castShadow frustumCulled={false}>
        <boxGeometry args={[2.2, 0.55, 1.05]} />
        <meshStandardMaterial roughness={0.45} metalness={0.2} />
      </instancedMesh>
      <instancedMesh ref={cabin} args={[null, null, count]} castShadow frustumCulled={false}>
        <boxGeometry args={[1.2, 0.45, 0.95]} />
        <meshStandardMaterial color="#2c3e50" roughness={0.2} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={front} args={[null, lights.front, count]} frustumCulled={false}>
        <boxGeometry args={[0.06, 0.16, 0.85]} />
      </instancedMesh>
      <instancedMesh ref={rear} args={[null, lights.rear, count]} frustumCulled={false}>
        <boxGeometry args={[0.06, 0.16, 0.85]} />
      </instancedMesh>
    </group>
  )
}

export default function World({ night, active, reduce, low }) {
  return (
    <>
      <Sky night={night} />
      <Tide active={active} reduce={reduce} />
      <Sea night={night} />
      {!low && <Mist night={night} />}
      <Hills />
      <Boats active={active} reduce={reduce} />
      <Lighthouse night={night} />
      <Traffic night={night} active={active} reduce={reduce} />
    </>
  )
}
