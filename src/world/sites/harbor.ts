import type { SiteDef } from '../site'
import { fbm, ridged, smooth } from '../noise'
import { trackCoord } from '../../track'
import { facing } from './facing'
// M12 Saltwater Harbor (references/scenes/Saltwater Harbor Racing Map
// Poster.png): the harbour basin in the middle of the lap, the town and the
// docks on its west side, the industrial zone on the north-west point, the
// harbour mouth to the north crossed by the red truss bridge, the lighthouse
// headland in the north-east, sea cliffs down its east side and the
// breakwater (seawall) closing the basin to the south-east. Sea level 0.

const box = (x: number, z: number, x0: number, x1: number, z0: number, z1: number, soft: number) =>
  smooth(x0 - soft, x0 + soft, x) * (1 - smooth(x1 - soft, x1 + soft, x)) *
  smooth(z0 - soft, z0 + soft, z) * (1 - smooth(z1 - soft, z1 + soft, z))
/** Inner basin [x0, x1, z0, z1]: quay walls west (docks), south (start quay) and north-west (industrial). */
export const basin = [0, 440, -250, 122] as const
/** Harbour mouth under the bridge [x0, x1]. */
export const channel = [44, 248] as const
/** Breakwater (seawall) strip [x0, x1, z0, z1] between basin and open sea. */
export const seawall = [458, 506, -40, 168] as const
export const lighthouseAt = [455, -452] as const

/** Signed distance to a rounded rectangle (negative inside). */
function rounded(x: number, z: number, x0: number, x1: number, z0: number, z1: number, r: number) {
  const qx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r,
    qz = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + r
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r
}
/** 0 on land, 1 in the sea, the channel and the basin. */
export function seaMask(x: number, z: number) {
  // Natural coasts wiggle outward only (away from the road); quays and the
  // harbour mouth stay straight.
  const wiggle = 26 * (1 + fbm(x / 110, z / 110, 63)) + 6 * fbm(x / 35, z / 35, 61)
  const d = Math.min(
    // Mainland: the town and docks west of the basin, the industrial point
    // reaching to the harbour mouth, the start quay and the beach.
    rounded(x, z, -4000, basin[0], -380, 4000, 1) - wiggle * smooth(-330, -380, z) * smooth(-20, -80, x),
    rounded(x, z, -4000, channel[0], -380, basin[2], 30) - wiggle * smooth(-330, -380, z),
    rounded(x, z, -4000, 528, basin[3], 228, 40) - wiggle * smooth(150, 228, z) * smooth(120, 200, x),
    rounded(x, z, -4000, 120, basin[3], 4000, 1) - wiggle * smooth(60, 120, x) * smooth(200, 260, z),
    // Lighthouse headland, its inner corner cut out for the basin.
    Math.max(
      rounded(x, z, channel[1], 548, -480, -30, 70) - wiggle * Math.max(smooth(480, 548, x), smooth(-420, -480, z)),
      -rounded(x, z, channel[1] - 40, 380, -250, 400, 24),
    ),
    // Breakwater.
    rounded(x, z, seawall[0] - 4, seawall[1], seawall[2], seawall[3] + 40, 6),
  )
  return smooth(-3, 3, d)
}
const quay = 2.8

const town = ['townhouse_a', 'townhouse_b', 'townhouse_c', 'townhouse_d', 'townhouse_e']
type Building = [string, number, number, number, number]
/** Landmark buildings with their own pads. */
const landmarks: Building[] = [
  ['fish_restaurant', 40, 214, facing(40, 214), 13],
  ['warehouse_b2', -128, -98, facing(-128, -98), 18],
  ['warehouse_harbor', -168, -248, facing(-168, -248), 20],
  ['water_tower', -112, -222, 0.3, 8],
  ['factory', -150, -372, 0, 22],
  ['ferris_wheel', -335, -170, Math.PI / 2, 16],
]
/**
 * The town: terraced houses on a jittered 24 x 25 m street grid west of the
 * docks and south of the start quay, kept off the road corridor, the sea
 * and the landmarks, with a few plots left as gardens. Deterministic.
 */
function townHouses(): Building[] {
  const out: Building[] = []
  const zones = [
    [-430, -120, -140, 280],
    [-110, 150, 192, 290],
  ]
  let k = 0
  for (const [x0, x1, z0, z1] of zones)
    for (let x = x0; x <= x1; x += 24)
      for (let z = z0; z <= z1; z += 25) {
        const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453,
          r = h - Math.floor(h)
        const px = x + (r - 0.5) * 4,
          pz = z + (((r * 7) % 1) - 0.5) * 4
        if (r < 0.3 || Math.abs(trackCoord(px, pz).offset) < 25 || seaMask(px, pz) > 0.001) continue
        if (landmarks.some(([, bx, bz, , br]) => Math.hypot(px - bx, pz - bz) < br + 12)) continue
        out.push([town[k++ % town.length], px, pz, facing(px, pz), 7])
      }
  return out
}

export const harborSite: SiteDef = {
  grid: { x0: -720, x1: 760, z0: -720, z1: 520, step: 5 },
  collide: { x0: -500, x1: 620, z0: -560, z1: 400 },
  farRadius: 2600,
  sea: 0,
  sections: [
    { id: 1, name: 'Start / Town', at: [20, 160] },
    { id: 2, name: 'Harbor Docks', at: [-200, -40] },
    { id: 3, name: 'Industrial Zone', at: [-90, -175] },
    { id: 4, name: 'Bridge Crossing', at: [-60, -300] },
    { id: 5, name: 'Lighthouse Climb', at: [330, -305] },
    { id: 6, name: 'Cliffside Curve', at: [490, -240] },
    { id: 7, name: 'Seawall Run', at: [478, -5] },
    { id: 8, name: 'Final Corner', at: [470, 120] },
  ],
  bridge: (p) => p.z < -268 && p.x > 22 && p.x < 268,
  tunnel: () => false,
  rivers: [],
  lakes: [],
  buildings: [...landmarks, ...townHouses()],
  pads: [
    // Lighthouse knoll, and the bridge lookout on the headland.
    [lighthouseAt[0], lighthouseAt[1], 18],
    [300, -350, 12],
  ],
  natural(x, z, c) {
    const f = c.field(x, z)
    // Land follows the road's climb and rises gently away from it.
    let h = f.y + 0.1 * Math.max(0, f.d - 50) + 5 * fbm(x / 90, z / 90, 4) * smooth(25, 120, f.d)
    // Hills behind the town and the industrial zone (west).
    h += 70 * smooth(-380, -680, x) * (0.6 + 0.5 * ridged(x / 160, z / 160, 9))
    h += 18 * (ridged(x / 200, z / 200, 7) - 0.4) * smooth(70, 220, f.d)
    // Headland: a grassy plateau that rises to the lighthouse knoll.
    const head = box(x, z, channel[1], 560, -500, -40, 30)
    h += head * 16 * Math.exp(-((Math.hypot(x - lighthouseAt[0], z - lighthouseAt[1]) / 90) ** 2))
    // Quays: flat harbour front round the basin, the docks and the yards.
    const flat = Math.max(box(x, z, -170, 445, -250, 200, 26), box(x, z, -260, 44, -340, -150, 20)) * (1 - smooth(9, 22, h))
    h += (quay - h) * flat
    // Sea floor; the cliffs come from the steep mask edge.
    const sea = seaMask(x, z)
    const bed = -16 + 5 * fbm(x / 120, z / 120, 8)
    return h + (bed - h) * sea
  },
  far(x, z, h) {
    // Hills inland (west and south-west), open sea to the north and east.
    const sea = seaMask(x, z)
    h += (1 - sea) * 150 * smooth(700, 1900, Math.hypot(x + 300, z - 200)) * (0.5 + 0.6 * ridged(x / 300, z / 300, 17))
    return h
  },
  shape(x, z, h) {
    // Vertical quay walls: the basin floor stays deep right up to the wall.
    const [x0, x1, z0, z1] = basin
    if (x > x0 + 1 && x < x1 && z > z0 + 1 && z < z1 - 1 && !(x > 370 && z < -30)) return Math.min(h, -7)
    return h
  },
  weights({ x, z, y, ny, road }) {
    const rock = 1.2 * smooth(0.8, 0.66, ny)
    const sand = y < 2.2 ? 1.1 * (1 - rock) : 0
    // Paved concrete: the docks and the industrial yards, a band along the
    // quay walls, the breakwater; lanes in the town are patchy.
    const docks = Math.max(box(x, z, -60, 4, -260, 125, 6), box(x, z, -260, 48, -345, -150, 10))
    const quayBand = box(x, z, -10, 445, 92, 160, 6)
    const wall = box(x, z, seawall[0] - 4, seawall[1] + 4, seawall[2] - 10, seawall[3] + 40, 3)
    const lanes = smooth(0.05, 0.3, fbm(x / 30, z / 30, 71)) * box(x, z, -440, 150, -150, 290, 10) * 0.9
    const paved = Math.max(docks, quayBand, wall, lanes) * smooth(0.9, 0.97, ny) * (y > 1.5 && y < 12 ? 1 : 0)
    const gravel = road > 10.5 && road < 14.5 ? 0.9 : 0
    const dirt = 0.6 * smooth(0.38, 0.48, fbm(x / 70, z / 70, 33)) - paved
    return [0.5, dirt, rock, paved * 1.05, sand, gravel]
  },
  tiles: { grass: ['grass', 'grass2'], dirt: 'dirt', rock: ['cliff', 'rock'], alt: 'concrete', sand: 'sand', gravel: 'gravel' },
  look: { sky: '#a3d4f0', fog: '#c4dff0', fogDensity: 0.0011, skyTop: '#2c7fd0', skyHorizon: '#d6ecf5' },
}
