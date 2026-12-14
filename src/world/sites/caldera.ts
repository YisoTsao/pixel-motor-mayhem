import type { SiteDef } from '../site'
import { fbm, ridged, smooth } from '../noise'
import { facing } from './facing'
import { calderaGates } from '../../track'
// M13 Emberfall Caldera (references/scenes/Pixel Motor Mayhem_ Volcanic
// Island Circuit.png): a volcanic island. The beach village and start in the
// south, sea cliffs with a waterfall on the west coast, lava fields in the
// north-west, the lava river canyon (crossed by the rope bridge) running
// from the summit cone down to the lava lake in the island's heart, the
// steaming crater ringed by the road under the 260 m summit, the temple
// ruins on the east plateau, the lava tunnel through the east ridge and the
// coast road back to the beach. Sea level 0.

/** Crater ringed by the road: centre, bowl radius, lava lake level. */
export const crater = { x: 168, z: -455, r: 78, lake: 64 }
/** Summit cone north of the crater: centre, height. */
export const summit = { x: 150, z: -830, h: 360 }
export const templeAt = [392, -392] as const

/** Signed distance to a rounded rectangle (negative inside). */
function rounded(x: number, z: number, x0: number, x1: number, z0: number, z1: number, r: number) {
  const qx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r,
    qz = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + r
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r
}
/** Distance outside the coast, m (negative on the island). */
export function coast(x: number, z: number) {
  const wiggle = 30 * (1 + fbm(x / 120, z / 120, 91)) + 8 * fbm(x / 40, z / 40, 92)
  return rounded(x, z, -575, 548, -1120, 428, 260) - wiggle
}
/** Normalised island radius kept for the dressing (coast at about 1). */
export const islandRadius = (x: number, z: number) => 1 + coast(x, z) / 300

/**
 * Crater distance of the course where it passes nearest (x, z) (gate
 * polyline): tells the ground beside the road whether it lies on the crater
 * side (rises to the rim) or the outer side (falls away).
 */
function roadRadius(x: number, z: number) {
  let best = Infinity,
    radius = 0
  const n = calderaGates.length
  for (let k = 0; k < n; k++) {
    const [ax, az] = calderaGates[k],
      [bx, bz] = calderaGates[(k + 1) % n],
      dx = bx - ax,
      dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    const px = ax + dx * t,
      pz = az + dz * t,
      d = (px - x) ** 2 + (pz - z) ** 2
    if (d < best) {
      best = d
      radius = Math.hypot(px - crater.x, pz - crater.z)
    }
  }
  return radius
}

const cone = (x: number, z: number) => {
  const r = Math.hypot(x - summit.x, (z - summit.z) * 0.9)
  let h = summit.h * Math.exp(-Math.pow(r / 270, 1.3))
  // Summit crater.
  h -= 34 * (1 - smooth(18, 46, r))
  // Gullies down the flanks.
  h += 7 * Math.sin(Math.atan2(z - summit.z, x - summit.x) * 11 + fbm(x / 90, z / 90, 3) * 3) * smooth(60, 200, r) * smooth(600, 300, r)
  return h
}

export const calderaSite: SiteDef = {
  grid: { x0: -760, x1: 720, z0: -900, z1: 600, step: 5 },
  collide: { x0: -600, x1: 560, z0: -640, z1: 440 },
  farRadius: 2600,
  sea: 0,
  sections: [
    { id: 1, name: 'Start', at: [-60, 362] },
    { id: 2, name: 'Cliff Pass', at: [-380, 290] },
    { id: 3, name: 'Lava Field', at: [-430, -112] },
    { id: 4, name: 'Rope Bridge', at: [-180, -300] },
    { id: 5, name: 'Crater Rim', at: [30, -385] },
    { id: 6, name: 'Volcano Temple', at: [300, -350] },
    { id: 7, name: 'Lava Tunnel', at: [395, -160] },
    { id: 8, name: 'Final Sprint', at: [468, 92] },
  ],
  bridge: (p) => p.x > -122 && p.x < -28 && p.z < -310 && p.z > -346,
  tunnel: (p) => p.x > 420 && p.z > -52 && p.z < 56,
  rivers: [
    {
      kind: 'lava',
      // Down the summit's west flank, through the canyon under the rope
      // bridge, into the lava lake in the island's heart.
      points: [
        [40, -800, 190],
        [-25, -735, 150],
        [-78, -640, 104],
        [-92, -530, 66],
        [-82, -420, 40],
        [-75, -330, 32],
        [-70, -240, 27],
        [-62, -150, 23.5],
        [-50, -95, 22.2],
      ],
      half: [5, 6, 9],
      canyon: { half: [6, 8], wall: [1.4, 1.4], depth: [1.2, 1.2], reach: 150 },
      speed: [0.25, 0.2],
    },
    {
      kind: 'water',
      // Spring pool on the cliff top west of the Cliff Pass; the stream
      // runs to the cliff edge and falls into the sea cove.
      points: [
        [-522, 40, 33],
        [-574, 44, 32.4],
        [-604, 46, 0.8],
        [-650, 50, 0],
      ],
      lip: 1,
      half: [4.2, 6, 8],
      canyon: { half: [3.5, 6], wall: [1.2, 2], depth: [1, 1.5], reach: 50 },
      speed: [0.55, 0.3],
      shelf: false,
    },
    {
      kind: 'lava',
      // Down the summit's east flank to the sea (seen from the temple).
      points: [
        [250, -800, 200],
        [330, -720, 140],
        [420, -640, 88],
        [500, -565, 40],
        [565, -525, 6],
        [640, -500, 0.2],
      ],
      half: [4, 4, 6],
      canyon: { half: [5, 6], wall: [1.4, 1.4], depth: [1, 1], reach: 90 },
      speed: [0.25, 0.22],
    },
  ],
  lakes: [
    { kind: 'lava', x: -40, z: -60, rx: 118, rz: 86, level: 22, depth: 3, rim: 22 },
    { kind: 'lava', x: crater.x, z: crater.z, rx: 44, rz: 40, level: crater.lake, depth: 3, rim: 26 },
    // Lava pools beside the Lava Field S-bends, and the spring pond.
    { kind: 'lava', x: -415, z: -205, rx: 24, rz: 18, level: 40, depth: 2, rim: 14 },
    { kind: 'lava', x: -250, z: -228, rx: 26, rz: 20, level: 46, depth: 2, rim: 14 },
    { kind: 'lava', x: -470, z: -175, rx: 16, rz: 14, level: 37, depth: 2, rim: 14 },
    { kind: 'water', x: -516, z: 40, rx: 11, rz: 9, level: 33, depth: 1.5, rim: 12 },
  ],
  buildings: [
    // Beach village north of the start straight, huts on the beach.
    ['beach_hut', -250, 300, facing(-250, 300), 8],
    ['stilt_hut', -205, 296, facing(-205, 296), 8],
    ['surf_cafe', -140, 300, facing(-140, 300), 11],
    ['beach_hut', -80, 302, facing(-80, 302), 8],
    ['tiki_station', 0, 296, facing(0, 296), 16],
    ['stilt_hut', 70, 300, facing(70, 300), 8],
    ['beach_hut', 130, 296, facing(130, 296), 8],
    ['stilt_hut', -120, 408, facing(-120, 408), 8],
    ['beach_hut', -40, 410, facing(-40, 410), 8],
    ['watchtower', -334, 400, 0.4, 6],
    ['watchtower', -540, -40, 1.2, 6],
    ['temple', templeAt[0], templeAt[1], facing(templeAt[0], templeAt[1]), 30],
  ],
  pads: [],
  natural(x, z, c) {
    const f = c.field(x, z)
    // Island land: rises away from the beaches toward the volcano; near the
    // road the ground follows the road's climb.
    const land =
      Math.min(6 + 0.1 * Math.max(0, 380 - z), f.y + 22) + 10 * (ridged(x / 160, z / 160, 7) - 0.4) + 3 * fbm(x / 60, z / 60, 4)
    // Basalt mesas: terraced ridges that break into dark cliffs (the poster's
    // rocky interior), kept off the road corridor and the beaches.
    const v = Math.max(0, ridged(x / 170, z / 170, 13) - 0.35) * 4.2,
      step = Math.floor(v),
      mesa = (step + smooth(0.8, 1, v - step)) * 11
    // The west coast stands high so it ends in sea cliffs.
    const west = 16 * smooth(-440, -560, x)
    const k = Math.exp(-((f.d / 120) ** 2))
    const mesaAt = smooth(80, 170, f.d) * smooth(300, 200, z) * smooth(210, 260, Math.hypot(x - crater.x, z - crater.z))
    let h = land + west + mesa * mesaAt + (f.y + 2 * fbm(x / 50, z / 50, 5) - land - west) * k
    // Crater cone (2026-12-11): the road climbs its flank to the rim and the
    // land falls away on both sides, so the climb reads as going up the
    // volcano. Outer flank ≈ 0.32 down from the 106 m rim, gullied; next
    // to the road the ground sits just under it and falls off.
    const r = Math.hypot(x - crater.x, z - crater.z)
    const coneW = smooth(470, 330, r)
    if (coneW > 0) {
      const flank = 106 - Math.max(0, r - 118) * 0.32 + 7 * (ridged(x / 70, z / 70, 17) - 0.5) * smooth(125, 190, r)
      // Outer side of the road: the slope falls away, so the climb looks
      // out over the island. Crater side: up toward the rim (capped by the
      // cone), a cut bank only where the cone stands higher.
      const outer = r > roadRadius(x, z)
      const target = outer
        ? Math.max(flank - 45, Math.min(flank, f.y + 1 - f.d * 0.45))
        : Math.min(flank, f.y + 1 + f.d * 0.55)
      h += (target - h) * coneW
    }
    // Summit cone; the road cuts into its lower flank.
    h = Math.max(h, cone(x, z))
    // Rim: inside the rim road the ground falls toward the bowl.
    if (r < 118) h = Math.min(h, f.y + 2.5 - Math.max(0, 108 - r) * 0.6)
    if (r < crater.r + 20) {
      const bowl = crater.lake - 3 + (h - crater.lake + 3) * Math.pow(smooth(crater.r * 0.42, crater.r + 20, r), 1.3)
      h = Math.min(h, bowl)
    }
    // Basalt ridge over the Lava Tunnel.
    h += 26 * Math.exp(-((Math.hypot(x - c.tunnelMid.x, z - c.tunnelMid.z) / 60) ** 2))
    // Coast: black sand beaches in the south, sea cliffs elsewhere.
    const d = coast(x, z)
    const beach = smooth(-60, 180, x) * smooth(150, 300, z) + smooth(-300, -360, x) * smooth(330, 420, z)
    h += (2.2 - h) * smooth(-70 - 40 * beach, -8, d) * beach
    h += (-18 + 4 * fbm(x / 120, z / 120, 8) - h) * smooth(-6, 6, d)
    return h
  },
  far(x, z, h) {
    // Two islands on the horizon.
    for (const [ix, iz, s, top] of [
      [1600, -700, 340, 150],
      [-1700, 300, 300, 110],
      [900, 1500, 260, 90],
    ])
      h = Math.max(h, -18 + (top + 18) * Math.exp(-((Math.hypot(x - ix, z - iz) / s) ** 2)) * (0.8 + 0.4 * ridged(x / 200, z / 200, 7)))
    return h
  },
  weights({ x, z, y, ny, road, river, lake }) {
    const rock = 1.2 * smooth(0.78, 0.62, ny)
    const sand = y < 3.4 ? 1.1 * (1 - rock) : 0
    // Cooled lava fields along the flows, round the lakes, the crater bowl
    // and streaks down the summit (the cracks glow in the tile).
    const rc = Math.hypot(x - crater.x, z - crater.z)
    const rs = Math.hypot(x - summit.x, z - summit.z)
    const streak = smooth(0.45, 0.7, Math.abs(Math.sin(Math.atan2(z - summit.z, x - summit.x) * 9 + fbm(x / 70, z / 70, 41) * 2))) * smooth(95, 140, y)
    const field = smooth(-0.05, 0.2, fbm(x / 80, z / 80, 43)) * smooth(-120, -260, z) * smooth(-150, -420, x)
    // Glowing lava streaks down the crater cone too (2026-12-11).
    const coneStreak =
      smooth(0.6, 0.8, Math.abs(Math.sin(Math.atan2(z - crater.z, x - crater.x) * 9 + fbm(x / 50, z / 50, 45) * 2.5))) *
      smooth(260, 150, rc) * smooth(crater.r, crater.r + 30, rc)
    const crust =
      (river.kind === 'lava' && river.distance < 34 ? 1.15 : 0) + (lake < 1.45 ? 1.15 : 0) + (rc < crater.r ? 0.7 : 0) +
      streak * 1.2 + field * 0.9 + (rs < 60 ? 1.2 : 0) + coneStreak * 1.1
    // Yellow stone and sand low down (2026-12-11: was jungle green), grey
    // ash and cinders up both cones.
    const height = y + 8 * fbm(x / 50, z / 50, 21)
    const ash =
      0.95 * smooth(70, 95, height) + 0.5 * smooth(0.1, 0.3, fbm(x / 70, z / 70, 33)) * smooth(45, 70, height) +
      0.8 * smooth(330, 160, rc)
    const gravel = road > 10.5 && road < 14.5 ? 0.9 : 0
    return [0.55 - 0.35 * smooth(70, 100, height), ash - crust * 0.3, rock, crust, sand, gravel]
  },
  bridgeDeck: 'planks',
  tiles: {
    // Ground base: yellow flagstone and sand (≈ 90 % stone and volcano, no
    // jungle floor).
    grass: ['coastal_rock', 'sand'],
    dirt: 'ash',
    rock: ['basalt', 'basalt_top'],
    alt: 'lava_crust',
    sand: 'black_sand',
    gravel: 'cinder',
  },
  look: { sky: '#b44341', fog: '#9c5361', fogDensity: 0.00104, skyTop: '#241641', skyHorizon: '#ff6a34' },
  night: {
    sky: 'sunset', direction: [-1, .18, .33],
    glow: [['lamp', 1.6], ['window_lit', 1.45], ['lava', 1.45], ['crystal', .8]],
    hemisphere: ['#a39ac9', '#92473f', 1.32],
    moon: ['#ff985c', 1.68],
    headlights: 1.14,
  },
}
