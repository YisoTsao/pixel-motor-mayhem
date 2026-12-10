// Track dressing (2026-12-05): near-track furniture (grandstands with crowds,
// billboards, light poles, marshal posts, flags, tyre stacks) and far-field
// fairground set pieces (farms, barns, windmills) for M01. The 3D courses
// (M11–M13) dress themselves in src/world/. Every prop is placed through
// `free`, which keeps it off the road, pit lane, shortcut and existing
// landmarks; solid props near the road get static colliders. Everything is batched by material at the end.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { batch, box, fairgroundNature, mesh } from './scenery'
import { factoryProp, factoryReady, kitProp, stoneShades, type KitLod } from './natureKit'
import { guardrails } from './guardrail'
import { fairgroundArt } from './fairgroundArt'
import {
  bounds,
  branchProjection,
  dirtLinks,
  heading,
  line,
  motorville,
  nearby,
  offsetAt,
  pitEntry,
  pitExit,
  polyProjection,
  trackPoint,
} from './track'
import { dinerSite, grandstandSite, landscape } from './landmarks'

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}
const glowMats = new Map<string, T.MeshBasicMaterial>()
/** Unlit block: lit windows, neon, lamps. */
export function glow(p: T.Object3D, c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
  if (!glowMats.has(c)) glowMats.set(c, new T.MeshBasicMaterial({ color: c }))
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), glowMats.get(c))
  m.position.set(x, y, z)
  p.add(m)
  return m
}
const cyl = (p: T.Object3D, c: string, x: number, y: number, z: number, r0: number, r1: number, h: number, n = 8) =>
  mesh(p, new T.CylinderGeometry(r0, r1, h, n), c, x, y, z)
const cone = (p: T.Object3D, c: string, x: number, y: number, z: number, r: number, h: number, n = 8) =>
  mesh(p, new T.ConeGeometry(r, h, n), c, x, y, z)
/** A child group placed and turned in its parent. */
function at(p: T.Object3D, x: number, y: number, z: number, yaw = 0, s = 1) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = yaw
  g.scale.setScalar(s)
  p.add(g)
  return g
}

/* ---------- Props ---------- */

const crowdColors = ['#d94b3d', '#e8b84d', '#419e9b', '#f5e6c8', '#354661', '#e8692e', '#78996b', '#a64d67', '#89b9d1']
/** Covered grandstand, `n` bays long, rows of spectators facing +z. */
export function grandstand(p: T.Object3D, n: number, roof = '#d94b3d', rand = seeded(n * 97)) {
  const w = n * 4
  for (let row = 0; row < 6; row++) {
    box(p, row % 2 ? '#c9bfa8' : '#b5ab94', 0, 0.45 + row * 0.6, -row * 1.1, w, 0.9 + row * 1.2, 1.1).position.y = (0.9 + row * 1.2) / 2
    for (let k = 0; k < n * 5; k++) {
      if (rand() < 0.22) continue
      const x = -w / 2 + 0.4 + k * 0.8
      box(p, crowdColors[Math.floor(rand() * crowdColors.length)], x, 1.25 + row * 1.2, -row * 1.1 + 0.05, 0.42, 0.55, 0.36)
      box(p, '#e9c9a4', x, 1.66 + row * 1.2, -row * 1.1 + 0.05, 0.28, 0.24, 0.26)
    }
  }
  for (const x of [-w / 2, w / 2, 0]) box(p, '#59636b', x, 4.4, -6.5, 0.3, 8.8, 0.3)
  box(p, roof, 0, 8.9, -3.4, w + 1, 0.3, 8)
  for (let k = 0; k < n * 2; k++) box(p, k % 2 ? '#f5e6c8' : roof, -w / 2 + 1 + k * 2, 8.55, 0.5, 2, 0.5, 0.15)
  box(p, '#2f343b', 0, 0.5, 1.2, w, 1, 0.15)
}
export function billboard(p: T.Object3D, art: number, rand = seeded(art * 13)) {
  const palettes = [
    ['#e8b84d', '#d94b3d', '#263447'],
    ['#419e9b', '#f5e6c8', '#d94b3d'],
    ['#354661', '#e8b84d', '#f5e6c8'],
    ['#e8692e', '#263447', '#f5e6c8'],
    ['#a64d67', '#f2c94c', '#f5e6c8'],
  ][art % 5]
  for (const x of [-3, 3]) box(p, '#59636b', x, 2.5, 0, 0.3, 5, 0.3)
  box(p, '#f5e6c8', 0, 6.2, 0, 9, 3.6, 0.3)
  // Simple poster art: a band, a disc and a stripe of "lettering". Both faces
  // carry it, so a board seen from behind is never a blank cream slab.
  const letters = Array.from({ length: 5 }, () => (rand() - 0.5) * 0.3)
  for (const side of [1, -1]) {
    const z = (d: number) => side * d
    box(p, palettes[0], 0, 6.2, z(0.17), 8.4, 3.0, 0.05)
    box(p, palettes[1], 0, 5.2, z(0.21), 8.4, 0.7, 0.04)
    cyl(p, palettes[2], -2.6 * side, 6.6, z(0.22), 0.9, 0.9, 0.05, 12).rotation.x = Math.PI / 2
    letters.forEach((dy, i) => box(p, palettes[2], (-0.8 + i * 0.85) * side, 6.9 + dy, z(0.23), 0.6, 0.9, 0.04))
    box(p, palettes[2], 1.0 * side, 6.0, z(0.23), 4.5, 0.25, 0.04)
  }
}
export function lightPole(p: T.Object3D, h = 9) {
  cyl(p, '#59636b', 0, h / 2, 0, 0.12, 0.18, h, 6)
  box(p, '#59636b', 0.8, h - 0.1, 0, 1.8, 0.15, 0.2)
  box(p, '#2f343b', 1.6, h - 0.3, 0, 0.8, 0.25, 0.5)
  glow(p, '#fff4c8', 1.6, h - 0.45, 0, 0.7, 0.05, 0.4)
}
export function flagPole(p: T.Object3D, color: string) {
  cyl(p, '#d8dde0', 0, 4, 0, 0.06, 0.08, 8, 6)
  box(p, color, 0.9, 7.2, 0, 1.8, 1.1, 0.04)
}
export function marshalPost(p: T.Object3D) {
  box(p, '#f5e6c8', 0, 1.1, 0, 1.6, 2.2, 1.4)
  box(p, '#d94b3d', 0, 2.3, 0, 1.9, 0.2, 1.7)
  box(p, '#3e5f73', 0, 1.5, 0.71, 1.1, 0.6, 0.02)
  box(p, '#e8b84d', 0.5, 0.2, 1.0, 0.4, 0.4, 0.4)
  cyl(p, '#d8dde0', -0.9, 2, 0.6, 0.03, 0.03, 4, 4)
  box(p, '#e8b84d', -0.5, 3.6, 0.6, 0.8, 0.6, 0.02)
}
export function tyreStack(p: T.Object3D, n = 3, color = '#2f343b') {
  for (let i = 0; i < n; i++) mesh(p, new T.TorusGeometry(0.42, 0.18, 4, 10), i % 2 ? color : '#f5e6c8', 0, 0.18 + i * 0.36, 0).rotation.x = Math.PI / 2
}
export function trafficCone(p: T.Object3D) {
  cone(p, '#e8692e', 0, 0.32, 0, 0.22, 0.6)
  box(p, '#e8692e', 0, 0.02, 0, 0.46, 0.04, 0.46)
  cyl(p, '#f5f1e6', 0, 0.36, 0, 0.15, 0.17, 0.08)
}
export function tvTower(p: T.Object3D) {
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    box(p, '#8d989c', x, 3.5, z, 0.15, 7, 0.15)
  box(p, '#f5e6c8', 0, 7.2, 0, 2.6, 0.2, 2.6)
  box(p, '#2f343b', 0, 7.8, 0.6, 0.6, 0.6, 1)
  box(p, '#2f343b', 0, 7.8, 1.3, 0.4, 0.4, 0.6)
}
type TreeKind = 'round' | 'birch'
/** Voxel variants per kind in the nature kit (tools/voxel_props.py). */
const treeVariants: Record<TreeKind, string[]> = {
  round: ['round0', 'round1', 'round2'],
  birch: ['birch0', 'birch1'],
}
/** Random draws each kind used before the voxel kit; kept so the placement
 * sequence (and every collider after it) stays identical. */
/** Detailed cells near the racing line, quarter-cost cells beyond 32 m. */
function lodOf(p: T.Object3D): KitLod {
  return nearby(p.position.x, p.position.z).distance < 32 ? 'near' : 'far'
}
const treeDraws: Record<TreeKind, number> = { round: 2, birch: 1 }
const factoryRound = ['broadleaf_round', 'broadleaf_oak', 'broadleaf_round']
const factoryBirch = ['conifer_mid', 'conifer_young']
const factoryBush = ['shrub_round', 'shrub_flowering', 'shrub_round']
const factoryRock = ['boulder_granite', 'boulder_mossy_dark', 'boulder_moss', 'boulder_granite']
/** Factory boulder widths differ: scale each to the 4 m voxel rock. */
const factoryRockScale = [0.65, 0.92, 1.1, 0.65]
export function tree(p: T.Object3D, kind: TreeKind, rand: () => number, lod: KitLod = lodOf(p)) {
  const draws = Array.from({ length: treeDraws[kind] }, rand)
  const s = 0.8 + draws[0] * 0.6
  const variants = treeVariants[kind]
  const pick = variants[Math.floor((draws[1] ?? draws[0] * 7.31) * variants.length) % variants.length]
  // Voxel cells stay near their authored size: scale 0.85-1.25.
  const scale = 0.85 + (s - 0.8) * 0.66
  // Environment Art V7: factory broadleaves (8-10 m) and conifers replace
  // the voxel trees at the same spots, scaled to the voxel crown size.
  const factory = kind === 'round' ? factoryRound[variants.indexOf(pick)] : factoryBirch[variants.indexOf(pick)]
  if (!factoryProp(p, factory, 0, 0, 0, draws[0] * 40, scale * (kind === 'round' ? 0.74 : 0.62)))
    kitProp(p, pick, 0, 0, 0, draws[0] * 40, scale, lod)
  return s
}
const bushKinds = ['bush0', 'bush1', 'bush2']
/** Low fairground bush. */
export function bush(p: T.Object3D, rand: () => number, lod: KitLod = lodOf(p)) {
  const kinds = bushKinds
  const k = Math.floor(rand() * kinds.length),
    yaw = rand() * 6.3,
    s = 0.8 + rand() * 0.5
  // Voxel bushes are 3.5 x 2.5 m; the factory shrubs 1.4 x 0.6 m.
  if (!factoryProp(p, factoryBush[k], 0, 0, 0, yaw, [s * 2.2, s * 2.5, s * 2.2])) kitProp(p, kinds[k], 0, 0, 0, yaw, s, lod)
}
export function rock(p: T.Object3D, color: string, rand: () => number, size = 1, lod: KitLod = lodOf(p)) {
  const r = size * (0.8 + rand() * 0.7)
  const squash = 0.7 + rand() * 0.5
  const yaw = rand() * 6
  // Spires read as hoodoos and sea stacks; keep them to the larger rocks.
  const slot = Math.floor(yaw * 7.7) % (r > 1.6 ? 4 : 3)
  const shape = ['rock0', 'rock1', 'rock2', 'rock3'][slot]
  // Voxel rocks are 4 x 2.25 m; the factory boulders 3.6-6.2 m wide.
  const f = factoryRockScale[slot]
  if (factoryProp(p, factoryRock[slot], 0, 0, 0, yaw, [r * f, r * squash * f * 1.1, r * f])) return
  kitProp(p, shape, 0, 0, 0, yaw, [r * 0.85, r * squash * 0.9, r * 0.85], lod, stoneShades(color))
}
export function house(p: T.Object3D, wall: string, roof: string, w = 7, d = 6, h = 3.4) {
  box(p, wall, 0, h / 2, 0, w, h, d)
  const r = box(p, roof, 0, h + 0.9, 0, w + 0.6, 0.3, d * 0.62)
  r.position.z = -d * 0.22
  r.rotation.x = 0.55
  const r2 = box(p, roof, 0, h + 0.9, d * 0.22, w + 0.6, 0.3, d * 0.62)
  r2.rotation.x = -0.55
  box(p, '#3e5f73', -w * 0.25, h * 0.55, d / 2 + 0.02, 1.1, 1, 0.04)
  box(p, '#3e5f73', w * 0.25, h * 0.55, d / 2 + 0.02, 1.1, 1, 0.04)
  box(p, '#7a5236', 0, 1, d / 2 + 0.02, 0.9, 2, 0.04)
  box(p, '#8a7860', w * 0.3, h + 1.4, -d * 0.1, 0.6, 1.4, 0.6)
}
export function barn(p: T.Object3D) {
  box(p, '#b84f38', 0, 3, 0, 10, 6, 14)
  const r = box(p, '#5d4a3a', 0, 6.8, 3.5, 10.8, 0.35, 7.8)
  r.rotation.x = -0.5
  box(p, '#5d4a3a', 0, 6.8, -3.5, 10.8, 0.35, 7.8).rotation.x = 0.5
  box(p, '#f5e6c8', 0, 2.2, 7.02, 4.2, 4.4, 0.05)
  box(p, '#b84f38', 0, 2.2, 7.05, 3.6, 3.8, 0.05)
  cyl(p, '#c9cfd2', 7.5, 5, 0, 2.2, 2.2, 10, 12)
  cone(p, '#8d989c', 7.5, 10.8, 0, 2.4, 1.6, 12)
}
export function windmill(p: T.Object3D, blades = '#f5e6c8') {
  cyl(p, '#d8dde0', 0, 9, 0, 0.35, 0.6, 18, 8)
  box(p, '#d8dde0', 0, 18.2, 0.4, 1.2, 1.2, 2.4)
  for (let k = 0; k < 3; k++) {
    const b = box(p, blades, 0, 18.2, 1.7, 0.5, 9, 0.12)
    b.geometry.translate(0, 4.5, 0)
    b.rotation.z = (k / 3) * Math.PI * 2 + 0.3
  }
}
export function waterTower(p: T.Object3D, tank = '#89b9d1') {
  for (const [x, z] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ])
    box(p, '#8a7860', x, 5, z, 0.3, 10, 0.3)
  cyl(p, tank, 0, 12, 0, 3, 3, 4, 12)
  cone(p, '#d94b3d', 0, 15, 0, 3.3, 2, 12)
}
export function balloon(p: T.Object3D, a: string, b: string) {
  for (let k = 0; k < 8; k++) {
    const seg = mesh(p, new T.SphereGeometry(4, 8, 6, (k / 8) * Math.PI * 2, Math.PI / 4), k % 2 ? a : b, 0, 0, 0)
    seg.scale.y = 1.2
  }
  cone(p, a, 0, -5.4, 0, 2.2, 2.6, 8).rotation.x = Math.PI
  box(p, '#8a6642', 0, -8.2, 0, 1.4, 1, 1.4)
}
export function fenceRun(p: T.Object3D, length: number, color = '#f5e6c8') {
  for (let x = -length / 2; x <= length / 2; x += 2.5) box(p, color, x, 0.6, 0, 0.15, 1.2, 0.15)
  for (const y of [0.45, 0.95]) box(p, color, 0, y, 0, length, 0.1, 0.06)
}
export function hayBale(p: T.Object3D) {
  cyl(p, '#e0c36a', 0, 0.75, 0, 0.75, 0.75, 1.4, 10).rotation.z = Math.PI / 2
}
export function cropRows(p: T.Object3D, w: number, d: number, color: string) {
  box(p, '#8a6642', 0, 0.02, 0, w, 0.04, d)
  for (let x = -w / 2 + 1; x < w / 2; x += 2) box(p, color, x, 0.25, 0, 1, 0.5, d - 1)
}

/* ---------- Placement ---------- */

interface Placed {
  x: number
  z: number
  r: number
}
export interface Dresser {
  art: T.Group
  world: R.World | undefined
  rand: () => number
  /** True when a footprint of radius `r` at x, z is clear of road and props. */
  free(x: number, z: number, r: number, road?: number): boolean
  /** Places a prop group on the ground and reserves its footprint. */
  put(x: number, z: number, r: number, yaw?: number, scale?: number, solid?: { w: number; h: number; d: number } | { radius: number; h: number }): T.Group
  ground(x: number, z: number): number
}

/** Half size of each course's ground plane: props stay on it. */
export const extent = motorville ? { x: 315, z: 300 } : { x: bounds.x + 120, z: bounds.z + 110 }
/** Extra keep-out circles per course (existing landmarks). */
function landmarkClear(x: number, z: number, r: number) {
  if (motorville) {
    if (Math.hypot(x - dinerSite.x, z - dinerSite.z) < 16 + r) return false
    if (Math.hypot(x - grandstandSite.origin.x, z - grandstandSite.origin.z) < 18 + r) return false
    if (Math.hypot(x + 89, z - 25) < 20 + r) return false
    if (Math.abs(x) < 34 + r && Math.abs(z) < 26 + r) return false
    if (branchProjection(x, z).distance < 9 + r) return false
    for (const [idx, bx, bz] of dirtLinks) {
      const a = line[idx]
      if (polyProjection([a, new T.Vector3(bx, 0, bz)], x, z).distance < 6 + r) return false
    }
    for (const t of landscape.trees) if (Math.hypot(x - t.x, z - t.z) < 3 + r) return false
    // The showroom stage and the test lab live east of the fairgrounds.
    if (x > 200) return false
  }
  return true
}
export function dresser(scene: T.Scene, world: R.World | undefined, seed: number): Dresser {
  const art = new T.Group()
  art.name = 'Dressing'
  scene.add(art)
  const rand = seeded(seed)
  const placed = new Map<number, Placed[]>()
  const cell = (x: number, z: number) => Math.floor(x / 20) * 1000 + Math.floor(z / 20)
  const ground = () => 0
  function free(x: number, z: number, r: number, road = 4) {
    if (Math.abs(x) > extent.x - r || Math.abs(z) > extent.z - r) return false
    const near = nearby(x, z)
    if (near.distance < 8.5 + road + r) return false
    const side = offsetAt(x, z, near.index)
    if (near.index >= pitEntry - 8 && near.index <= pitExit + 4 && side < 0 && side > -26 - r) return false
    if (!landmarkClear(x, z, r)) return false
    const cx = Math.floor(x / 20),
      cz = Math.floor(z / 20)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const q of placed.get((cx + i) * 1000 + cz + j) ?? []) if (Math.hypot(q.x - x, q.z - z) < q.r + r) return false
    return true
  }
  function put(x: number, z: number, r: number, yaw = 0, scale = 1, solid?: { w: number; h: number; d: number } | { radius: number; h: number }) {
    const key = cell(x, z)
    if (!placed.has(key)) placed.set(key, [])
    placed.get(key)!.push({ x, z, r })
    const y = ground()
    if (solid && world) {
      const q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }
      if ('radius' in solid)
        world.createCollider(R.ColliderDesc.cylinder(solid.h / 2, solid.radius * scale).setTranslation(x, y + solid.h / 2, z))
      else
        world.createCollider(
          R.ColliderDesc.cuboid((solid.w * scale) / 2, (solid.h * scale) / 2, (solid.d * scale) / 2)
            .setTranslation(x, y + (solid.h * scale) / 2, z)
            .setRotation(q),
        )
    }
    return at(art, x, y, z, yaw, scale)
  }
  return { art, world, rand, free, put, ground }
}
/** A spot `offset` metres beside centreline index `i`, facing the road. */
export function besideRoad(i: number, offset: number) {
  const p = trackPoint(i, offset)
  return { x: p.x, z: p.z, yaw: heading(i) + (offset > 0 ? -Math.PI / 2 : Math.PI / 2) }
}
/** Random spot in a ring around the origin. */
function ringSpot(rand: () => number, inner: number, outer: number) {
  const a = rand() * Math.PI * 2,
    d = inner + rand() * (outer - inner)
  return { x: Math.sin(a) * d, z: Math.cos(a) * d }
}
/** Tries up to `tries` random spots from `pick` and places `build` where free. */
export function scatter(
  d: Dresser,
  count: number,
  r: number,
  pick: () => { x: number; z: number; yaw?: number },
  build: (g: T.Group, k: number) => void,
  solid?: { w: number; h: number; d: number } | { radius: number; h: number },
  road = 4,
) {
  let made = 0
  for (let tries = 0; tries < count * 12 && made < count; tries++) {
    const s = pick()
    if (!d.free(s.x, s.z, r, road)) continue
    build(d.put(s.x, s.z, r, s.yaw ?? d.rand() * Math.PI * 2, 1, solid), made)
    made++
  }
  return made
}

/* ---------- Recipes ---------- */

/** Near-track furniture shared by every course. */
function trackside(d: Dresser) {
  const rand = d.rand
  const n = line.length
  // Start area: flags on both sides and a TV tower.
  for (let k = -3; k <= 3; k++) {
    const i = (k * 2 + n) % n
    for (const side of [1, -1]) {
      const s = besideRoad(i, side * 13)
      if (d.free(s.x, s.z, 0.6, 1)) flagPole(d.put(s.x, s.z, 0.6, s.yaw, 1, { radius: 0.1, h: 8 }), crowdColors[(k + 3 + (side > 0 ? 0 : 3)) % crowdColors.length])
    }
  }
  // Grandstands facing the road on the outside, a few per course.
  const stands = 3
  scatter(
    d,
    stands,
    11,
    () => {
      const i = Math.floor(rand() * n)
      const s = besideRoad(i, 24 + rand() * 6)
      return { x: s.x, z: s.z, yaw: s.yaw + Math.PI }
    },
    (g) => grandstand(g, 4, ['#d94b3d', '#419e9b', '#354661', '#e8692e'][Math.floor(rand() * 4)], rand),
    { w: 17, h: 9, d: 8 },
    2,
  )
  // Billboards, marshal posts, TV towers and light poles along both sides.
  scatter(
    d,
    16,
    5,
    () => {
      const i = Math.floor(rand() * n),
        side = rand() < 0.65 ? 1 : -1
      const s = besideRoad(i, side * (17 + rand() * 8))
      return { x: s.x, z: s.z, yaw: s.yaw + Math.PI }
    },
    (g, k) => billboard(g, k, rand),
    { w: 9, h: 8, d: 0.6 },
    1,
  )
  scatter(
    d,
    10,
    1.6,
    () => {
      const i = Math.floor(rand() * n),
        side = rand() < 0.5 ? 1 : -1
      const s = besideRoad(i, side * 13.5)
      return { x: s.x, z: s.z, yaw: s.yaw + Math.PI }
    },
    (g) => marshalPost(g),
    { w: 1.6, h: 2.4, d: 1.4 },
    0.5,
  )
  scatter(
    d,
    3,
    2,
    () => {
      const i = Math.floor(rand() * n)
      const s = besideRoad(i, (rand() < 0.5 ? 1 : -1) * 18)
      return { x: s.x, z: s.z, yaw: s.yaw + Math.PI }
    },
    (g) => tvTower(g),
    { w: 2.4, h: 7.5, d: 2.4 },
    1,
  )
  const poles = 26
  for (let k = 0; k < poles; k++) {
    const i = Math.floor((k / poles) * n),
      side = k % 2 ? 1 : -1
    const s = besideRoad(i, side * 12.6)
    if (d.free(s.x, s.z, 0.4, 0.2)) lightPole(d.put(s.x, s.z, 0.4, s.yaw + Math.PI / 2 + (side > 0 ? Math.PI : 0), 1, { radius: 0.18, h: 9 }))
  }
  // Tyre stacks and cones at corner exits, on the outside.
  for (let i = 0; i < n; i += 3) {
    let bend = heading((i + 4) % n) - heading((i - 4 + n) % n)
    bend = Math.atan2(Math.sin(bend), Math.cos(bend))
    if (Math.abs(bend) < 0.35) continue
    const side = bend > 0 ? -1 : 1
    const s = besideRoad(i, side * (11 + rand() * 2))
    if (d.free(s.x, s.z, 0.7, 0)) tyreStack(d.put(s.x, s.z, 0.7, 0, 1, { radius: 0.6, h: 1.1 }), 3, rand() < 0.5 ? '#d94b3d' : '#2f343b')
  }
  scatter(
    d,
    18,
    0.5,
    () => {
      const i = Math.floor(rand() * n)
      return besideRoad(i, (rand() < 0.5 ? 1 : -1) * (10 + rand() * 3))
    },
    (g) => trafficCone(g),
    undefined,
    0,
  )
  // Hot-air balloons drift high over the far field (no colliders).
  const tints = [
    ['#d94b3d', '#f5e6c8'],
    ['#e8b84d', '#419e9b'],
    ['#a64d67', '#f2c94c'],
    ['#3a7bd5', '#f5e6c8'],
  ]
  for (let k = 0; k < 5; k++) {
    const s = ringSpot(rand, 120, Math.min(extent.x, extent.z))
    const g = at(d.art, s.x, d.ground(s.x, s.z) + 45 + rand() * 45, s.z)
    balloon(g, tints[k % 4][0], tints[k % 4][1])
  }
}

/** Fairground set pieces between the road and the backdrop. */
function farField(d: Dresser) {
  const rand = d.rand
  const nearRing = () => {
    const i = Math.floor(rand() * line.length)
    const s = besideRoad(i, (rand() < 0.5 ? 1 : -1) * (22 + rand() * 60))
    return s
  }
  const wide = () => ringSpot(rand, 60, Math.max(extent.x, extent.z))
  const kinds: TreeKind[] = ['round', 'round', 'birch']
  // Trees: a belt near the road (solid) and scattered groves further out.
  scatter(d, 120, 2.2, nearRing, (g) => tree(g, kinds[Math.floor(rand() * kinds.length)], rand), { radius: 0.45, h: 4 }, 2)
  for (let k = 0; k < 26; k++) {
    const c = wide()
    for (let j = 0; j < 7; j++) {
      const x = c.x + (rand() - 0.5) * 34,
        z = c.z + (rand() - 0.5) * 34
      if (d.free(x, z, 2, 30)) tree(d.put(x, z, 2, rand() * 6), kinds[Math.floor(rand() * kinds.length)], rand)
    }
  }
  const rockColor = '#9aa39a'
  scatter(d, 40, 2.2, wide, (g) => rock(g, rockColor, rand, 1 + rand() * 1.6), undefined, 10)
  const many = (count: number, r: number, build: (g: T.Group, k: number) => void, solid?: { w: number; h: number; d: number }, pick = wide, road = 20) =>
    scatter(d, count, r, pick, build, solid, road)
  many(8, 12, (g) => house(g, ['#f5e6c8', '#e7c9a0', '#cfe0d8'][Math.floor(rand() * 3)], ['#b84f38', '#5d4a3a', '#3e5f73'][Math.floor(rand() * 3)]), { w: 8, h: 6, d: 7 })
  many(4, 16, (g) => barn(g), { w: 11, h: 8, d: 15 })
  many(5, 4, (g) => windmill(g), { w: 1.4, h: 18, d: 1.4 })
  many(2, 5, (g) => waterTower(g), { w: 5, h: 16, d: 5 })
  many(10, 18, (g) => cropRows(g, 24, 30, rand() < 0.5 ? '#9cbf5c' : '#e0c36a'), undefined, wide, 16)
  many(24, 1.2, (g) => hayBale(g), undefined, wide, 12)
  many(14, 12, (g) => fenceRun(g, 22), undefined, wide, 12)
}

/** Dresses the loaded course; call once after its scenery. */
export function dressTrack(scene: T.Scene, world: R.World | undefined, seed = 1234) {
  const d = dresser(scene, world, seed)
  trackside(d)
  farField(d)
  if (motorville) fairgroundNature(d.art)
  // Continuous guardrails on both sides of the course (guardrail.ts).
  guardrails(d.art, world)
  // Ground cover last, so the placement of everything solid stays as before.
  scatter(d, 70, 1.3, () => besideRoad(Math.floor(d.rand() * line.length), (d.rand() < 0.5 ? 1 : -1) * (12 + d.rand() * 30)), (g) => bush(g, d.rand), undefined, 1.5)
  scatter(d, 50, 1.3, () => ringSpot(d.rand, 50, Math.max(extent.x, extent.z)), (g) => bush(g, d.rand, 'far'), undefined, 8)
  // Environment Art V7 set dressing for the hybrid picture (fairgroundArt.ts).
  if (motorville && factoryReady()) fairgroundArt(d, landscape.hills, besideRoad)
  batch(d.art)
  return d.art
}
