// The time of day. One number `t` runs from 0 (day) through 1 (sunset) to 2 (night); every light, colour
// and glow in the scene is worked out from it, so a change of mode always passes through the evening.
import * as THREE from 'three'

export const MODES = ['day', 'sunset', 'night']

const clamp01 = (x) => Math.min(1, Math.max(0, x))
export const smooth = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k) }

// The shared clock. `current` is how much night there is (0..1), `dusk` how much sunset (0..1), and
// `glow` how far the city's own lights have come on: half of them by sunset, all by night.
export function setTime(clock, t) {
  clock.t = t
  clock.current = smooth(t - 1)
  clock.dusk = smooth(1 - Math.abs(t - 1))
  clock.glow = t < 1 ? 0.5 * smooth((t - 0.35) / 0.65) : 0.5 + 0.5 * clamp01(t - 1)
  return clock
}
export const makeClock = (t) => setTime({}, t)

// Blends a value or a colour given for [day, sunset, night]
export const mixN = (v, t) => (t < 1 ? v[0] + (v[1] - v[0]) * t : v[1] + (v[2] - v[1]) * (t - 1))
export const mixC = (out, v, t) => (t < 1 ? out.copy(v[0]).lerp(v[1], t) : out.copy(v[1]).lerp(v[2], t - 1))
export const colors = (...hex) => hex.map((h) => new THREE.Color(h))

// ---- tone mapping
// By day the materials tone map themselves. With the glow pass on, everything is drawn in linear light
// and the pass tone maps the finished picture, including the parts that otherwise skip it (sky, fog,
// photos). Those run through the inverse curve first, so both ways end at the same colour.
export const fx = { value: 0 } // 1 while the glow pass draws the picture
const EXPOSURE = 0.95
export const TONE = { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: EXPOSURE }

const IN = new THREE.Matrix3().set(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777).invert()
const OUT = new THREE.Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602).invert()
const glslMat = (m) => `mat3(${m.elements.map((x) => x.toFixed(6)).join(', ')})`

export const INVERSE_ACES = `
vec3 inverseACES(vec3 c) {
  vec3 y = clamp(${glslMat(OUT)} * c, 0.0, 0.97);
  vec3 a = 1.0 - 0.983729 * y;
  vec3 b = 0.0245786 - 0.4329510 * y;
  vec3 d = -0.000090537 - 0.238081 * y;
  vec3 v = (-b + sqrt(b * b - 4.0 * a * d)) / (2.0 * a);
  return max(${glslMat(IN)} * v * ${(0.6 / EXPOSURE).toFixed(6)}, 0.0);
}`

const v3 = new THREE.Vector3()
export function inverseACES(c) {
  v3.set(c.r, c.g, c.b).applyMatrix3(OUT)
  const f = (x) => {
    const y = Math.min(0.97, Math.max(0, x))
    const a = 1 - 0.983729 * y
    const b = 0.0245786 - 0.432951 * y
    return (-b + Math.sqrt(b * b + 4 * a * (0.000090537 + 0.238081 * y))) / (2 * a)
  }
  v3.set(f(v3.x), f(v3.y), f(v3.z)).applyMatrix3(IN).multiplyScalar(0.6 / EXPOSURE)
  return c.setRGB(Math.max(0, v3.x), Math.max(0, v3.y), Math.max(0, v3.z))
}

// Keeps a photo's own colours whether or not the glow pass is on (its whites are held just under the
// strength that would bloom).
export const photoLight = { value: 1 } // billboards dim with the night
export function photoColors(material) {
  material.toneMapped = false
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFx = fx
    shader.uniforms.uPhotoLight = photoLight
    shader.fragmentShader = `uniform float uFx;\nuniform float uPhotoLight;\n${INVERSE_ACES}\n` + shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      '#include <tonemapping_fragment>\n  gl_FragColor.rgb *= uPhotoLight;\n  if (uFx > 0.5) gl_FragColor.rgb = inverseACES(min(gl_FragColor.rgb, vec3(0.8)));',
    )
  }
  material.customProgramCacheKey = () => 'photo-colors'
}

// ---- lit windows
// They come on one after another as evening falls. Each window pane knows its own centre; hashing the
// centre's place in the world gives the moment it lights up, so every block differs.
export const glow = { value: 0 }

export function patchWindows(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGlow = glow
    shader.vertexShader = 'attribute vec3 paneCentre;\nvarying float vPane;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  vec3 pane = floor((modelMatrix * vec4(paneCentre, 1.0)).xyz * 4.0 + 0.5);
  vPane = fract(sin(dot(mod(pane, 289.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);`,
    )
    shader.fragmentShader = 'uniform float uGlow;\nvarying float vPane;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
  totalEmissiveRadiance *= 1.0 + 2.2 * smoothstep(vPane * 0.85, vPane * 0.85 + 0.15, uGlow);`,
    )
  }
  material.customProgramCacheKey = () => 'lit-windows'
}

// Finds the separate panes in a merged mesh (triangles that share a corner position belong together)
// and stores each one's centre on its vertices.
export function addPaneCentres(geometry) {
  if (geometry.getAttribute('paneCentre')) return
  const pos = geometry.getAttribute('position')
  const n = pos.count
  const parent = Int32Array.from({ length: n }, (_, i) => i)
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
  const at = new Map()
  for (let i = 0; i < n; i++) {
    const k = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`
    if (at.has(k)) parent[find(i)] = find(at.get(k))
    else at.set(k, i)
  }
  const idx = geometry.index
  const count = idx ? idx.count : n
  const id = (i) => (idx ? idx.getX(i) : i)
  for (let i = 0; i < count; i += 3) {
    const a = find(id(i))
    parent[find(id(i + 1))] = a
    parent[find(id(i + 2))] = a
  }
  const boxes = new Map()
  const p = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    const r = find(i)
    if (!boxes.has(r)) boxes.set(r, new THREE.Box3())
    boxes.get(r).expandByPoint(p.fromBufferAttribute(pos, i))
  }
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) boxes.get(find(i)).getCenter(p).toArray(out, i * 3)
  geometry.setAttribute('paneCentre', new THREE.BufferAttribute(out, 3))
}

// ---- the sky's colours, shared by the sky itself and the water that reflects it
export const sky = {
  top: { value: new THREE.Color() },
  mid: { value: new THREE.Color() },
  horizon: { value: new THREE.Color() },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  dusk: { value: 0 },
  dark: { value: 0 }, // how much night
}
// The colour as it should look on screen (after tone mapping), without the sun's disc
export const SKY_GLSL = `
uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir; uniform float dusk;
vec3 skyColor(vec3 dir) {
  float h = pow(clamp(dir.y, 0.0, 1.0), 0.55);
  vec3 plain = mix(horizon, top, h);
  vec3 evening = h < 0.45 ? mix(horizon, mid, h / 0.45) : mix(mid, top, (h - 0.45) / 0.55);
  vec3 col = mix(plain, evening, dusk);
  float d = max(dot(dir, sunDir), 0.0);
  float up = smoothstep(-0.02, 0.03, dir.y);
  col += dusk * up * (vec3(0.5, 0.2, 0.05) * pow(d, 10.0) + vec3(0.6, 0.35, 0.12) * pow(d, 180.0));
  return min(col, vec3(0.9));
}`
