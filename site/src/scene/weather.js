// The weather: clear (always, at first), rain or snow. The falling drops and flakes are in Weather.jsx;
// here is what the weather does to everything else: the sky greys over, the ground gets wet, and snow
// settles on whatever faces up.
import * as THREE from 'three'
import { colors, mixC } from './daylight.js'

export const WEATHER = ['clear', 'rain', 'snow']

// How much of each there is just now (0..1), eased by Weather.jsx
export const weather = { rain: 0, snow: 0 }
export const clouded = () => Math.min(1, weather.rain + weather.snow)

// [day, sunset, night], for each band of the sky; `haze` is the fog
const GREY = {
  rain: {
    top: colors('#66737f', '#45455a', '#04070d'),
    mid: colors('#8794a0', '#706a7b', '#0a111f'),
    horizon: colors('#a6afb6', '#9c8789', '#182135'),
    haze: colors('#a6afb6', '#9c8789', '#182135'),
  },
  snow: {
    top: colors('#8f9ca9', '#585a73', '#0a1020'),
    mid: colors('#b2bcc5', '#928596', '#131d32'),
    horizon: colors('#d0d6db', '#c4a59e', '#28344d'),
    haze: colors('#d0d6db', '#c4a59e', '#28344d'),
  },
}
const grey = new THREE.Color()
export function overcast(out, band, t) {
  for (const kind of ['rain', 'snow']) {
    if (weather[kind] > 0) out.lerp(mixC(grey, GREY[kind][band], t), 0.9 * weather[kind])
  }
  return out
}

// ---- wet ground and settled snow
// Added once to three's own standard material, so every surface has it, whichever file made it. A typed
// array is shared by all materials rather than copied. Defines set the exceptions: DRY is left alone
// (the water, and what is indoors), CLEARED keeps little snow, SOFT gets no puddles.
export const ground = new Float32Array(2) // how wet, how much snow has settled

const lib = THREE.ShaderLib.physical // what three draws MeshStandardMaterial with
lib.uniforms.uGround = { value: ground }
lib.fragmentShader = lib.fragmentShader
  .replace('#include <common>', '#include <common>\nuniform vec2 uGround;')
  .replace('#include <emissivemap_fragment>', `
  #ifndef DRY
  if (uGround.x + uGround.y > 0.0) {
    float skyward = (vec4(normal, 0.0) * viewMatrix).y;
    vec2 gAt = (cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz).xz;
    float patches = 0.5 + 0.5 * sin(gAt.x * 0.9 + 2.0 * sin(gAt.y * 0.55)) * sin(gAt.y * 0.8 + 2.0 * sin(gAt.x * 0.37));
    // wet: darker and shinier, with puddles where it is flat
    float flat1 = smoothstep(0.55, 0.98, skyward);
    float wet = uGround.x * (0.35 + 0.65 * flat1);
    diffuseColor.rgb *= 1.0 - 0.42 * wet * (1.0 - metalnessFactor);
    #ifndef SOFT
    roughnessFactor = mix(roughnessFactor, min(roughnessFactor, mix(0.42, 0.14, smoothstep(0.3, 0.9, patches) * flat1)), wet);
    #endif
    // snow: settles on what faces up, patchy until there is plenty
    float lies = uGround.y * smoothstep(0.35, 0.75, skyward + 0.22 * (patches - 0.5)) * smoothstep(0.0, 0.5, uGround.y * 1.5 - patches * 0.7);
    #ifdef CLEARED
    lies *= 0.12 + 0.4 * smoothstep(0.55, 0.95, patches);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92), 0.93 * lies);
    roughnessFactor = mix(roughnessFactor, 0.85, lies);
    metalnessFactor *= 1.0 - lies;
  }
  #endif
  #include <emissivemap_fragment>`)

const INDOORS = /^(cabin.*|seat|skin|cloth\d|canopyUnder|belt|water)$/
const CLEARED = /^(asphalt|lineWhite|rail|railSide|water_manhole_cover)$/ // wheels keep the snow off these
const SOFT = /^(grass|soil|leaf\d|flower[ABC])$/ // these soak it up: darker, no puddles
export function surface(m) {
  if (INDOORS.test(m.name)) m.defines.DRY = 1
  if (SOFT.test(m.name)) m.defines.SOFT = 1
  if (CLEARED.test(m.name)) m.defines.CLEARED = 1
}
