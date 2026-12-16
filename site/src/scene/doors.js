import * as THREE from 'three'

// Sliding doors for the train. The door leaves are merged into each car's mesh, so each leaf's
// vertices get a direction to slide in (away from the middle of its doorway), and the vertex shader
// moves them by one shared amount. A dark doorway behind each pair shows when they open, lit at night.
const DOOR_X = [-2.25, 2.25] // doorway centres along a car (the car is 9 m long, doors at a quarter each way)
const REACH = 0.72 // a leaf is 0.68 m wide; vertices this close to a doorway centre belong to its leaves
const SLIDE = 0.62

export function prepareDoors(train) {
  const uniform = { value: 0 }
  const inside = new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.9, emissive: new THREE.Color('#ffdca0'), emissiveIntensity: 0.1 })
  const patched = new Set()
  train.updateMatrixWorld(true)
  for (const car of train.children) {
    if (!/^Car\d$/.test(car.name)) continue
    const toCar = new THREE.Matrix4().copy(car.matrixWorld).invert()
    const box = new THREE.Box3()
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
        if (Math.abs(p.z) < 1.0) continue // only the car's sides
        const c = DOOR_X.find((x) => Math.abs(p.x - x) < REACH)
        if (c === undefined) continue
        if (o.material.name === 'doorGrey') box.expandByPoint(p)
        d.set(Math.sign(p.x - c) * SLIDE, 0, 0).applyMatrix3(back)
        slide[i * 3] = d.x
        slide[i * 3 + 1] = d.y
        slide[i * 3 + 2] = d.z
      }
      o.geometry.setAttribute('doorSlide', new THREE.BufferAttribute(slide, 3))
      patched.add(o.material)
    })
    if (box.isEmpty()) continue
    // the doorways: just inside the closed leaves, on both sides of the car
    const h = box.max.y - box.min.y
    const y = (box.min.y + box.max.y) / 2
    const z = Math.max(Math.abs(box.min.z), Math.abs(box.max.z)) - 0.02
    const plane = new THREE.PlaneGeometry(1.3, h * 0.96)
    for (const x of DOOR_X) {
      for (const side of [1, -1]) {
        const door = new THREE.Mesh(plane, inside)
        door.position.set(x, y, side * z)
        door.rotation.y = side > 0 ? 0 : Math.PI
        door.name = 'doorway'
        car.add(door)
      }
    }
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
  return { uniform, inside }
}
