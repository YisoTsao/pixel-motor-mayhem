import { CatmullRomCurve3, Vector3 } from 'three'
/** Courses: M01 is the home fairgrounds, the others load by URL (?track=). */
export type TrackId =
  | 'motorville'
  | 'cactus'
  | 'seabreeze'
  | 'metro'
  | 'alpine'
  | 'jungle'
  | 'airfield'
  | 'pier'
  | 'maple'
  | 'works'
  | 'pinewood'
  | 'harbor'
  | 'caldera'
export const tracks: Record<TrackId, { code: string; name: string; event: string }> = {
  motorville: { code: 'M01', name: 'Motorville Fairgrounds', event: 'Motorville Grand Prix' },
  cactus: { code: 'M02', name: 'Cactus County', event: 'Cactus County Mountain GP' },
  seabreeze: { code: 'M03', name: 'Seabreeze Boardwalk', event: 'Seabreeze Boardwalk GP' },
  metro: { code: 'M04', name: 'Neon Bay City', event: 'Neon Bay City Street GP' },
  alpine: { code: 'M05', name: 'Frostpeak Pass', event: 'Frostpeak Pass Alpine GP' },
  jungle: { code: 'M06', name: 'Volcano Isle', event: 'Volcano Isle Jungle GP' },
  airfield: { code: 'M07', name: 'Skyway Airfield', event: 'Skyway Airfield Speed GP' },
  pier: { code: 'M08', name: 'Rocket Pier', event: 'Rocket Pier Fun Fair GP' },
  maple: { code: 'M09', name: 'Maple Ridge', event: 'Maple Ridge Autumn GP' },
  works: { code: 'M10', name: 'Wrenchworks', event: 'Wrenchworks Factory GP' },
  pinewood: { code: 'M11', name: 'Pinewood Summit', event: 'Pinewood Summit Mountain GP' },
  harbor: { code: 'M12', name: 'Saltwater Harbor', event: 'Saltwater Harbor Coastal GP' },
  caldera: { code: 'M13', name: 'Emberfall Caldera', event: 'Emberfall Caldera Volcano GP' },
}
export const trackIds = Object.keys(tracks) as TrackId[]
const requested =
  typeof location !== 'undefined' ? new URLSearchParams(location.search).get('track') : null
export const trackId: TrackId =
  requested && requested in tracks ? (requested as TrackId) : 'motorville'
export const motorville = trackId === 'motorville'
export const mountain = trackId === 'cactus'
export const seabreeze = trackId === 'seabreeze'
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
 * M04–M07 (2026-12-05): flat full-length circuits built by circuits.ts. They
 * share the touring rules (pit lane, no shortcut or crossing) and are longer,
 * with straights where the cars reach about 200 km/h.
 */
export const circuit = !motorville && !mountain && !seabreeze
/** Surface beside the road on each circuit. */
const circuitVerge: Partial<Record<TrackId, 'grass' | 'dirt'>> = {
  metro: 'grass',
  alpine: 'dirt',
  jungle: 'dirt',
  airfield: 'grass',
  pier: 'dirt',
  maple: 'grass',
  works: 'dirt',
  pinewood: 'grass',
  harbor: 'grass',
  caldera: 'dirt',
}
export const circuitGates: Partial<Record<TrackId, number[][]>> = {
  // Downtown blocks and the bay boulevard: square corners, one long avenue.
  metro: [
    [-200, -120],
    [-60, -130],
    [60, -130],
    [180, -120],
    [210, -60],
    [200, 20],
    [150, 40],
    [100, 30],
    [60, 70],
    [70, 130],
    [20, 150],
    [-80, 150],
    [-170, 140],
    [-210, 80],
    [-220, -30],
  ],
  // Around a frozen lake and through the pines: long flowing esses.
  alpine: [
    [0, -200],
    [120, -190],
    [220, -140],
    [260, -40],
    [230, 40],
    [160, 60],
    [120, 120],
    [150, 190],
    [80, 240],
    [-20, 220],
    [-80, 160],
    [-160, 170],
    [-240, 120],
    [-250, 20],
    [-200, -80],
    [-120, -150],
  ],
  // Beach front, jungle hairpins and the lava-rock climb under the volcano.
  jungle: [
    [-180, -60],
    [-120, -150],
    [-20, -170],
    [60, -120],
    [90, -40],
    [160, -30],
    [220, -90],
    [270, -20],
    [240, 80],
    [150, 120],
    [60, 100],
    [0, 160],
    [-90, 170],
    [-170, 120],
    [-220, 40],
  ],
  // Two runways joined by hairpins and a hangar chicane: the fastest course.
  airfield: [
    [-300, -40],
    [-100, -60],
    [100, -60],
    [280, -50],
    [320, 0],
    [290, 50],
    [150, 40],
    [80, 90],
    [0, 60],
    [-80, 90],
    [-160, 50],
    [-280, 60],
    [-330, 20],
  ],
  // M08 1950s space-age fun pier: the sea to the north, rides along the loop.
  pier: [
    [-300, -40],
    [-120, -70],
    [40, -60],
    [180, -90],
    [280, -40],
    [300, 50],
    [220, 110],
    [120, 90],
    [60, 160],
    [-40, 170],
    [-110, 110],
    [-200, 140],
    [-300, 90],
    [-330, 20],
  ],
  // M09 autumn hill road: hairpins around a lookout, a barn and a covered bridge.
  maple: [
    [-235, -50],
    [-101, -76],
    [0, -143],
    [101, -151],
    [168, -92],
    [118, -34],
    [176, 25],
    [244, 76],
    [185, 160],
    [84, 126],
    [17, 168],
    [-67, 126],
    [-25, 50],
    [-126, 34],
    [-193, 92],
    [-269, 34],
  ],
  // M10 factory district: square blocks, a long loading-dock straight.
  works: [
    [-270, -45],
    [-108, -54],
    [36, -54],
    [144, -135],
    [252, -117],
    [270, -18],
    [198, 36],
    [216, 126],
    [117, 171],
    [27, 108],
    [-54, 162],
    [-162, 135],
    [-189, 54],
    [-288, 36],
  ],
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




circuitGates.pinewood = pinewoodGates.map(([x, z]) => [x, z])
circuitGates.harbor = harborGates.map(([x, z]) => [x, z])
circuitGates.caldera = calderaGates.map(([x, z]) => [x, z])
/** Courses with a true 3D road and terrain (src/world/), keyed by track. */
export const worldGates: Partial<Record<TrackId, number[][]>> = {
  pinewood: pinewoodGates,
  harbor: harborGates,
  caldera: calderaGates,
}
export const world3d = trackId in worldGates
/** Grand Prix-only courses that are left by reloading back to M01. */
export const touring = !motorville
/**
 * Road surface height at (x, z). Only the 3D courses need x; the M02 slope
 * is a plane along z, so older callers may pass z alone.
 */
export const roadHeight = (z: number, x = 0) =>
  mountain ? 15 + 0.085 * z : world3d ? worldHeight(x, z) : 0
// M03 runs counter-clockwise along the harbour front (north, z ≈ 90) and
// back through the warehouse district; the sea starts at seaLine.
export const seaLine = 140
const gatesFor = (id: TrackId) => circuitGates[id] ?? (id === 'seabreeze'
    ? [
        [-108, 83],
        [-157, 31],
        [-143, -44],
        [-91, -94],
        [-28, -75],
        [40, -100],
        [116, -80],
        [152, -14],
        [127, 56],
        [57, 99],
        [-23, 107],
      ]
    : id === 'cactus'
      ? [
          [-62, 80],
          [-116, 48],
          [-125, -40],
          [-92, -89],
          [-44, -78],
          [-25, -36],
          [13, -25],
          [44, -78],
          [96, -84],
          [127, -40],
          [115, 5],
          [64, 24],
          [84, 66],
          [49, 94],
          [-7, 80],
        ]
      : [
          [-75, 75],
          [-110, 40],
          [-105, -50],
          [-65, -85],
          [35, -85],
          [105, -50],
          [110, 15],
          [75, 75],
          [15, 92],
        ])
export const gates = gatesFor(trackId)

export function coursePreview(id: TrackId) {
  const curve = new CatmullRomCurve3(
    worldGates[id]?.map(([x, z, y]) => new Vector3(x, y, z)) ??
      gatesFor(id).map(([x, z]) => new Vector3(x, id === 'cactus' ? 15 + 0.085 * z : 0, z)),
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
  if (mountain) return 'dirt' as const
  if (feature && crossing && polyProjection(crossing.bypass, x, z).distance < 4.6) return feature.surface
  // M07 runway apron beside the main straight is paved.
  if (trackId === 'airfield' && Math.abs(z + 78) < 30 && Math.abs(x) < 330) return 'road' as const
  if (circuit) return circuitVerge[trackId]!
  // M03: beach sand toward the sea, coastal turf inland.
  if (seabreeze) return z > 70 ? ('dirt' as const) : ('grass' as const)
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
  // The pit and bypass share the sector between pit entry and the finish,
  // and a crossing bypass shares the sector between its fork and merge.
  return touring
    ? indices.filter(
        (index) =>
          index < pitEntry - 7 && !(crossing && index > crossing.fork && index < crossing.merge),
      )
    : indices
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
  : circuit
  ? { x: 345, z: 290 }
  : seabreeze
    ? { x: 215, z: 175 }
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

// Timed crossings: a stretch of the main road that a barrier closes on a
// cycle (M03 lift bridge), with an always-open bypass so the route is never
// fully blocked. Gates never sit between the fork and the merge.
export interface CrossingLayout {
  /** First and last line index of the closable stretch. */
  span: [number, number]
  /** Line indices where the bypass leaves and rejoins the road. */
  fork: number
  merge: number
  bypass: Vector3[]
}
function spanWhere(test: (p: Vector3) => boolean): [number, number] {
  const hits = line.flatMap((p, i) => (test(p) ? [i] : []))
  return [Math.min(...hits), Math.max(...hits)]
}
/** M03 harbour inlet: water from the marina (south) to the sea (north). */
export const canal = { x: 22, half: 8, south: 60, marina: [6, 46, 60, 92] as const }
const inletSpan = seabreeze
  ? spanWhere((p) => Math.abs(p.x - canal.x) < canal.half + 1.5 && p.z > 90)
  : ([0, 0] as [number, number])
/** The beach sandbar ford that crosses the inlet mouth. */
export const sandbarZ = seabreeze ? line[inletSpan[0]].z + 21 : 0
/** M02 freight spur: runs north–south through the canyon hairpin apex. */
export const railX = 4
/**
 * Circuit mechanisms (2026-12-05, MAP_PLAN): every M04–M10 circuit gets one
 * timed closure on the main road and an always-open shortcut across the
 * inside of a bend. The shortcut is a gently bowed chord, chosen as the
 * candidate nearest `near` that is clearly shorter than the road and keeps
 * 18 m from every other part of it; its surface (dirt, ice) is the trade-off.
 */
export type MechanismKind = 'tram' | 'snowgate' | 'lava' | 'plane' | 'coaster' | 'logtruck' | 'shutter'
export interface CircuitFeature {
  kind: MechanismKind
  surface: 'dirt' | 'ice'
  /** Preferred shortcut midpoint. */
  near: [number, number]
}
export const circuitFeatures: Partial<Record<TrackId, CircuitFeature>> = {
  metro: { kind: 'tram', surface: 'dirt', near: [-120, 20] },
  alpine: { kind: 'snowgate', surface: 'ice', near: [-10, 20] },
  jungle: { kind: 'lava', surface: 'dirt', near: [150, 40] },
  airfield: { kind: 'plane', surface: 'dirt', near: [0, 60] },
  pier: { kind: 'coaster', surface: 'dirt', near: [150, 60] },
  maple: { kind: 'logtruck', surface: 'dirt', near: [100, -60] },
  works: { kind: 'shutter', surface: 'dirt', near: [150, 0] },
}
export const feature = circuit ? circuitFeatures[trackId] : undefined
function bowedChord(f: number, m: number, bow: number) {
  const a = line[f],
    b = line[m],
    mid = line[Math.round((f + m) / 2)],
    chordMid = a.clone().lerp(b, 0.5),
    pull = mid.clone().sub(chordMid).multiplyScalar(bow)
  const points = [trackPoint(f, 0)]
  for (const t of [0.12, 0.3, 0.5, 0.7, 0.88])
    points.push(a.clone().lerp(b, t).addScaledVector(pull, 4 * t * (1 - t)))
  points.push(trackPoint(m, 0))
  return points
}
function circuitLayout(near: [number, number]): CrossingLayout | undefined {
  let best: { score: number; f: number; m: number; points: Vector3[] } | undefined
  for (let f = 24; f < pitEntry - 70; f += 2)
    for (let length = 24; length <= 64; length += 4) {
      const m = f + length
      if (m > pitEntry - 14) continue
      const points = bowedChord(f, m, 0.22),
        chord = pathLength(points),
        arc = (length * route.getLength()) / line.length
      if (chord > arc * 0.86 || chord < 70 || chord > 280) continue
      // Away from its ends the shortcut keeps clear of every part of the road
      // (the ends must leave and rejoin it).
      let clear = true
      const total = chord
      for (let d = 0; d <= total && clear; d += 4) {
        const q = polyPoint(points, d),
          ends = Math.min(d, total - d)
        if (nearby(q.x, q.z).distance < Math.min(18, ends * 0.45 - 2)) clear = false
      }
      if (!clear) continue
      const mid = polyPoint(points, total / 2)
      const score = Math.hypot(mid.x - near[0], mid.z - near[1])
      if (!best || score < best.score) best = { score, f, m, points }
    }
  if (!best) return undefined
  const { f, m, points } = best,
    length = m - f
  return { span: [f + Math.round(length * 0.42), f + Math.round(length * 0.58)], fork: f, merge: m, bypass: points }
}
function pathLength(points: readonly Vector3[]) {
  let total = 0
  for (let i = 1; i < points.length; i++) total += points[i].distanceTo(points[i - 1])
  return total
}
export const crossing: CrossingLayout | undefined = feature
  ? circuitLayout(feature.near)
  : mountain
  ? (() => {
      const fork = nearby(-44, -78).index,
        merge = nearby(44, -78).index
      return {
        span: spanWhere((p) => Math.abs(p.x - railX) < 5.5 && p.z > -34 && p.z < -10),
        fork,
        merge,
        // Sand canyon cut across the mouth of the hairpin.
        bypass: [
          trackPoint(fork, 0),
          new Vector3(-30, 0, -84),
          new Vector3(-8, 0, -88),
          new Vector3(14, 0, -87),
          new Vector3(32, 0, -83),
          trackPoint(merge, 0),
        ],
      }
    })()
  : seabreeze
    ? (() => {
        const [first, last] = inletSpan,
          fork = first - 7,
          merge = last + 4
        return {
          span: inletSpan,
          fork,
          merge,
          bypass: [
            trackPoint(fork, 2),
            trackPoint(fork + 3, 12),
            new Vector3(canal.x + 13, 0, sandbarZ),
            new Vector3(canal.x - 13, 0, sandbarZ),
            trackPoint(merge - 2, 12),
            trackPoint(merge + 1, 2),
          ],
        }
      })()
    : undefined
/**
 * M03 water: the open sea, the inlet and the marina. The lowered bridge deck
 * and the sandbar are dry. Cars whose centre enters water are recovered.
 */
export function inWater(x: number, z: number, deckDown = true) {
  if (!seabreeze) return false
  if (z > seaLine + 2) return true
  const [x0, x1, z0, z1] = canal.marina
  if (x > x0 + 0.8 && x < x1 - 0.8 && z > z0 + 0.8 && z < z1 - 0.8) return true
  if (Math.abs(x - canal.x) > canal.half - 0.8 || z < canal.south) return false
  if (Math.abs(z - sandbarZ) < 4.5) return false
  if (deckDown && nearby(x, z).distance < 8.6) return false
  return true
}
