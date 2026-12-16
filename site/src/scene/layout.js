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
  sun: '#ffcf4d',
  sunDeep: '#ffb41f',
  teal: '#0f9b8e',
  tomato: '#ff5a36',
  plum: '#7b4fd6',
  ink: '#2b1d16',
  cream: '#fdf6e3',
  concrete: '#cfc6b8',
  grass: '#5e9e3e',
  asphalt: '#4a4540',
  wood: '#7a4a2a',
}
