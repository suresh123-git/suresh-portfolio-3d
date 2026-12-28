// World layout. Three.js axes: x runs along the line, y is up, z points toward the street (the viewer).
// Each district is a tabletop block, 64 units wide; one unit is about 2.2 m.
export const SPACING = 72 // centre to centre of neighbouring districts
export const BLOCK_W = 64
export const STATION_DX = -6 // platform centre, relative to its district
export const TRACK_Z = -2.6
export const DECK_Y = 6
export const PLATFORM_Z = -7.2

export const districtX = (i) => i * SPACING
export const stationX = (i) => i * SPACING + STATION_DX

export const palette = {
  sun: '#e3ad3a',
  sunDeep: '#c98a1f',
  teal: '#158c82',
  tomato: '#d2553a',
  plum: '#6c52b0',
  ink: '#1d2126',
  cream: '#e6dfd0',
  concrete: '#a9a49c',
  grass: '#47602f',
  asphalt: '#3b3b3d',
  wood: '#77736c',
}
