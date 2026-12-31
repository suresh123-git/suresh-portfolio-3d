// The city's information, on things a metro has: a tech route map along the concourse, LED boards on the
// viaduct and an advertising screen over the street. Their pictures are drawn on canvases from data.js.
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { DECK_Y, STATION_DX, TRACK_Z, palette } from './layout.js'
import { photoColors } from './daylight.js'

const FACE = "Outfit, system-ui, sans-serif"
const latin = (s) => String(s).replace('\u2212', '-')

// A screen's picture: a canvas shown at its own colours, dimmed a little after dark so it doesn't glare.
// `w` and `h` are its size in the city; `dense`, how many canvas pixels each unit gets.
function useScreen(w, h, draw, dense = w > 7 ? 96 : 128) {
  const { invalidate, gl } = useThree()
  const screen = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.min(2048, Math.round(w * dense))
    canvas.height = Math.round(canvas.width * h / w)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = gl.capabilities.getMaxAnisotropy()
    const material = new THREE.MeshBasicMaterial({ map })
    photoColors(material)
    // seen from afar the graphics card picks a smaller copy of the picture; a sharper one keeps lettering crisp
    const colours = material.onBeforeCompile
    material.onBeforeCompile = (shader) => {
      colours(shader)
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D( map, vMapUv, -0.7 );')
    }
    material.customProgramCacheKey = () => 'screen'
    return { canvas, map, material }
  }, [w, h, dense, gl])
  useEffect(() => {
    let live = true
    const paint = () => {
      if (!live) return
      draw(screen.canvas.getContext('2d'), screen.canvas.width, screen.canvas.height)
      screen.map.needsUpdate = true
      invalidate()
    }
    paint()
    document.fonts?.load(`600 40px ${FACE}`).then(paint, () => {}) // again, once the lettering is there
    return () => { live = false }
  }, [screen, draw, invalidate])
  useEffect(() => () => { screen.map.dispose(); screen.material.dispose() }, [screen])
  return screen.material
}

// Text as large as its box allows, on one line or two, whichever is larger. `y` is the middle of the box.
// A thin outline in the same colour makes the letters a little bolder: they are read from across the street.
function write(g, text, x, y, width, height, color, align = 'left') {
  const words = latin(text).split(' ')
  g.font = `600 100px ${FACE}`
  const wide = (t) => g.measureText(t).width
  let best = { lines: [words.join(' ')] }
  best.long = wide(best.lines[0])
  best.size = Math.min(height, 100 * width / best.long)
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
    const long = Math.max(...lines.map(wide))
    const size = Math.min(height / 2.05, 100 * width / long)
    if (size > best.size || (size === best.size && long < best.long)) best = { lines, size, long }
  }
  const { lines, size } = best
  g.font = `600 ${size}px ${FACE}`
  g.textBaseline = 'middle'
  g.textAlign = align
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = size * 0.028
  g.lineJoin = 'round'
  lines.forEach((t, i) => {
    const at = y + (i - (lines.length - 1) / 2) * size * 1.05
    g.fillText(t, x, at)
    g.strokeText(t, x, at)
  })
}

const frame = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.4, metalness: 0.5 })
const steel = new THREE.MeshStandardMaterial({ color: '#4a4f55', roughness: 0.45, metalness: 0.7 })

const hand = {
  onPointerOver: (e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' },
  onPointerOut: () => { document.body.style.cursor = '' },
}

// The route map: the station's technologies as the stops of a line, on the concourse's glass
const ROUTE = { w: 16.2, h: 2.35 }
export function RouteMap({ stop, onPick }) {
  const draw = useMemo(() => (g, W, H) => {
    const color = palette[stop.color] || palette.teal
    const names = stop.brands.slice(0, 8)
    g.fillStyle = '#0d1116'
    g.fillRect(0, 0, W, H)
    g.fillStyle = color
    g.fillRect(0, 0, 16, H)
    write(g, stop.label, 44, H / 2, 310, 92, '#ffffff')
    const x0 = 560
    const step = (W - x0 - 190) / (names.length - 1)
    const y = H / 2
    g.strokeStyle = color
    g.lineWidth = 16
    g.lineCap = 'round'
    g.beginPath(); g.moveTo(x0, y); g.lineTo(W - 190, y); g.stroke()
    names.forEach((n, i) => {
      const x = x0 + i * step
      g.fillStyle = '#0d1116'
      g.beginPath(); g.arc(x, y, 20, 0, 7); g.fill()
      g.strokeStyle = '#ffffff'
      g.lineWidth = 8
      g.stroke()
      const size = Math.min(80, 100 * step * 1.86 / (g.font = `600 100px ${FACE}`, g.measureText(latin(n)).width))
      g.font = `600 ${size}px ${FACE}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = '#ffffff'
      g.lineWidth = 2
      g.fillText(latin(n), x, i % 2 ? H * 0.82 : H * 0.2)
      g.strokeText(latin(n), x, i % 2 ? H * 0.82 : H * 0.2)
    })
  }, [stop])
  const mat = useScreen(ROUTE.w, ROUTE.h, draw, 2048 / ROUTE.w)
  return (
    <group position={[-14.3, 3.96, 0.64]} onClick={(e) => { e.stopPropagation(); onPick(0) }} {...hand}>
      <mesh material={frame} castShadow><boxGeometry args={[ROUTE.w + 0.2, ROUTE.h + 0.18, 0.16]} /></mesh>
      <mesh material={mat} position={[0, 0, 0.085]}><planeGeometry args={[ROUTE.w, ROUTE.h]} /></mesh>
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
    g.fillRect(0, H * 0.94, W, H * 0.06)
    write(g, item.tag, W * 0.045, H * 0.24, W * 0.91, H * 0.34, '#ffffff')
    write(g, item.price, W * 0.045, H * 0.66, W * 0.91, H * 0.48, '#ffd27a')
  }, [stop, item])
  const mat = useScreen(BOARD.w - 0.14, BOARD.h - 0.14, draw)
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
  coforge: { big: '10 min', line: 'down from 2 hours of manual work', item: 0 },
  akrivia: { big: '100K+', line: 'transactions a day through Kafka', item: 1 },
  moonlight: { big: '42 + 33', line: 'commands and skills', item: 0 },
  checkout: { big: '4+ years', line: 'backend & agentic AI' },
}
export function AdScreen({ stop, onPick }) {
  const ad = ADS[stop.id]
  const draw = useMemo(() => (g, W, H) => {
    poster(g, W, H, ['#12202b', '#0a5a57'], ad.line, ad.big, '#ffcb66')
  }, [ad])
  const mat = useScreen(11, 5.5, draw)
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

// A large line over a smaller one, or a large one alone
function poster(g, W, H, [from, to], line, big, color) {
  const back = g.createLinearGradient(0, 0, W, H)
  back.addColorStop(0, from)
  back.addColorStop(1, to)
  g.fillStyle = back
  g.fillRect(0, 0, W, H)
  const x = Math.min(H * 0.12, W * 0.05)
  if (line) {
    write(g, big, x, H * 0.33, W - 2 * x, H * 0.46, color)
    write(g, line, x, H * 0.75, W - 2 * x, H * 0.36, '#ffffff')
  } else write(g, big, x, H / 2, W - 2 * x, H * 0.8, color)
}

// A plain screen on a building
export function Screen({ position, w, h, say }) {
  const [line, big, color] = say
  const draw = useMemo(() => (g, W, H) => poster(g, W, H, ['#10181f', '#0c2b2e'], line, big, color), [line, big, color])
  const mat = useScreen(w, h, draw)
  return (
    <group position={position}>
      <mesh material={frame} position={[0, 0, -0.12]} raycast={() => {}}><boxGeometry args={[w + 0.3, h + 0.3, 0.2]} /></mesh>
      <mesh material={mat} raycast={() => {}}><planeGeometry args={[w, h]} /></mesh>
    </group>
  )
}

// A painted board with one or two lines in the middle; `edge` colours a stripe along its foot
export function Board({ position, w, h, text, line, back, ink = '#ffffff', lineInk = ink, edge, posts }) {
  const draw = useMemo(() => (g, W, H) => {
    g.fillStyle = back
    g.fillRect(0, 0, W, H)
    const foot = edge ? H * 0.08 : 0
    if (edge) {
      g.fillStyle = edge
      g.fillRect(0, H - foot, W, foot)
    }
    const mid = (H - foot) / 2
    if (line) {
      write(g, text, W / 2, mid * 0.68, W * 0.92, H * 0.48, ink, 'center')
      write(g, line, W / 2, mid * 1.55, W * 0.92, H * 0.32, lineInk, 'center')
    } else write(g, text, W / 2, mid + H * 0.02, W * 0.92, H * 0.68, ink, 'center')
  }, [text, line, back, ink, lineInk, edge, w, h])
  const mat = useScreen(w, h, draw)
  const places = Array.isArray(position[0]) ? position : [position]
  return places.map((p, i) => (
    <group key={i} position={p}>
      <mesh material={frame} position={[0, 0, -0.11]} castShadow raycast={() => {}}><boxGeometry args={[w + 0.12, h + 0.12, 0.2]} /></mesh>
      {posts && [-1, 1].map((s) => <mesh key={s} material={frame} position={[s * w * 0.45, -p[1] / 2, -0.28]} castShadow raycast={() => {}}><boxGeometry args={[0.14, p[1], 0.14]} /></mesh>)}
      <mesh material={mat} raycast={() => {}}><planeGeometry args={[w, h]} /></mesh>
    </group>
  ))
}

// The station's name, over the canopy and twice on the platform, and METRO at the way in. The boards stand in front of the smaller
// ones in the model (blender/build_block.py, station_signs).
const PLATFORM_TOP = 7.65
const HANGING = [-11, 11].map((dx) => [STATION_DX + dx, PLATFORM_TOP + 2.3, -5.08])
const ENTRANCE = [11.3, 6.78, 4.22] // over the way in from the street
export function StationNames({ no, name, color }) {
  const edge = palette[color] || palette.teal
  const title = name.toUpperCase()
  return (
    <>
      <Board position={[STATION_DX, PLATFORM_TOP + 4.8, -3.68]} w={12.4} h={1.7} text={`${no}  ${title}`} back="#12161b" edge={edge} />
      <Board position={HANGING} w={5.6} h={1.1} text={title} back="#12161b" edge={edge} />
      <Board position={ENTRANCE} w={4.4} h={1.15} text="METRO" back="#12161b" edge={palette.tomato} />
    </>
  )
}
