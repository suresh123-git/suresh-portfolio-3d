import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import * as THREE from 'three'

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

// Every model carries its own copy of the shared materials (brick, plaster, concrete...).
// Keep one material per name across all models, so the GPU holds each texture once.
const materials = new Map()
export const material = (name) => materials.get(name)
export const allMaterials = () => materials.values()

function shareMaterials(scene) {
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
}

// Loads, shares materials, and notes what the page needs from the model:
// the train (taken out of the Akrivia block: it runs the whole loop) and the street lamp bulbs.
export function getModel(name) {
  if (!cache.has(name)) {
    const url = `./models/${name}${MODEL_EXT === '.txt' ? '.glb.b64.txt' : '.glb'}`
    cache.set(name, fetchBytes(url).then((buf) => loader.parseAsync(buf, './')).then((gltf) => {
      const scene = gltf.scene
      const train = scene.getObjectByName('Train')
      if (train) {
        train.removeFromParent()
        // the cars' windows light up at night, so they get their own glass
        train.traverse((o) => {
          if (o.isMesh && o.material.name === 'glass') {
            o.material = o.material.clone()
            o.material.name = 'trainGlass'
          }
        })
      }
      shareMaterials(scene)
      if (train) shareMaterials(train)
      scene.updateMatrixWorld(true)
      const lamps = []
      scene.traverse((o) => {
        if (o.isMesh && o.material.name === 'street_lamp_01_glass') {
          const box = new THREE.Box3().setFromObject(o)
          lamps.push(box.getCenter(new THREE.Vector3()))
        }
      })
      scene.userData.lamps = lamps
      scene.userData.train = train
      return scene
    }))
  }
  return cache.get(name)
}
