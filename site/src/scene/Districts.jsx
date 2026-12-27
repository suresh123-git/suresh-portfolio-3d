// One district per station. Every block is modelled in Blender: a shared street kit (base, road, viaduct,
// station, street furniture) cloned under each district, plus the district's own model with its landmark.
// The page adds what changes with the data: item banners, photos, labels and the click targets.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useTexture } from '@react-three/drei'
import { Base, Box, Label, Platform, Viaduct } from './Kit.jsx'
import { getModel } from './model.js'
import { addLeaves, later } from './foliage.js'
import { photoColors } from './daylight.js'
import { StationGrass } from './Nature.jsx'
import { DECK_Y, TRACK_Z, palette } from './layout.js'

const hover = {
  onPointerOver: (e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' },
  onPointerOut: () => { document.body.style.cursor = '' },
}

// Item banners hang from the front of the viaduct between the piers, one per item: tap one to read it.
// The slot at 10.5 is skipped: the station's entrance tower stands in front of it.
const BANNER_SLOTS = [-24.5, -17.5, -10.5, -3.5, 3.5, 17.5, 24.5, 31]

export function Banners({ stop, onPick, slots = BANNER_SLOTS }) {
  const items = stop.items.slice(0, slots.length)
  const color = palette[stop.color] || palette.teal
  return items.map((it, i) => {
    const x = slots[i]
    return (
      <group key={i} position={[x, DECK_Y - 1.75, TRACK_Z + 3.12]} onClick={(e) => { e.stopPropagation(); onPick(i) }} {...hover}>
        <Box size={[5.2, 2.3, 0.12]} position={[0, 0, 0]} color={color} rough={0.6} />
        <Box size={[5.2, 0.12, 0.16]} position={[0, 1.15, 0]} color={palette.ink} />
        <Label size={0.42} position={[0, 0.42, 0.08]} color={stop.color === 'sun' ? palette.ink : '#fff'} maxWidth={4.8}>{it.tag}</Label>
        <Label size={0.62} position={[0, -0.42, 0.08]} color={stop.color === 'sun' ? palette.ink : '#fff'} maxWidth={4.8}>{it.price}</Label>
      </group>
    )
  })
}

// An invisible click target over a modelled object (a stall, a bench, a counter).
function Hit({ position, size, onClick }) {
  return (
    <mesh position={position} onClick={(e) => { e.stopPropagation(); onClick() }} {...hover}>
      <boxGeometry args={size} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

// Photos come in when they are ready; nothing waits for them.
const Photo = (props) => <Suspense fallback={null}><Picture {...props} /></Suspense>
function Picture({ url, position, size }) {
  const map = useTexture(url)
  const mat = useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace
    const m = new THREE.MeshBasicMaterial({ map })
    photoColors(m)
    return m
  }, [map])
  return (
    <mesh position={position} material={mat}>
      <planeGeometry args={size} />
    </mesh>
  )
}

const FRONT_Z = 16.5 // the strip between the sidewalk and the hedge, nearest the viewer

function Entrance({ stop }) {
  // the portrait hoarding: the board's face is at z -14.85
  return (
    <group position={[12, 12, -14.8]}>
      <Photo url="./photos/me.jpg" position={[-3.6, 0, 0]} size={[6.4, 7.6]} />
      <Label size={1.5} position={[3.4, 1.6, 0]} color={palette.ink}>{stop.title}</Label>
      <Label size={0.62} position={[3.4, -0.5, 0]} color={palette.ink} maxWidth={7}>{stop.role}</Label>
    </group>
  )
}

function AiLab() {
  const photos = ['./photos/team-1.jpg', './photos/booklet.jpg', './photos/team-3.jpg']
  return photos.map((u, i) => <Photo key={u} url={u} position={[6 + i * 8, 9.4, -14.8]} size={[6.6, 5]} />)
}

function Moonlight() {
  return (
    <mesh position={[-10, 26, -22]}>
      <sphereGeometry args={[6, 48, 24]} />
      <meshStandardMaterial color="#fff6d8" emissive="#fff1c4" emissiveIntensity={0.7} roughness={0.9} />
    </mesh>
  )
}

function Bazaar({ stop, onPick }) {
  return stop.items.slice(0, 8).map((it, i) => {
    const x = -27 + i * 7.6
    return (
      <group key={i}>
        <Label size={0.42} position={[x, 4.78, 15.5]} color={palette.ink} maxWidth={4.6}>{it.tag}</Label>
        <Label size={0.34} position={[x, 4.3, 15.5]} color={palette.tomato} maxWidth={4.6}>{it.price}</Label>
        <Hit position={[x, 2.7, FRONT_Z]} size={[6, 4.8, 3.6]} onClick={() => onPick(i)} />
      </group>
    )
  })
}

function Park({ stop, onPick }) {
  return stop.items.slice(0, 4).map((it, i) => {
    const x = -21 + i * 13
    return (
      <group key={i}>
        <Label size={0.42} position={[x, 3.62, 15.42]} maxWidth={4.4}>{it.tag}</Label>
        <Label size={0.32} position={[x, 3.08, 15.42]} color={palette.sun} maxWidth={4.4}>5 / 5 stars</Label>
        <Hit position={[x, 2.2, FRONT_Z - 0.5]} size={[5, 4.2, 3.6]} onClick={() => onPick(i)} />
      </group>
    )
  })
}

function Terminus({ onPick }) {
  return ['email', 'linkedin', 'resume', 'github'].map((c, i) => (
    <Hit key={c} position={[-15 + i * 10, 2.4, FRONT_Z]} size={[6.6, 4.6, 3.2]} onClick={() => onPick(c)} />
  ))
}

// Pools of warm light on the ground under the street lamps, faded in as evening falls (cheap: no real lights).
let poolTex
function poolTexture() {
  if (poolTex) return poolTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,214,150,1)')
  grad.addColorStop(0.35, 'rgba(255,190,110,0.55)')
  grad.addColorStop(1, 'rgba(255,170,80,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  poolTex = new THREE.CanvasTexture(c)
  poolTex.colorSpace = THREE.SRGBColorSpace
  return poolTex
}

function LampPools({ lamps, night }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), [])
  const halo = useMemo(() => new THREE.SpriteMaterial({ map: poolTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), [])
  const seen = useRef(-1)
  useFrame(() => {
    const f = night.glow * night.glow
    if (f === seen.current) return
    seen.current = f
    mat.opacity = 0.7 * f
    halo.opacity = 0.9 * f
    mat.visible = halo.visible = f > 0.01
  })
  if (!lamps?.length) return null
  return lamps.map((p, i) => (
    <group key={i}>
      <mesh position={[p.x, 0.47, p.z]} rotation={[-Math.PI / 2, 0, 0]} material={mat} renderOrder={2}>
        <planeGeometry args={[13, 13]} />
      </mesh>
      <sprite position={[p.x, p.y, p.z]} scale={[2.2, 2.2, 1]} material={halo} />
    </group>
  ))
}

// Where item i of a station stands in 3D, as the front face of a box: centre and size.
function itemSpot(stop, i) {
  if (withBanners.includes(stop.id)) {
    const x = BANNER_SLOTS[i]
    return x === undefined ? null : { c: [x, DECK_Y - 1.75, TRACK_Z + 3.3], w: 5.9, h: 3, arrow: false }
  }
  if (stop.id === 'stack') return { c: [-27 + i * 7.6, 2.9, FRONT_Z + 2], w: 6.6, h: 5.2, arrow: true }
  if (stop.id === 'reviews' && i < 4) return { c: [-21 + i * 13, 2.3, FRONT_Z + 1.5], w: 5.6, h: 4.4, arrow: true }
  return null
}

// A pulsing outline round the 3D object of the item in focus in the station card, so a keyboard or
// mouse user reading the card sees which banner, stall or bench it belongs to.
function Highlight({ stop, index }) {
  const spot = itemSpot(stop, index)
  const ref = useRef()
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffcf4d', toneMapped: false }), [])
  const sun = useMemo(() => new THREE.Color('#ffcf4d'), [])
  const white = useMemo(() => new THREE.Color('#ffffff'), [])
  useFrame((state) => {
    if (!spot) return
    const t = state.clock.elapsedTime
    // pulses between turmeric and white, so it shows on any colour of stall or banner
    mat.color.copy(sun).lerp(white, 0.5 + 0.5 * Math.sin(t * 5))
    if (ref.current) ref.current.position.y = spot.c[1] + spot.h / 2 + 1.6 + Math.sin(t * 4) * 0.3
    state.invalidate()
  })
  if (!spot) return null
  const { c, w, h } = spot
  const t = 0.32
  return (
    <group>
      <group position={c}>
        {[[0, h / 2, w + t, t], [0, -h / 2, w + t, t], [-w / 2, 0, t, h], [w / 2, 0, t, h]].map(([x, y, bw, bh], k) => (
          <mesh key={k} position={[x, y, 0]} material={mat}>
            <boxGeometry args={[bw, bh, t]} />
          </mesh>
        ))}
      </group>
      {spot.arrow && (
        <mesh ref={ref} position={[c[0], c[1] + h / 2 + 1.6, c[2]]} rotation={[Math.PI, 0, 0]} material={mat}>
          <coneGeometry args={[0.9, 1.9, 4]} />
        </mesh>
      )}
    </group>
  )
}

const overlays = { entrance: Entrance, ailab: AiLab, moonlight: Moonlight, stack: Bazaar, reviews: Park, checkout: Terminus }
const PHOTOS = ['ailab'] // photos on its boards: not fetched before the station itself
const withBanners = ['entrance', 'akrivia', 'coforge', 'ailab', 'moonlight']

// Loads one model (once) and gives back its scene, or a clone of it (the kit is shared by every block).
// A failed download is tried again a few seconds later; until then the block shows its simple stand-in.
function useModel(name, load, clone = false) {
  const [root, setRoot] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!load || !name) return
    let live = true
    let timer
    getModel(name).then((scene) => {
      if (!live) return
      const r = clone ? scene.clone(true) : scene
      r.userData = scene.userData
      setRoot(r)
    }, () => {
      if (live && attempt < 5) timer = setTimeout(() => setAttempt((n) => n + 1), 3000 * (attempt + 1))
    })
    return () => { live = false; clearTimeout(timer) }
  }, [name, load, clone, attempt])
  return root
}

// `here`: the train is at (or riding to) this station and the camera is with it
export function District({ stop, onPick, load, night, active, here, low, grown }) {
  const color = palette[stop.color] || palette.sun
  const akrivia = stop.id === 'akrivia'
  const kit = useModel(akrivia ? null : 'kit', load, true)
  const own = useModel(akrivia ? 'block01' : stop.id, load)
  const O = overlays[stop.id]
  const ready = own && (akrivia || kit)
  const block = useRef()
  // the trees' leaves, once the city is up (`grown`); none on slow devices
  const { invalidate } = useThree()
  useEffect(() => {
    if (!ready || !grown) return
    if (low) {
      block.current.traverse((o) => { if (o.name === 'leafCards') o.visible = false })
      return
    }
    const off = [[own, akrivia ? 'block01' : stop.id], [kit, 'kit']].map(([root, key]) => root && later(() => { addLeaves(root, key); invalidate() }))
    return () => off.forEach((f) => f?.())
  }, [ready, own, kit, akrivia, stop.id, low, grown, invalidate])
  return (
    <group ref={block}>
      {ready ? (
        <>
          {kit && <primitive object={kit} />}
          <primitive object={own} />
          {!low && grown && <StationGrass block={block} here={here} />}
          <LampPools lamps={[...(kit?.userData.lamps || []), ...(own.userData.lamps || [])]} night={night} />
        </>
      ) : (
        <>
          <Base />
          <Viaduct />
          <Platform no={stop.no} name={stop.label} color={color} />
        </>
      )}
      {O && (load || !PHOTOS.includes(stop.id)) && <O stop={stop} onPick={onPick} />}
      {withBanners.includes(stop.id) && <Banners stop={stop} onPick={onPick} />}
      {active != null && <Highlight stop={stop} index={active} />}
    </group>
  )
}
