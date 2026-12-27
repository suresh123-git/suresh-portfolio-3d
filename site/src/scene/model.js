import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import * as THREE from 'three'
import { addPaneCentres, patchWindows } from './daylight.js'
import { addLeaves, patchFoliage } from './foliage.js'

// Loads a district model once. Models ship as .glb; where a host only serves text (the claude.ai preview),
// the same bytes ship base64-encoded as .glb.b64.txt.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const cache = new Map()
const MODEL_EXT = import.meta.env.VITE_MODEL_EXT || '.glb'
// Sizes and a content hash of the models, worked out at build time (vite.config.js): the hash goes in
// the URL so a new build is never served a stale cached model, and the sizes drive the progress bar.
/* global __MODEL_SIZES__, __MODEL_VERSION__ */
const SIZES = typeof __MODEL_SIZES__ === 'undefined' ? {} : __MODEL_SIZES__
const VERSION = typeof __MODEL_VERSION__ === 'undefined' ? 'dev' : __MODEL_VERSION__

// ---- download progress, by model name
const got = new Map()
const listeners = new Set()
export const onProgress = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
const expected = (name) => (SIZES[name] || 1) * (MODEL_EXT === '.txt' ? 4 / 3 : 1)
// fraction (0..1) of the given models downloaded so far
export function progressOf(names) {
  let have = 0
  let want = 0
  for (const n of names) {
    const e = expected(n)
    want += e
    have += Math.min(e, got.get(n) || 0)
  }
  return want ? have / want : 0
}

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
export const materialCount = () => materials.size

function shareMaterials(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = true
    const m = o.material
    if (!m.name) return
    if (m.name === 'glassLit') addPaneCentres(o.geometry)
    const have = materials.get(m.name)
    if (have && have !== m) {
      o.material = have
      for (const k of Object.keys(m)) if (m[k]?.isTexture && m[k] !== have[k]) m[k].dispose()
      m.dispose()
    } else if (!have) {
      if (m.name === 'glassLit') patchWindows(m)
      else patchFoliage(m)
      materials.set(m.name, m)
    }
  })
}

// Loads, shares materials, and notes what the page needs from the model:
// the train (taken out of the Akrivia block: it runs the whole loop) and the street lamp bulbs.
export function getModel(name) {
  if (!cache.has(name)) {
    const url = `./models/${name}${MODEL_EXT === '.txt' ? '.glb.b64.txt' : '.glb'}?v=${VERSION}`
    const report = (n) => { got.set(name, n); listeners.forEach((fn) => fn()) }
    cache.set(name, fetchBytes(url, report).then((buf) => loader.parseAsync(buf, './')).then((gltf) => {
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
      addLeaves(scene)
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
    }).catch((err) => {
      cache.delete(name) // so a later attempt starts afresh
      got.delete(name)
      throw err
    }))
  }
  return cache.get(name)
}

// The models a station needs before it can be shown: Akrivia is one model, the others sit on the kit.
export const modelsFor = (id) => (id === 'akrivia' ? ['block01'] : ['kit', id])
