import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import * as THREE from 'three'
import { addPaneCentres, patchWindows } from './daylight.js'
import { patchFoliage } from './foliage.js'
import { surface } from './weather.js'
import { MODEL_EXT, fetchModel } from './files.js'

// Loads a district model once.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const cache = new Map()
// Sizes and a content hash of the models, worked out at build time (vite.config.js): the hash goes in
// the URL so a new build is never served a stale cached model, and the sizes drive the progress bar.
/* global __MODEL_SIZES__ */
const SIZES = typeof __MODEL_SIZES__ === 'undefined' ? {} : __MODEL_SIZES__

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

async function fetchBytes(name, onProgress) {
  const res = await fetchModel(name)
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`)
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
  if (MODEL_EXT !== '.txt') return buf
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

const ROOMS = new Set(['window', 'glassLit'])
// What glTF can't say about a material: glass you see through, and how strongly it mirrors the sky
const GLASS = { trainGlass: 0.42, cabinGlass: 0.25, glassClear: 0.24, balconyGlass: 0.45 }
function finish(m) {
  if (GLASS[m.name]) {
    m.transparent = true
    m.opacity = GLASS[m.name]
    m.depthWrite = false
    m.envMapIntensity = 2.2
    if (m.name === 'trainGlass') m.color.set('#0e161b')
    else m.side = THREE.DoubleSide
  } else if (ROOMS.has(m.name) || m.name === 'cabGlass') m.envMapIntensity = 1.5
  else if (m.name === 'trainWhite' || m.name === 'doorGrey') m.envMapIntensity = 1.25
}

function shareMaterials(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = true
    const m = o.material
    if (!m.name) return
    if (GLASS[m.name] || m.name === 'window') o.castShadow = false
    if (ROOMS.has(m.name)) addPaneCentres(o.geometry)
    const have = materials.get(m.name)
    if (have && have !== m) {
      o.material = have
      for (const k of Object.keys(m)) if (m[k]?.isTexture && m[k] !== have[k]) m[k].dispose()
      m.dispose()
    } else if (!have) {
      finish(m)
      surface(m)
      if (ROOMS.has(m.name)) patchWindows(m, m.name)
      else patchFoliage(m)
      materials.set(m.name, m)
    }
  })
}

// Loads, shares materials, and notes what the page needs from the model:
// the train (taken out of the Akrivia block: it runs the whole loop) and the street lamp bulbs.
// `after`: models that must be ready before this one is unpacked, because it borrows their materials. It is
// downloaded alongside them.
export function getModel(name, after = []) {
  if (!cache.has(name)) {
    const report = (n) => { got.set(name, n); listeners.forEach((fn) => fn()) }
    cache.set(name, Promise.all([fetchBytes(name, report), ...after.map((n) => getModel(n))]).then(([buf]) => loader.parseAsync(buf, './')).then((gltf) => {
      const scene = gltf.scene
      const train = scene.getObjectByName('Train')
      if (train) {
        train.removeFromParent()
        // the cars' windows are clear enough to see the seats behind them, so they get their own glass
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
        if (o.isMesh && o.material.name === 'streetLed') {
          // the lamps are one mesh: each one's own middle
          addPaneCentres(o.geometry)
          const c = o.geometry.getAttribute('paneCentre')
          const seen = new Set()
          for (let i = 0; i < c.count; i++) {
            const key = `${c.getX(i).toFixed(3)},${c.getY(i).toFixed(3)},${c.getZ(i).toFixed(3)}`
            if (seen.has(key)) continue
            seen.add(key)
            lamps.push(new THREE.Vector3().fromBufferAttribute(c, i).applyMatrix4(o.matrixWorld))
          }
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
