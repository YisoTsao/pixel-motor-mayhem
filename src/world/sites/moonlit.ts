import type { SiteDef } from '../site'
import { fbm, ridged, smooth } from '../noise'
import { facing } from './facing'
// M14 Moonlit Pass: a volcanic mountain at night after the Japanese touge
// roads (Gunma Route 33 up Mt. Haruna: crater lake and a lava-dome peak at
// the top, hairpin ladders on the upper slopes, more straights lower down,
// an onsen town at the foot). The layout is original. The crater lake and
// the summit rest area in the north, the hairpin ladder down the west face,
// cedar forest, a stream that falls into a gorge under the bridge, the
// lantern street of the onsen town in the south and the skyline climb with
// its tunnel on the east side.

/** Crater lake beside the start straight. */
export const crater = { x: 40, z: -350, rx: 260, rz: 100, level: 96 }
/** Lava-dome peak over the lake (the summit's landmark), and the west peak. */
export const dome = { x: 300, z: -520, r: 200, h: 220 }
export const westPeak = { x: -360, z: -470, r: 270, h: 175 }
/** Lake torii (stands in the water off the shrine) and the shrine. */
export const torii = { x: -150, z: -300 }
export const shrineAt = [-235, -262] as const
/** Onsen town street (along the road between these x values). */
export const town = { x0: 140, x1: 360, z: 266 }

const cone = (x: number, z: number, c: { x: number; z: number; r: number; h: number }) =>
  c.h * Math.exp(-Math.pow(Math.hypot(x - c.x, z - c.z) / c.r, 1.7))

// Onsen town: two rows of buildings facing the street, the inn and the bath
// house set back on the south side above the river.
const townBuildings: [string, number, number, number, number][] = []
for (const [k, x] of [150, 182, 214, 246, 278, 310, 342].entries()) {
  const north = 238 + (k % 2) * 3,
    south = 296 - (k % 2) * 3
  townBuildings.push([k % 3 === 1 ? 'shop_house_b' : 'shop_house', x, north, facing(x, north), 9])
  if (x !== 214 && x !== 278) townBuildings.push([k % 3 === 2 ? 'shop_house_b' : 'shop_house', x, south, facing(x, south), 9])
}

export const moonlitSite: SiteDef = {
  grid: { x0: -700, x1: 780, z0: -720, z1: 560, step: 5 },
  collide: { x0: -520, x1: 700, z0: -420, z1: 440 },
  farRadius: 2600,
  sections: [
    { id: 1, name: 'Summit Lake', at: [0, -185] },
    { id: 2, name: 'Shrine Gate', at: [-200, -200] },
    { id: 3, name: 'Hairpin Ladder', at: [-300, -118] },
    { id: 4, name: 'Cedar Esses', at: [-270, 140] },
    { id: 5, name: 'Gorge Bridge', at: [0, 225] },
    { id: 6, name: 'Onsen Town', at: [150, 262] },
    { id: 7, name: 'Skyline Climb', at: [400, 230] },
    { id: 8, name: 'Lakeside Run', at: [430, -236] },
  ],
  // Bridge over the gorge, and the tunnel through the spur on the climb.
  bridge: (p) => p.x > 34 && p.x < 102 && p.z > 222 && p.z < 256,
  tunnel: (p) => p.x > 508 && p.z > 8 && p.z < 92,
  rivers: [
    {
      kind: 'water',
      // Spring in the forest below the summit, down the gully, over the
      // falls into the gorge, under the bridge and past the onsen town.
      points: [
        [18, -60, 86],
        [30, 40, 72],
        [44, 140, 58],
        [52, 178, 54],
        [58, 200, 25],
        [66, 240, 23],
        [92, 318, 19],
        [200, 338, 15],
        [330, 334, 11],
        [470, 352, 6],
        [640, 400, 1],
      ],
      lip: 3,
      half: [4.5, 7, 10],
      canyon: { half: [4, 7], wall: [1.2, 2.2], depth: [1.2, 1.8], reach: 120 },
      speed: [0.5, 0.3],
      shelf: false,
    },
  ],
  lakes: [{ kind: 'water', x: crater.x, z: crater.z, rx: crater.rx, rz: crater.rz, level: crater.level, depth: 6, rim: 18 }],
  buildings: [
    // Summit rest area south of the start straight: tea house, shops.
    ['teahouse', -60, -150, facing(-60, -150), 13],
    ['shop_house', 10, -150, facing(10, -150), 9],
    ['shop_house_b', 60, -152, facing(60, -152), 9],
    ['boathouse', 150, -238, facing(150, -238), 10],
    ['shrine', shrineAt[0], shrineAt[1], 0.35, 14],
    // Onsen town.
    ...townBuildings,
    ['ryokan', 214, 304, facing(214, 304), 15],
    ['bathhouse', 278, 306, facing(278, 306), 12],
    // A farmhouse on the esses, a hut at the hairpins.
    ['farmhouse', -130, 222, facing(-130, 222), 11],
    ['farmhouse', -395, 130, facing(-395, 130), 11],
  ],
  pads: [
    // Summit car park beside the tea house; viewpoint at the top hairpin.
    [-10, -152, 16],
    [-395, -30, 14],
  ],
  natural(x, z, c) {
    const f = c.field(x, z)
    // The mountain: a broad dome round the crater (about 130 m) falling to
    // the foothills (20 m) in the south and east.
    const r = Math.hypot(x - crater.x, (z - crater.z) * 0.9)
    let land = 18 + 118 * Math.exp(-Math.pow(r / 560, 1.8))
    land += 14 * (ridged(x / 150, z / 150, 7) - 0.45) + 4 * fbm(x / 60, z / 60, 4)
    // Crater rim: a ring of ridges round the lake, highest in the north.
    const lr = Math.hypot((x - crater.x) / crater.rx, (z - crater.z) / crater.rz)
    land += 46 * Math.exp(-(((lr - 1.9) / 0.6) ** 2)) * smooth(-200, -420, z) * (0.6 + 0.6 * ridged(x / 90, z / 90, 11))
    // Near the road the ground follows the road's own descent.
    const k = Math.exp(-((f.d / 110) ** 2))
    let h = land + (f.y + 2 * fbm(x / 50, z / 50, 5) - land) * k
    // Gullies down the west face between the hairpin legs.
    h -= 5 * smooth(0.55, 0.85, Math.abs(Math.sin(z / 28 + fbm(x / 80, z / 80, 9)))) * smooth(-260, -420, x) * smooth(120, 0, z)
    // Lava-dome peak and the west peak over the lake.
    h = Math.max(h, 90 + cone(x, z, dome), 70 + cone(x, z, westPeak) * (0.85 + 0.3 * ridged(x / 70, z / 70, 13)))
    // Rock spur over the tunnel.
    h += 30 * Math.exp(-((Math.hypot(x - c.tunnelMid.x, z - c.tunnelMid.z) / 58) ** 2))
    // Onsen town: a flat valley floor at street level between the road and
    // the river, rising gently to wooded slopes behind the north row.
    const street = smooth(110, 150, x) * smooth(400, 360, x) * smooth(195, 225, z) * smooth(400, 350, z)
    h += (f.y - 0.6 + Math.max(0, 236 - z) * 0.12 - h) * street
    return h
  },
  far(x, z, h) {
    // Plains far below to the south and east (the city lights are the
    // backdrop), and other ranges to the north and west.
    h -= 60 * smooth(700, 1500, z + 0.4 * x)
    h += 220 * smooth(-900, -1700, z) * (0.6 + 0.5 * ridged(x / 220, z / 220, 17))
    h += 160 * smooth(-1000, -1800, x) * (0.6 + 0.5 * ridged(x / 200, z / 200, 19))
    return h
  },
  weights({ x, z, y, ny, road, river, lake }) {
    const steep = smooth(0.8, 0.66, ny)
    // Road cuts are held by concrete crib walls (alt slot); far slopes are
    // bare rock.
    const crib = road < 24 && y > 30 ? 1.25 * steep : 0
    const rock = 1.2 * steep * (1 - crib)
    const shore = (lake < 1.16 ? 1 : 0) * (1 - rock) + (river.distance < (river.below ? 11 : 7) && y < river.level + 2.5 ? 0.9 : 0)
    const gravel = road > 10.5 && road < 14.5 ? 0.9 : 0
    // Cedar litter under the forest, meadow on the summit and in the town.
    const forest = fbm(x / 70, z / 70, 33)
    const open = smooth(-150, -220, z) * smooth(150, 110, y) + smooth(210, 250, z) * smooth(120, 160, x)
    const dirt = 0.9 * smooth(0.0, 0.25, forest) * (1 - open)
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
