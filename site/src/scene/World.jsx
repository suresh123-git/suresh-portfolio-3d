// Everything around the city: a sky with a horizon, the sea the city stands in, a sandy shore,
// a few sailing boats and a lighthouse, and the cars driving round the ring road.
// Day, sunset and night follow the same clock (`night`, see daylight.js) as the rest of the scene.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { N } from './ring.js'
import { INVERSE_ACES, SKY_GLSL, colors, fx, mixC, sky } from './daylight.js'
import { MIRROR_LAYER, waterMaterial, waterTime } from './water.js'
import { clouded, overcast } from './weather.js'
import { Traffic } from './Traffic.jsx'

const SEA_Y = -1.9
const CITY_EDGE = 123 // apothem of the city's outer edge (blocks are 44 deep, centred 100 out)

// [day, sunset, night]
const SKY = {
  top: colors('#3f78b4', '#3d4877', '#03060f'),
  mid: colors('#86b2d6', '#97789a', '#0a1630'),
  horizon: colors('#cfdbe2', '#dba283', '#1d2a49'),
}

// ---- sky: a gradient dome that follows the camera (so it is always "at infinity"), with the sun low
// over the horizon at sunset. `night.sunDir` is kept by the lighting in City.jsx.
function Sky({ night }) {
  const { camera } = useThree()
  const ref = useRef()
  const { invalidate } = useThree()
  const clouds = useMemo(() => {
    const grey = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)
    grey.needsUpdate = true
    return { value: grey }
  }, [])
  useEffect(() => {
    new THREE.TextureLoader().load('./sky/clouds.webp', (t) => {
      t.wrapS = THREE.RepeatWrapping
      t.generateMipmaps = false // the seam where the picture closes would show in the smaller copies
      t.minFilter = THREE.LinearFilter
      clouds.value = t
      invalidate()
    })
  }, [clouds, invalidate])
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { ...sky, uFx: fx, uClouds: clouds },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uFx; uniform sampler2D uClouds; varying vec3 vDir;
      ${INVERSE_ACES}
      ${SKY_GLSL}
      void main() {
        vec3 dir = normalize(vDir);
        vec3 col = skyColor(dir);
        // photographed clouds (site/public/sky/clouds.webp), as light and shade on the sky's own colour
        vec2 at = vec2(atan(dir.z, dir.x) / 6.283185 + 0.5, asin(clamp(dir.y, 0.0, 1.0)) / 1.570796);
        float c = (texture2D(uClouds, at).r - 0.5) * smoothstep(0.01, 0.14, dir.y);
        vec3 lit = mix(vec3(1.0), vec3(1.0, 0.72, 0.58), max(dusk, dark * 0.7));
        col = clamp(col * exp(c * (0.9 + 0.5 * dusk)) + max(c, 0.0) * lit * mix(0.42, 0.01, dark), 0.0, 0.95);
        col = mix(col, vec3(1.0, 0.93, 0.72), dusk * smoothstep(-0.02, 0.03, dir.y) * smoothstep(0.99915, 0.9994, dot(dir, sunDir)));
        if (uFx > 0.5) col = inverseACES(col);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  }), [clouds])
  useLayoutEffect(() => { ref.current.layers.enable(MIRROR_LAYER) }, [])
  useFrame(() => {
    ref.current?.position.copy(camera.position)
    overcast(mixC(sky.top.value, SKY.top, night.t), 'top', night.t)
    overcast(mixC(sky.mid.value, SKY.mid, night.t), 'mid', night.t)
    overcast(mixC(sky.horizon.value, SKY.horizon, night.t), 'horizon', night.t)
    sky.dusk.value = night.dusk * (1 - 0.85 * clouded()) // no sun through the clouds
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
    [CITY_EDGE - 6, -0.4, '#b9ab90'], [CITY_EDGE + 4, -0.9, '#b5a68a'], [CITY_EDGE + 11, -1.7, '#a4957a'], [CITY_EDGE + 16, -2.4, '#8d8069'],
  ], 1e9, 0.55), [])
  const sea = useMemo(() => ringGeometry([
    [CITY_EDGE + 6, SEA_Y, '#5d8f90'], [CITY_EDGE + 24, SEA_Y, '#3f7480'], [CITY_EDGE + 70, SEA_Y, '#2f6076'],
    [CITY_EDGE + 200, SEA_Y, '#274f68'], [600, SEA_Y, '#23475f'], [2200, SEA_Y, '#23475f'],
  ], CITY_EDGE + 260, 0.55), [])
  const sand = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), [])
  const water = useMemo(() => waterMaterial({ vertexColors: true, foam: SHORELINE, tile: 26, strength: 0.3, fresnel: 5 }), [])
  const seen = useRef(-1)
  const seaTint = useMemo(() => [new THREE.Color('#ffffff'), new THREE.Color(1.9, 1.0, 0.95), new THREE.Color('#39455c')], []) // brighter than white at sunset: the water holds the sky's light
  const sandTint = useMemo(() => colors('#ffffff', '#ffe2cc', '#62667e'), [])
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

// ---- boats and a lighthouse
function sailShape() {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 5.5, 0, 3, 0, 0], 3))
  g.computeVertexNormals()
  return g
}

function Boats({ active, reduce }) {
  const boats = useMemo(() => [
    // they sail to and fro over `reach` either side of `a`, clear of the bridges
    { r: 175, a: 0.3, reach: 0.38, speed: 0.032, color: '#a8452f' },
    { r: 235, a: 2.36, reach: 0.17, speed: 0.053, color: '#1f6b66' },
    { r: 270, a: 4.35, reach: 0.3, speed: 0.024, color: '#c99a3a' },
    { r: 205, a: 5.3, reach: 0.34, speed: 0.032, color: '#4d4272' },
  ], [])
  const refs = useRef([])
  const sail = useMemo(sailShape, [])
  const t = useRef(0)
  useFrame((state, dt) => {
    if (active && !reduce) t.current += Math.min(dt, 0.1)
    boats.forEach((b, i) => {
      const o = refs.current[i]
      if (!o) return
      const a = b.a + b.reach * Math.sin(t.current * b.speed)
      const way = Math.tanh(Math.cos(t.current * b.speed) * 9) // 1 or -1, coming about slowly at each end
      o.position.set(Math.sin(a) * b.r, SEA_Y, Math.cos(a) * b.r)
      o.rotation.y = a + way * Math.PI / 2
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
          <meshStandardMaterial color={k % 2 ? '#a8452f' : '#e4e1d8'} roughness={0.6} />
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

export default function World({ night, active, reduce }) {
  return (
    <>
      <Sky night={night} />
      <Tide active={active} reduce={reduce} />
      <Sea night={night} />
      <Boats active={active} reduce={reduce} />
      <Lighthouse night={night} />
      <Traffic night={night} active={active} reduce={reduce} />
    </>
  )
}
