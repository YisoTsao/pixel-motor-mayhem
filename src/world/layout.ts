import { Vector3 } from 'three'
import { bank, elevation, hidden, line, nearby, sprint, pitEntry, pitExit, profileAt, route, heading, trackId, world3d } from '../track'
import type { LakeDef, RiverDef, SiteContext, SiteDef } from './site'
import { smooth } from './noise'
import { pinewoodSite } from './sites/pinewood'
import { harborSite } from './sites/harbor'
import { calderaSite } from './sites/caldera'
import { fjordSite } from './sites/fjord'
import { moonlitSite } from './sites/moonlit'
// Geography of the loaded 3D course, derived from its site definition and
// the centreline (track.ts worldGates): the eight named sections, the bridge
// and tunnel spans, rivers, lakes and the flat building pads. Pure data,
// shared by the terrain, road, scenery, the bake tool and the Visual Lab.
// Flat courses import these modules in tests; their spans stay empty.

export const sites = { fjord: fjordSite, pinewood: pinewoodSite, harbor: harborSite, caldera: calderaSite, moonlit: moonlitSite } as const
export type SiteId = keyof typeof sites
export const siteId: SiteId = trackId in sites ? (trackId as SiteId) : 'pinewood'
export const site: SiteDef = sites[siteId]

const n = line.length
const at = (x: number, z: number) => nearby(x, z).index

/** Section starts (line index), in lap order. */
export const sections = site.sections.map((s, k) => ({ id: s.id, name: s.name, start: k === 0 ? 0 : at(...s.at) }))
const starts = sections.map((s) => s.start)
export function sectionAt(index: number) {
  let current = sections[0]
  for (const s of sections) if (index >= s.start) current = s
  return current
}

/** Closed index range test that understands wrap-around. */
export const inSpan = (i: number, [a, b]: readonly [number, number]) =>
  a <= b ? i >= a && i <= b : i >= a || i <= b

function spanWhere(test: (p: Vector3, i: number, starts: number[]) => boolean): [number, number] {
  const hits = world3d ? line.flatMap((p, i) => (test(p, i, starts) ? [i] : [])) : []
  return hits.length ? [Math.min(...hits), Math.max(...hits)] : [0, 0]
}
export const bridgeSpan = spanWhere(site.bridge)
export const tunnelSpan = spanWhere(site.tunnel)
export const hasBridge = bridgeSpan[1] > bridgeSpan[0]
export const hasTunnel = tunnelSpan[1] > tunnelSpan[0]

/** Fractional-index centre of a span, and its length in metres. */
export function spanInfo([a, b]: readonly [number, number]) {
  const mid = (a + b) / 2,
    p = route.getPointAt(mid / n),
    q = route.getPointAt(a / n),
    r = route.getPointAt(b / n)
  return { mid, centre: new Vector3(p.x, profileAt(elevation, mid), p.z), from: q, to: r, length: q.distanceTo(r) }
}
export const context: SiteContext = {
  tunnelMid: spanInfo(tunnelSpan).centre,
  bridgeMid: spanInfo(bridgeSpan).centre,
  field: (x, z) => roadField(x, z),
}

export const rivers: RiverDef[] = site.rivers
export const lakes: LakeDef[] = site.lakes
export const lakeRadius = (lake: LakeDef, x: number, z: number) =>
  Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz)
/** Smallest normalised radius over the water lakes (< 1 inside one). */
export function waterLake(x: number, z: number, kind: 'water' | 'lava' | 'any' = 'any') {
  let best = Infinity
  for (const l of lakes) if (kind === 'any' || l.kind === kind) best = Math.min(best, lakeRadius(l, x, z))
  return best
}

export interface RiverHit {
  distance: number
  level: number
  along: number
  segment: number
  below: boolean
  river: RiverDef
  kind: 'water' | 'lava'
}
const none: RiverHit = {
  distance: Infinity,
  level: 0,
  along: 0,
  segment: 0,
  below: true,
  river: undefined as unknown as RiverDef,
  kind: 'water',
}
/** Distance to one river polyline, its level there and arc position. */
export function riverHit(r: RiverDef, x: number, z: number): RiverHit {
  let best = Infinity,
    level = 0,
    along = 0,
    total = 0,
    segment = 0
  const pts = r.points
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az, ay] = pts[i],
      [bx, bz, by] = pts[i + 1],
      dx = bx - ax,
      dz = bz - az,
      len = Math.hypot(dx, dz),
      t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len))),
      d = Math.hypot(ax + dx * t - x, az + dz * t - z)
    if (d < best) {
      best = d
      level = ay + (by - ay) * t
      along = total + t * len
      segment = i
    }
    total += len
  }
  const below = r.lip === undefined || segment > r.lip - 1
  return { distance: best, level, along, segment, below, river: r, kind: r.kind }
}
/** Nearest river of any kind (or of `kind`). */
export function riverAt(x: number, z: number, kind?: 'water' | 'lava'): RiverHit {
  let best = none
  for (const r of rivers) {
    if (kind && r.kind !== kind) continue
    const hit = riverHit(r, x, z)
    if (hit.distance < best.distance) best = hit
  }
  return best
}

/** Flat pads under buildings and lookouts: centre, radius, height. */
export interface Pad {
  x: number
  z: number
  r: number
  y: number
}
function pad(x: number, z: number, r: number, lift = 0.15): Pad {
  return { x, z, r, y: elevation.length ? elevation[at(x, z)] + lift : 0 }
}
export const buildings = site.buildings
export const pads: Pad[] = world3d
  ? [...buildings.map(([, x, z, , r]) => pad(x, z, r)), ...site.pads.map(([x, z, r]) => pad(x, z, r))]
  : []

/**
 * Smooth extension of the road's elevation over the land: a Gaussian-weighted
 * average of the centreline heights (σ = 80 m) and the distance to the
 * nearest centreline point, cached on a 20 m grid and interpolated. Sites
 * use it so the natural ground already follows the road's climb and the cut
 * and fill only trims the last metres.
 */
const FIELD = 20,
  FIELD_HALF = sprint ? 5600 : 3200,
  FIELD_N = Math.round((2 * FIELD_HALF) / FIELD) + 1
const BUCKET = 100
const fieldBuckets = new Map<number, number[]>()
line.forEach((p, m) => {
  if (hidden(m)) return
  const key = Math.floor(p.x / BUCKET) * 100003 + Math.floor(p.z / BUCKET)
  if (!fieldBuckets.has(key)) fieldBuckets.set(key, [])
  fieldBuckets.get(key)!.push(m)
})
const fieldY = new Float32Array(FIELD_N * FIELD_N),
  fieldD = new Float32Array(FIELD_N * FIELD_N),
  fieldDone = new Uint8Array(FIELD_N * FIELD_N),
  fieldNear = new Float32Array(FIELD_N * FIELD_N).fill(1),
  softDone = new Uint8Array(FIELD_N * FIELD_N)
/** Field height at cell k, blending in the soft-min of every road height (τ = 120 m) far from the road (sprint). */
function fieldHeight(k: number) {
  const near = fieldNear[k]
  if (near >= 1 || softDone[k]) return fieldY[k]
  const x = -FIELD_HALF + (k % FIELD_N) * FIELD,
    z = -FIELD_HALF + Math.floor(k / FIELD_N) * FIELD
  const dist: number[] = []
  let dmin = Infinity
  for (let m = 0; m < line.length; m += 4) {
    const d = hidden(m) ? Infinity : Math.hypot(line[m].x - x, line[m].z - z)
    dist.push(d)
    dmin = Math.min(dmin, d)
  }
  let fw = 0,
    fy = 0
  for (let q = 0; q < dist.length; q++) {
    const w = Math.exp(-(dist[q] - dmin) / 120)
    fw += w
    fy += w * elevation[q * 4]
  }
  const soft = fy / fw
  fieldY[k] = soft + (fieldY[k] - soft) * near
  softDone[k] = 1
  return fieldY[k]
}
function fieldAt(i: number, j: number) {
  const k = j * FIELD_N + i
  if (!fieldDone[k]) {
    const x = -FIELD_HALF + i * FIELD,
      z = -FIELD_HALF + j * FIELD
    let sw = 0,
      sy = 0,
      best = Infinity,
      nearY = 0
    // Points within 400 m (σ = 80 m weights vanish past that); far from
    // the road, the nearest of a sparse subsample.
    const visit = (m: number) => {
      const p = line[m],
        d2 = (p.x - x) ** 2 + (p.z - z) ** 2
      if (d2 < best) {
        best = d2
        nearY = elevation[m]
      }
      const w = Math.exp(-d2 / (80 * 80))
      sw += w
      sy += w * elevation[m]
    }
    // Circuits keep the exact full scan (their bakes stay bit-identical);
    // the 10 km sprint (M14) only looks at its 100 m buckets nearby.
    if (sprint) {
      const bx = Math.floor(x / BUCKET),
        bz = Math.floor(z / BUCKET)
      for (let a = bx - 4; a <= bx + 4; a++)
        for (let b = bz - 4; b <= bz + 4; b++) for (const m of fieldBuckets.get(a * 100003 + b) ?? []) visit(m)
      if (best === Infinity) for (let m = 0; m < line.length; m += 8) if (!hidden(m)) visit(m)
      // Past the Gaussian's reach the nearest height jumps wherever the
      // nearest road switches (summit vs. foot): long straight cliffs across
      // the map. Fade to a soft-min (fieldSoft, computed only when a height
      // is asked for there).
      fieldY[k] = sw > 1e-9 ? sy / sw : nearY
      fieldNear[k] = smooth(1e-4, 1e-2, sw)
      fieldD[k] = Math.sqrt(best)
      fieldDone[k] = 1
      return k
    } else for (let m = 0; m < line.length; m++) visit(m)
    fieldY[k] = sw > 1e-6 ? (sy + nearY * 1e-6) / (sw + 1e-6) : nearY
    fieldD[k] = Math.sqrt(best)
    fieldDone[k] = 1
  }
  return k
}
export function roadField(x: number, z: number) {
  if (!elevation.length) return { y: 0, d: Infinity }
  const fx = Math.max(0, Math.min(FIELD_N - 1.001, (x + FIELD_HALF) / FIELD)),
    fz = Math.max(0, Math.min(FIELD_N - 1.001, (z + FIELD_HALF) / FIELD)),
    i = Math.floor(fx),
    j = Math.floor(fz),
    u = fx - i,
    v = fz - j
  const a = fieldAt(i, j),
    b = fieldAt(i + 1, j),
    c = fieldAt(i, j + 1),
    d = fieldAt(i + 1, j + 1)
  const ya = fieldHeight(a),
    yb = fieldHeight(b),
    yc = fieldHeight(c),
    yd = fieldHeight(d)
  return {
    y: (ya * (1 - u) + yb * u) * (1 - v) + (yc * (1 - u) + yd * u) * v,
    d: (fieldD[a] * (1 - u) + fieldD[b] * u) * (1 - v) + (fieldD[c] * (1 - u) + fieldD[d] * u) * v,
  }
}
/** Distance part of roadField only (skips the far-field height). */
export function roadDistance(x: number, z: number) {
  if (!elevation.length) return Infinity
  const fx = Math.max(0, Math.min(FIELD_N - 1.001, (x + FIELD_HALF) / FIELD)),
    fz = Math.max(0, Math.min(FIELD_N - 1.001, (z + FIELD_HALF) / FIELD)),
    i = Math.floor(fx),
    j = Math.floor(fz),
    u = fx - i,
    v = fz - j
  const a = fieldAt(i, j),
    b = fieldAt(i + 1, j),
    c = fieldAt(i, j + 1),
    d = fieldAt(i + 1, j + 1)
  return (fieldD[a] * (1 - u) + fieldD[b] * u) * (1 - v) + (fieldD[c] * (1 - u) + fieldD[d] * u) * v
}

/** Road cross-section height at fractional index s and offset (bank). */
export function roadSurface(s: number, offset: number) {
  return profileAt(elevation, s) + profileAt(bank, s) * Math.max(-11, Math.min(11, offset))
}
/** Pit lane outer edge at index i (negative side), m. */
export function leftEdge(i: number, pitOffset: (i: number, lane: number) => number) {
  return i >= pitEntry && i <= pitExit ? Math.min(-7, pitOffset(i, 2) - 1.65) : -7
}
export { heading }
