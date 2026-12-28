// Leaves, grass and flowers: the shaders and the shapes. Everything is made in code and drawn as
// instances. Leaves are small cut-out cards scattered over the round crowns of the trees and hedges.
import * as THREE from 'three'
import { sky } from './daylight.js'
import { waterTime as windTime } from './water.js' // the same clock: it stands still with reduced motion

// How far the leaves have grown in: 0 while the page opens and on slow devices (the crowns then keep their
// full colour), 1 when all are there and the crowns are the dark inside of the trees
export const leafy = { value: 0 }

export function random(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
}

// Light coming through from behind: strongest looking toward a low sun. Works for the scene's one sun.
const THROUGH = (amount) => `
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 sunward = directionalLights[0].direction;
    vec3 eyeward = normalize(vViewPosition);
    float behind = pow(clamp(dot(-eyeward, sunward), 0.0, 1.0), 3.0);
    float thin = clamp(0.35 - dot(normal, sunward) * 0.65, 0.0, 1.0);
    totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * (0.12 + 0.88 * behind) * thin * (0.12 + 0.5 * dusk) * ${amount.toFixed(2)};
  }
  #endif`
const THROUGH_PARS = 'uniform float dusk;\n'
// directionalLights is declared after the emissive part of the shader has its values, but before main
const addThrough = (src, amount) => THROUGH_PARS + src.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${THROUGH(amount)}`)

const CROWN = /^leaf[123]$/
const THIN = /^(flower[ABC]|canvas(Red|Cream|Teal|Sun|Plum))$/

// Called once for each of the models' own materials, by name
export function patchFoliage(m) {
  if (CROWN.test(m.name)) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.dusk = sky.dusk
      shader.uniforms.uLeafy = leafy
      // under the leaf cards the crown is the dark inside of the tree
      shader.fragmentShader = 'uniform float uLeafy;\n' + addThrough(shader.fragmentShader, 0.8)
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= mix(1.0, 0.5, uLeafy);')
    }
    m.customProgramCacheKey = () => 'crown'
  } else if (THIN.test(m.name)) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.dusk = sky.dusk
      shader.fragmentShader = addThrough(shader.fragmentShader, 1.3)
    }
    m.customProgramCacheKey = () => 'thin'
  }
}

// ---- leaf cards
let leafMap
function leafTexture() {
  if (leafMap) return leafMap
  const S = 128
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  // the see-through part is leaf green too, so no dark rim shows where the edge is filtered
  g.fillStyle = 'rgba(200,215,170,0.004)'
  g.fillRect(0, 0, S, S)
  const rnd = random(41)
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4 + rnd() * 0.5
    const r = Math.sqrt((i + 0.3) / 15) * S * 0.33
    g.save()
    g.translate(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r)
    g.rotate(a + Math.PI / 2 + (rnd() - 0.5) * 0.9)
    const w = S * (0.075 + rnd() * 0.025)
    const h = S * (0.14 + rnd() * 0.04)
    const v = 195 + Math.round(rnd() * 60)
    g.fillStyle = `rgb(${v},${v},${Math.round(v * 0.9)})`
    g.beginPath()
    g.moveTo(0, -h)
    g.quadraticCurveTo(w * 1.5, 0, 0, h)
    g.quadraticCurveTo(-w * 1.5, 0, 0, -h)
    g.fill()
    g.strokeStyle = 'rgba(120,135,90,0.55)'
    g.lineWidth = 1.3
    g.beginPath(); g.moveTo(0, -h * 0.8); g.lineTo(0, h * 0.9); g.stroke()
    g.restore()
  }
  leafMap = new THREE.CanvasTexture(c)
  leafMap.colorSpace = THREE.SRGBColorSpace
  leafMap.anisotropy = 4
  return leafMap
}

let leafMat
function leafMaterial() {
  if (leafMat) return leafMat
  leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 })
  leafMat.defines.SOFT = 1
  leafMat.name = 'leafCards'
  leafMat.onBeforeCompile = (shader) => {
    shader.uniforms.dusk = sky.dusk
    shader.uniforms.uTime = windTime
    // lit as part of the round crown rather than as a flat card, so a tree reads as one soft shape
    shader.vertexShader = 'attribute vec3 crown;\nuniform float uTime;\n' + shader.vertexShader
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * crown;')
      .replace('#include <project_vertex>', `
  vec3 base = instanceMatrix[3].xyz;
  transformed.xy += position.yx * 0.16 * sin(uTime * 1.7 + base.x * 1.3 + base.z * 0.9 + base.y);
  #include <project_vertex>`)
    shader.fragmentShader = addThrough(shader.fragmentShader, 1.2)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\n  vec3 normal = normalize(vNormal);\n  vec3 nonPerturbedNormal = normal;')
      // smaller copies of the texture blur the leaves away: make up for it, so far trees stay full
      .replace('#include <alphatest_fragment>', `
  vec2 texel = vMapUv * 128.0;
  float level = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
  diffuseColor.a *= 1.0 + level * 0.3;
  #include <alphatest_fragment>`)
  }
  leafMat.customProgramCacheKey = () => 'leaf-cards'
  return leafMat
}

const Z = new THREE.Vector3(0, 0, 1)
const centre = new THREE.Vector3()
const eye = new THREE.Vector3()

// Fewer leaves the further off a tree group is, a little at a time, so nothing pops during a ride. All of
// them grow in together (`leafy`) once the city is up.
function thin(mesh, full) {
  mesh.onBeforeRender = (r, s, camera) => {
    const d = centre.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld))
    mesh.count = Math.ceil(mesh.userData.leaves * leafy.value * THREE.MathUtils.clamp(1 - ((d - full) / full) * 0.7, 0.3, 1))
  }
  mesh.count = 0
  return mesh
}

// Work for a quiet moment: one job at a time, so the page stays smooth meanwhile
const jobs = []
let busy = false
function next() {
  const job = jobs.shift()
  if (!job) { busy = false; return }
  const run = () => { job(); setTimeout(next, 16) }
  if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 400 })
  else setTimeout(run, 30)
}
export function later(job) {
  jobs.push(job)
  if (!busy) { busy = true; next() }
  return () => { const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1) }
}

// Builds the cards from a list of { p, n, size, color } (color: THREE.Color)
// `full`: how near the camera has to be for every leaf
export function leafCards(spots, full = 110) {
  const geo = new THREE.PlaneGeometry(1, 1)
  const mesh = new THREE.InstancedMesh(geo, leafMaterial(), spots.length)
  const crown = new Float32Array(spots.length * 3)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const spin = new THREE.Quaternion()
  const s = new THREE.Vector3()
  const dir = new THREE.Vector3()
  const c = new THREE.Color()
  const rnd = random(97)
  // shuffled, so drawing only the first part thins every tree evenly
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]] }
  spots.forEach((o, i) => {
    dir.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.5).add(o.n).normalize()
    q.setFromUnitVectors(Z, dir).multiply(spin.setFromAxisAngle(Z, rnd() * Math.PI * 2))
    mesh.setMatrixAt(i, m.compose(o.p, q, s.setScalar(o.size * (0.8 + rnd() * 0.45))))
    mesh.setColorAt(i, c.copy(o.color).multiplyScalar(0.95 + rnd() * 0.5))
    o.n.toArray(crown, i * 3)
  })
  geo.setAttribute('crown', new THREE.InstancedBufferAttribute(crown, 3))
  mesh.castShadow = mesh.receiveShadow = true
  mesh.raycast = () => {}
  mesh.name = 'leafCards'
  mesh.userData.leaves = spots.length
  mesh.computeBoundingSphere() // before thin(): it only measures the leaves that are drawn
  thin(mesh, full)
  return mesh
}

// Picks points spread evenly over a surface, in the space `matrix` leads to
export function scatter(geometry, matrix, perUnit, rnd, keep, add) {
  const pos = geometry.attributes.position
  const nrm = geometry.attributes.normal
  const idx = geometry.index
  const n3 = new THREE.Matrix3().getNormalMatrix(matrix)
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const [ab, ac, na, nb, nc] = [0, 0, 0, 0, 0].map(() => new THREE.Vector3())
  let owed = rnd()
  for (let i = 0; i < idx.count; i += 3) {
    const [i0, i1, i2] = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]
    a.fromBufferAttribute(pos, i0).applyMatrix4(matrix)
    b.fromBufferAttribute(pos, i1).applyMatrix4(matrix)
    c.fromBufferAttribute(pos, i2).applyMatrix4(matrix)
    owed += ab.subVectors(b, a).cross(ac.subVectors(c, a)).length() * 0.5 * perUnit
    for (; owed >= 1; owed--) {
      let u = rnd()
      let v = rnd()
      if (u + v > 1) { u = 1 - u; v = 1 - v }
      const w = 1 - u - v
      const p = new THREE.Vector3().addScaledVector(a, w).addScaledVector(b, u).addScaledVector(c, v)
      if (!keep(p)) continue
      na.fromBufferAttribute(nrm, i0); nb.fromBufferAttribute(nrm, i1); nc.fromBufferAttribute(nrm, i2)
      add(p, na.multiplyScalar(w).addScaledVector(nb, u).addScaledVector(nc, v).applyMatrix3(n3).normalize().clone())
    }
  }
}

// Leaf cards for a whole model from Blender: its trees and hedges. `key`: the model's name; the street kit
// stands on seven blocks, and its cards are worked out once.
const cards = new Map()
export function addLeaves(root, key) {
  if (root.getObjectByName('leafCards')) return
  if (!cards.has(key)) {
    const spots = []
    const rnd = random(53)
    root.updateWorldMatrix(true, true)
    const home = new THREE.Matrix4().copy(root.matrixWorld).invert()
    const at = new THREE.Matrix4()
    root.traverse((o) => {
      if (!o.isMesh || !CROWN.test(o.material.name)) return
      const hedges = o.material.name === 'leaf3'
      const color = o.material.color
      // low greenery is either a hedge (leaf3: small leaves) or a flower bed (left alone)
      scatter(o.geometry, at.multiplyMatrices(home, o.matrixWorld), 5.5, rnd, (p) => hedges || p.y > 1.25, (p, n) => spots.push({ p: p.addScaledVector(n, 0.04), n, size: p.y < 1.25 ? 0.42 : 0.72, color }))
    })
    cards.set(key, spots.length ? leafCards(spots) : null)
  }
  const first = cards.get(key)
  if (!first) return
  let mesh = first
  if (first.parent) { // another block already has it: a copy on the same data
    mesh = new THREE.InstancedMesh(first.geometry, first.material, 0)
    mesh.instanceMatrix = first.instanceMatrix
    mesh.instanceColor = first.instanceColor
    mesh.boundingSphere = first.boundingSphere
    mesh.userData.leaves = first.userData.leaves
    mesh.castShadow = mesh.receiveShadow = true
    mesh.raycast = () => {}
    mesh.name = 'leafCards'
    thin(mesh, 110)
  }
  root.add(mesh)
}

// ---- grass and flowers: real little blades, no texture
const growing = (far) => ({
  uTime: windTime, dusk: sky.dusk, uFar: { value: far },
})
function growMaterial(far, flower) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })
  m.defines.SOFT = 1
  const own = growing(far)
  m.userData.uniforms = own
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own)
    shader.vertexShader = 'uniform float uTime; uniform float uFar;\n' + shader.vertexShader
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);') // lit like the lawn it grows from
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vec3 root = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
  // sinks into the lawn with distance, each tuft at its own moment
  float own = fract(sin(dot(root.xz, vec2(12.9898, 78.233))) * 43758.5453);
  transformed *= smoothstep(uFar * (0.75 + 0.25 * own), uFar * (0.5 + 0.2 * own), distance(cameraPosition, root));
  float gust = sin(uTime * 1.4 + root.x * 0.25 + root.z * 0.18) + 0.4 * sin(uTime * 3.1 + own * 6.3);
  transformed.x += gust * 0.16 * position.y * position.y;`)
    shader.fragmentShader = addThrough(shader.fragmentShader, flower ? 1.6 : 1.2)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\n  vec3 normal = normalize(vNormal);\n  vec3 nonPerturbedNormal = normal;')
  }
  m.customProgramCacheKey = () => (flower ? 'flowers' : 'grass-tufts')
  return m
}

function shape(build) {
  const pos = []
  const col = []
  build((p, c) => { pos.push(...p); col.push(...c) })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}
// a tuft of six blades, dark at the root
const tuftShape = () => shape((v) => {
  const rnd = random(19)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rnd() * 0.6
    const [x, z] = [Math.cos(a) * 0.14, Math.sin(a) * 0.14]
    const [w, h, lean] = [0.055, 0.7 + rnd() * 0.4, 0.18 + rnd() * 0.25]
    const root = [0.62, 0.62, 0.62]
    v([x - Math.sin(a) * w, 0, z + Math.cos(a) * w], root)
    v([x + Math.sin(a) * w, 0, z - Math.cos(a) * w], root)
    v([x + Math.cos(a) * lean, h, z + Math.sin(a) * lean], [1.25, 1.25, 1.1])
  }
})
// five petals round a yellow heart on a thin stem; the instance colour tints only the petals (nearly
// white here), as the heart and stem are dark in the channels it would change
const flowerShape = () => shape((v) => {
  const stem = [0.1, 0.32, 0.06]
  v([-0.02, 0, 0], stem); v([0.02, 0, 0], stem); v([0, 0.95, 0], stem)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    const at = (r, t, y) => [Math.cos(a + t) * r, y, Math.sin(a + t) * r]
    const white = [1, 1, 1]
    v([0, 0.94, 0], white); v(at(0.24, -0.5, 1.02), white); v(at(0.33, 0, 1.0), white)
    v([0, 0.94, 0], white); v(at(0.33, 0, 1.0), white); v(at(0.24, 0.5, 1.02), white)
    const heart = [1, 0.72, 0.1]
    v([0, 1.03, 0], heart); v(at(0.09, -0.63, 1.02), heart); v(at(0.09, 0.63, 1.02), heart)
  }
})

const GREENS = ['#5b7a38', '#4d6b31', '#6c8842'].map((c) => new THREE.Color(c))
const PETALS = ['#f0eee6', '#d9b548', '#c9705a', '#a58bc4', '#cf90a8'].map((c) => new THREE.Color(c))
// `spots`: [x, y, z] points; far: how far off they are drawn
export function grow(spots, { flower = false, size = 0.6, far = 90, seed = 3, tint = 1 }) {
  const mesh = new THREE.InstancedMesh(flower ? flowerShape() : tuftShape(), growMaterial(far, flower), spots.length)
  const rnd = random(seed)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const s = new THREE.Vector3()
  const p = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const c = new THREE.Color()
  spots.forEach(([x, y, z, kind], i) => {
    const k = size * (0.7 + rnd() * 0.6)
    mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(up, rnd() * 6.28), s.set(k, k * (0.8 + rnd() * 0.5), k)))
    const set = flower ? PETALS : GREENS
    mesh.setColorAt(i, c.copy(set[(kind ?? Math.floor(rnd() * 97)) % set.length]).multiplyScalar(flower ? 1 : tint * (0.85 + rnd() * 0.3)))
  })
  mesh.receiveShadow = true
  mesh.raycast = () => {}
  mesh.computeBoundingSphere()
  return mesh
}
export function dispose(mesh) {
  mesh.geometry.dispose()
  if (mesh.material !== leafMat) mesh.material.dispose()
  mesh.dispose()
}

// ---- where grass may grow on a station's block: seen straight from above, only where the lawn itself is
// the topmost thing. The block is drawn once from above, lawn white and all else black.
export function lawnMask(gl, block) {
  const PX = 8 // per unit
  const [W, H] = [64 * PX, 44 * PX]
  const cam = new THREE.OrthographicCamera(-32, 32, 22, -22, 1, 120)
  cam.position.set(0, 100, 0)
  cam.up.set(0, 0, -1)
  cam.lookAt(0, 0, 0)
  const lawn = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false })
  const other = new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.DoubleSide, toneMapped: false })
  const scene = new THREE.Scene()
  block.updateWorldMatrix(true, true)
  const inv = new THREE.Matrix4().copy(block.matrixWorld).invert()
  block.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.name === '' || CROWN.test(o.material.name)) return
    const k = new THREE.Mesh(o.geometry, o.material.name === 'grass' ? lawn : other)
    k.matrixAutoUpdate = false
    k.matrix.multiplyMatrices(inv, o.matrixWorld)
    k.frustumCulled = false
    scene.add(k)
  })
  const target = new THREE.WebGLRenderTarget(W, H)
  const was = { target: gl.getRenderTarget(), shadows: gl.shadowMap.autoUpdate }
  gl.shadowMap.autoUpdate = false
  gl.setRenderTarget(target)
  gl.clear()
  gl.render(scene, cam)
  const px = new Uint8Array(W * H * 4)
  gl.readRenderTargetPixels(target, 0, 0, W, H, px)
  gl.setRenderTarget(was.target)
  gl.shadowMap.autoUpdate = was.shadows
  target.dispose(); lawn.dispose(); other.dispose()
  const free = (x, z) => {
    const i = Math.floor((x + 32) * PX)
    const j = Math.floor((22 - z) * PX) // the picture's first row is its bottom: +z
    return i >= 0 && j >= 0 && i < W && j < H && px[(j * W + i) * 4] > 127
  }
  // with a hand's width to spare all round, so no blade leans over a path
  return (x, z) => [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(([a, b]) => free(x + a, z + b))
}
