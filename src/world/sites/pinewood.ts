import type { SiteDef } from '../site'
import { fbm, ridged, smooth } from '../noise'
// M11 Pinewood Summit (references/scenes/Pinewood Summit Mountain Circuit
// Map.png): village plateau in the south, the range rising north, a canyon
// with a waterfall under the bridge, the lake beside the village.

export const pinewoodSite: SiteDef = {
  grid: { x0: -720, x1: 720, z0: -760, z1: 560, step: 5 },
  collide: { x0: -520, x1: 520, z0: -560, z1: 420 },
  farRadius: 2600,
  sections: [
    { id: 1, name: 'Start / Village', at: [-60, 250] },
    { id: 2, name: 'Forest Climb', at: [-250, 170] },
    { id: 3, name: 'Hairpin Cliffs', at: [-260, -100] },
    { id: 4, name: 'Waterfall Bridge', at: [-190, -250] },
    { id: 5, name: 'Summit Vista', at: [70, -250] },
    { id: 6, name: 'Tunnel', at: [275, -262] },
    { id: 7, name: 'Downhill Run', at: [300, -100] },
    { id: 8, name: 'Final Stretch', at: [360, 200] },
  ],
  bridge: (p) => p.z < -200 && p.z > -260 && p.x > -112 && p.x < 12,
  tunnel: (p, i, s) => i > s[5] - 2 && i < s[6] && p.z > -262 && p.z < -168,
  rivers: [
    {
      kind: 'water',
      // Mountain stream to the lip, the waterfall into the pool, then the
      // canyon river south under the bridge into the lake.
      points: [
        [-30, -660, 170],
        [-42, -520, 138],
        [-38, -420, 110],
        [-46, -340, 94],
        [-50, -302, 90],
        [-50, -290, 24],
        [-56, -190, 21],
        [-36, -100, 16],
        [-18, -20, 10],
        [-2, 50, 5.2],
        [0, 80, 4],
      ],
      lip: 4,
      half: [7.4, 10.6, 13.6],
      canyon: { half: [5.5, 9], wall: [1.1, 2.6], depth: [1.4, 2.2], reach: 200 },
      speed: [0.55, 0.32],
    },
  ],
  lakes: [{ kind: 'water', x: 0, z: 125, rx: 122, rz: 62, level: 4, depth: 3.4, rim: 26 }],
  buildings: [
    ['gas_station', 190, 212, Math.PI, 17],
    ['store', 110, 220, Math.PI, 9],
    ['cabin', 60, 222, Math.PI + 0.1, 9],
    ['store', 10, 222, Math.PI, 9],
    ['cabin', -40, 218, Math.PI - 0.08, 9],
    ['barn', -110, 202, Math.PI + 0.3, 11],
    ['cabin', -150, 280, 0.2, 9],
    ['cabin', 140, 290, 0, 9],
    ['barn', -260, 250, 1.2, 11],
    ['cabin', 410, 260, -1.2, 9],
    ['cabin', 245, 165, 2.4, 9],
  ],
  pads: [
    // Lookout tower, and the Summit Vista pull-out beside the road.
    [168, -352, 22],
    [196, -344, 18],
  ],
  natural(x, z, c) {
    // Village plateau in the south rising north into the range.
    let h = 9 + 0.115 * Math.max(0, 250 - z)
    // Valley bowl around the canyon and lake keeps sightlines from the summit.
    h -= 30 * Math.exp(-(((x - 10) / 175) ** 2)) * smooth(-290, -120, z) * (1 - smooth(140, 230, z))
    // Ridges and hills.
    h += 24 * (ridged(x / 210, z / 210, 7) - 0.45) * smooth(250, -100, z)
    h += 5 * fbm(x / 70, z / 70, 3)
    // Side ranges and the high mountains to the north.
    h += 130 * smooth(390, 640, Math.abs(x - 20)) * (0.7 + 0.5 * ridged(x / 140, z / 140, 11))
    h += 230 * smooth(-400, -700, z) * (0.6 + 0.6 * ridged(x / 160, z / 160, 13))
    // Rock hill over the tunnel.
    h += 34 * Math.exp(-((Math.hypot(x - c.tunnelMid.x, z - c.tunnelMid.z) / 62) ** 2))
    // Plateau edge: cliffs down to the lowland in the south (visual only).
    h -= 90 * smooth(300, 380, z) * (1 + 0.3 * fbm(x / 50, 0, 9))
    return h
  },
  far(x, z, h) {
    // Far hills beyond the southern lowland, and a lift at the very rim.
    h += 160 * smooth(900, 2000, z) * (0.6 + 0.6 * ridged(x / 300, z / 300, 17))
    h += 120 * smooth(1700, 2600, Math.max(Math.abs(x), Math.abs(z)))
    return h
  },
  weights({ x, z, y, ny, road, river, lake }) {
    // Kept decisive (one clear winner per area) so the dithered borders in
    // the shader stay narrow instead of speckling.
    const rock = 1.2 * smooth(0.8, 0.68, ny)
    const snow = 1.1 * smooth(150, 175, y + 18 * fbm(x / 40, z / 40, 21)) * (1 - rock * 0.5)
    const sand =
      (lake < 1.22 ? 1 : 0) * (1 - rock) + (river.distance < (river.below ? 13 : 8) && y < river.level + 3 ? 0.9 : 0)
    const gravel = road > 10.5 && road < 14.5 && !(y < 40 && river.distance < 30) ? 0.9 : 0
    const forest = fbm(x / 60, z / 60, 33)
    const dirt = 0.8 * smooth(0.2, 0.3, forest) - snow
    return [0.5, dirt, rock, snow, sand, gravel]
  },
  tiles: { grass: ['grass', 'grass2'], dirt: 'dirt', rock: ['rock', 'moss'], alt: 'snow', sand: 'sand', gravel: 'gravel' },
  look: { sky: '#fbba86', fog: '#c6a8b5', fogDensity: 0.00172, skyTop: '#263f85', skyHorizon: '#ffc786' },
  night: {
    sky: 'dawn', direction: [-1, .32, .21],
    glow: [['lamp', 2.1], ['window_lit', 1.1]],
    hemisphere: ['#afc6f5', '#69597a', 1.48],
    moon: ['#ffcb8b', 2.05],
    headlights: .76,
  },
}
