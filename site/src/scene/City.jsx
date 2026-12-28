import { Weather } from './Weather.jsx'
import { clouded, overcast } from './weather.js'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'
import { makeSkylight } from './skylight.js'
import { Skyline } from './Skyline.jsx'
import { District } from './Districts.jsx'
import { Corners, LAKESIDE, PARK, Park, TREES } from './Corners.jsx'
import { ParkLawn, ParkLeaves } from './Nature.jsx'
import { Mist } from './Mist.jsx'
import { Mountains } from './Mountains.jsx'
import { MIRROR_LAYER } from './water.js'
import { leafy } from './foliage.js'
import World from './World.jsx'
import { allMaterials, getModel, materialCount } from './model.js'
import { prepareDoors } from './doors.js'
import { colors, fx, glow, inverseACES, makeClock, mixC, mixN, photoLight, setTime, smooth } from './daylight.js'
import { Bridges, CityScene, CitySign, CityTraffic } from './Cities.jsx'
import { cities, cityOf } from '../data.js'
import { STOPS as CITY_STOPS, branchAt, cityToWorld, crossing } from './branch.js'
import { arcOf, blockFrame, HALF, mod, outward, trackAt } from './ring.js'

// if the file can't be fetched (say, a new deploy replaced it while the page was open), the picture simply goes without
const NightFx = lazy(() => import('./NightFx.jsx').catch(() => ({ default: () => null })))

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const CAR_OFFSETS = [-12.1, 0, 12.1] // car centres relative to the train's middle, back to front
// stations whose stalls, benches or counters stand in front of the street: seen from higher up, so they show
const STREETSIDE = ['stack', 'reviews', 'checkout']
const BOGIE = 4 // each car hangs between its two bogies, this far either side of its middle
const ORIGIN = new THREE.Vector3()

// What the lighting fades between: [day, sunset, night]
const BG = colors('#c9d3da', '#cf9c8a', '#1a2643')
const SKY_LIGHT = colors('#dfeaf5', '#d9a9a6', '#6283cc')
const GROUND_LIGHT = colors('#7d7264', '#5a4650', '#2a2530')
const HEMI = [0.55, 0.65, 0.42]
const ENV = [0.75, 0.8, 0.42]
const SUN = { day: new THREE.Color('#ffe9cf'), dusk: new THREE.Color('#ff9c62'), moon: new THREE.Color('#a9bcf2') }
const DUSK_UP = THREE.MathUtils.degToRad(21) // how high the sun stands at sunset
// how much brighter each glowing material gets at night (multiplies its own emissive strength); lit
// windows (glassLit) come on one by one instead, in their shader (daylight.js)
const GLOW = { lampGlow: 1.2, headlight: 2.4, redCross: 1.6, ledWarm: 3, streetLed: 5, signText: 1, signRed: 3, screenLit: 1.7, cabinLight: 2.6, cabin: 5, cabinFloor: 4, seat: 4, tailLight: 1.6 }

// Moves `progress` (a ride position: station index, fractional while moving, counting on past the
// last station around the loop) toward `target`, steers the train's cars along the track, and flies
// the camera to each station's view. Once settled, the visitor can drag to look around.
// `branch` is how far along a branch line to a city the train is (0: on the loop), `line` which station's branch,
// `city` the city stop it should ride to (0: none). It always leaves and returns through the station's platform.
function Ride({ stops, progress, target, branch, line, city, train, onArrive, reduce, cardOpen, overview, lakeside, night, low }) {
  const { camera, size, scene, invalidate } = useThree()
  const controls = useRef()
  const legs = useRef([])
  const tween = useRef(null) // the leg being ridden
  const onward = useRef(1) // 1: riding out to the city, -1: riding home
  const settled = useRef(false)
  const pad = useRef(0)
  const padY = useRef(0)
  const awake = useRef(false)
  // doors open a moment after the train stops, and close as it sets off
  const doors = useMemo(() => (train ? prepareDoors(train) : null), [train])
  const door = useRef({ v: 0, still: 0 })
  const look = useMemo(() => new THREE.Vector3(), [])
  const want = useMemo(() => new THREE.Vector3(), [])
  const sun = useRef()
  const hemi = useRef()
  const head = useRef()
  const headTarget = useMemo(() => new THREE.Object3D(), [])
  const fogColor = useMemo(() => new THREE.Color(), [])
  const dir = useMemo(() => new THREE.Vector3(), [])
  const low3 = useMemo(() => new THREE.Vector3(), [])
  const side = useMemo(() => new THREE.Vector3(), [])
  const above = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    settled.current = false
    const riding = tween.current !== null
    const plan = []
    const loop = () => {
      const from = progress.current
      plan.push({ on: progress, from, to: target, t: 0, dur: reduce ? 0.01 : Math.min(6, 2.4 + 0.9 * Math.abs(target - from)), ease })
    }
    const along = (from, to) => plan.push({ on: branch, from, to, t: 0, dur: reduce ? 0.01 : 2.6 + Math.abs(to - from) / 38, ease: Math.abs(to - from) > 100 ? smooth : ease })
    const away = progress.current !== target
    let d = branch.current
    const to = city ? { from: stops.findIndex((x) => x.id === cityOf(city).from), d: CITY_STOPS[((city - 1) % 3) + 1] } : null
    if (d > 0 && (away || !to)) { along(d, 0); d = 0 } // home first
    if (away) loop()
    if (to && d !== to.d) { along(d, to.d); plan[plan.length - 1].line = to.from }
    tween.current = plan.shift() ?? null
    legs.current = plan
    if (!tween.current && riding) onArrive(target, city) // turned back before it had moved
    invalidate()
  }, [target, city, stops, progress, branch, reduce, onArrive, invalidate])
  // anything that moves the camera wakes the render loop (it only draws when something changes)
  useEffect(() => { settled.current = false; invalidate() }, [overview, lakeside, cardOpen, size.width, size.height, invalidate])
  // the lake's mirror image is lit by the same lights
  useEffect(() => { for (const l of [sun, hemi, head]) l.current?.layers.enable(MIRROR_LAYER) }, [])
  // a slow device gets a smaller shadow map
  useEffect(() => {
    const L = sun.current
    if (!L) return
    const n = low ? 1024 : 2048
    if (L.shadow.mapSize.x === n) return
    L.shadow.mapSize.set(n, n)
    L.shadow.map?.dispose()
    L.shadow.map = null
    invalidate()
  }, [low, invalidate])

  // the headlight rides on the leading car
  useEffect(() => {
    const lead = train?.getObjectByName('Car2')
    if (!lead || !head.current) return
    lead.add(head.current)
    lead.add(headTarget)
    head.current.position.set(7.6, 8.0, 0)
    headTarget.position.set(40, 6.2, 0)
    head.current.target = headTarget
  }, [train, headTarget])

  useFrame((state, delta) => {
    // the loop sleeps between changes, so the first frame after a pause reports the whole pause:
    // count it as one ordinary frame (later frames keep their real length, so slow devices keep pace)
    const dt = awake.current ? Math.min(delta, 0.25) : Math.min(delta, 1 / 60)
    const tw = tween.current
    if (tw) {
      tw.t = Math.min(1, tw.t + dt / tw.dur)
      tw.on.current = tw.t >= 1 ? tw.to : tw.from + (tw.to - tw.from) * tw.ease(tw.t)
      if (tw.line !== undefined) line.current = tw.line
      if (tw.on === branch) onward.current = Math.sign(tw.to - tw.from) || 1
      if (tw.t >= 1) {
        tween.current = legs.current.shift() ?? null
        if (!tween.current) onArrive(target, city)
      }
    }
    const s = arcOf(progress.current)
    const d = branch.current
    const pose = (off) => (d > 0 ? branchAt(line.current, d + off) : trackAt(s + off))
    if (train) {
      for (const car of train.children) {
        const k = +car.name.slice(3)
        if (!(k >= 0)) continue
        const back = pose(CAR_OFFSETS[k] - BOGIE).p
        const front = pose(CAR_OFFSETS[k] + BOGIE).p
        car.position.set((back.x + front.x) / 2, 0, (back.y + front.y) / 2)
        car.rotation.set(0, Math.atan2(back.y - front.y, front.x - back.x), 0)
      }
    }

    // The station is framed in the free part of the screen: beside the card on wide screens, above
    // the card and the board on phones. The camera's view is shifted (a view offset) rather than
    // turned, and its aspect matches the shifted frame so nothing is stretched.
    const wide = size.width > 700
    const portrait = size.width < size.height
    const flat = size.height <= 500 && size.width > size.height // a phone on its side: a narrower card
    const cardW = flat ? 300 + 24 : (size.width <= 960 ? 360 : 420) + 32
    const padWant = wide && cardOpen && !overview ? cardW : 0
    // on phones the card and the board take about 240 px at the bottom (the board alone, about 120)
    const padYWant = lakeside ? (portrait ? 20 : 90) : !wide && portrait && !overview ? (cardOpen ? 240 : 120) : 0
    const follow = reduce ? 1 : 1 - Math.exp(-dt * 6)
    pad.current += (padWant - pad.current) * follow
    if (Math.abs(padWant - pad.current) < 0.5) pad.current = padWant
    padY.current += (padYWant - padY.current) * follow
    if (Math.abs(padYWant - padY.current) < 0.5) padY.current = padYWant
    const W = size.width
    const H = size.height
    if (pad.current > 0.5 || padY.current > 0.5) {
      camera.aspect = (W + pad.current) / (H + padY.current)
      camera.setViewOffset(W + pad.current, H + padY.current, pad.current, padY.current, W, H)
    } else if (camera.view?.enabled || Math.abs(camera.aspect - W / H) > 1e-4) {
      camera.aspect = W / H
      camera.clearViewOffset()
    }

    // the lakeside view is close to a tall trophy, so it uses a wider lens
    const fovWant = lakeside ? (portrait ? 66 : 60) : 40
    if (camera.fov !== fovWant) {
      camera.fov += (fovWant - camera.fov) * (reduce ? 1 : 1 - Math.exp(-dt * 4))
      if (Math.abs(fovWant - camera.fov) < 0.05) camera.fov = fovWant
      camera.updateProjectionMatrix()
    }

    const { p, t } = pose(0)
    const n = outward(t)
    // On a tall screen, back off just enough that about 40 units (the train and its platform) span
    // the screen's width: the full width of the block would leave everything small.
    const fullAspect = (W + pad.current) / (H + padY.current)
    const k = portrait ? Math.max(1, 34 / (2 * Math.tan(THREE.MathUtils.degToRad(20)) * fullAspect) / 55) : 1
    if (lakeside) {
      look.set(0, 12, 0)
      want.set(LAKESIDE.x * 70, 13, LAKESIDE.z * 70)
    } else if (overview) {
      // a tall phone screen is narrow, so the whole ring needs a camera much further back
      // (on a wide one it looks across the ring to the skyline)
      look.set(0, portrait ? -30 : 4, 0)
      const back = portrait ? 470 : 262
      want.set(n.x * back, portrait ? 470 : 98, n.y * back)
    } else {
      // from across the street, a few storeys up: the train crosses the picture with the skyline behind it
      const i = Math.floor(progress.current)
      const f = progress.current - i
      const streetside = (j) => (STREETSIDE.includes(stops[mod(j)].id) ? 1 : 0)
      const w = smooth(streetside(i) * (1 - f) + streetside(i + 1) * f)
      const out = 7 * w
      look.set(p.x + t.x * 1.5 + n.x * out, 9.5 - 7 * w, p.y + t.y * 1.5 + n.y * out)
      want.set(look.x + (-24 * t.x + 47 * n.x) * k, look.y + (9.5 + 17.5 * w) * k, look.z + (-24 * t.y + 47 * n.y) * k)
      // in a city the landmarks are taller: from further off, looking higher
      const c = d > 0 ? smooth((d - CITY_STOPS[1] + 70) / 60) : 0
      if (c > 0) {
        low3.set(p.x + t.x * 2, 14.5, p.y + t.y * 2)
        above.set(low3.x + (-27 * t.x + 66 * n.x) * k, 14.5 + 8 * k, low3.z + (-27 * t.y + 66 * n.y) * k)
        look.lerp(low3, c)
        want.lerp(above, c)
      }
      // over the water: further back and higher, looking the way the train is going
      const x = d > 0 ? crossing(d) : 0
      if (x > 0) {
        const o = onward.current
        low3.set(p.x + t.x * 16 * o, 11, p.y + t.y * 16 * o)
        above.set(low3.x + (-54 * o * t.x + 40 * n.x) * k, 11 + 17 * k, low3.z + (-54 * o * t.y + 40 * n.y) * k)
        look.lerp(low3, x)
        want.lerp(above, x)
      }
    }
    const c = controls.current
    if (!settled.current) {
      camera.position.lerp(want, reduce ? 1 : 1 - Math.exp(-dt * (overview ? 3 : 5)))
      camera.lookAt(look)
      if (c) { c.enabled = false; c.target.copy(look) }
      if (!tween.current && camera.position.distanceTo(want) < 0.4) {
        camera.position.copy(want)
        camera.lookAt(look)
        settled.current = true
        if (c) {
          const az = Math.atan2(want.x - look.x, want.z - look.z)
          const polar = Math.acos((want.y - look.y) / want.distanceTo(look))
          c.minAzimuthAngle = overview ? -Infinity : az - 1.1
          c.maxAzimuthAngle = overview ? Infinity : az + 1.1
          c.minPolarAngle = Math.max(0.12, polar - 0.6)
          c.maxPolarAngle = overview ? 1.35 : Math.min(1.35, polar + 0.45) // the whole city can tilt down to the horizon
          const dist = want.distanceTo(look)
          c.minDistance = overview ? 120 : Math.min(28, dist * 0.4)
          c.maxDistance = overview ? 900 : Math.max(120, dist * 1.4)
          if (lakeside) { // stay between the trees, above the ground
            c.minAzimuthAngle = az - 0.35
            c.maxAzimuthAngle = az + 0.35
            c.minPolarAngle = 1.2
            c.maxPolarAngle = 1.66
            c.minDistance = 42
            c.maxDistance = 74
          }
          c.enabled = true
          c.update()
        }
      }
    }

    // sun (or moon) from the front left of the view; its shadow box covers the station, or the whole
    // loop. Toward evening the sun sinks to the left, along the line, and the shadows grow long.
    const tod = night.t
    if (overview) dir.set(-120, 220, 140).normalize()
    else dir.set(-40 * t.x + 45 * n.x, 62, -40 * t.y + 45 * n.y).normalize()
    // after sunset it goes on sinking, and fades out before the moon fades in from its own side
    const sunk = Math.max(0, Math.min(1, (tod - 1) * 2))
    const up = DUSK_UP * (1 - 0.6 * sunk)
    const flat2 = Math.cos(up)
    // (over the whole city it keeps one place, whichever station the train is at)
    if (overview) low3.set(-0.85 * flat2, Math.sin(up), 0.53 * flat2).normalize()
    else low3.set((-0.85 * t.x + 0.53 * n.x) * flat2, Math.sin(up), (-0.85 * t.y + 0.53 * n.y) * flat2).normalize()
    // the sun you see stands lower than the light it gives, so it is in view when the camera tilts
    // down to the horizon; it goes right under after sunset
    const seenUp = (lakeside ? 0.17 : 0.06) - 0.3 * sunk // from the lake, clear of the rooftops
    night.sunDir.set(low3.x, Math.tan(seenUp) * flat2, low3.z).normalize()
    if (tod < 1.5) dir.lerp(low3, smooth(tod)).normalize()
    const L = sun.current
    if (L) {
      const box = overview ? 150 : 55
      const far = overview ? 500 : 175 // no longer than needed: everything inside is drawn again for the shadows
      const cam = L.shadow.camera
      if (cam.right !== box) {
        cam.left = -box; cam.right = box; cam.top = box; cam.bottom = -box; cam.far = far
        cam.updateProjectionMatrix()
      }
      const texel = (box * 2) / L.shadow.mapSize.x
      // move the shadow box in whole texels, so edges don't crawl while the train runs straight
      side.set(dir.z, 0, -dir.x).normalize()
      above.crossVectors(dir, side)
      const at = L.target.position.copy(overview ? ORIGIN : look)
      const du = at.dot(side)
      const dv = at.dot(above)
      at.addScaledVector(side, Math.round(du / texel) * texel - du).addScaledVector(above, Math.round(dv / texel) * texel - dv)
      L.target.updateMatrixWorld()
      L.position.copy(at).addScaledVector(dir, overview ? 287 : 85 + 15 * night.dusk)
      // soft edges: how many texels the shadow's edge is spread over, wider for the low evening sun
      const radius = low ? 1 : overview ? 1.5 : 2.2 + 1.4 * night.dusk
      L.shadow.radius = radius
      // the bias grows with the size of a shadow texel and of the soft edge: the whole-loop box on a
      // phone's smaller map would otherwise let the flat park shadow itself in stripes
      L.shadow.normalBias = (0.55 + 0.4 * (radius - 1) + 0.35 * night.dusk) * texel
      L.shadow.bias = overview ? -0.0012 : -0.00045
      if (tod < 1.5) {
        L.color.copy(SUN.day).lerp(SUN.dusk, Math.min(1, tod))
        L.intensity = tod < 1 ? 3 + 1.2 * tod : 4.2 * (1 - sunk)
      } else {
        L.color.copy(SUN.moon)
        L.intensity = 0.8 * (tod - 1.5) * 2
      }
      const cloud = clouded() // clouds in front of it: a weak light and soft, faint shadows
      L.intensity *= 1 - 0.68 * cloud
      L.shadow.intensity = 1 - 0.45 * cloud
    }
    // keep the depth range tight: from far away the near plane moves out, so a phone's depth buffer
    // still tells the lawn from the ground under it
    const nearWant = Math.min(12, Math.max(0.5, camera.position.distanceTo(look) * 0.025))
    if (Math.abs(camera.near - nearWant) > 0.05 * nearWant) {
      camera.near = nearWant
      camera.updateProjectionMatrix()
    }
    if (hemi.current) {
      mixC(hemi.current.color, SKY_LIGHT, tod)
      mixC(hemi.current.groundColor, GROUND_LIGHT, tod)
      hemi.current.intensity = mixN(HEMI, tod) * (1 + 0.7 * clouded())
    }
    if (head.current) {
      head.current.intensity = 420 * night.glow * night.glow
      head.current.visible = night.glow > 0.02
    }
    let doorMoving = false
    if (doors) {
      const dr = door.current
      dr.still = tween.current || overview ? 0 : dr.still + dt
      const goal = !reduce && dr.still > 0.7 ? 1 : 0
      const v = goal > dr.v ? Math.min(goal, dr.v + dt * 1.6) : Math.max(goal, dr.v - dt * 3)
      doorMoving = v !== dr.v || (dr.v < 1 && dr.still > 0 && dr.still <= 0.7 && !reduce) // moving, or about to open
      dr.v = v
      doors.uniform.value = v * v * (3 - 2 * v)
    }
    awake.current = !!(tween.current || !settled.current || pad.current !== padWant || padY.current !== padYWant || doorMoving)
    if (awake.current) state.invalidate()
    // the glow pass switches the renderer's own tone mapping off while it is mounted
    fx.value = state.gl.toneMapping === THREE.NoToneMapping ? 1 : 0
    overcast(mixC(fogColor, BG, tod), 'haze', tod)
    if (fx.value) inverseACES(fogColor)
    if (scene.background?.isColor) scene.background.copy(fogColor)
    if (scene.fog) {
      scene.fog.color.copy(fogColor)
      // the deep evening haze starts further out, so a phone's far-off view of the city stays clear
      scene.fog.near = (overview ? 330 : 90) - 60 * clouded()
      scene.fog.far = 1250 - (overview ? 250 : 550) * clouded()
    }
    scene.environmentIntensity = mixN(ENV, tod)
  })

  return (
    <>
      <OrbitControls ref={controls} enabled={false} enablePan={false} enableDamping />
      <hemisphereLight ref={hemi} args={['#fff1d6', '#8a6a4a', 1.1]} />
      <directionalLight ref={sun} intensity={3} color="#ffdcae" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} />
      <spotLight ref={head} color="#fff2d0" angle={0.42} penumbra={0.6} distance={90} decay={1.6} intensity={0} />
    </>
  )
}

// A few real lights that travel with the train: under the platform roof, under the concourse and over the
// entrance, warm against the blue evening. No shadows, so they cost little; slow devices do without.
const SPOTS = [
  [-16, 9.7, -5.2, 26, 18], [4, 9.7, -5.2, 26, 18], // platform
  [-15, 1.9, 1.2, 24, 14], [-4, 1.9, 1.2, 24, 14], // the sidewalk under the concourse
  [9.8, 4.6, 5.0, 70, 15], // the entrance
]
function StationLights({ progress, branch, line, night }) {
  const lights = useRef([])
  useFrame(() => {
    const d = branch.current
    if (d > CITY_STOPS[1] - 70) { // in the city
      const b = Math.max(0, Math.min(2, Math.round((d - CITY_STOPS[1]) / 64)))
      const near = Math.max(0, 1 - Math.abs(d - CITY_STOPS[b + 1]) / 21)
      lights.current.forEach((l, k) => {
        const [x, y, z, power] = SPOTS[k]
        const at = cityToWorld(line.current, b * 64 + x, z)
        l.position.set(at.x, y, at.y)
        l.intensity = power * night.glow * night.glow * near
      })
      return
    }
    const i = Math.round(progress.current)
    const { u, t, origin } = blockFrame(i)
    // they fade as the train leaves one station and come up at the next
    const near = Math.max(0, 1 - Math.abs(progress.current - i) * 3) * Math.max(0, 1 - d / 24)
    lights.current.forEach((l, k) => {
      const [x, y, z, power] = SPOTS[k]
      l.position.set(origin.x + t.x * x + u.x * z, y, origin.y + t.y * x + u.y * z)
      l.intensity = power * night.glow * night.glow * near
    })
  })
  return SPOTS.map(([, , , , reach], k) => <pointLight key={k} ref={(l) => { if (l) lights.current[k] = l }} color="#ffcf96" intensity={0} distance={reach} decay={1.7} />)
}

function Environment({ night }) {
  const { gl, scene, invalidate } = useThree()
  const light = useRef()
  useEffect(() => {
    light.current = makeSkylight(gl, scene, invalidate)
    return () => light.current.dispose()
  }, [gl, scene, invalidate])
  useFrame(() => light.current?.update(night.t))
  return null
}

// Moves the clock toward the chosen time of day and sets the glow of lamps, headlights and lit windows
// to match. Materials keep their daytime strength in userData. Says when the day is fully back.
function NightCycle({ mode, night, reduce, onDay }) {
  const invalidate = useThree((s) => s.invalidate)
  const seen = useRef('')
  const fading = useRef(false)
  useEffect(() => { invalidate() }, [mode, invalidate])
  useFrame((state, delta) => {
    const dt = fading.current ? Math.min(delta, 0.25) : Math.min(delta, 1 / 60)
    // nothing to do once the fade is over, unless a model brought new materials
    const key = `${night.t}:${materialCount()}`
    if (night.t === mode && seen.current === key) return
    seen.current = key
    const left = mode - night.t
    // an even pace that eases out at the end
    const move = reduce ? Math.abs(left) : Math.min(Math.abs(left) * 2.5, 0.9) * dt
    let t = night.t + Math.sign(left) * Math.min(Math.abs(left), move)
    if (Math.abs(mode - t) < 0.002) t = mode
    setTime(night, t)
    fading.current = t !== mode
    if (t === 0) onDay()
    state.invalidate()
    const f = night.glow
    glow.value = f
    photoLight.value = 1 - 0.25 * night.current
    for (const m of allMaterials()) {
      if (!m.emissive) continue
      const ud = m.userData
      if (ud.dayEI === undefined) ud.dayEI = m.emissiveIntensity
      if (GLOW[m.name]) m.emissiveIntensity = ud.dayEI * (1 + (GLOW[m.name] - 1) * f)
    }
  })
  return null
}

// The stars come out a few at a time as the last light goes.
// They stand behind the mountains and keep their distance from the camera. (Drei draws them at twice the
// radius given, so these are 1600 to 1980 away: past the mountains, inside the camera's range.)
function NightSky({ night, count }) {
  const ref = useRef()
  useFrame(({ camera }) => {
    ref.current?.position.copy(camera.position)
    const g = ref.current?.children[0]?.geometry
    if (g) g.setDrawRange(0, Math.round(count * smooth((night.t - 1.4) / 0.6) * (1 - clouded())))
  })
  return <group ref={ref}><Stars radius={800} depth={190} count={count} factor={12.5} saturation={0} fade speed={0.4} /></group>
}

// Watches how fast frames draw while something moves; if a device keeps falling under ~24 fps,
// it asks once for the light version (lower resolution, smaller shadows, no glow pass). The first
// seconds don't count: shaders and textures are still being set up then, on every device.
function Pace({ onSlow, ready }) {
  const run = useRef({ n: 0, t: 0, bad: 0, done: false, since: 0 })
  useFrame((_, dt) => {
    const r = run.current
    if (r.done || !ready || dt > 0.25) return // a frame after a pause says nothing about speed
    r.since += dt
    if (r.since < 6) return
    r.n += 1
    r.t += dt
    if (r.n < 60) return
    const slow = r.t / r.n > 1 / 24
    r.bad = slow ? r.bad + 1 : 0
    r.n = 0
    r.t = 0
    if (r.bad >= 3) { r.done = true; onSlow() }
  })
  return null
}

// Before the curtain lifts: once the first models are in the scene, have the GPU prepare every
// shader they need (in the background where the browser can), so the first frames don't stall.
// Until then nothing is drawn: no one could see it, and on a slow device it would hold the loading back.
// (A frame callback with a priority takes the drawing over from the canvas; this one doesn't draw.)
function Curtain() {
  useFrame(() => {}, 1)
  return null
}

function Warmup({ go, onLift, onDone }) {
  const { gl, scene, camera, invalidate } = useThree()
  const done = useRef(false)
  useEffect(() => {
    if (!go || done.current) return
    let live = true
    // two frames for the loaded models to be placed in the scene
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!live) return
      const compile = gl.compileAsync ? gl.compileAsync(scene, camera) : Promise.resolve(gl.compile(scene, camera))
      // never hold the page back for long: past 2.5 s the city shows and finishes preparing as it goes
      const cap = new Promise((r) => setTimeout(r, 2500))
      Promise.race([compile.catch(() => {}), cap]).then(() => {
        if (!live) return
        done.current = true
        onLift() // drawing starts, still behind the loading screen; the page shows once a frame is there
        requestAnimationFrame(() => {
          invalidate()
          requestAnimationFrame(() => live && onDone())
        })
      })
    }))
    return () => { live = false }
  }, [go, gl, scene, camera, invalidate, onLift, onDone])
  return null
}

// What the city can open without: mountains, mist, the park's grass and every tree's leaves. Made once the
// page is up, out of sight until the GPU has their shaders, so neither the opening nor the first frames
// wait for them. Then the leaves grow in.
function Scenery({ cityBlocks, citiesSeen, night, low, reduce, grown, onGrown }) {
  const { gl, scene, camera, invalidate } = useThree()
  const [made, setMade] = useState(false)
  const group = useRef()
  useEffect(() => {
    const t = setTimeout(() => setMade(true), 250) // after the curtain has begun to lift
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    if (!made || grown) return
    let live = true
    const compile = gl.compileAsync ? gl.compileAsync(group.current, camera, scene) : Promise.resolve()
    compile.catch(() => {}).then(() => { if (live) { onGrown(); invalidate() } })
    return () => { live = false }
  }, [made, grown, gl, scene, camera, invalidate, onGrown])
  useFrame((_, dt) => {
    const want = grown && !low ? 1 : 0
    if (leafy.value === want) return
    leafy.value = low || reduce ? want : Math.min(1, leafy.value + Math.min(dt, 0.1) / 1.2)
    invalidate()
  })
  if (!made) return null
  return (
    <group ref={group} visible={grown}>
      <Mountains low={low} />
      <Skyline low={low} cities={cityBlocks} shown={citiesSeen} />
      {!low && (
        <>
          <Mist night={night} reduce={reduce} />
          <ParkLawn apothem={PARK - 2} />
          <ParkLeaves trees={TREES} />
        </>
      )}
    </group>
  )
}

// In the whole-city view each block is one big target: tap it to ride there.
function PickBlock({ onSelect }) {
  return (
    <mesh position={[0, 16, -2]}
      onClick={(e) => { e.stopPropagation(); if (e.delta < 8) onSelect() }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = '' }}>
      <boxGeometry args={[HALF * 2, 32, 40]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

export default function City({ stops, progress, target, onArrive, onPick, onSelect, ready, warm, onWarm, reduce, cardOpen, overview, lakeside, mode, weather, low, onSlow, active, branch, city, citiesOpen, citiesSeen, onCityReady, onCity }) {
  const line = useRef(0) // whose branch line the train is on
  const cityBlocks = useMemo(() => cities.map((c) => stops.findIndex((s) => s.id === c.from)), [stops])
  const seenBlocks = useMemo(() => cityBlocks.filter((b) => citiesSeen.includes(stops[b].id)), [cityBlocks, citiesSeen, stops])
  const [train, setTrain] = useState(null)
  const [drawn, setDrawn] = useState(false)
  const lift = useCallback(() => setDrawn(true), [])
  const [grown, setGrown] = useState(false)
  const onGrown = useCallback(() => setGrown(true), [])
  const [night] = useState(() => Object.assign(makeClock(mode), { sunDir: new THREE.Vector3(0, 1, 0) }))
  useEffect(() => {
    let live = true
    const load = () => getModel('train').then((s) => live && setTrain(s.userData.train), () => live && setTimeout(load, 3000))
    load()
    return () => { live = false }
  }, [])
  // the station the visit starts at loads first (the page waits for it); once it is up, its
  // neighbours, then the rest of the loop in the background
  const here = mod(target)
  const [near, setNear] = useState(() => new Set([here]))
  const [all, setAll] = useState(false)
  useEffect(() => {
    setNear((prev) => new Set([...prev, here, ...(ready ? [mod(here - 1), mod(here + 1)] : [])]))
  }, [here, ready])
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => setAll(true), overview ? 0 : 2500) // the whole city in view: all of it now
    return () => clearTimeout(t)
  }, [ready, overview])
  // the stars are there from the moment evening is chosen until the day is fully back
  const [evening, setEvening] = useState(mode > 0)
  useEffect(() => { if (mode > 0) setEvening(true) }, [mode])
  const onDay = useCallback(() => setEvening(false), [])
  return (
    <>
      <color attach="background" args={['#c9d3da']} />
      <fog attach="fog" args={['#c9d3da', 90, 1250]} />
      <Weather kind={weather} night={night} reduce={reduce} low={low} />
      <Environment night={night} />
      <NightCycle mode={mode} night={night} reduce={reduce} onDay={onDay} />
      <Warmup go={warm && !!train} onLift={lift} onDone={onWarm} />
      {!drawn && <Curtain />}
      {!low && <Pace onSlow={onSlow} ready={ready} />}
      {evening && <NightSky night={night} count={low ? 1200 : 2500} />}
      <Ride stops={stops} progress={progress} target={target} branch={branch} line={line} city={city} train={train} onArrive={onArrive} reduce={reduce} cardOpen={cardOpen} overview={overview} lakeside={lakeside} night={night} low={low} />
      {stops.map((s, i) => {
        const { a, origin } = blockFrame(i)
        return (
          <group key={s.id} position={[origin.x, 0, origin.y]} rotation={[0, a, 0]}>
            <District stop={s} onPick={(item) => onPick(i, item)} load={all || near.has(i)} night={night} low={low} grown={grown} here={i === here && !overview && !city} active={i === here && !overview && !city ? active : null} />
            {overview && !lakeside && <PickBlock onSelect={() => onSelect(i)} />}
          </group>
        )
      })}
      <World night={night} active reduce={reduce} />
      {ready && <Bridges from={cityBlocks} />}
      {cities.map((c, i) => {
        const b = cityBlocks[i]
        const shown = citiesSeen.includes(c.from)
        return (
          <group key={c.from}>
            {citiesOpen.includes(c.from) && <CityScene id={c.from} from={b} shown={shown} night={night} low={low} reduce={reduce} onReady={onCityReady} />}
            {shown && <CityTraffic from={b} night={night} reduce={reduce} />}
            {overview && !lakeside && ready && <CitySign from={b} label={c.label} color={stops[b].color} onSelect={() => onCity(c)} />}
          </group>
        )
      })}
      {ready && <Scenery cityBlocks={cityBlocks} citiesSeen={seenBlocks} night={night} low={low} reduce={reduce} grown={grown} onGrown={onGrown} />}
      <Corners />
      <Park low={low} onTrophy={() => onSelect(stops.findIndex((x) => x.id === 'ailab'))} />
      {train && <primitive object={train} />}
      {!low && <StationLights progress={progress} branch={branch} line={line} night={night} />}
      {!low && <Suspense fallback={null}><NightFx night={night} on={drawn} overview={overview} /></Suspense>}
    </>
  )
}
