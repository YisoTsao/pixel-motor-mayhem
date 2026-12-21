import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { hidden, moonlit, route, line, pitOffset, sprint, widthScale, world3d } from '../track'
import {
  bridgeSpan,
  context,
  inSpan,
  lakeRadius,
  lakes,
  leftEdge,
  pads,
  riverAt,
  riverHit,
  rivers,
  roadDistance,
  roadSurface,
  site,
  tunnelSpan,
  waterLake,
} from './layout'
import { smooth } from './noise'
import { terrainMaterial } from './atlas'
// 3D course terrain (M11–M13): one continuous heightfield mesh on a 5 m grid
// with the site's natural shape, carved rivers, canyons and lake basins, cut
// and fill slopes along the 3D road, a lid of rock over the tunnel and flat
// building pads. Material weights per vertex (six slots, see site.ts
// TerrainTiles) feed the dithered atlas shader. The collider skips the road
// corridor, which the road mesh collider covers.
//
// computeTerrain() is the expensive part (≈80k height samples against the
// road); tools/bake-world.ts stores its result in public/assets/<id>-world.bin
// and buildTerrain() turns either the bake or a live computation into the
// mesh and collider.

export const grid = site.grid

// ---------------------------------------------------------------- road samples
interface Sample {
  x: number
  z: number
  y: number
  s: number
  bridge: boolean
  tunnel: boolean
  bank: number
  /** Extra width on the left (pit lane), m beyond the usual 11.6 m. */
  extra: number
  /** Flat road corridor half width: 11.6 m, or M14's road + 3.2 m shoulder. */
  edge: number
}
const samples: Sample[] = []
if (world3d) {
  const count = line.length * 2
  for (let k = 0; k < count; k++) {
    const s = k / 2,
      p = route.getPointAt(s / line.length)
    const i = Math.floor(s)
    samples.push({
      x: p.x,
      z: p.z,
      y: roadSurface(s, 0),
      s,
      bridge: inSpan(i, [bridgeSpan[0] - 1, bridgeSpan[1] + 1]) && bridgeSpan[1] > 0,
      tunnel: inSpan(i, [tunnelSpan[0], tunnelSpan[1]]) && tunnelSpan[1] > 0,
      bank: roadSurface(s, 1) - roadSurface(s, 0),
      extra: sprint ? 0 : -leftEdge(i, pitOffset) - 7,
      // Leave space for interpolation between Moonlit's coarse 10 m grid vertices.
      edge: sprint ? 7 * widthScale(i) + (moonlit ? 11 : site.shoulder ?? 3.2) : 11.6,
    })
  }
} else samples.push({ x: 0, z: 0, y: 0, s: 0, bridge: false, tunnel: false, bank: 0, extra: 0, edge: 11.6 })
const CELL = 30
// Dense bucket grid over the road samples (no Map lookups, no allocation in
// the per-vertex loop).
const sx = new Float64Array(samples.map((p) => p.x)),
  sz = new Float64Array(samples.map((p) => p.z)),
  sy = new Float64Array(samples.map((p) => p.y))
const gx0 = Math.floor(Math.min(...sx) / CELL) - 4,
  gz0 = Math.floor(Math.min(...sz) / CELL) - 4,
  gw = Math.floor(Math.max(...sx) / CELL) - gx0 + 5,
  gh = Math.floor(Math.max(...sz) / CELL) - gz0 + 5
const buckets: number[][] = Array.from({ length: gw * gh }, () => [])
// The sprint's hidden return (M14) never shapes the land.
samples.forEach((p, k) => {
  if (!hidden(Math.floor(p.s))) buckets[(Math.floor(p.x / CELL) - gx0) * gh + Math.floor(p.z / CELL) - gz0].push(k)
})
/**
 * Visits every road segment within `reach` of (x, z) with its distance,
 * signed offset (right positive), interpolated height and sample index.
 */
export function forRoadNear(
  x: number,
  z: number,
  reach: number,
  visit: (d: number, offset: number, y: number, k: number) => void,
) {
  const cx = Math.floor(x / CELL) - gx0,
    cz = Math.floor(z / CELL) - gz0,
    r = Math.ceil(reach / CELL),
    count = samples.length
  for (let i = Math.max(0, cx - r); i <= Math.min(gw - 1, cx + r); i++)
    for (let j = Math.max(0, cz - r); j <= Math.min(gh - 1, cz + r); j++) {
      const list = buckets[i * gh + j]
      for (let m = 0; m < list.length; m++) {
        const k = list[m],
          b = k + 1 === count ? 0 : k + 1,
          ax = sx[k],
          az = sz[k],
          dx = sx[b] - ax,
          dz = sz[b] - az,
          len2 = dx * dx + dz * dz
        if (len2 === 0) continue
        let t = ((x - ax) * dx + (z - az) * dz) / len2
        t = t < 0 ? 0 : t > 1 ? 1 : t
        const ex = x - (ax + dx * t),
          ez = z - (az + dz * t),
          d = Math.sqrt(ex * ex + ez * ez)
        if (d > reach) continue
        visit(d, (ex * dz - ez * dx) / Math.sqrt(len2), sy[k] + (sy[b] - sy[k]) * t, k)
      }
    }
}

// ---------------------------------------------------------------- final height
const FILL = 0.85,
  CUT = 1.35
/**
 * Natural shape with the rivers, canyons and lake basins carved in. The far
 * field uses it too: a canyon reaching past the detailed grid left the
 * uncarved far ring standing up to 140 m over it (M11's north valley read
 * as a floating green slab, 2026-12-11).
 */
export function carvedHeight(x: number, z: number) {
  let h = site.natural(x, z, context)
  for (const river of rivers) {
    const rv = riverHit(river, x, z)
    if (river.lip !== undefined) {
      // High shelf behind the waterfall: the stream runs on it and drops
      // over its edge (the lip) into the canyon.
      const [lx, lz] = river.points[river.lip],
        [fx, fz] = river.points[river.lip + 1],
        fl = Math.hypot(fx - lx, fz - lz),
        along = ((x - lx) * (fx - lx) + (z - lz) * (fz - lz)) / fl
      if (river.shelf !== false && !rv.below && rv.distance < 140) {
        const shelf = (1 - smooth(60, 130, rv.distance)) * smooth(20, 2, along)
        h = Math.max(h, h + (rv.level + 7 + rv.distance * 0.08 - h) * shelf)
      }
      // Horseshoe cirque around the plunge pool: the fall drops into it.
      const [px, pzz, py] = river.points[river.lip + 1],
        dp = Math.hypot(x - px, z - pzz)
      if (dp < 90) h = Math.min(h, py - 2 + Math.max(0, dp - 16) * 2.4)
    }
    // Canyon or channel.
    const c = river.canyon
    if (rv.distance < c.reach) {
      const k = rv.below ? 1 : 0
      const bed = rv.level - c.depth[k]
      h = Math.min(h, bed + Math.max(0, rv.distance - c.half[k]) * c.wall[k])
    }
  }
  // Lake basins with a shore ring.
  for (const lake of lakes) {
    const lr = lakeRadius(lake, x, z)
    if (lr < 1.6) {
      const floor = lr < 1 ? lake.level - lake.depth * (1 - lr * lr) - 0.2 : lake.level - 0.2 + (lr - 1) * lake.rim
      h = Math.min(h, Math.max(lake.level - lake.depth, floor))
    }
  }
  return h
}
export function shapedHeight(x: number, z: number) {
  let h = carvedHeight(x, z)
  if (site.shape) h = site.shape(x, z, h)
  // Building pads.
  for (const p of pads) {
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < p.r + 14) h += (p.y - 0.3 - h) * (1 - smooth(p.r, p.r + 14, d))
  }
  // Road: terrain sits just under the road and meets it with cut and fill.
  let lower = -Infinity,
    upper = Infinity,
    nearest = Infinity,
    nearY = 0,
    nearTunnel = false,
    lid = -Infinity
  forRoadNear(x, z, 75, (raw, offset, roadY, k) => {
    const sample = samples[k]
    // Distance past the road edge, measured as if the road were ±11.6 m
    // (the pit lane widens the left side).
    const d = offset < 0 ? Math.max(0, raw - sample.extra) : raw
    const y = roadY + sample.bank * (offset < -11 ? -11 : offset > 11 ? 11 : offset) - (moonlit ? 0.95 : 0.45)
    const out = d > sample.edge ? d - sample.edge : 0
    if (d < nearest) {
      nearest = d
      nearY = y
      nearTunnel = sample.tunnel
    }
    if (sample.tunnel) {
      lid = Math.max(lid, roadY + 13 - Math.max(0, d - 16) * 0.4)
      if (d < 12) lower = Math.max(lower, y)
      return
    }
    if (sample.bridge) {
      upper = Math.min(upper, roadY - 9 + Math.max(0, d - 15) * CUT)
      return
    }
    lower = Math.max(lower, y - out * FILL)
    upper = Math.min(upper, y + out * CUT)
  })
  // Between adjacent hairpins the higher bank must yield to the lower road.
  if (moonlit && nearest < 17) h = Math.min(nearY, upper)
  else if (lower > upper) h = nearY
  else h = Math.max(lower, Math.min(upper, h))
  // The lid only covers ground whose nearest road is inside the bore, so it
  // ends square at the portals.
  const lidded = lid > -Infinity && nearTunnel
  if (lidded) h = Math.max(h, lid)
  return { h, road: nearest, lidded }
}

// ---------------------------------------------------------------- data
/** Weights are stored as bytes: w = byte / 100 - 1 (−1 … 1.55). */
export const weightByte = (w: number) => Math.max(0, Math.min(255, Math.round((w + 1) * 100)))
export interface TerrainData {
  nx: number
  nz: number
  heights: Float32Array
  /** Distance to the road centreline, decimetres (capped). */
  road: Uint16Array
  /** Six material weights per vertex (weightByte). */
  weights: Uint8Array
  /** Per cell: bit 0 drawn, bit 1 has a collider. */
  cells: Uint8Array
}
function normalY(heights: Float32Array, nx: number, nz: number, i: number, j: number, step: number) {
  const H = (a: number, b: number) => heights[Math.min(nz - 1, Math.max(0, b)) * nx + Math.min(nx - 1, Math.max(0, a))]
  const ddx = H(i - 1, j) - H(i + 1, j),
    ddz = H(i, j - 1) - H(i, j + 1)
  return (2 * step) / Math.hypot(ddx, 2 * step, ddz)
}
/** The expensive pass: heights, road distance, weights and cell flags. */
export function computeTerrain(): TerrainData {
  const { x0, x1, z0, z1, step } = grid
  const nx = Math.round((x1 - x0) / step) + 1,
    nz = Math.round((z1 - z0) / step) + 1
  const heights = new Float32Array(nx * nz),
    roadF = new Float32Array(nx * nz),
    lidded = new Uint8Array(nx * nz)
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const { h, road, lidded: l } = shapedHeight(x0 + i * step, z0 + j * step)
      heights[j * nx + i] = h
      roadF[j * nx + i] = road
      lidded[j * nx + i] = l ? 1 : 0
    }
  const weights = new Uint8Array(nx * nz * 6),
    road = new Uint16Array(nx * nz)
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        x = x0 + i * step,
        z = z0 + j * step
      const rv = riverAt(x, z)
      const w = site.weights({
        x,
        z,
        y: heights[k],
        ny: normalY(heights, nx, nz, i, j, step),
        road: roadF[k],
        river: { distance: rv.distance, level: rv.level, below: rv.below, kind: rv.kind },
        lake: waterLake(x, z),
      })
      for (let m = 0; m < 6; m++) weights[k * 6 + m] = weightByte(w[m])
      road[k] = Math.min(65535, Math.round(roadF[k] * 10))
    }
  const { collide } = site
  const cells = new Uint8Array((nx - 1) * (nz - 1))
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i,
        b = a + 1,
        c = a + nx,
        d = c + 1
      const near = Math.min(roadF[a], roadF[b], roadF[c], roadF[d])
      // At the portals the lid steps from road level to the rock above the
      // bore; those steps would cut through the tunnel mouth, so they are
      // left open (the portal facades cover the edge).
      const lids = lidded[a] + lidded[b] + lidded[c] + lidded[d]
      if (lids > 0 && lids < 4 && near < 16) continue
      const x = x0 + i * step,
        z = z0 + j * step
      // Colliders: only around the course, and never on the road corridor.
      // Long courses: detail only along the road corridor (the far field
      // covers the rest), colliders only near the road.
      // (roadF only reaches 75 m; the road field's distance covers any range.)
      if (site.corridor && roadDistance(x + step / 2, z + step / 2) > site.corridor) continue
      const solid =
        x > collide.x0 && x < collide.x1 && z > collide.z0 && z < collide.z1 && near > (sprint ? 8.5 : 10.2) &&
        (!site.corridor || near < 90)
      cells[j * (nx - 1) + i] = 1 | (solid ? 2 : 0)
    }
  return { nx, nz, heights, road, weights, cells }
}

// ---------------------------------------------------------------- mesh
export interface Terrain {
  mesh: T.Mesh
  heights: Float32Array
  /** Interpolated terrain height at (x, z). */
  height(x: number, z: number): number
  /** Distance to the road centreline at the nearest grid vertex. */
  roadDistance(x: number, z: number): number
  /** Steepness 0 (flat) .. 1 (vertical) at the nearest grid vertex. */
  slope(x: number, z: number): number
}
/** Expands weight bytes into the aMat (4) and aMat2 (2) attributes. */
function weightAttributes(g: T.BufferGeometry, weights: Uint8Array, count: number) {
  const mat = new Float32Array(count * 4),
    mat2 = new Float32Array(count * 2)
  for (let k = 0; k < count; k++) {
    for (let m = 0; m < 4; m++) mat[k * 4 + m] = weights[k * 6 + m] / 100 - 1
    mat2[k * 2] = weights[k * 6 + 4] / 100 - 1
    mat2[k * 2 + 1] = weights[k * 6 + 5] / 100 - 1
  }
  g.setAttribute('aMat', new T.BufferAttribute(mat, 4))
  g.setAttribute('aMat2', new T.BufferAttribute(mat2, 2))
}
export function buildTerrain(world?: R.World, data: TerrainData = computeTerrain()): Terrain {
  const { x0, z0, step } = grid
  const { nx, nz, heights, road, weights, cells } = data
  const H = (i: number, j: number) =>
    heights[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))]
  const pos = new Float32Array(nx * nz * 3),
    nrm = new Float32Array(nx * nz * 3),
    ny = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      pos[k * 3] = x0 + i * step
      pos[k * 3 + 1] = heights[k]
      pos[k * 3 + 2] = z0 + j * step
      const ddx = H(i - 1, j) - H(i + 1, j),
        ddz = H(i, j - 1) - H(i, j + 1),
        len = Math.hypot(ddx, 2 * step, ddz)
      nrm[k * 3] = ddx / len
      nrm[k * 3 + 1] = (2 * step) / len
      nrm[k * 3 + 2] = ddz / len
      ny[k] = nrm[k * 3 + 1]
    }
  const index: number[] = [],
    collide: number[] = []
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const flags = cells[j * (nx - 1) + i]
      if (!(flags & 1)) continue
      const a = j * nx + i,
        b = a + 1,
        c = a + nx,
        d = c + 1
      // Split along the shorter diagonal so ridges follow the shape.
      const tri =
        Math.abs(heights[a] - heights[d]) < Math.abs(heights[b] - heights[c])
          ? [a, c, d, a, d, b]
          : [a, c, b, b, c, d]
      index.push(...tri)
      if (flags & 2) collide.push(...tri)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nrm, 3))
  weightAttributes(g, weights, nx * nz)
  g.setIndex(index)
  g.computeBoundingSphere()
  const mesh = new T.Mesh(g, terrainMaterial())
  mesh.name = 'WorldTerrain'
  if (world) world.createCollider(R.ColliderDesc.trimesh(pos, new Uint32Array(collide)).setFriction(0.9))
  const at = (x: number, z: number) => {
    const i = Math.round((x - x0) / step),
      j = Math.round((z - z0) / step)
    return Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))
  }
  return {
    mesh,
    heights,
    height(x, z) {
      const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / step)),
        fz = Math.max(0, Math.min(nz - 1.001, (z - z0) / step)),
        i = Math.floor(fx),
        j = Math.floor(fz),
        u = fx - i,
        v = fz - j
      const a = H(i, j),
        b = H(i + 1, j),
        c = H(i, j + 1),
        d = H(i + 1, j + 1)
      // Same triangle split as the mesh.
      if (Math.abs(a - d) < Math.abs(b - c)) return u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v
      return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)
    },
    roadDistance: (x, z) => road[at(x, z)] / 10,
    slope: (x, z) => 1 - ny[at(x, z)],
  }
}

// ---------------------------------------------------------------- far field
/**
 * Far field: a coarse 40 m grid around the playable terrain with the same
 * natural shape plus the site's far relief, so every view ends in real
 * ridges or open sea instead of a grid edge. Visual only; sits 2.5 m under
 * the detailed mesh where they overlap.
 */
export interface FarData {
  n: number
  heights: Float32Array
  weights: Uint8Array
}
const FAR_STEP = 40
const insideGrid = (x: number, z: number, m: number) =>
  x > grid.x0 + m && x < grid.x1 - m && z > grid.z0 + m && z < grid.z1 - m
/** Covered by the detailed terrain (inside the grid, and the corridor if any). */
const inside = (x: number, z: number, m: number) =>
  insideGrid(x, z, m) && (!site.corridor || roadDistance(x, z) < site.corridor - m - 30)
export function computeFar(): FarData {
  const R0 = site.farRadius,
    step = FAR_STEP,
    n = Math.round((2 * R0) / step) + 1
  const heights = new Float32Array(n * n),
    weights = new Uint8Array(n * n * 6)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -R0 + i * step,
        z = -R0 + j * step
      let h = carvedHeight(x, z)
      if (site.far) h = site.far(x, z, h)
      // Sink under the detail (with overlap round a road corridor).
      if (inside(x, z, site.corridor ? -40 : 0)) h -= 2.5
      heights[j * n + i] = h
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i,
        x = -R0 + i * step,
        z = -R0 + j * step
      const rv = riverAt(x, z)
      const w = site.weights({
        x,
        z,
        y: heights[k],
        ny: normalY(heights, n, n, i, j, step),
        road: 1e4,
        river: { distance: rv.distance, level: rv.level, below: rv.below, kind: rv.kind },
        lake: waterLake(x, z),
      })
      for (let m = 0; m < 6; m++) weights[k * 6 + m] = weightByte(w[m])
    }
  return { n, heights, weights }
}
export function buildFarTerrain(data: FarData = computeFar()) {
  const R0 = site.farRadius,
    step = FAR_STEP,
    { n, heights, weights } = data
  const pos = new Float32Array(n * n * 3)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i
      pos[k * 3] = -R0 + i * step
      pos[k * 3 + 1] = heights[k]
      pos[k * 3 + 2] = -R0 + j * step
    }
  const index: number[] = []
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const x = -R0 + i * step,
        z = -R0 + j * step
      // Skip cells wholly covered by the detailed terrain.
      if (inside(x, z, 0) && inside(x + step, z + step, 0)) continue
      const a = j * n + i,
        b = a + 1,
        c = a + n,
        d = c + 1
      index.push(a, c, d, a, d, b)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  weightAttributes(g, weights, n * n)
  g.setIndex(index)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  const mesh = new T.Mesh(g, terrainMaterial())
  mesh.name = 'WorldFarTerrain'
  mesh.userData.receiveOnly = true
  return mesh
}
