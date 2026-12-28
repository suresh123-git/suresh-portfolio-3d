// The city's information, on things a metro has: a tech route map along the concourse, LED boards on the
// viaduct and an advertising screen over the street. Their pictures are drawn on canvases from data.js.
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { DECK_Y, TRACK_Z, palette } from './layout.js'
import { photoColors } from './daylight.js'

const FACE = "Outfit, system-ui, sans-serif"
const latin = (s) => String(s).replace('\u2212', '-')

// A screen's picture: a canvas shown at its own colours, dimmed a little after dark so it doesn't glare
function useScreen(w, h, draw) {
  const { invalidate, gl } = useThree()
  const screen = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
    const material = new THREE.MeshBasicMaterial({ map })
    photoColors(material)
    return { canvas, map, material }
  }, [w, h, gl])
  useEffect(() => {
    let live = true
    const paint = () => {
      if (!live) return
      draw(screen.canvas.getContext('2d'), w, h)
      screen.map.needsUpdate = true
      invalidate()
    }
    paint()
    document.fonts?.load(`600 40px ${FACE}`).then(paint, () => {}) // again, once the lettering is there
    return () => { live = false }
  }, [screen, draw, w, h, invalidate])
  useEffect(() => () => { screen.map.dispose(); screen.material.dispose() }, [screen])
  return screen.material
}

// Text that shrinks to fit its width
function fit(g, text, x, y, size, width, weight = 600) {
  g.font = `${weight} ${size}px ${FACE}`
  const w = g.measureText(text).width
  if (w > width) g.font = `${weight} ${Math.floor(size * width / w)}px ${FACE}`
  g.fillText(text, x, y)
}

const frame = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.4, metalness: 0.5 })
const steel = new THREE.MeshStandardMaterial({ color: '#4a4f55', roughness: 0.45, metalness: 0.7 })

const hand = {
  onPointerOver: (e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' },
  onPointerOut: () => { document.body.style.cursor = '' },
}

// The route map: the station's technologies as the stops of a line, on the concourse's glass
const ROUTE_NAMES = { moonlight: 'TOOLKIT ROUTE', reviews: 'WHAT COLLEAGUES SAY', default: 'TECH ROUTE' }
export function RouteMap({ stop, onPick }) {
  const draw = useMemo(() => (g, W, H) => {
    const color = palette[stop.color] || palette.teal
    const names = stop.brands.slice(0, 8)
    g.fillStyle = '#0d1116'
    g.fillRect(0, 0, W, H)
    g.fillStyle = color
    g.fillRect(0, 0, 16, H)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.fillStyle = '#ffffff'
    fit(g, stop.label, 52, 78, 66, 300)
    g.fillStyle = '#9fb0bf'
    fit(g, ROUTE_NAMES[stop.id] || ROUTE_NAMES.default, 54, 142, 27, 300)
    const x0 = 470
    const step = (W - x0 - 110) / (names.length - 1)
    const y = H - 62
    g.strokeStyle = color
    g.lineWidth = 15
    g.lineCap = 'round'
    g.beginPath(); g.moveTo(x0, y); g.lineTo(W - 110, y); g.stroke()
    g.textAlign = 'center'
    names.forEach((n, i) => {
      const x = x0 + i * step
      g.fillStyle = '#0d1116'
      g.beginPath(); g.arc(x, y, 19, 0, 7); g.fill()
      g.strokeStyle = '#ffffff'
      g.lineWidth = 7
      g.stroke()
      g.fillStyle = '#ffffff'
      fit(g, latin(n), x, i % 2 ? 128 : 58, 46, step * 1.75)
      g.strokeStyle = 'rgba(255,255,255,0.28)'
      g.lineWidth = 3
      g.beginPath(); g.moveTo(x, (i % 2 ? 128 : 58) + 30); g.lineTo(x, y - 26); g.stroke()
    })
  }, [stop])
  const mat = useScreen(2048, 236, draw)
  return (
    <group position={[-14.3, 4.24, 0.64]} onClick={(e) => { e.stopPropagation(); onPick(0) }} {...hand}>
      <mesh material={frame} castShadow><boxGeometry args={[16.4, 1.98, 0.16]} /></mesh>
      <mesh material={mat} position={[0, 0, 0.085]}><planeGeometry args={[16.2, 1.8]} /></mesh>
    </group>
  )
}

// One LED board on the side of the viaduct: an item's heading and its figure
export const BOARD = { w: 5.5, h: 1.72, y: DECK_Y + 0.28, z: TRACK_Z + 3.32 }
export function LedBoard({ stop, item, x, onClick }) {
  const draw = useMemo(() => (g, W, H) => {
    const color = palette[stop.color] || palette.teal
    g.fillStyle = '#0c0f13'
    g.fillRect(0, 0, W, H)
    g.fillStyle = color
    g.fillRect(0, H - 14, W, 14)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.fillStyle = '#aebac6'
    fit(g, latin(item.tag), 34, 52, 50, W - 68)
    g.fillStyle = '#ffd27a'
    fit(g, latin(item.price), 34, 132, 90, W - 68)
  }, [stop, item])
  const mat = useScreen(640, 200, draw)
  return (
    <group position={[x, BOARD.y, BOARD.z]} onClick={(e) => { e.stopPropagation(); onClick() }} {...hand}>
      <mesh material={frame} castShadow><boxGeometry args={[BOARD.w, BOARD.h, 0.22]} /></mesh>
      <mesh material={mat} position={[0, 0, 0.115]}><planeGeometry args={[BOARD.w - 0.14, BOARD.h - 0.14]} /></mesh>
      {[-1.9, 1.9].map((dx) => <mesh key={dx} material={steel} position={[dx, 0.2, -0.24]}><boxGeometry args={[0.14, 1.1, 0.3]} /></mesh>)}
    </group>
  )
}

// The advertising screen on its gantry beyond the platform: one achievement, large
export const ADS = {
  coforge: { big: '70%', line: 'less manual capture time', small: 'Sitemap to PDF · for Eli Lilly', item: 0 },
  akrivia: { big: '100K+', line: 'transactions a day through Kafka', small: '95% of scheduling workflows automated', item: 1 },
  moonlight: { big: '42 + 32', line: 'commands and skills', small: 'Open source · one toolkit for five IDEs', item: 0 },
  checkout: { big: '4+ years', line: 'backend & agentic AI', small: 'Open to senior roles · Hyderabad, India' },
}
export function AdScreen({ stop, onPick }) {
  const ad = ADS[stop.id]
  const draw = useMemo(() => (g, W, H) => {
    const back = g.createLinearGradient(0, 0, W, H)
    back.addColorStop(0, '#12202b')
    back.addColorStop(1, '#0a5a57')
    g.fillStyle = back
    g.fillRect(0, 0, W, H)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.fillStyle = '#ffcb66'
    fit(g, ad.big, 60, 170, 210, W - 120)
    g.fillStyle = '#ffffff'
    fit(g, ad.line, 64, 330, 68, W - 128)
    g.fillStyle = '#b5cbd0'
    fit(g, ad.small, 64, 424, 42, W - 128)
  }, [ad])
  const mat = useScreen(1024, 512, draw)
  const open = ad.item !== undefined
  return (
    <group position={[22.6, 12.6, -6.6]} onClick={open ? (e) => { e.stopPropagation(); onPick(ad.item) } : undefined} {...(open ? hand : {})}>
      <mesh material={frame} castShadow><boxGeometry args={[11.4, 5.9, 0.5]} /></mesh>
      <mesh material={mat} position={[0, 0, 0.26]}><planeGeometry args={[11, 5.5]} /></mesh>
      <mesh material={steel} position={[0, -3.15, 0.55]}><boxGeometry args={[11.4, 0.08, 1.1]} /></mesh>
      {[-3.6, 3.6].map((dx) => <mesh key={dx} material={steel} position={[dx, -5.4, -0.3]} castShadow><boxGeometry args={[0.45, 13.8, 0.45]} /></mesh>)}
    </group>
  )
}

// A plain screen on a building: a small line, a large one, and a note
export function Screen({ position, w, h, say }) {
  const [top, big, note, tint] = say
  const draw = useMemo(() => (g, W, H) => {
    const back = g.createLinearGradient(0, 0, W, H)
    back.addColorStop(0, '#10181f')
    back.addColorStop(1, '#0c2b2e')
    g.fillStyle = back
    g.fillRect(0, 0, W, H)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    const x = H * 0.12
    const wide = W - 2 * x
    g.fillStyle = tint
    fit(g, latin(big), x, H * (note ? 0.35 : 0.66), H * (note ? 0.44 : 0.46), wide)
    g.fillStyle = '#ffffff'
    fit(g, top, x, H * (note ? 0.68 : 0.24), H * (note ? 0.14 : 0.2), wide)
    g.fillStyle = '#b5cbd0'
    if (note) fit(g, note, x, H * 0.86, H * 0.1, wide)
  }, [top, big, note, tint])
  const mat = useScreen(w > 8 ? 1024 : 512, Math.round((w > 8 ? 1024 : 512) * h / w), draw)
  return <mesh material={mat} position={position} raycast={() => {}}><planeGeometry args={[w, h]} /></mesh>
}
