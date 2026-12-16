// One district per station. Akrivia is the Blender-modelled block; the others are placeholders that
// sketch the planned landmark, ready to be swapped for their own Blender models.
import { useEffect, useMemo, useState } from 'react'
import { useTexture } from '@react-three/drei'
import { Base, Box, Label, Platform, Viaduct } from './Kit.jsx'
import { loadModel } from './model.js'
import { DECK_Y, TRACK_Z, palette } from './layout.js'

const hover = {
  onPointerOver: (e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' },
  onPointerOut: () => { document.body.style.cursor = '' },
}

// Item banners hang from the front of the viaduct between the piers, one per item: tap one to read it.
const SLOTS = [-24.5, -17.5, -10.5, -3.5, 3.5, 10.5, 17.5, 24.5]
const AKRIVIA_SLOTS = [-24.5, -17.5, -10.5, -3.5, 3.5, 17.5, 24.5, 31] // 10.5 is the station entrance tower

export function Banners({ stop, onPick, slots = SLOTS }) {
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

function Tree({ position, s = 1 }) {
  return (
    <group position={position} scale={s}>
      <Box size={[0.35, 1.8, 0.35]} position={[0, 1.2, 0]} color="#6b4a30" />
      <mesh position={[0, 3, 0]} castShadow>
        <icosahedronGeometry args={[1.3, 1]} />
        <meshStandardMaterial color="#5f9e45" roughness={0.9} flatShading />
      </mesh>
    </group>
  )
}

function Entrance({ stop }) {
  const photo = useTexture('./photos/me.jpg')
  return (
    <group>
      {/* billboard with the portrait */}
      <group position={[12, 0, -15]}>
        {[-6, 6].map((dx) => <Box key={dx} size={[0.5, 9, 0.5]} position={[dx, 4.8, 0]} color={palette.ink} />)}
        <Box size={[15, 9, 0.5]} position={[0, 12, 0]} color={palette.sun} />
        <mesh position={[-3.6, 12, 0.3]}>
          <planeGeometry args={[6.4, 7.6]} />
          <meshBasicMaterial map={photo} toneMapped={false} />
        </mesh>
        <Label size={1.5} position={[3.4, 13.6, 0.3]} color={palette.ink}>{stop.title}</Label>
        <Label size={0.62} position={[3.4, 11.5, 0.3]} color={palette.ink} maxWidth={7}>{stop.role}</Label>
      </group>
      <Tree position={[-26, 0.3, -12]} s={1.4} />
      <Tree position={[24, 0.3, 16]} s={1.2} />
      <Tree position={[-20, 0.3, 17]} s={1.2} />
    </group>
  )
}

function Coforge() {
  const cols = [palette.tomato, palette.teal, palette.sun, '#3a6ea5', palette.plum]
  return (
    <group>
      {/* the PDF press: a print works with a saw-tooth roof */}
      <Box size={[16, 7, 9]} position={[-14, 3.8, -16]} color="#c8bba8" />
      <Box size={[9, 1.4, 0.3]} position={[-14, 6.4, -11.3]} color={palette.ink} />
      <Label size={0.8} position={[-14, 6.4, -11.1]} color={palette.sun}>PDF PRESS</Label>
      {/* container yard: Fargate tasks as shipping containers, under a gantry crane */}
      {Array.from({ length: 12 }, (_, i) => (
        <Box key={i} size={[5, 2.2, 2.2]} position={[6 + (i % 4) * 5.4, 1.4 + Math.floor(i / 8) * 2.2, -12 - (Math.floor(i / 4) % 2) * 2.6]} color={cols[i % 5]} rough={0.6} metal={0.2} />
      ))}
      {[-1, 1].map((s) => <Box key={s} size={[0.6, 12, 0.6]} position={[14 + s * 12, 6.3, -16]} color={palette.sun} />)}
      <Box size={[25, 0.8, 1]} position={[14, 12.2, -16]} color={palette.sun} />
      <Box size={[1.6, 1.2, 1.4]} position={[16, 11.2, -16]} color={palette.ink} />
    </group>
  )
}

function AiLab() {
  const photos = useTexture(['./photos/team-1.jpg', './photos/booklet.jpg', './photos/team-3.jpg'])
  return (
    <group>
      {/* public health centre */}
      <Box size={[18, 8, 9]} position={[-14, 4.3, -16]} color="#f4f1ea" />
      <Box size={[18.2, 1, 9.2]} position={[-14, 6, -16]} color={palette.teal} />
      <Box size={[0.8, 2.6, 0.2]} position={[-14, 9.6, -11.4]} color={palette.tomato} />
      <Box size={[2.6, 0.8, 0.2]} position={[-14, 9.6, -11.4]} color={palette.tomato} />
      <Label size={0.75} position={[-14, 3, -11.35]} color={palette.ink}>GOVT HEALTH CONNECT</Label>
      {/* Demo Day billboards */}
      {photos.map((t, i) => (
        <group key={i} position={[6 + i * 8, 0, -15]}>
          <Box size={[0.4, 7, 0.4]} position={[0, 3.8, 0]} color={palette.ink} />
          <Box size={[7, 5.4, 0.3]} position={[0, 9.4, 0]} color={palette.ink} />
          <mesh position={[0, 9.4, 0.17]}>
            <planeGeometry args={[6.6, 5]} />
            <meshBasicMaterial map={t} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* runner-up trophy */}
      <group position={[16, 0.3, 16]}>
        <Box size={[2.4, 1.2, 2.4]} position={[0, 0.6, 0]} color={palette.ink} />
        <mesh position={[0, 2.6, 0]} castShadow>
          <cylinderGeometry args={[1, 0.5, 2.2, 24]} />
          <meshStandardMaterial color="#d8b04a" metalness={0.9} roughness={0.25} />
        </mesh>
        <Label size={0.5} position={[0, 0.6, 1.25]}>2nd IN INDIA</Label>
      </group>
    </group>
  )
}

function Moonlight() {
  return (
    <group>
      {/* observatory under a big moon */}
      <Box size={[10, 6, 10]} position={[8, 3.3, -15]} color="#ebe4f5" />
      <mesh position={[8, 6.3, -15]} castShadow>
        <sphereGeometry args={[5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#c9c3d6" metalness={0.6} roughness={0.35} />
      </mesh>
      <Box size={[1.4, 6, 0.4]} position={[8, 8.6, -10.4]} rotation={[-0.5, 0, 0]} color={palette.plum} />
      <mesh position={[-10, 26, -22]}>
        <sphereGeometry args={[6, 48, 24]} />
        <meshStandardMaterial color="#fff6d8" emissive="#fff1c4" emissiveIntensity={0.7} roughness={0.9} />
      </mesh>
      <Label size={1.2} position={[8, 1.6, -9.9]} color={palette.plum}>moonlight</Label>
    </group>
  )
}

function Bazaar({ stop, onPick }) {
  const cols = [palette.tomato, palette.teal, palette.sun, palette.plum]
  return stop.items.map((it, i) => {
    const x = -27 + i * 7.6
    return (
      <group key={i} position={[x, 0.3, 16.5]} onClick={(e) => { e.stopPropagation(); onPick(i) }} {...hover}>
        <Box size={[5.6, 1.4, 2.6]} position={[0, 0.7, 0]} color="#a8754b" />
        {[-2.6, 2.6].map((dx) => <Box key={dx} size={[0.2, 3.6, 0.2]} position={[dx, 1.8, -1.1]} color={palette.ink} />)}
        <Box size={[6, 0.2, 3.4]} position={[0, 3.6, 0.2]} rotation={[0.25, 0, 0]} color={cols[i % 4]} />
        <Box size={[5, 1.2, 0.12]} position={[0, 4.6, -1.1]} color={palette.cream} />
        <Label size={0.42} position={[0, 4.75, -1.02]} color={palette.ink} maxWidth={4.6}>{it.tag}</Label>
        <Label size={0.34} position={[0, 4.3, -1.02]} color={palette.tomato} maxWidth={4.6}>{it.price}</Label>
        {[-1.6, 0, 1.6].map((dx, k) => (
          <mesh key={k} position={[dx, 1.65, 0.3]} castShadow>
            <sphereGeometry args={[0.5, 12, 8]} />
            <meshStandardMaterial color={cols[(i + k + 1) % 4]} roughness={0.7} />
          </mesh>
        ))}
      </group>
    )
  })
}

function Park({ stop, onPick }) {
  return (
    <group>
      {stop.items.map((it, i) => (
        <group key={i} position={[-21 + i * 13, 0.3, 16.5]} onClick={(e) => { e.stopPropagation(); onPick(i) }} {...hover}>
          <Box size={[4, 0.3, 1.2]} position={[0, 1, 0]} color="#8a5a36" />
          <Box size={[4, 1, 0.2]} position={[0, 1.6, -0.55]} color="#8a5a36" />
          <Box size={[0.2, 1, 1]} position={[-1.8, 0.5, 0]} color={palette.ink} />
          <Box size={[0.2, 1, 1]} position={[1.8, 0.5, 0]} color={palette.ink} />
          <Box size={[4.6, 1.5, 0.15]} position={[0, 3.1, -1.2]} color={palette.plum} />
          <Label size={0.42} position={[0, 3.35, -1.1]} maxWidth={4.4}>{it.tag}</Label>
          <Label size={0.32} position={[0, 2.8, -1.1]} color={palette.sun} maxWidth={4.4}>5 / 5 stars</Label>
        </group>
      ))}
      <group position={[2, 0.3, -15]}>
        <mesh position={[0, 0.5, 0]} receiveShadow><cylinderGeometry args={[5, 5.4, 1, 40]} /><meshStandardMaterial color="#d8d0c4" /></mesh>
        <mesh position={[0, 0.95, 0]}><cylinderGeometry args={[4.4, 4.4, 0.1, 40]} /><meshStandardMaterial color="#5aa7c7" roughness={0.1} metalness={0.2} /></mesh>
        <mesh position={[0, 2.6, 0]} castShadow><cylinderGeometry args={[0.4, 0.8, 3.4, 16]} /><meshStandardMaterial color="#d8d0c4" /></mesh>
      </group>
      {[[-22, -14], [-12, -18], [16, -13], [25, -18], [-28, 20], [27, 20]].map(([x, z], i) => <Tree key={i} position={[x, 0.3, z]} s={1.5} />)}
    </group>
  )
}

function Terminus({ onPick }) {
  const counters = ['EMAIL', 'LINKEDIN', 'RESUME', 'GITHUB']
  return (
    <group>
      <Box size={[30, 9, 8]} position={[4, 4.8, -16]} color={palette.cream} />
      <Box size={[31, 1.2, 9]} position={[4, 9.6, -16]} color={palette.tomato} />
      <Label size={1.1} position={[4, 7.2, -11.9]} color={palette.ink}>HIRE ME JUNCTION</Label>
      {counters.map((c, i) => (
        <group key={c} position={[-15 + i * 10, 0.3, 16.5]} onClick={(e) => { e.stopPropagation(); onPick(c.toLowerCase()) }} {...hover}>
          <Box size={[6, 3, 2.4]} position={[0, 1.5, 0]} color={palette.cream} />
          <Box size={[5, 1.4, 0.1]} position={[0, 2.1, 1.22]} color="#2a3f4a" emissive="#ffe2a6" />
          <Box size={[6.4, 1.2, 2.8]} position={[0, 3.6, 0]} color={palette.tomato} />
          <Label size={0.6} position={[0, 3.6, 1.42]}>{c}</Label>
        </group>
      ))}
      {/* buffer stop at the end of the line */}
      <Box size={[1, 1.6, 3.4]} position={[31, DECK_Y + 1.6, TRACK_Z]} color={palette.tomato} />
    </group>
  )
}

function Akrivia({ onReady }) {
  const [root, setRoot] = useState(null)
  useEffect(() => {
    let live = true
    loadModel('block01').then((gltf) => {
      if (!live) return
      const scene = gltf.scene
      if (!scene.userData.prepared) {
        scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
        // the train runs the whole line, so it leaves this block and joins the world (once: the model is cached)
        scene.userData.train = scene.getObjectByName('Train')
        scene.userData.train?.removeFromParent()
        scene.userData.prepared = true
      }
      setRoot(scene)
      onReady?.(scene.userData.train)
    })
    return () => { live = false }
  }, [onReady])
  return root ? <primitive object={root} /> : null
}

const landmarks = { entrance: Entrance, coforge: Coforge, ailab: AiLab, moonlight: Moonlight, stack: Bazaar, reviews: Park, checkout: Terminus }

export function District({ stop, onPick, onTrain }) {
  const color = palette[stop.color] || palette.sun
  const L = landmarks[stop.id]
  const banners = useMemo(() => !['stack', 'reviews', 'checkout'].includes(stop.id), [stop.id])
  if (stop.id === 'akrivia') {
    return (
      <group>
        <Akrivia onReady={onTrain} />
        <Banners stop={stop} onPick={onPick} slots={AKRIVIA_SLOTS} />
      </group>
    )
  }
  return (
    <group>
      <Base />
      <Viaduct />
      <Platform no={stop.no} name={stop.label} color={color} />
      {L && <L stop={stop} onPick={onPick} />}
      {banners && <Banners stop={stop} onPick={onPick} />}
    </group>
  )
}
