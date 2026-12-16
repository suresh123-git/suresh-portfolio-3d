import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// Loads a district model once. Models ship as .glb; where a host only serves text (the claude.ai preview),
// the same bytes ship base64-encoded as .glb.b64.txt.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const cache = new Map()
const MODEL_EXT = import.meta.env.VITE_MODEL_EXT || '.glb'

async function fetchBytes(url, onProgress) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  const total = +res.headers.get('Content-Length') || 0
  const reader = res.body.getReader()
  const parts = []
  let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    got += value.length
    onProgress?.(got, total)
  }
  const buf = await new Blob(parts).arrayBuffer()
  if (!url.endsWith('.txt')) return buf
  const bin = atob(new TextDecoder().decode(buf).trim())
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out.buffer
}

export function loadModel(name, onProgress) {
  if (!cache.has(name)) {
    const url = `./models/${name}${MODEL_EXT === '.txt' ? '.glb.b64.txt' : '.glb'}`
    cache.set(name, fetchBytes(url, onProgress).then((buf) => loader.parseAsync(buf, './')))
  }
  return cache.get(name)
}

// Every district model carries its own copy of the shared materials (brick, plaster, concrete...).
// Keep one material per name across all models, so the GPU holds each texture once.
const materials = new Map()

export function shareMaterials(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = true
    const m = o.material
    if (!m.name) return
    const have = materials.get(m.name)
    if (have && have !== m) {
      o.material = have
      for (const k of Object.keys(m)) if (m[k]?.isTexture && m[k] !== have[k]) m[k].dispose()
      m.dispose()
    } else if (!have) materials.set(m.name, m)
  })
  return scene
}
