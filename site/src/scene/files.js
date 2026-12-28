// Where the models are, without three.js: so the page can start fetching the first ones while the 3D
// code itself is still on its way.
// Models ship as .glb; where a host only serves text (the claude.ai preview), the same bytes ship
// base64-encoded as .glb.b64.txt.
export const MODEL_EXT = import.meta.env.VITE_MODEL_EXT || '.glb'
/* global __MODEL_VERSION__ */
const VERSION = typeof __MODEL_VERSION__ === 'undefined' ? 'dev' : __MODEL_VERSION__
export const modelUrl = (name) => `./models/${name}${MODEL_EXT === '.txt' ? '.glb.b64.txt' : '.glb'}?v=${VERSION}`

// The models a station needs before it can be shown: Akrivia is one model, the others sit on the kit.
export const modelsFor = (id) => (id === 'akrivia' ? ['block01'] : ['kit', id])

const early = new Map()
export function fetchEarly(names) {
  for (const n of names) {
    const res = fetch(modelUrl(n))
    res.catch(() => {}) // whoever takes it handles the failure
    early.set(n, res)
  }
}
// The response of a model already asked for (once), or a new request
export function fetchModel(name) {
  const res = early.get(name)
  early.delete(name)
  return res || fetch(modelUrl(name))
}
