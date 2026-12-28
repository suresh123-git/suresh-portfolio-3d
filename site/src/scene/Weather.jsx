// Falling rain and snow. The drops fill two boxes that travel in front of the camera, a small one close by
// and a large one reaching further, and wrap round inside them, so a few thousand are enough anywhere in the city. One
// draw call each, and none at all in clear weather.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { INVERSE_ACES, colors, fx, mixC } from './daylight.js'
import { random } from './foliage.js'
import { waterTime } from './water.js' // stands still with reduced motion, and so do the drops
import { ground, weather } from './weather.js'

const KINDS = {
  rain: { count: 3800, velocity: [2.6, -24, 1.2], alpha: 0.34, color: colors('#e4ebf1', '#e6d3cd', '#a9b8d4') },
  snow: { count: 5200, velocity: [0.9, -2.1, 0.5], alpha: 0.92, color: colors('#ffffff', '#ffeee6', '#b9c5de') },
}

function drops(count) {
  const rnd = random(77)
  const at = Float32Array.from({ length: count * 4 }, rnd)
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1))
  g.instanceCount = count
  g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4))
  return g
}

function Falling({ kind, night, low }) {
  const { count, velocity, alpha, color } = KINDS[kind]
  const ref = useRef()
  const snow = kind === 'snow'
  const geo = useMemo(() => drops(low ? Math.round(count * 0.4) : count), [count, low])
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: waterTime, uPixel: { value: 0.001 }, uAmount: { value: 0 }, uColor: { value: new THREE.Color() }, uFx: fx },
    vertexShader: `attribute vec4 at; uniform float uTime; uniform float uPixel;
      varying vec2 vUv; varying float vFade;
      void main() {
        vUv = uv * 2.0 - 1.0;
        float size = at.w > 0.5 ? 130.0 : 34.0;
        float own = fract(at.w * 17.0);
        vec3 fall = vec3(${velocity.map((v) => v.toFixed(2)).join(', ')}) * (0.8 + 0.4 * own);
        vec3 ahead = -vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
        vec3 middle = cameraPosition + ahead * size * 0.48;
        vec3 p = (fract(at.xyz + (fall * uTime - middle) / size) - 0.5) * size;
        vec3 q = abs(p) / size;
        ${snow ? 'p.xz += 0.45 * vec2(sin(uTime * 1.3 + own * 90.0), cos(uTime * 1.1 + own * 70.0));' : ''}
        vec3 v = (viewMatrix * vec4(p + middle, 1.0)).xyz;
        float away = -v.z;
        vFade = smoothstep(3.0, 11.0, away) * (1.0 - smoothstep(0.42, 0.5, max(q.x, max(q.y, q.z))));
        // never thinner than a pixel or so on screen: fainter instead
        ${snow ? `float wide = max(0.07 + 0.08 * own, away * uPixel * 2.4);
        v.xy += position.xy * wide;` : `float wide = max(0.016, away * uPixel * 1.1);
        vFade *= max(0.5, 0.016 / wide);
        vec3 along = normalize((viewMatrix * vec4(fall, 0.0)).xyz);
        v += along * position.y * (0.9 + 0.7 * own) + normalize(cross(along, v)) * position.x * wide;`}
        gl_Position = projectionMatrix * vec4(v, 1.0);
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uAmount; uniform float uFx; varying vec2 vUv; varying float vFade;
      ${INVERSE_ACES}
      void main() {
        float a = uAmount * vFade * ${snow ? 'smoothstep(1.0, 0.35, length(vUv))' : '(1.0 - vUv.y * vUv.y)'};
        if (a < 0.004) discard;
        vec3 col = min(uColor, vec3(0.88));
        gl_FragColor = vec4(uFx > 0.5 ? inverseACES(col) : col, a);
        #include <colorspace_fragment>
      }`,
  }), [snow, velocity])
  useEffect(() => () => geo.dispose(), [geo])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(({ camera, size }) => {
    const amount = weather[kind]
    ref.current.visible = amount > 0.01
    if (!ref.current.visible) return
    mat.uniforms.uAmount.value = alpha * amount
    mat.uniforms.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / size.height
    mixC(mat.uniforms.uColor.value, color, night.t)
  })
  return <mesh ref={ref} visible={false} geometry={geo} material={mat} frustumCulled={false} renderOrder={4} />
}

const toward = (from, to, step) => (from < to ? Math.min(to, from + step) : Math.max(to, from - step))

// `kind`: 'clear', 'rain' or 'snow'. The sky clouds over in a second or two; the ground takes longer.
export function Weather({ kind, night, reduce, low }) {
  const invalidate = useThree((s) => s.invalidate)
  const moving = useRef(false)
  useEffect(() => { invalidate() }, [kind, invalidate])
  useFrame((state, delta) => {
    // after a pause the first step is short, as nothing was drawn meanwhile
    const dt = reduce ? 99 : moving.current ? Math.min(delta, 0.1) : 1 / 60
    let changed = false
    const ease = (o, k, to, rate) => {
      const next = toward(o[k], to, dt * rate)
      if (next !== o[k]) { o[k] = next; changed = true }
    }
    ease(weather, 'rain', kind === 'rain' ? 1 : 0, 0.7)
    ease(weather, 'snow', kind === 'snow' ? 1 : 0, 0.7)
    ease(ground, 0, kind === 'rain' ? 1 : 0, 0.35)
    ease(ground, 1, kind === 'snow' ? 1 : 0, kind === 'snow' ? 0.16 : 0.35)
    moving.current = changed || (!reduce && weather.rain + weather.snow > 0)
    if (moving.current) state.invalidate()
  })
  return (
    <>
      <Falling kind="rain" night={night} low={low} />
      <Falling kind="snow" night={night} low={low} />
    </>
  )
}
