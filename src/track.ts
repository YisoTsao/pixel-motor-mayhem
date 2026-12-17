import { CatmullRomCurve3, Vector3 } from 'three'
import { fjordLength, fjordPoints } from './world/sites/fjordRoute'
import harunaRoute from './world/sites/moonlitRoute.json'
/** Courses: M01 is the home fairgrounds, the others load by URL (?track=). */
export type TrackId = 'motorville' | 'pinewood' | 'harbor' | 'caldera' | 'moonlit' | 'fjord'
export const tracks: Record<TrackId, { code: string; name: string; event: string }> = {
  motorville: { code: 'M01', name: 'Motorville Fairgrounds', event: 'Motorville Grand Prix' },
  pinewood: { code: 'M11', name: 'Pinewood Summit', event: 'Pinewood Summit Mountain GP' },
  harbor: { code: 'M12', name: 'Saltwater Harbor', event: 'Saltwater Harbor Coastal GP' },
  caldera: { code: 'M13', name: 'Emberfall Caldera', event: 'Emberfall Caldera Volcano GP' },
  fjord: { code: 'M15', name: 'Aurora Fjord', event: 'Aurora Fjord Downhill' },
  moonlit: { code: 'M14', name: 'Moonlit Pass', event: 'Moonlit Pass Night Downhill' },
}
export const trackIds = Object.keys(tracks) as TrackId[]
export const visibleTrackIds = trackIds.filter((id) => id !== 'moonlit')
const requested =
  typeof location !== 'undefined' ? new URLSearchParams(location.search).get('track') : null
export const trackId: TrackId =
  trackIds.find((id) => id === requested && (id !== 'moonlit' || !import.meta.env?.PROD)) ?? 'motorville'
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
/** Point-to-point downhill courses: one run, the last gate is the finish. */
export const sprint = moonlit || trackId === 'fjord'
/**
 * Race lengths per course, the default first (2026-12-17, user): the long
 * circuits (M11–M13, about 100 s a lap) run a one-lap sprint and keep three
 * laps as the endurance race with its two pit stops. M01 laps take 25 s, so
 * it stays at three.
 */
export const lapOptions = (id: TrackId): readonly number[] =>
  id === 'motorville' ? [3] : id === 'fjord' || id === 'moonlit' ? [1] : [1, 3]
const lapsParam = Number(
  typeof location !== 'undefined' ? new URLSearchParams(location.search).get('laps') : 0,
)
/** Laps of the current race (`?laps=3` on the long circuits). */
export const raceLaps = lapOptions(trackId).includes(lapsParam) ? lapsParam : lapOptions(trackId)[0]
/**
 * Key of a race in saves and the reward table. Three-lap races keep the plain
 * course id, so best times saved before the sprints stay with their distance.
 */
export const raceKey = (id: TrackId, laps: number) =>
  lapOptions(id).length > 1 && laps === 1 ? id + '-1' : id
/** Every course but M01 runs the touring rules (pit lane, gates, bots). */
export const circuit = !motorville
/** Surface beside the road on each circuit. */
const circuitVerge: Partial<Record<TrackId, 'grass' | 'dirt'>> = {
  pinewood: 'grass',
  harbor: 'grass',
  caldera: 'dirt',
  fjord: 'grass',
  moonlit: 'grass',
}
export const circuitGates: Partial<Record<TrackId, number[][]>> = {}
/** Comic sky colours (overhead, horizon) per circuit. */
export const circuitSky: Partial<Record<TrackId, [string, string]>> = {
  pinewood: ['#263f85', '#ffc786'],
  harbor: ['#2c7fd0', '#d6ecf5'],
  caldera: ['#241641', '#ff6a34'],
  fjord: ['#060c29', '#455896'],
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
  // 2026-12-11: the road climbs the crater cone to its rim (104 m) and
  // comes back down (grades ≤ 13 %), instead of skirting it at 66–84 m.
  [-120, -322, 61],
  [-30, -338, 70],
  [30, -385, 79],
  [50, -470, 90],
  [100, -545, 99],
  [185, -565, 104],
  [262, -515, 99],
  [278, -430, 89],
  [300, -350, 78],
  [370, -300, 68],
  [425, -230, 58],
  [395, -160, 50.5],
  [432, -80, 43],
  [445, 10, 35.5],
  [468, 92, 27.2],
  [442, 152, 22.4],
  [474, 214, 17.3],
  [445, 282, 11.9],
  [365, 332, 5],
  [235, 352, 4],
  [100, 360, 4],
]


/**
 * M14 Moonlit Pass / 月見峠 (2026-12-11): a point-to-point night downhill
 * on real data, Lake Haruna's south shore and Gunma Route 33 down the east
 * face to Ikaho (tools/haruna_route.py -> world/sites/moonlitRoute.json:
 * OpenStreetMap geometry, GSI DEM elevation). 10.6 km, 1096 -> 725 m.
 *
 * The engine runs closed loops, so the course is closed by a hidden return:
 * a 180 m run-up before the start line and a 220 m run-off after the
 * finish stay drivable; from the run-off the return swings well clear of
 * the mountain and back to the run-up. Hidden points are never the
 * nearest road point (nearby), and the road, rails, terrain and dressing
 * skip them (`hidden(i)`).
 */
type RoutePoint = [number, number, number, number, ...number[]]
const harunaPoints = harunaRoute.points as RoutePoint[]

const runUp = 180,
  runOff = 220
function downhillCourse(p: RoutePoint[]) {
  const dir = (a: RoutePoint, b: RoutePoint) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  }
  const [sx, sz] = dir(p[0], p[3]),
    [ex, ez] = dir(p[p.length - 4], p[p.length - 1])
  const first = p[0],
    last = p[p.length - 1]
  const visible = p.map(([x, z, y]) => [x, z, y])
  const off = [last[0] + ex * runOff, last[1] + ez * runOff, last[2]]
  const pre = [first[0] - sx * runUp, first[1] - sz * runUp, first[2]]
  // Return loop: out past the finish, round the south of the mountain
  // (+z), and in along the lakeside heading behind the run-up.
  const far = 900
  const xs = p.map((q) => q[0]),
    zs = p.map((q) => q[1])
  const x0 = Math.min(...xs) - far,
    x1 = Math.max(...xs) + far,
    z1 = Math.max(...zs) + far
  const mid = (first[2] + last[2]) / 2
  const back = [
    [off[0] + ex * 500, off[1] + ez * 500, last[2]],
    [x1, off[1] + ez * 500, mid],
    [x1, z1, mid],
    [x0, z1, mid],
    [x0, pre[1] - sz * 400, first[2]],
    [pre[0] - sx * 500, pre[1] - sz * 500, first[2]],
  ]
  return { gates: [...visible, off, ...back, pre], visibleCount: visible.length + 1, pre, off }
}
const haruna = downhillCourse(harunaPoints)
const fjord = downhillCourse(fjordPoints)
const downhill = trackId === 'fjord' ? fjord : haruna
const downhillPoints = trackId === 'fjord' ? fjordPoints : harunaPoints
export const moonlitGates = haruna.gates

circuitGates.pinewood = pinewoodGates.map(([x, z]) => [x, z])
circuitGates.harbor = harborGates.map(([x, z]) => [x, z])
circuitGates.caldera = calderaGates.map(([x, z]) => [x, z])
// Sprint checkpoints: about every 500 m of the course, the finish last.
circuitGates.fjord = fjordPoints.filter((_, i) => i % 20 === 0).map(([x, z]) => [x, z])
circuitGates.moonlit = [
  ...harunaPoints.filter((_, k) => k % 24 === 0).map(([x, z]) => [x, z]),
  harunaPoints[harunaPoints.length - 1].slice(0, 2),
]
/** Courses with a true 3D road and terrain (src/world/), keyed by track. */
export const worldGates: Partial<Record<TrackId, number[][]>> = {
  pinewood: pinewoodGates,
  harbor: harborGates,
  caldera: calderaGates,
  fjord: fjord.gates,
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
  // M14 is a point-to-point sprint: preview the drivable road only.
  if (id === 'moonlit' || id === 'fjord') {
    const path = id === 'fjord' ? fjordPoints : harunaPoints
    const curve = new CatmullRomCurve3(path.map(([x, z, y]) => new Vector3(x, y, z)), false)
    const points = curve.getPoints(400),
      heights = points.map((p) => p.y)
    return { points, open: true, length: id === 'fjord' ? fjordLength : harunaRoute.length, relief: Math.max(...heights) - Math.min(...heights) }
  }
  const curve = new CatmullRomCurve3(
    worldGates[id]?.map(([x, z, y]) => new Vector3(x, y, z)) ??
      gatesFor(id).map(([x, z]) => new Vector3(x, 0, z)),
    true,
  )
  const points = curve.getPoints(200), heights = points.map((p) => p.y)
  return { points, length: curve.getLength(), relief: Math.max(...heights) - Math.min(...heights) }
}
// 3D courses follow their full centreline; checkpoint gates may be sparser (M14).
export const route = new CatmullRomCurve3(
  (worldGates[trackId] ?? gates).map(([x, z]) => new Vector3(x, 0, z)),
  true,
)
// Long straight run-off segments need enough samples to keep the arc-length
// lookup accurate through the switchbacks.
if (trackId === 'fjord') route.arcLengthDivisions = 4000
/** Centreline points per lap: 300 on the circuits, about 7 m apart on M14. */
export const linePoints = sprint ? Math.round(route.getLength() / 7) : 300
export const line = route.getSpacedPoints(linePoints).slice(0, -1)
export const start = line[0]
/**
 * Per-point road width (m) and the hidden return (M14). Circuits keep the
 * 13.5 m road everywhere and hide nothing.
 */
const hiddenFlags = new Uint8Array(line.length)
export const roadWidths = new Float32Array(line.length).fill(13.5)
/** Line index of the finish line (sprint); 0 (start / finish) on circuits. */
export let finishIndex = 0
if (sprint) {
  const pts: number[][] = [downhill.pre, ...downhillPoints, downhill.off]
  const widthAt = (k: number) => (k <= 0 ? 13 : k > downhillPoints.length ? downhillPoints[downhillPoints.length - 1][3] : downhillPoints[k - 1][3])
  let best = Infinity
  line.forEach((p, i) => {
    let d = Infinity,
      seg = 0
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k],
        b = pts[k + 1],
        dx = b[0] - a[0],
        dz = b[1] - a[1],
        t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
        e = (a[0] + dx * t - p.x) ** 2 + (a[1] + dz * t - p.z) ** 2
      if (e < d) {
        d = e
        seg = t < 0.5 ? k : k + 1
      }
    }
    if (Math.sqrt(d) > 25) hiddenFlags[i] = 1
    roadWidths[i] = widthAt(seg)
    const f = downhillPoints[downhillPoints.length - 1],
      e = (p.x - f[0]) ** 2 + (p.z - f[1]) ** 2
    if (e < best) {
      best = e
      finishIndex = i
    }
  })
  // Ease the width between control points (no steps at the kerbs).
  for (let pass = 0; pass < 3; pass++) {
    const copy = roadWidths.slice()
    for (let i = 0; i < line.length; i++) {
      let sum = 0
      for (let k = -4; k <= 4; k++) sum += copy[(i + k + line.length) % line.length]
      roadWidths[i] = sum / 9
    }
  }
}
/** True on the hidden return of a sprint course. */
export const hidden = (i: number) => hiddenFlags[((i % line.length) + line.length) % line.length] === 1
/** Width scale against the 13.5 m circuit road at line index i. */
export const widthScale = (i: number) => roadWidths[((Math.round(i) % line.length) + line.length) % line.length] / 13.5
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
    const distances = line.map((p, i) => (hiddenFlags[i] ? Infinity : Math.hypot(cx - p.x, cz - p.z))),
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
// No pit lane on the sprint course (M14): the indices sit out of range.
export const pitEntry = sprint ? Infinity : 261,
  pitPick = sprint ? Infinity : 279,
  pitExit = sprint ? Infinity : 297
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
  // Asphalt plus the 1.3 m kerb / edge strip: driving over the red-white
  // kerb is still paved (no grass grip, no grass flying off the tyres).
  if (distance < 7 * widthScale(index) + 1.3) return 'road' as const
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
  )
  if (trackId === 'fjord') curve.arcLengthDivisions = 4000
  const samples = curve.getSpacedPoints(3000)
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
  : sprint
  ? { x: 2700, z: 2600 }
  : { x: 170, z: 145 }
/** Centreline spacing, m (linePoints per lap). */
export const spacing = route.getLength() / linePoints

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
