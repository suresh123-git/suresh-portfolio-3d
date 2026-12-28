// The light of the sky on everything: two small photographed panoramas (site/public/sky, made by
// tools/make_sky.py), day and evening, mixed to match the clock. Windows, the train and wet-looking
// surfaces reflect them; the evening one has a city's lights along its horizon.
import * as THREE from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { smooth } from './daylight.js'

const load = (name) => new HDRLoader().setDataType(THREE.FloatType).loadAsync(`./sky/${name}.hdr`)

export function makeSkylight(gl, scene, onReady) {
  const pmrem = new THREE.PMREMGenerator(gl)
  const mixed = new THREE.DataTexture(new Uint16Array(256 * 128 * 4), 256, 128, THREE.RGBAFormat, THREE.HalfFloatType)
  mixed.mapping = THREE.EquirectangularReflectionMapping
  mixed.minFilter = mixed.magFilter = THREE.LinearFilter
  mixed.flipY = true
  let target = null
  let both = null
  let at = -1
  let dead = false
  Promise.all([load('day'), load('evening')]).then(([a, b]) => {
    if (dead) return
    both = [a.image.data, b.image.data]
    onReady()
  }, () => {}) // without them the lamps and the sun still light the city
  // t: the clock (0 day, 1 sunset, 2 evening). Remade in a few steps as the light changes.
  const update = (t) => {
    if (!both) return
    const k = Math.round(smooth(t / 1.6) * 10) / 10
    if (k === at) return
    at = k
    const [a, b] = both
    const out = mixed.image.data
    const warm = Math.max(0, 1 - Math.abs(t - 1)) // the sunset is redder than either photo
    const tint = [1 + 0.2 * warm, 1, 1 - 0.15 * warm, 0]
    for (let i = 0; i < out.length; i++) out[i] = i % 4 === 3 ? 15360 : THREE.DataUtils.toHalfFloat((a[i] + (b[i] - a[i]) * k) * tint[i % 4])
    mixed.needsUpdate = true
    const next = pmrem.fromEquirectangular(mixed, target)
    target = next
    scene.environment = next.texture
  }
  const dispose = () => { dead = true; scene.environment = null; target?.dispose(); mixed.dispose(); pmrem.dispose() }
  return { update, dispose }
}
