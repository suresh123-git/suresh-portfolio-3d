// The mountains on the horizon: a ring of real ridges, worked out once from noise, in three ranges with
// open sea between them. Moss, rock and snow are painted by slope and height; distance haze takes the
// sky's own colour, so the ranges sink into it by day, at sunset and at night.
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { INVERSE_ACES, SKY_GLSL, sky } from './daylight.js'
import { rippleTexture } from './water.js'

const SEA_Y = -1.9
const INNER = 960
const OUTER = 1600
const TURN = Math.PI * 2
const deg = Math.PI / 180
// Where the sea stays open (bearing, half-width): behind the lighthouse, under the setting sun, and
// one more so the ring doesn't feel like a wall.
const GAPS = [[202.5 * deg, 13 * deg], [302 * deg, 12 * deg], [72 * deg, 15 * deg]]

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
function noise(x, y) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const [f, g] = [x - i, y - j]
  const u = f * f * f * (f * (f * 6 - 15) + 10)
  const v = g * g * g * (g * (g * 6 - 15) + 10)
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * u
  const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * u
  return a + (b - a) * v
}
// sharp crests with finer ones branching off them
function ridges(x, y) {
  let sum = 0
  let amp = 0.55
  let keep = 1
  for (let o = 0; o < 5; o++) {
    const n = 1 - Math.abs(noise(x, y) * 2 - 1)
    const r = n * n * keep
    sum += r * amp
    keep = Math.min(1, r * 1.8)
    ;[x, y] = [x * 1.62 - y * 1.24 + 7.3, x * 1.24 + y * 1.62 + 3.1]
    amp *= 0.5
  }
  return sum
}
const step = THREE.MathUtils.smoothstep

function height(x, z) {
  const r = Math.hypot(x, z)
  const a = (Math.atan2(x, z) + TURN) % TURN
  let open = 1
  for (const [at, half] of GAPS) {
    const d = Math.abs(((a - at + Math.PI * 3) % TURN) - Math.PI)
    open *= step(d + (noise(x / 90, z / 90) - 0.5) * 0.12, half, half + 0.3)
  }
  const across = step(r + (noise(x / 110 + 9, z / 110) - 0.5) * 110, 1000, 1230) * (1 - step(r, 1330, 1580))
  const big = 0.45 + 0.8 * noise(x / 330 + 4, z / 330 + 8)
  const rise = 24 + 330 * big * ridges(x / 210, z / 210)
  return SEA_Y - 9 + open * across * 210 * (1 - Math.exp(-rise / 210)) // the tallest are held back, so none stands out as a spire
}

// One merged mesh for each range
function ranges(low) {
  const [SEG, ROWS] = low ? [200, 12] : [560, 34]
  const starts = GAPS.map(([at]) => at).sort((a, b) => a - b)
  return starts.map((from, k) => {
    const to = k + 1 < starts.length ? starts[k + 1] : starts[0] + TURN
    const n = Math.round((SEG * (to - from)) / TURN)
    const pos = []
    const nrm = []
    const idx = []
    const v = new THREE.Vector3()
    for (let j = 0; j <= ROWS; j++) {
      const r = INNER + ((OUTER - INNER) * j) / ROWS
      for (let i = 0; i <= n; i++) {
        const a = from + ((to - from) * i) / n
        const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]
        pos.push(x, height(x, z), z)
        const e = low ? 14 : 5
        v.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize()
        nrm.push(v.x, v.y, v.z)
      }
    }
    // only the land above the water
    const wet = (i) => pos[i * 3 + 1] < SEA_Y - 1
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i
        const b = a + n + 1
        if (wet(a) && wet(a + 1) && wet(b) && wet(b + 1)) continue
        idx.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
    g.setIndex(idx)
    return g
  })
}

function mountainMaterial(low) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, fog: false })
  m.name = 'mountains'
  if (low) m.defines.LITE = 1
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sky, { uNoise: { value: rippleTexture() } })
    shader.vertexShader = 'varying vec3 vLand; varying vec3 vUp;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLand = position; vUp = normal;')
    shader.fragmentShader = `varying vec3 vLand; varying vec3 vUp;
uniform sampler2D uNoise; uniform float dark;
${INVERSE_ACES}
${SKY_GLSL}
// noise laid on from three sides, so cliffs aren't streaked
float grain(vec3 p, vec3 w) {
  #ifdef LITE
  return texture2D(uNoise, w.y > 0.5 ? p.xz : (w.x > w.z ? p.zy : p.xy)).a;
  #else
  return texture2D(uNoise, p.xz).a * w.y + texture2D(uNoise, p.zy).a * w.x + texture2D(uNoise, p.xy).a * w.z;
  #endif
}
` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 up = normalize(vUp);
  vec3 side = pow(abs(up), vec3(4.0));
  side /= side.x + side.y + side.z;
  float n1 = grain(vLand / 190.0, side);
  #ifdef LITE
  float n2 = n1;
  #else
  float n2 = grain(vLand / 53.0, side);
  #endif
  float rough = n1 * 0.6 + n2 * 0.4 - 0.5;
  float steep = 1.0 - up.y;
  vec3 stone = mix(vec3(0.17, 0.15, 0.14), vec3(0.36, 0.32, 0.28), clamp(0.5 + rough * 1.6 + 0.18 * sin(vLand.y * 0.32 + n1 * 9.0), 0.0, 1.0));
  vec3 moss = mix(vec3(0.10, 0.19, 0.06), vec3(0.24, 0.34, 0.11), n2);
  float green = (1.0 - smoothstep(0.2, 0.36, steep + rough * 0.3)) * (1.0 - smoothstep(55.0, 100.0, vLand.y + rough * 80.0));
  float snow = smoothstep(92.0, 114.0, vLand.y + rough * 80.0) * (1.0 - smoothstep(0.42, 0.62, steep + rough * 0.35));
  diffuseColor.rgb = mix(mix(stone, moss, green), vec3(0.86, 0.9, 0.96), snow);`)
      .replace('#include <opaque_fragment>', `
  // the last sun on the snow, a little on the bare rock
  float toSun = clamp(dot(up, normalize(sunDir + vec3(0.0, 0.12, 0.0))), 0.0, 1.0);
  outgoingLight += dusk * toSun * vec3(1.0, 0.42, 0.2) * (0.1 + 0.9 * snow);
  // haze: thicker with distance and near the water; complete before the far end of the view
  vec3 toLand = vLand - cameraPosition;
  float away = length(toLand);
  float haze = 1.0 - exp(-away / mix(3600.0, 2300.0, dusk));
  haze = mix(haze, 1.0, 0.3 * exp(-max(vLand.y, 0.0) / 30.0));
  haze = max(haze, smoothstep(1450.0, 1920.0, away));
  outgoingLight = mix(outgoingLight, inverseACES(skyColor(toLand / away)), haze);
  #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => (low ? 'mountains-lite' : 'mountains')
  return m
}

export function Mountains({ low }) {
  const land = useMemo(() => ranges(low), [low])
  const mat = useMemo(() => mountainMaterial(low), [low])
  useEffect(() => () => { land.forEach((g) => g.dispose()); mat.dispose() }, [land, mat])
  return land.map((g, i) => <mesh key={i} geometry={g} material={mat} raycast={() => null} />)
}
