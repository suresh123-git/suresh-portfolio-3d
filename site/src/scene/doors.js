import * as THREE from 'three'

// Sliding doors for the train. The door leaves are merged into each car's mesh, so each leaf's
// vertices get a direction to slide in (away from the middle of its doorway), and the vertex shader
// moves them by one shared amount. Behind them the doorway is open to the cabin.
const DOOR_X = [-3.7, 0, 3.7] // doorway centres along a car (blender/train.py)
const REACH = 0.62 // a leaf is 0.58 m wide; vertices this close to a doorway centre belong to its leaves
const SLIDE = 0.54
const FACE = 0.99 // the leaves are the outermost part of the car's side

export function prepareDoors(train) {
  const uniform = { value: 0 }
  const patched = new Set()
  train.updateMatrixWorld(true)
  for (const car of train.children) {
    if (!/^Car\d$/.test(car.name)) continue
    const toCar = new THREE.Matrix4().copy(car.matrixWorld).invert()
    car.traverse((o) => {
      if (!o.isMesh || !['doorGrey', 'trainGlass'].includes(o.material.name)) return
      const m = new THREE.Matrix4().multiplyMatrices(toCar, o.matrixWorld)
      const back = new THREE.Matrix3().setFromMatrix4(m).invert() // car directions into the mesh's own space
      const pos = o.geometry.attributes.position
      const slide = new Float32Array(pos.count * 3)
      const p = new THREE.Vector3()
      const d = new THREE.Vector3()
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m)
        if (Math.abs(p.z) < FACE) continue
        const c = DOOR_X.find((x) => Math.abs(p.x - x) < REACH)
        if (c === undefined) continue
        d.set(Math.sign(p.x - c) * SLIDE, 0, 0).applyMatrix3(back)
        slide[i * 3] = d.x
        slide[i * 3 + 1] = d.y
        slide[i * 3 + 2] = d.z
      }
      o.geometry.setAttribute('doorSlide', new THREE.BufferAttribute(slide, 3))
      patched.add(o.material)
    })
  }
  for (const m of patched) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uDoor = uniform
      shader.vertexShader = 'attribute vec3 doorSlide;\nuniform float uDoor;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  transformed += doorSlide * uDoor;',
      )
    }
    m.customProgramCacheKey = () => 'train-doors'
    m.needsUpdate = true
  }
  return { uniform }
}
