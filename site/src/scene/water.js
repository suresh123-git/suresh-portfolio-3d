// The water of the sea and the park lake, and the lake's mirror. Both waters are one patched standard
// material (so they keep the scene's lights, shadows and fog) with moving ripples, the sky's
// reflection, sun glitter and foam.
import * as THREE from 'three'
import { INVERSE_ACES, SKY_GLSL, fx, inverseACES, sky } from './daylight.js'

export const waterTime = { value: 20 }
export const MIRROR_LAYER = 1 // what the lake reflects: the sky, the trophy, its island and the trees

// One small tileable texture made in code: slopes of the ripples in red and green, soft cloudy noise in
// alpha (for foam and mist). Its mipmaps smooth the ripples away with distance, so they don't shimmer.
let tex
export function rippleTexture() {
  if (tex) return tex
  const S = 128
  let seed = 5
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const waves = (n, lo, hi, fall) => Array.from({ length: n }, () => {
    const a = rnd() * Math.PI * 2
    const k = lo + rnd() * (hi - lo)
    const kx = Math.round(Math.cos(a) * k)
    const ky = Math.round(Math.sin(a) * k) || 1
    return { kx, ky, p: rnd() * Math.PI * 2, a: 1 / Math.hypot(kx, ky) ** fall }
  })
  const ripples = waves(22, 3, 14, 1)
  const clouds = waves(12, 1, 6, 1)
  const data = new Uint8Array(S * S * 4)
  const byte = (x) => Math.max(0, Math.min(255, Math.round(127.5 + 127.5 * x)))
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let dx = 0
      let dy = 0
      let c = 0
      for (const w of ripples) {
        const s = Math.cos(((w.kx * x + w.ky * y) / S) * Math.PI * 2 + w.p) * w.a
        dx += s * w.kx
        dy += s * w.ky
      }
      for (const w of clouds) c += Math.sin(((w.kx * x + w.ky * y) / S) * Math.PI * 2 + w.p) * w.a
      data.set([byte(dx / 7), byte(dy / 7), 0, byte(c / 2.4)], (y * S + x) * 4)
    }
  }
  tex = new THREE.DataTexture(data, S, S)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// `foam`: GLSL giving `d`, the distance from the waterline at world position `w` (xz), in units
export function waterMaterial({ foam, tile, strength, fresnel, lake = false, ...rest }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0, ...rest })
  m.defines.DRY = 1 // rain and snow leave the water as it is (weather.js)
  const own = { uMirror: { value: 0 }, uMirrorMap: { value: null }, uMirrorMatrix: { value: new THREE.Matrix4() } }
  m.userData.uniforms = own
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sky, own, { uTime: waterTime, uRipple: { value: rippleTexture() } })
    shader.vertexShader = 'varying vec3 vWater;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWater = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = `varying vec3 vWater;
uniform float uTime; uniform sampler2D uRipple;
uniform float uMirror; uniform sampler2D uMirrorMap; uniform mat4 uMirrorMatrix;
${INVERSE_ACES}
${SKY_GLSL}
` + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  float wDist = distance(cameraPosition, vWater);
  float wNear = 1.0 / (1.0 + wDist * wDist / ${lake ? '90000.0' : '60000.0'});
  roughnessFactor = mix(0.55, roughnessFactor, wNear);
  vec2 w = vWater.xz;
  // two layers of ripples drifting across each other
  vec2 r1 = texture2D(uRipple, w / ${tile.toFixed(1)} + uTime * vec2(0.011, 0.007)).rg - 0.5;
  vec2 r2 = texture2D(uRipple, vec2(-w.y, w.x) / ${(tile * 2.7).toFixed(1)} + uTime * vec2(-0.006, 0.008)).rg - 0.5;
  vec2 slope = (r1 + vec2(r2.y, -r2.x) * 1.3) * ${strength.toFixed(3)} * wNear;
  vec3 wNormal = normalize(vec3(-slope.x, 1.0, -slope.y));`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize((viewMatrix * vec4(wNormal, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `
  vec3 toEye = normalize(cameraPosition - vWater);
  float facing = clamp(dot(wNormal, toEye), 0.0, 1.0);
  float fres = 0.03 + 0.97 * pow(1.0 - facing, ${fresnel.toFixed(1)});
  vec3 bounce = reflect(-toEye, wNormal);
  bounce.y = abs(bounce.y);
  vec3 mirrored = inverseACES(skyColor(normalize(bounce)));
  if (uMirror > 0.0) {
    vec4 at = uMirrorMatrix * vec4(vWater, 1.0);
    vec2 uv = clamp(at.xy / at.w + slope * vec2(0.07, 0.13), 0.002, 0.998);
    mirrored = mix(mirrored, texture2D(uMirrorMap, uv).rgb, uMirror);
  }
  // foam: a soft broken edge at the waterline, and thin lines washing in behind it
  float d; ${foam}
  float n1 = texture2D(uRipple, w / 31.0 + uTime * vec2(0.004, -0.003)).a;
  float n2 = texture2D(uRipple, w / 9.0 - uTime * vec2(0.006, 0.004)).a;
  ${lake ? 'float white = 0.3 * smoothstep(0.7, 0.0, d + n2 * 0.6);' : `float edge = smoothstep(1.7, 0.0, d - (n1 - 0.5) * 3.0);
  float wash = smoothstep(0.75, 1.0, sin(d * 1.1 + uTime * 0.55 + n1 * 7.0)) * smoothstep(9.0, 1.0, d) * smoothstep(0.35, 0.65, n2);
  float white = clamp(0.75 * edge * smoothstep(0.2, 0.6, n2 + 0.2) + 0.4 * wash, 0.0, 0.8);`}
  vec3 light = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.02));
  vec3 foamLight = min(light, vec3(1.0)) * 0.85;
  foamLight = mix(foamLight, vec3(dot(foamLight, vec3(0.3, 0.5, 0.2))) * vec3(0.16, 0.2, 0.3), dark); // pale, not glowing, in the dark
  outgoingLight = mix(mix(totalDiffuse, mirrored, fres), foamLight, white) + min(reflectedLight.directSpecular * 0.4, vec3(3.0)) * (1.0 - white);
${lake ? '' : `  // far out, the sea fades into the very colour the sky has over it, so the horizon shows no line
  vec3 out3 = vWater - cameraPosition;
  outgoingLight = mix(outgoingLight, inverseACES(skyColor(normalize(vec3(out3.x, 0.0, out3.z)))), smoothstep(fogNear, fogFar, vFogDepth));
`}  #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', lake ? '#include <fog_fragment>' : '')
  }
  m.customProgramCacheKey = () => (lake ? 'water-lake' : 'water-sea')
  return m
}

// Draws the lake's mirror image, seen from under the water, into a small texture. Called just before the
// lake itself is drawn, so it costs nothing while the lake is out of view. From high above the water
// shows its own colour rather than a reflection, so there the pass is skipped too.
export function makeMirror(y, radius) {
  const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType })
  const cam = new THREE.PerspectiveCamera()
  cam.layers.set(MIRROR_LAYER)
  const size = new THREE.Vector2()
  const eye = new THREE.Vector3()
  const ahead = new THREE.Vector3()
  const up = new THREE.Vector3()
  const fogWas = new THREE.Color()
  const plane = new THREE.Plane()
  const clip = new THREE.Vector4()
  const q = new THREE.Vector4()
  let busy = false
  // whether any of the water is on screen: its middle, or points round its edge
  const seen = (camera) => {
    for (let i = 0; i <= 24; i++) {
      const r = i ? radius : 0
      up.set(Math.sin(i / 24 * Math.PI * 2) * r, y, Math.cos(i / 24 * Math.PI * 2) * r).applyMatrix4(camera.matrixWorldInverse)
      if (up.z > -camera.near) continue
      up.applyMatrix4(camera.projectionMatrix)
      if (Math.abs(up.x) < 1.02 && Math.abs(up.y) < 1.02) return true
    }
    return false
  }
  return {
    target,
    render(gl, scene, camera, uniforms, off) {
      if (busy) return
      eye.setFromMatrixPosition(camera.matrixWorld)
      const steep = Math.asin(Math.min(1, Math.max(0, (eye.y - y) / eye.length())))
      const amount = off ? 0 : 1 - THREE.MathUtils.smoothstep(steep, 0.55, 0.75) // about 30 to 43 degrees
      uniforms.uMirror.value = amount
      if (amount <= 0 || eye.y <= y || !seen(camera)) { uniforms.uMirror.value = 0; return }
      gl.getDrawingBufferSize(size).multiplyScalar(0.5)
      const k = Math.min(1, 1024 / Math.max(size.x, size.y))
      const W = Math.round(size.x * k)
      const H = Math.round(size.y * k)
      if (target.width !== W || target.height !== H) target.setSize(W, H)

      ahead.set(0, 0, -1).transformDirection(camera.matrixWorld).add(eye)
      up.set(0, 1, 0).transformDirection(camera.matrixWorld)
      cam.position.set(eye.x, 2 * y - eye.y, eye.z)
      cam.up.set(up.x, -up.y, up.z)
      cam.lookAt(ahead.x, 2 * y - ahead.y, ahead.z)
      cam.updateMatrixWorld()
      cam.projectionMatrix.copy(camera.projectionMatrix)
      cam.projectionMatrix.elements[8] *= -1 // the mirror image runs the other way across
      uniforms.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
      // cut away everything under the surface (an oblique near plane: Lengyel)
      plane.set(up.set(0, 1, 0), -y).applyMatrix4(cam.matrixWorldInverse)
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
      const p = cam.projectionMatrix.elements
      q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
      clip.multiplyScalar(2 / clip.dot(q))
      p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()

      // the texture holds light before tone mapping, like the glow pass
      busy = true
      const was = { target: gl.getRenderTarget(), shadows: gl.shadowMap.autoUpdate, fx: fx.value }
      gl.shadowMap.autoUpdate = false
      fx.value = 1
      if (scene.fog) { fogWas.copy(scene.fog.color); if (!was.fx) inverseACES(scene.fog.color) }
      gl.setRenderTarget(target)
      gl.clear()
      gl.render(scene, cam)
      gl.setRenderTarget(was.target)
      gl.shadowMap.autoUpdate = was.shadows
      fx.value = was.fx
      if (scene.fog) scene.fog.color.copy(fogWas)
      uniforms.uMirrorMap.value = target.texture
      busy = false
    },
  }
}
