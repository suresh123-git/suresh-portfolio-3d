// Mist over the lake and along the shore: soft drifting puffs that face the camera, all in one draw
// call. Thick at sunset, thin at night, next to nothing by day.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { INVERSE_ACES, colors, fx, mixC, mixN } from './daylight.js'
import { rippleTexture, waterTime } from './water.js'

const LAKE = 34
const SHORE = 60
const AMOUNT = [0.05, 0.42, 0.12] // [day, sunset, night]
const COLOR = colors('#ffffff', '#ffd2b4', '#1f2b49')

function puffs() {
  let seed = 23
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const at = new Float32Array((LAKE + SHORE) * 4) // x, bottom y, z, seed
  const size = new Float32Array((LAKE + SHORE) * 2)
  for (let i = 0; i < LAKE + SHORE; i++) {
    const lake = i < LAKE
    const a = lake ? rnd() * Math.PI * 2 : (i / SHORE) * Math.PI * 2 + rnd() * 0.1
    const r = lake ? 13 + Math.sqrt(rnd()) * 17 : 150 + rnd() * 45
    at.set([Math.sin(a) * r, lake ? 0.3 : -1.8, Math.cos(a) * r, rnd()], i * 4)
    size.set(lake ? [13 + rnd() * 10, 3 + rnd() * 2.6] : [46 + rnd() * 34, 9 + rnd() * 8], i * 2)
  }
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1))
  g.instanceCount = LAKE + SHORE
  g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4))
  g.setAttribute('size', new THREE.InstancedBufferAttribute(size, 2))
  return g
}

export function Mist({ night, reduce }) {
  const here = useRef(reduce ? 1 : 0) // gathers over a second or two when it first appears
  const ref = useRef()
  const geo = useMemo(puffs, [])
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: waterTime, uNoise: { value: rippleTexture() }, uColor: { value: new THREE.Color() }, uAmount: { value: 0 }, uFx: fx },
    vertexShader: `attribute vec4 at; attribute vec2 size; uniform float uTime;
      varying vec2 vUv; varying float vSeed; varying float vFade;
      void main() {
        vUv = uv; vSeed = at.w;
        // stands just clear of the ground, and drifts slowly round
        vec3 centre = vec3(at.x, at.y + size.y * 0.5, at.z);
        float turn = 0.05 * sin(uTime * 0.05 + at.w * 40.0);
        centre.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * centre.xz;
        vec4 mv = viewMatrix * vec4(centre, 1.0);
        vFade = smoothstep(6.0, 26.0, -mv.z); // nothing right in front of the camera
        // mist lies flat: seen from high above there is nothing to see
        vec3 down = cameraPosition - centre;
        vFade *= 1.0 - smoothstep(0.16, 0.34, down.y / length(down));
        mv.xy += position.xy * size;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D uNoise; uniform vec3 uColor; uniform float uAmount; uniform float uTime; uniform float uFx;
      varying vec2 vUv; varying float vSeed; varying float vFade;
      ${INVERSE_ACES}
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float soft = smoothstep(1.0, 0.0, length(p));
        float n = texture2D(uNoise, vUv * vec2(0.55, 0.22) + vec2(vSeed * 7.0 + uTime * 0.006, vSeed * 3.0)).a;
        float a = uAmount * vFade * soft * soft * smoothstep(0.15, 0.85, n + 0.15);
        if (a < 0.003) discard;
        vec3 col = uFx > 0.5 ? inverseACES(min(uColor, vec3(0.8))) : min(uColor, vec3(0.8));
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
  }), [])
  useFrame((state, dt) => {
    if (here.current < 1) {
      here.current = Math.min(1, here.current + Math.min(dt, 0.1) / 1.5)
      state.invalidate()
    }
    mat.uniforms.uAmount.value = here.current * mixN(AMOUNT, night.t)
    mixC(mat.uniforms.uColor.value, COLOR, night.t)
  })
  return <mesh ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />
}
