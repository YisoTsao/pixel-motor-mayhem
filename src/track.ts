import { CatmullRomCurve3, Vector3 } from 'three'
/** Courses: M01 is the home fairgrounds, the others load by URL (?track=). */
export type TrackId = 'motorville' | 'cactus' | 'seabreeze'
export const tracks: Record<TrackId, { code: string; name: string; event: string }> = {
  motorville: { code: 'M01', name: 'Motorville Fairgrounds', event: 'Motorville Grand Prix' },
  cactus: { code: 'M02', name: 'Cactus County', event: 'Cactus County Mountain GP' },
  seabreeze: { code: 'M03', name: 'Seabreeze Boardwalk', event: 'Seabreeze Boardwalk GP' },
}
const requested =
  typeof location !== 'undefined' ? new URLSearchParams(location.search).get('track') : null
export const trackId: TrackId =
  requested === 'cactus' || requested === 'seabreeze' ? requested : 'motorville'
export const motorville = trackId === 'motorville'
export const mountain = trackId === 'cactus'
export const seabreeze = trackId === 'seabreeze'
/** Grand Prix-only courses that are left by reloading back to M01. */
export const touring = !motorville
export const roadHeight = (z: number) => (mountain ? 15 + 0.085 * z : 0)
// M03 runs counter-clockwise along the harbour front (north, z ≈ 90) and
// back through the warehouse district; the sea starts at seaLine.
export const seaLine = 116
export const gates = seabreeze
  ? [
      [-95, 74],
      [-138, 28],
      [-126, -38],
      [-80, -82],
      [-25, -66],
      [35, -88],
      [102, -70],
      [134, -12],
      [112, 50],
      [50, 88],
      [-20, 95],
    ]
  : mountain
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
    ]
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
  if (x > 350)
    return Math.abs(x - 420) < 8.5 || Math.abs(Math.abs(x - 420) - 21) < 5.5
      ? ('road' as const)
      : ('grass' as const)
  const { index, distance } = nearby(x, z)
  if (distance < 7) return 'road' as const
  const side = offsetAt(x, z, index)
  if (index >= pitEntry && index <= pitExit && side <= 0 && side >= pitOffset(index, 2) - 1.65)
    return 'road' as const
  if (mountain) return 'dirt' as const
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
  // The pit and bypass share the sector between pit entry and the finish.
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
