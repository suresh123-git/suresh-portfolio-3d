// Shared pieces for districts that are not modelled in Blender yet: the tabletop base, the street,
// the viaduct and a station platform. They match the Blender block's sizes so the line runs on unbroken.
import { Text } from '@react-three/drei'
import { BLOCK_W, DECK_Y, PLATFORM_Z, STATION_DX, TRACK_Z, palette } from './layout.js'

export const FONT = './fonts/baloo-2-latin-800-normal.woff'

export function Box({ size, position, color, rotation, rough = 0.8, metal = 0, emissive, onClick, ...rest }) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow onClick={onClick} {...rest}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} emissive={emissive || '#000'} emissiveIntensity={emissive ? 0.8 : 0} />
    </mesh>
  )
}

// The 3D text only has the font's Latin glyphs: anything else would make it fetch a fallback font from a CDN.
const swaps = { '\u2212': '-', '\u2013': '-', '\u2014': '-', '\u2192': '>', '\u2605': '*', '\u2019': "'" }
const latin = (t) => String(t).replace(/[^\x20-\x7e\xa0-\xff]/g, (c) => swaps[c] ?? '')

export function Label({ children, position, size = 1, color = '#fff', rotation, anchorX = 'center', ...rest }) {
  return (
    <Text font={FONT} fontSize={size} color={color} position={position} rotation={rotation} anchorX={anchorX} anchorY="middle" {...rest}>
      {latin(children)}
    </Text>
  )
}

export function Base() {
  const D = 44
  return (
    <group>
      <Box size={[BLOCK_W + 2, 2.4, D + 2]} position={[0, -1.2, 0]} color={palette.wood} rough={0.6} />
      <Box size={[BLOCK_W, 0.3, D]} position={[0, 0.15, 0]} color={palette.grass} rough={0.95} />
      <Box size={[BLOCK_W, 0.12, 8]} position={[0, 0.36, 7.5]} color={palette.asphalt} />
      <Box size={[BLOCK_W, 0.1, 6.5]} position={[0, 0.35, 12.4]} color="#d9cbb0" />
      <Box size={[BLOCK_W, 0.1, 3]} position={[0, 0.35, 2.5]} color="#d9cbb0" />
      {Array.from({ length: 16 }, (_, i) => (
        <Box key={i} size={[2, 0.02, 0.2]} position={[-BLOCK_W / 2 + 2 + i * 4, 0.43, 7.5]} color="#f5efe2" />
      ))}
    </group>
  )
}

// A viaduct from x0 to x1 (local coordinates), deck, piers, ballast and two rails.
export function Viaduct({ x0 = -BLOCK_W / 2, x1 = BLOCK_W / 2, piers = true }) {
  const len = x1 - x0
  const cx = (x0 + x1) / 2
  const n = Math.floor(len / 7)
  return (
    <group>
      <Box size={[len, 0.9, 6]} position={[cx, DECK_Y, TRACK_Z]} color={palette.concrete} />
      <Box size={[len, 0.8, 0.35]} position={[cx, DECK_Y + 0.75, TRACK_Z + 2.85]} color="#b9ae9f" />
      <Box size={[len, 0.8, 0.35]} position={[cx, DECK_Y + 0.75, TRACK_Z - 2.85]} color="#b9ae9f" />
      <Box size={[len, 0.2, 3]} position={[cx, DECK_Y + 0.55, TRACK_Z]} color="#9a8f83" />
      {[-0.72, 0.72].map((dz) => (
        <Box key={dz} size={[len, 0.18, 0.14]} position={[cx, DECK_Y + 0.86, TRACK_Z + dz]} color="#80848a" metal={0.9} rough={0.3} />
      ))}
      {piers &&
        Array.from({ length: n }, (_, i) => (
          <Box key={i} size={[1.3, DECK_Y - 0.3, 2.4]} position={[x0 + 4 + i * 7, (DECK_Y - 0.3) / 2 + 0.3, TRACK_Z]} color={palette.concrete} />
        ))}
    </group>
  )
}

export function Platform({ no, name, color }) {
  const x = STATION_DX
  const y = DECK_Y + 0.95
  return (
    <group>
      <Box size={[26, 1.2, 3.4]} position={[x, DECK_Y + 0.35, PLATFORM_Z]} color="#d8d0c4" />
      <Box size={[26, 0.04, 0.35]} position={[x, y, PLATFORM_Z + 1.45]} color={palette.sun} />
      {[-11, -3.5, 3.5, 11].map((dx) => (
        <Box key={dx} size={[1, DECK_Y, 1.4]} position={[x + dx, DECK_Y / 2, PLATFORM_Z - 0.4]} color={palette.concrete} />
      ))}
      {[-10, -5, 0, 5, 10].map((dx) => (
        <Box key={dx} size={[0.3, 3.6, 0.3]} position={[x + dx, y + 1.8, PLATFORM_Z - 0.9]} color={palette.ink} />
      ))}
      <Box size={[25, 0.3, 5.2]} position={[x, y + 3.75, PLATFORM_Z + 0.4]} rotation={[0.14, 0, 0]} color={color} rough={0.5} />
      <Box size={[24, 2.4, 0.25]} position={[x, y + 1.2, PLATFORM_Z - 1.55]} color={palette.cream} />
      <Box size={[9, 1.5, 0.3]} position={[x, y + 5, PLATFORM_Z + 1.2]} color={palette.teal} />
      <Label size={0.85} position={[x, y + 5, PLATFORM_Z + 1.37]}>{`${no} · ${name.toUpperCase()}`}</Label>
    </group>
  )
}
