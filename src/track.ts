import { CatmullRomCurve3, Vector3 } from 'three'
/** Courses: M01 is the home fairgrounds, the others load by URL (?track=). */
export type TrackId = 'motorville' | 'pinewood' | 'harbor' | 'caldera' | 'moonlit'
export const tracks: Record<TrackId, { code: string; name: string; event: string }> = {
  motorville: { code: 'M01', name: 'Motorville Fairgrounds', event: 'Motorville Grand Prix' },
  pinewood: { code: 'M11', name: 'Pinewood Summit', event: 'Pinewood Summit Mountain GP' },
  harbor: { code: 'M12', name: 'Saltwater Harbor', event: 'Saltwater Harbor Coastal GP' },
  caldera: { code: 'M13', name: 'Emberfall Caldera', event: 'Emberfall Caldera Volcano GP' },
  moonlit: { code: 'M14', name: 'Moonlit Pass', event: 'Moonlit Pass Night Downhill' },
}
export const trackIds = Object.keys(tracks) as TrackId[]
const requested =
  typeof location !== 'undefined' ? new URLSearchParams(location.search).get('track') : null
export const trackId: TrackId =
  requested && requested in tracks ? (requested as TrackId) : 'motorville'
export const motorville = trackId === 'motorville'
/**
 * M11 Pinewood Summit (2026-12-05, references/scenes/Pinewood Summit
 * Mountain Circuit Map.png): the first course with a true 3D road. It is a
 * circuit for the race rules (pit lane, gates, bots) but builds its own
 * terrain, road mesh and colliders in src/world/.
 */
export const pinewood = trackId === 'pinewood'
/**
 * M12 Saltwater Harbor and M13 Emberfall Caldera (2026-12-06) reuse the M11
 * 3D world system (src/world/): terrain, 3D road, pixel atlas, Blender kit.
 */
export const harbor = trackId === 'harbor'
export const caldera = trackId === 'caldera'
/**
 * M14 Moonlit Pass (2026-12-10): a mountain pass at night, after Japanese
 * touge roads such as Gunma Route 33 up Mt. Haruna (crater lake at the top,
 * hairpin ladders, cedar forest, an onsen town at the foot). The layout is
 * original. Same 3D world system as M11–M13, lit by moon and lamps.
 */
export const moonlit = trackId === 'moonlit'
/** Every course but M01 runs the touring rules (pit lane, gates, bots). */
export const circuit = !motorville
/** Surface beside the road on each circuit. */
const circuitVerge: Partial<Record<TrackId, 'grass' | 'dirt'>> = {
  pinewood: 'grass',
  harbor: 'grass',
  caldera: 'dirt',
  moonlit: 'grass',
}
export const circuitGates: Partial<Record<TrackId, number[][]>> = {}
/** Comic sky colours (overhead, horizon) per circuit. */
export const circuitSky: Partial<Record<TrackId, [string, string]>> = {
  pinewood: ['#2f86d6', '#cfe8f2'],
  harbor: ['#2c7fd0', '#d6ecf5'],
  caldera: ['#5d7fc4', '#f4c69a'],
  moonlit: ['#060b1f', '#1d3460'],
}
/**
 * M11 centreline gates [x, z, elevation]; +z is south (toward the reference
 * map's viewer). Sections follow the reference: 1 Start / Village (south),
 * 2 Forest Climb (west), 3 Hairpin Cliffs (north-west), 4 Waterfall Bridge
 * (over the canyon), 5 Summit Vista, 6 Tunnel, 7 Downhill Run (east, esses),
 * 8 Final Stretch along the village into the pit straight. Elevations
 * between anchor gates were spread by arc length so grades stay even.
 */
export const pinewoodGates = [
  [-60, 250, 8],
  [-170, 228, 9],
  [-250, 170, 14],
  [-275, 90, 19.1],
  [-250, 20, 23.7],
  [-290, -40, 28.1],
  [-260, -100, 32.3],
  [-190, -120, 36.7],
  [-140, -150, 40.4],
  [-175, -185, 43.5],
  [-250, -180, 48],
  [-300, -210, 51.7],
  [-270, -255, 55.1],
  [-190, -250, 60],
  [-110, -235, 62],
  [-50, -232, 63],
  [10, -230, 64],
  [70, -250, 69.5],
  [120, -300, 75.7],
  [190, -320, 82],
  [250, -290, 81],
  [290, -230, 78],
  [320, -160, 74],
  [300, -100, 66.9],
  [350, -50, 59],
  [360, 10, 52.1],
  [300, 40, 44.6],
  [250, 80, 37.5],
  [280, 130, 30.8],
  [350, 150, 22.7],
  [360, 200, 16.8],
  [300, 235, 9],
  [220, 245, 8],
  [80, 252, 8],
]
/**
 * M12 Saltwater Harbor centreline [x, z, elevation], laid out from
 * references/scenes/Saltwater Harbor Racing Map Poster.png (north up, the
 * poster's viewer in the south). Lap order: 1 Start / Town (west along the
 * south quay, north through the town), 2 Harbor Docks (along the west quay
 * under the cranes), 3 Industrial Zone (round the warehouse block), 4 Bridge
 * Crossing (red truss bridge over the harbour mouth), 5 Lighthouse Climb (up
 * the east headland), 6 Cliffside Curve (switchbacks down the sea cliffs),
 * 7 Seawall Run (on the breakwater between basin and open sea), 8 Final
 * Corner into the pit straight. Sea level 0.
 */
export const harborGates = [
  [20, 160, 3],
  [-100, 160, 3],
  [-210, 152, 4.4],
  [-285, 112, 5.5],
  [-310, 40, 6.5],
  [-280, -20, 7],
  [-200, -40, 5.7],
  [-120, -24, 4.3],
  [-62, -60, 3.2],
  [-60, -130, 3.2],
  [-90, -175, 3.2],
  [-180, -170, 4.2],
  [-245, -215, 5.1],
  [-230, -290, 6],
  [-150, -315, 8.5],
  [-60, -300, 11.2],
  [20, -286, 13.6],
  [100, -284, 17.1],
  [180, -284, 20.6],
  [262, -284, 24.2],
  [330, -305, 28.3],
  [365, -360, 32],
  [425, -395, 36],
  [490, -370, 40],
  [515, -305, 44],
  [495, -248, 39.4],
  [445, -218, 35],
  [408, -165, 30],
  [428, -112, 25.7],
  [498, -118, 20.4],
  [526, -72, 16.3],
  [500, -22, 12],
  [482, 32, 9.2],
  [482, 92, 6.3],
  [462, 136, 4],
  [420, 165, 3.4],
  [330, 165, 3],
  [180, 162, 3],
]



/**
 * M13 Emberfall Caldera centreline [x, z, elevation], laid out from
 * references/scenes/Pixel Motor Mayhem_ Volcanic Island Circuit.png (north
 * up, the poster's viewer in the south). 1 Start (beach village, west along
 * the south shore), 2 Cliff Pass (north up the west sea cliffs past the
 * waterfall and watchtower), 3 Lava Field (S-bends across the north-west
 * flows), 4 Rope Bridge (over the lava river canyon), 5 Crater Rim (round
 * the steaming crater under the summit cone), 6 Volcano Temple (the ruins
 * on the east plateau), 7 Lava Tunnel (through the east ridge), 8 Final
 * Sprint (down the coast into the pit straight). Sea level 0.
 */
export const calderaGates = [
  [-60, 362, 4],
  [-180, 358, 4],
  [-290, 340, 5],
  [-380, 290, 10.7],
  [-432, 222, 15.4],
  [-470, 150, 19.9],
  [-452, 76, 24.1],
  [-490, 2, 28.7],
  [-468, -62, 32.4],
  [-430, -112, 35.8],
  [-360, -140, 40],
  [-328, -200, 43.6],
  [-345, -258, 46.8],
  [-300, -304, 50.2],
  [-230, -312, 53.9],
  [-180, -300, 56.6],
  [-120, -322, 60],
  [-30, -338, 62],
  [30, -385, 66.9],
  [50, -470, 72.6],
  [100, -545, 78.4],
  [185, -565, 84],
  [262, -515, 77.3],
  [278, -430, 71],
  [300, -350, 64.9],
  [370, -300, 58.6],
  [425, -230, 52.1],
  [395, -160, 46.5],
  [432, -80, 40.1],
  [445, 10, 33.4],
  [468, 92, 27.2],
  [442, 152, 22.4],
  [474, 214, 17.3],
  [445, 282, 11.9],
  [365, 332, 5],
  [235, 352, 4],
  [100, 360, 4],
]


/**
 * M14 Moonlit Pass centreline [x, z, elevation] (+z south). Lap order:
 * 1 Summit Lake (start, west along the crater lake's south shore), 2 Shrine
 * Gate (the pass at the lake's west end), 3 Hairpin Ladder (four stacked
 * switchbacks down the west face, about 5 %), 4 Cedar Esses, 5 Gorge Bridge
 * (over the stream below the falls), 6 Onsen Town (the lantern street at the
 * foot, 22 m), 7 Skyline Climb (east side, one switchback pair and the
 * tunnel, 7.5 %), 8 Lakeside Run (back along the lake into the pit
 * straight). Elevations between anchors spread by arc length.
 */
export const moonlitGates = [
  [0, -185, 100], [-110, -188, 100], [-200, -200, 100], [-275, -185, 98.2], [-315, -150, 97],
  [-300, -118, 95.2], [-230, -112, 91.5], [-175, -112, 88.7], [-150, -100, 87.3], [-145, -84, 86.4],
  [-160, -70, 85.3], [-210, -64, 82.7], [-280, -60, 79.1], [-330, -55, 76.5], [-355, -42, 75.1],
  [-358, -24, 74.1], [-340, -12, 73], [-290, -6, 70.4], [-220, 0, 66.8], [-170, 5, 64.2],
  [-147, 20, 62.8], [-148, 38, 61.8], [-168, 50, 60.6], [-220, 56, 57.9], [-290, 62, 54.3],
  [-335, 70, 51.9], [-358, 86, 50.5], [-352, 104, 49.5], [-325, 114, 48],
  [-270, 140, 45.9], [-210, 165, 43.7], [-150, 160, 41.7], [-95, 190, 39.6], [-40, 195, 37.7], [0, 225, 36],
  [45, 238, 34.5], [95, 240, 33],
  [150, 262, 30.5], [220, 272, 27.4], [290, 270, 24.4], [345, 258, 22],
  [400, 230, 26.6], [455, 185, 31.9], [505, 125, 37.7], [530, 60, 42.9], [520, 0, 47.5], [480, -35, 51.4],
  [425, -45, 55.6], [392, -65, 58.5], [395, -92, 60.5], [430, -108, 63.4], [500, -112, 68.6], [565, -125, 73.6],
  [605, -172, 78.2], [592, -232, 82.8], [548, -262, 86.7], [482, -262, 91.7], [430, -236, 96],
  [330, -212, 97.3], [220, -196, 98.6], [110, -186, 100],
]

circuitGates.pinewood = pinewoodGates.map(([x, z]) => [x, z])
circuitGates.harbor = harborGates.map(([x, z]) => [x, z])
circuitGates.caldera = calderaGates.map(([x, z]) => [x, z])
circuitGates.moonlit = moonlitGates.map(([x, z]) => [x, z])
/** Courses with a true 3D road and terrain (src/world/), keyed by track. */
export const worldGates: Partial<Record<TrackId, number[][]>> = {
  pinewood: pinewoodGates,
  harbor: harborGates,
  caldera: calderaGates,
  moonlit: moonlitGates,
}
export const world3d = trackId in worldGates
/** Grand Prix-only courses that are left by reloading back to M01. */
export const touring = !motorville
/**
 * Road surface height at (x, z). Only the 3D courses need x; M01 is flat,
 * so older callers may pass z alone.
 */
export const roadHeight = (z: number, x = 0) => (world3d ? worldHeight(x, z) : 0)
const gatesFor = (id: TrackId) =>
  circuitGates[id] ?? [
    [-75, 75],
    [-110, 40],
    [-105, -50],
    [-65, -85],
    [35, -85],
    [105, -50],
    [110, 15],
    [75, 75],
    [15, 92],
  ]
export const gates = gatesFor(trackId)

export function coursePreview(id: TrackId) {
  const curve = new CatmullRomCurve3(
    worldGates[id]?.map(([x, z, y]) => new Vector3(x, y, z)) ??
      gatesFor(id).map(([x, z]) => new Vector3(x, 0, z)),
    true,
  )
  const points = curve.getPoints(200), heights = points.map((p) => p.y)
  return { points, length: curve.getLength(), relief: Math.max(...heights) - Math.min(...heights) }
}
export const route = new CatmullRomCurve3(
  gates.map(([x, z]) => new Vector3(x, 0, z)),
  true,
)
export const line = route.getSpacedPoints(300).slice(0, -1)
export const start = line[0]
export const heading = (i: number) =>
  Math.atan2(line[(i + 1) % line.length].x - line[i].x, line[(i + 1) % line.length].z - line[i].z)
// Cache the candidate centreline segments for each 12 m square. The nearest
// point to the square centre plus its diagonal bounds all possible winners.
const buckets = new Map<number, number[]>()
export function nearby(x: number, z: number) {
  const ix = Math.floor(x / 12),
    iz = Math.floor(z / 12),
    key = ix * 10000 + iz
  let candidates = buckets.get(key)
  if (!candidates) {
    const cx = (ix + 0.5) * 12,
      cz = (iz + 0.5) * 12
    const distances = line.map((p) => Math.hypot(cx - p.x, cz - p.z)),
      max = Math.min(...distances) + 12 * Math.SQRT2
    candidates = distances.flatMap((d, i) => (d <= max ? [i] : []))
    buckets.set(key, candidates)
  }
  let best = Infinity,
    index = 0
  for (const i of candidates) {
    const p = line[i],
      d = (x - p.x) ** 2 + (z - p.z) ** 2
    if (d < best) {
      best = d
      index = i
    }
  }
  return { index, distance: Math.sqrt(best) }
}
export const pitEntry = 261,
  pitPick = 279,
  pitExit = 297
export function pitOffset(index: number, lane: number) {
  const blend = Math.max(0, Math.min(1, (index - pitEntry) / 9, (pitExit - index) / 9))
  return -(9.1 + lane * 3.25) * blend
}
export function trackPoint(index: number, offset: number) {
  const p = line[index],
    a = heading(index)
  return new Vector3(p.x + Math.cos(a) * offset, 0, p.z - Math.sin(a) * offset)
}
export function offsetAt(x: number, z: number, index: number) {
  const p = line[index],
    a = heading(index)
  return (x - p.x) * Math.cos(a) - (z - p.z) * Math.sin(a)
}
export function trackSurface(x: number, z: number) {
  // The fixtures lab sits east of the flat courses (x > 350); the 3D courses
  // run there themselves.
  if (x > 350 && !world3d)
    return Math.abs(x - 420) < 8.5 || Math.abs(Math.abs(x - 420) - 21) < 5.5
      ? ('road' as const)
      : ('grass' as const)
  const { index, distance } = nearby(x, z)
  if (distance < 7) return 'road' as const
  const side = offsetAt(x, z, index)
  if (index >= pitEntry && index <= pitExit && side <= 0 && side >= pitOffset(index, 2) - 1.65)
    return 'road' as const
  if (circuit) return circuitVerge[trackId]!
  if (x > -107 && x < 110 && z < -47 && z > -75 && branchProjection(x, z).distance < 3.7)
    return 'dirt' as const
  for (const [idx, bx, bz] of dirtLinks) {
    const a = line[idx],
      dx = bx - a.x,
      dz = bz - a.z,
      t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
    if ((a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2 < 3.25 ** 2) return 'dirt' as const
  }
  if (Math.abs(x) < 27 && Math.abs(z + 32) < 5) return 'dirt' as const
  return 'grass' as const
}

export const dirtLinks = [
  [70, -20, -29],
  [143, 20, -32],
  [195, 20, -32],
  [256, 36, 24],
]
export function nearestGateIndices() {
  const indices = gates.map(([x, z]) => nearby(x, z).index)
  // The pit shares the sector between pit entry and the finish.
  return touring ? indices.filter((index) => index < pitEntry - 7) : indices
}

// B–E dirt chord. Logical C/D checkpoints correspond to the two interior bends.
export const shortcut = [line[70], new Vector3(-61, 0, -61), new Vector3(33, 0, -54), line[161]]
export function branchProjection(x: number, z: number) {
  let best = Infinity,
    along = 0,
    segment = 0,
    fraction = 0,
    total = 0
  for (let i = 0; i < shortcut.length - 1; i++) {
    const a = shortcut[i],
      b = shortcut[i + 1],
      dx = b.x - a.x,
      dz = b.z - a.z,
      length = Math.hypot(dx, dz)
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (length * length))),
      d = (a.x + t * dx - x) ** 2 + (a.z + t * dz - z) ** 2
    if (d < best) {
      best = d
      along = total + t * length
      segment = i
      fraction = t
    }
    total += length
  }
  return { distance: Math.sqrt(best), along, segment, fraction, total }
}
export function branchPoint(metres: number) {
  for (let i = 0; i < shortcut.length - 1; i++) {
    const a = shortcut[i],
      b = shortcut[i + 1],
      len = a.distanceTo(b)
    if (metres <= len) return a.clone().lerp(b, Math.max(0, metres / len))
    metres -= len
  }
  return line[164]
}
export const branchGates = [1, 2].map((i) => ({
  p: shortcut[i],
  a: Math.atan2(shortcut[i].x - shortcut[i - 1].x, shortcut[i].z - shortcut[i - 1].z),
}))

// 3D course elevation: each centreline point takes the height of the nearest point
// on the 3D gate curve, then three smoothing passes keep the grade changes
// gentle (no stair steps between the 300 points). Bank leans the road into
// bends by up to 4°. Both are sampled with Catmull-Rom between points.
export const elevation: number[] = []
export const bank: number[] = []
if (world3d) {
  const curve = new CatmullRomCurve3(
      worldGates[trackId]!.map(([x, z, y]) => new Vector3(x, y, z)),
      true,
    ),
    samples = curve.getSpacedPoints(3000)
  for (const p of line) {
    let best = Infinity,
      y = 0
    for (const q of samples) {
      const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2
      if (d < best) {
        best = d
        y = q.y
      }
    }
    elevation.push(y)
  }
  const n = line.length
  for (let pass = 0; pass < 3; pass++) {
    const copy = elevation.slice()
    for (let i = 0; i < n; i++) {
      let sum = 0
      for (let k = -3; k <= 3; k++) sum += copy[(i + k + n) % n]
      elevation[i] = sum / 7
    }
  }
  for (let i = 0; i < n; i++) {
    let bend = heading((i + 2) % n) - heading((i - 2 + n) % n)
    bend = Math.atan2(Math.sin(bend), Math.cos(bend))
    const arc = line[(i + 2) % n].distanceTo(line[(i - 2 + n) % n])
    // Lean into the bend: positive bend turns toward +offset, so that side
    // drops. Slope per metre of offset, capped at tan 4°.
    bank.push(-Math.max(-0.07, Math.min(0.07, (bend / Math.max(1, arc)) * 3.2)))
  }
  for (let pass = 0; pass < 2; pass++) {
    const copy = bank.slice()
    for (let i = 0; i < n; i++)
      bank[i] = (copy[(i - 2 + n) % n] + copy[(i - 1 + n) % n] + copy[i] + copy[(i + 1) % n] + copy[(i + 2) % n]) / 5
  }
}
/** Catmull-Rom sample of a closed per-point profile at fractional index s. */
export function profileAt(values: readonly number[], s: number) {
  const n = values.length,
    i = Math.floor(s),
    t = s - i,
    p0 = values[(i - 1 + n * 2) % n],
    p1 = values[(i + n) % n],
    p2 = values[(i + 1) % n],
    p3 = values[(i + 2) % n]
  return (
    0.5 *
    (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
  )
}
/** Fractional centreline index of (x, z) and its signed offset. */
export function trackCoord(x: number, z: number) {
  const n = line.length,
    { index } = nearby(x, z)
  let best = Infinity,
    s = index,
    offset = 0
  for (const a of [(index - 1 + n) % n, index]) {
    const p = line[a],
      q = line[(a + 1) % n],
      dx = q.x - p.x,
      dz = q.z - p.z,
      len2 = dx * dx + dz * dz,
      t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / len2)),
      ex = p.x + dx * t - x,
      ez = p.z + dz * t - z,
      d = ex * ex + ez * ez
    if (d < best) {
      best = d
      s = a + t
      offset = ((x - p.x) * dz - (z - p.z) * dx) / Math.sqrt(len2)
    }
  }
  // Same sign as offsetAt: + is toward (cos a, -sin a).
  return { s: s % n, offset }
}
/** 3D course road height at (x, z), including bank across the road. */
export function worldHeight(x: number, z: number) {
  const { s, offset } = trackCoord(x, z)
  return profileAt(elevation, s) + profileAt(bank, s) * Math.max(-11, Math.min(11, offset))
}
/** World limits past which a car is recovered. */
export const bounds = pinewood
  ? { x: 430, z: 390 }
  : harbor
  ? { x: 600, z: 480 }
  : caldera
  ? { x: 580, z: 640 }
  : moonlit
  ? { x: 700, z: 420 }
  : { x: 170, z: 145 }
/** Centreline spacing, m (300 points per lap on every course). */
export const spacing = route.getLength() / 300

/** Distance along a polyline and the nearest point on it. */
export function polyProjection(points: readonly Vector3[], x: number, z: number) {
  let best = Infinity,
    along = 0,
    total = 0
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1],
      dx = b.x - a.x,
      dz = b.z - a.z,
      length = Math.hypot(dx, dz)
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (length * length))),
      d = (a.x + t * dx - x) ** 2 + (a.z + t * dz - z) ** 2
    if (d < best) {
      best = d
      along = total + t * length
    }
    total += length
  }
  return { distance: Math.sqrt(best), along, total }
}
export function polyPoint(points: readonly Vector3[], metres: number) {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1],
      len = a.distanceTo(b)
    if (metres <= len) return a.clone().lerp(b, Math.max(0, metres / len))
    metres -= len
  }
  return points[points.length - 1].clone()
}
