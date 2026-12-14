import type { SiteDef } from '../site'
import { fbm, ridged, smooth } from '../noise'

const grid = { x0: -710, x1: 710, z0: -515, z1: 470, step: 5 }

export const fjordSite: SiteDef = {
  grid,
  collide: grid,
  farRadius: 2250,
  sea: 0,
  shoulder: 7,
  sections: [
    { id: 1, name: 'Polar Eye', at: [-405, -340] },
    { id: 2, name: 'Eagle Bend', at: [175, -306] },
    { id: 3, name: 'Frostwood', at: [-210, -187] },
    { id: 4, name: 'Glass Cliffs', at: [293, -91] },
    { id: 5, name: 'Last Light', at: [-286, 6] },
    { id: 6, name: 'Lantern Village', at: [-171, 244] },
  ],
  bridge: () => false,
  tunnel: () => false,
  rivers: [],
  lakes: [],
  pads: [],
  buildings: [
    ['polar_eye', -310, -369, -0.42, 15],
    ['inn', -197, -69, 1.4, 11],
    ['rorbu', 60, 247, 0, 9],
    ['inn', 91, 259, 0, 11],
    ['rorbu', 130, 309, Math.PI, 9],
    ['rorbu', 154, 309, Math.PI, 9],
    ['inn', 190, 255, 0, 11],
    ['rorbu', 225, 255, 0, 9],
    ['north_light', 365, 309, Math.PI, 10],
  ],
  natural(x, z, c) {
    const { y, d } = c.field(x, z)
    const ridge = ridged(x / 147, z / 132, 14)
    const cliff = 80 * smooth(24, 175, d) * ridge + 17 * fbm(x / 52, z / 55, 12)
    const coast = smooth(286, 327, z) * smooth(12, 46, d)
    return (y + cliff * smooth(10, 44, d)) * (1 - coast) - 18 * coast
  },
  far(x, z, h) {
    const alps = smooth(475, 870, Math.max(Math.abs(x) - 210, Math.abs(z)))
    return h + alps * (65 + 260 * ridged(x / 274, z / 218, 51))
  },
  weights({ y, ny, road }) {
    const rock = smooth(0.91, 0.64, ny)
    const snow = smooth(36, 153, y) * (1 - rock)
    return [0.45 * (1 - snow), 0.05, rock, snow, 0, road < 12 ? 0.65 : 0]
  },
  tiles: {
    grass: ['rock', 'moss'],
    dirt: 'dirt',
    rock: ['cliff', 'rock'],
    alt: 'snow',
    sand: 'sand',
    gravel: 'gravel',
  },
  look: {
    sky: '#101937',
    fog: '#283960',
    fogDensity: 0.00155,
    skyTop: '#060c29',
    skyHorizon: '#455896',
  },
  night: {
    sky: 'aurora',
    glow: [
      ['lamp', 2.7],
      ['window_lit', 1.6],
    ],
    hemisphere: ['#899fd3', '#454769', 1.25],
    moon: ['#b3ccff', 1.35],
    headlights: 1.3,
  },
}
