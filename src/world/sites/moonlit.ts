import type { SiteDef } from '../site'
import { fbm, ridged, smooth } from '../noise'
import harunaRoute from './moonlitRoute.json'
// M14 Moonlit Pass / 月見峠 (2026-12-11): the real Mt. Haruna east road at
// night (tools/haruna_route.py: OpenStreetMap geometry, GSI DEM elevation).
// A point-to-point downhill: the lakeside straight on Lake Haruna's south
// shore, the climb over the top past the shrine, cherry slopes with stone
// walls, S-bends, the hairpin ladder and the lamp-lit foot at Ikaho.
// The land is procedural around the spline: the road's own height field
// (layout.roadField) plus ridges that grow away from the road, the crater
// lake beside the start and a lava-dome peak over it.

type P = [number, number, number, number, number, number]
const pts = harunaRoute.points as P[]
const along: number[] = [0]
for (let k = 1; k < pts.length; k++) along.push(along[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]))
export const routeLength = along[along.length - 1]
/** Centreline point [x, z, y] and heading `metres` along the course. */
export function routeAt(metres: number) {
  let k = 1
  while (k < pts.length - 1 && along[k] < metres) k++
  const a = pts[k - 1],
    b = pts[k],
    t = Math.max(0, Math.min(1, (metres - along[k - 1]) / Math.max(1e-6, along[k] - along[k - 1])))
  return {
    x: a[0] + (b[0] - a[0]) * t,
    z: a[1] + (b[1] - a[1]) * t,
    y: a[2] + (b[2] - a[2]) * t,
    yaw: Math.atan2(b[0] - a[0], b[1] - a[1]),
  }
}
/** A spot `offset` m to the right of the course (+ = toward (cos yaw, -sin yaw)), facing the road. */
export function beside(metres: number, offset: number): [number, number, number] {
  const p = routeAt(metres)
  const x = p.x + Math.cos(p.yaw) * offset,
    z = p.z - Math.sin(p.yaw) * offset
  return [x, z, Math.atan2(p.x - x, p.z - z)]
}
export const zones = harunaRoute.zones
export const features = harunaRoute.features

// Lake Haruna north of the lakeside straight (−z is north).
const s0 = routeAt(450)
const north = (() => {
  const nx = Math.cos(s0.yaw),
    nz = -Math.sin(s0.yaw)
  return nz < 0 ? [nx, nz] : [-nx, -nz]
})()
export const lake = {
  x: s0.x + north[0] * 420,
  z: s0.z + north[1] * 420,
  rx: 760,
  rz: 360,
  level: pts[0][2] - 3.5,
}
/** Highest point of the course: the pass where the shrine stands. */
const topK = pts.reduce((b, q, k) => (q[2] > pts[b][2] ? k : b), 0)
export const summitMetres = along[topK]
/** Lava dome on the lake's north shore (the summit's landmark), outside the basin. */
export const dome = { x: lake.x + lake.rx * 0.45, z: lake.z + north[1] * lake.rz * 1.55, r: 300, h: 210 }
/** Distance to the nearest route control point (coarse, for far-field fades). */
function routeDistance(x: number, z: number) {
  let best = Infinity
  for (let k = 0; k < pts.length; k += 3) best = Math.min(best, (pts[k][0] - x) ** 2 + (pts[k][1] - z) ** 2)
  return Math.sqrt(best)
}
/** Shrine beside the pass and the lake torii off the start. */
export const shrineAt = beside(summitMetres - 60, -34)
export const torii = { x: lake.x - north[0] * 300 + 120, z: lake.z - north[1] * 300 }
/** Foot (Ikaho): street lamps and vending machines from here to the finish. */
export const footFrom = zones[3].from

const xs = pts.map((q) => q[0]),
  zs = pts.map((q) => q[1])
const margin = 320
const grid = {
  x0: Math.floor((Math.min(...xs) - margin) / 10) * 10,
  x1: Math.ceil((Math.max(...xs) + margin) / 10) * 10,
  z0: Math.floor((Math.min(...zs) - margin) / 10) * 10,
  z1: Math.ceil((Math.max(...zs) + margin) / 10) * 10,
  step: 10,
}

const cone = (x: number, z: number, c: { x: number; z: number; r: number; h: number }) =>
  c.h * Math.exp(-Math.pow(Math.hypot(x - c.x, z - c.z) / c.r, 1.7))

// Buildings: a tea house and a shop at the pass, Ikaho's street at the foot.
const foot: [string, number, number, number, number][] = []
for (let m = footFrom + 260, k = 0; m < routeLength - 120; m += 120, k++) {
  const side = k % 2 ? 1 : -1
  const [x, z, yaw] = beside(m, side * 22)
  foot.push([k % 3 === 1 ? 'shop_house_b' : 'shop_house', x, z, yaw, 9])
}
const tea = beside(summitMetres + 140, 26),
  shop = beside(summitMetres + 220, -24)

export const moonlitSite: SiteDef = {
  grid,
  collide: grid,
  corridor: 260,
  farRadius: Math.max(-grid.x0, grid.x1, -grid.z0, grid.z1) + 1600,
  sections: [
    { id: 1, name: 'Lakeside Straight', at: [pts[0][0], pts[0][1]] },
    { id: 2, name: 'Summit Climb', at: [routeAt(1100).x, routeAt(1100).z] },
    { id: 3, name: 'Shrine Pass', at: [routeAt(summitMetres - 200).x, routeAt(summitMetres - 200).z] },
    { id: 4, name: 'Cherry Slopes', at: [routeAt(zones[1].from).x, routeAt(zones[1].from).z] },
    { id: 5, name: 'S-Bends', at: [routeAt(features.esses[0][0] - 100).x, routeAt(features.esses[0][0] - 100).z] },
    { id: 6, name: 'Hairpin Ladder', at: [routeAt(zones[2].from).x, routeAt(zones[2].from).z] },
    { id: 7, name: 'Ikaho Foot', at: [routeAt(footFrom).x, routeAt(footFrom).z] },
  ],
  bridge: () => false,
  tunnel: () => false,
  rivers: [],
  lakes: [{ kind: 'water', x: lake.x, z: lake.z, rx: lake.rx, rz: lake.rz, level: lake.level, depth: 8, rim: 22 }],
  buildings: [
    ['shrine', shrineAt[0], shrineAt[1], shrineAt[2], 14],
    ['teahouse', tea[0], tea[1], tea[2], 13],
    ['shop_house', shop[0], shop[1], shop[2], 9],
    ...foot,
  ],
  pads: [],
  natural(x, z, c) {
    const f = c.field(x, z)
    // Ground near the road follows the road; away from it, ridges and
    // spurs rise (the road keeps to the valley sides and gullies).
    const away = smooth(30, 420, f.d)
    let h = f.y + away * (22 + 48 * ridged(x / 260, z / 260, 7)) + 6 * fbm(x / 70, z / 70, 3) * smooth(8, 60, f.d)
    // Crater rim round the lake and the lava dome over it.
    const lr = Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz)
    h += 60 * Math.exp(-(((lr - 1.9) / 0.8) ** 2)) * smooth(30, 160, f.d) * (0.6 + 0.6 * ridged(x / 120, z / 120, 11))
    // The rim floor holds only round the caldera; unbounded it raised the
    // whole map to lake level + 20 m and sank the lower course in a trench.
    h = Math.max(h, lake.level + 20 - 600 * smooth(1.9, 3.2, lr) + cone(x, z, dome))
    // The lake basin, here too so the far field (natural only) is carved
    // like the detailed corridor (shapedHeight carves lakes again, same shape).
    if (lr < 1.6) {
      const floor = lr < 1 ? lake.level - 8 * (1 - lr * lr) - 0.2 : lake.level - 0.2 + (lr - 1) * 22
      h = Math.min(h, Math.max(lake.level - 8, floor))
    }
    return h
  },
  far(x, z, h) {
    // The Kanto plain far below to the east and south-east; the ranges of
    // the Haruna caldera to the west and north. Faded in only well clear
    // of the road, so the far field meets the detailed corridor seamlessly.
    const fade = smooth(420, 900, routeDistance(x, z))
    h -= 380 * smooth(1800, 4200, x * 0.8 + z * 0.4) * fade
    h += 160 * smooth(-1800, -3600, x) * (0.6 + 0.5 * ridged(x / 240, z / 240, 19)) * fade
    return h
  },
  weights({ x, z, y, ny, road, lake: lr }) {
    const steep = smooth(0.8, 0.66, ny)
    // Road cuts are held by concrete crib walls (alt slot); far slopes bare rock.
    const crib = road < 22 ? 1.25 * steep : 0
    const rock = 1.2 * steep * (1 - crib)
    const shore = (lr < 1.16 ? 1 : 0) * (1 - rock)
    const gravel = road > 8 && road < 12 ? 0.9 : 0
    const forest = fbm(x / 70, z / 70, 33)
    // Meadows on the lake shore and round the pass; cedar litter elsewhere.
    const open = smooth(1.7, 1.2, lr) + smooth(0, 1, y - (lake.level + 40)) * 0.3
    const dirt = 0.9 * smooth(0.0, 0.25, forest) * (1 - Math.min(1, open))
    return [0.5, dirt, rock, crib, shore, gravel]
  },
  tiles: {
    grass: ['grass2', 'grass'],
    dirt: 'dirt',
    rock: ['cliff', 'moss'],
    alt: 'lattice',
    sand: 'gravel',
    gravel: 'gravel',
  },
  look: { sky: '#0b1430', fog: '#16223f', fogDensity: 0.0021, skyTop: '#060b1f', skyHorizon: '#1d3460' },
  night: {
    glow: [
      ['lamp', 1.8],
      ['window_lit', 1.25],
      ['lantern', 1.4],
      ['vending', 1.3],
    ],
    hemisphere: ['#4a6496', '#1a1f2e', 1.05],
    moon: ['#a9c0ff', 1.15],
    headlights: 1,
  },
}
