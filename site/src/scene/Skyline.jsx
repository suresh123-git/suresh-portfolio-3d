// The rest of the city, across the water: a few hundred towers of different heights, drawn as instances of
// one box, with their floors and windows worked out in the shader. Two or three draw calls in all.
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { INVERSE_ACES, SKY_GLSL, glow, sky } from './daylight.js'
import { random } from './foliage.js'
import { CITY, cityToWorld, inCity, turnOf } from './branch.js'

const SEA_Y = -1.9
const TURN = Math.PI * 2
const deg = Math.PI / 180
const SHORE = 330 // where the far shore begins
// open water: behind the lighthouse and under the setting sun (as the mountains leave it), and two more
const GAPS = [[202.5, 12], [302, 11], [72, 9], [140, 6]].map(([a, w]) => [a * deg, w * deg])
const open = (a) => GAPS.some(([at, w]) => Math.abs(((a - at + Math.PI * 3) % TURN) - Math.PI) < w)

function material() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.25, fog: false })
  m.name = 'skyline'
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sky, { uGlow: glow })
    shader.vertexShader = 'varying vec3 vAt; varying vec3 vLocal; varying vec3 vSide; varying float vSeed;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vLocal = position * size; vSide = normal;
  vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071);
  vAt = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;`)
    shader.fragmentShader = `varying vec3 vAt; varying vec3 vLocal; varying vec3 vSide; varying float vSeed;
uniform float uGlow;
${INVERSE_ACES}
${SKY_GLSL}
float h21(vec2 p) { return fract(sin(dot(mod(p, 311.0), vec2(127.1, 311.7))) * 43758.5453); }
` + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float away = distance(vAt, cameraPosition);
  if (abs(vSide.y) < 0.5) {
    vec2 uv = vec2(abs(vSide.x) > 0.5 ? vLocal.z : vLocal.x, vLocal.y);
    vec2 cell = uv / vec2(mix(1.5, 2.6, vSeed), 2.0);
    vec2 id = floor(cell), at = fract(cell);
    float w = fwidth(cell.y);
    float sharp = 1.0 - smoothstep(0.25, 0.8, w);
    float pane = smoothstep(0.1, 0.16, at.x) * smoothstep(0.94, 0.88, at.x) * smoothstep(0.24, 0.3, at.y) * smoothstep(0.94, 0.88, at.y);
    pane = mix(0.5, pane, sharp);
    float r = h21(id + vSeed * 57.0 + vSide.xz * 13.0);
    float lit = step(r, 0.13 * uGlow + 0.0001);
    lit = mix(0.085 * uGlow, lit, 1.0 - smoothstep(0.3, 0.7, w));
    vec3 tone = mix(vec3(1.0, 0.68, 0.38), vec3(0.85, 0.92, 1.0), step(0.72, h21(id.yx + vSeed)));
    diffuseColor.rgb *= mix(1.0, 0.55, pane) * mix(1.0, 0.4, dark);
    totalEmissiveRadiance += tone * pane * lit * (0.25 + 0.6 * fract(r * 37.0));
  } else diffuseColor.rgb *= 0.5;`)
      .replace('#include <opaque_fragment>', `
  // the same haze as the mountains behind
  vec3 toLand = vAt - cameraPosition;
  float haze = 1.0 - exp(-length(toLand) / mix(1150.0, 760.0, dark));
  haze = mix(haze, 1.0, 0.35 * exp(-max(vAt.y, 0.0) / 16.0));
  vec3 aim = normalize(toLand);
  haze *= mix(0.4, 1.0, smoothstep(-0.3, 0.02, aim.y)); // looking down on them from high up, the air is clearer
  outgoingLight = mix(outgoingLight, inverseACES(skyColor(aim)), haze);
  #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'skyline'
  return m
}

// `cities`: the stations (block numbers) with a city; where one is in `shown`, the plain towers that hold its
// place make way for it
export function Skyline({ low, cities, shown }) {
  const { towers, holding, land, mats, geos } = useMemo(() => {
    const rnd = random(23)
    const list = []
    const want = low ? 150 : 420
    const tints = ['#8d8f92', '#a39a8d', '#6d7a88', '#7f6f62', '#b3afa6', '#56616e'].map((c) => new THREE.Color(c))
    while (list.length < want) {
      const a = rnd() * TURN
      if (open(a)) continue
      const depth = rnd()
      const r = SHORE + 14 + depth * 170
      // districts: towers gather in a few centres and thin out between them
      const centre = Math.max(0, Math.sin(a * 3 + 0.6)) ** 2 * 0.7 + Math.max(0, Math.sin(a * 5 + 2)) ** 3 * 0.5
      const h = 14 + rnd() * 20 + centre * (22 + rnd() * 78) * (0.45 + 0.55 * depth)
      const w = 9 + rnd() * 10
      const d = 9 + rnd() * 9
      const tint = tints[Math.floor(rnd() * tints.length)]
      const turn = a + (rnd() < 0.7 ? 0 : 0.4)
      list.push([a, r, w, h, d, turn, tint])
      if (h > 50 && !low) list.push([a, r, w * 0.62, h * 1.16, d * 0.62, turn, tint]) // a setback at the top
    }
    // the streets between them: low blocks close together along the shore
    for (let i = 0; i < want * 1.6; i++) {
      const a = rnd() * TURN
      if (!open(a)) list.push([a, SHORE + 7 + rnd() ** 1.5 * 200, 12 + rnd() * 16, 5 + rnd() * 11, 10 + rnd() * 12, a, tints[Math.floor(rnd() * tints.length)]])
    }
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const mat = material()
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const place = (some) => {
      const mesh = new THREE.InstancedMesh(geo, mat, some.length)
      some.forEach(([a, r, w, h, d, turn, tint], i) => {
        m.compose(new THREE.Vector3(Math.sin(a) * r, SEA_Y + 1, Math.cos(a) * r), q.setFromAxisAngle(up, turn), new THREE.Vector3(w, h, d))
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, tint)
      })
      mesh.computeBoundingSphere()
      return mesh
    }
    const within = ([a, r]) => cities.some((f) => inCity(f, Math.sin(a) * r, Math.cos(a) * r))
    const towers = place(list.filter((x) => !within(x)))
    const holding = cities.map((f) => {
      const own = []
      const put = (x, z, w, h, d, tint = tints[Math.floor(rnd() * tints.length)]) => {
        const q = cityToWorld(f, x, z)
        own.push([Math.atan2(q.x, q.y), q.length(), w, h, d, turnOf(f) + CITY.turn, tint])
      }
      put(68, -14, 206, 1.4, 84, new THREE.Color('#23262a')) // its ground
      for (let x = -32; x < 172; x += 13) for (const z of [18, 2, -14, -30, -46]) put(x + rnd() * 5, z - rnd() * 5, 8 + rnd() * 4, (z > 0 ? 6 : 12) + rnd() * (z > 0 ? 12 : 28), 8 + rnd() * 3)
      return place(own)
    })
    // the ground they stand on: low quays, open where the water runs through
    const pos = []
    const idx = []
    const N = 180
    for (let i = 0; i < N; i++) {
      const [a, b] = [(i / N) * TURN, ((i + 1) / N) * TURN]
      if (open((a + b) / 2)) continue
      const k = pos.length / 3
      for (const [ang, r, y] of [[a, SHORE, SEA_Y - 1], [b, SHORE, SEA_Y - 1], [a, SHORE, SEA_Y + 1.2], [b, SHORE, SEA_Y + 1.2], [a, 560, SEA_Y + 1.2], [b, 560, SEA_Y + 1.2]]) pos.push(Math.sin(ang) * r, y, Math.cos(ang) * r)
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3, k + 2, k + 4, k + 3, k + 3, k + 4, k + 5)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const ground = new THREE.MeshStandardMaterial({ color: '#3a3d3b', roughness: 1, side: THREE.DoubleSide })
    const land = new THREE.Mesh(g, ground)
    for (const o of [towers, ...holding, land]) o.raycast = () => {}
    return { towers, holding, land, mats: [mat, ground], geos: [geo, g] }
  }, [low, cities])
  useEffect(() => () => { mats.forEach((x) => x.dispose()); geos.forEach((x) => x.dispose()); towers.dispose(); holding.forEach((x) => x.dispose()) }, [mats, geos, towers, holding])
  return <><primitive object={towers} />{holding.map((h, i) => <primitive key={i} object={h} visible={!shown.includes(cities[i])} />)}<primitive object={land} /></>
}
