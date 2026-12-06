// Track dressing (2026-12-05): near-track furniture (grandstands with crowds,
// billboards, light poles, marshal posts, flags, tyre stacks) and far-field
// set pieces per theme (farms, cacti and pumpjacks, beach huts and boats,
// towers, pines and lodges, palms and ruins, hangars and planes). Every prop
// is placed through `free`, which keeps it off the road, pit lane, shortcut,
// crossing bypass, water and existing landmarks; solid props near the road
// get static colliders. Everything is batched by material at the end.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { batch, box, fairgroundNature, mesh } from './scenery'
import { kitProp, stoneShades, type KitLod } from './natureKit'
import { guardrails } from './guardrail'
import {
  bounds,
  branchProjection,
  canal,
  crossing,
  dirtLinks,
  heading,
  inWater,
  line,
  motorville,
  mountain,
  nearby,
  offsetAt,
  pitEntry,
  pitExit,
  polyProjection,
  railX,
  roadHeight,
  seaLine,
  seabreeze,
  trackId,
  trackPoint,
  type TrackId,
} from './track'
import { dinerSite, grandstandSite, landscape } from './landmarks'

export type Theme = 'fair' | 'desert' | 'coast' | 'city' | 'snow' | 'jungle' | 'airfield' | 'pier' | 'autumn' | 'factory'
export const trackTheme: Record<TrackId, Theme> = {
  motorville: 'fair',
  cactus: 'desert',
  seabreeze: 'coast',
  metro: 'city',
  alpine: 'snow',
  jungle: 'jungle',
  airfield: 'airfield',
  pier: 'pier',
  maple: 'autumn',
  works: 'factory',
  pinewood: 'autumn',
  harbor: 'coast',
  caldera: 'jungle',
}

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
const ball = (p: T.Object3D, c: string, x: number, y: number, z: number, r: number) =>
  mesh(p, new T.IcosahedronGeometry(r, 0), c, x, y, z)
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
type TreeKind = 'round' | 'pine' | 'snowpine' | 'palm' | 'cactus' | 'jungle' | 'birch' | 'dead' | 'maple'
/** Voxel variants per kind in the nature kit (tools/voxel_props.py). */
const treeVariants: Record<TreeKind, string[]> = {
  round: ['round0', 'round1', 'round2'],
  birch: ['birch0', 'birch1'],
  pine: ['pine0', 'pine1'],
  snowpine: ['snowpine0', 'snowpine1'],
  palm: ['palm0', 'palm1', 'palm2'],
  cactus: ['cactus0', 'cactus1', 'cactus2'],
  jungle: ['jungle0', 'jungle1'],
  dead: ['dead0'],
  maple: ['maple0', 'maple1'],
}
/** Random draws each kind used before the voxel kit; kept so the placement
 * sequence (and every collider after it) stays identical. */
/** Detailed cells near the racing line, quarter-cost cells beyond 32 m. */
function lodOf(p: T.Object3D): KitLod {
  return nearby(p.position.x, p.position.z).distance < 32 ? 'near' : 'far'
}
const treeDraws: Record<TreeKind, number> = { round: 2, birch: 1, pine: 1, snowpine: 1, palm: 2, cactus: 2, jungle: 5, dead: 1, maple: 2 }
export function tree(p: T.Object3D, kind: TreeKind, rand: () => number, lod: KitLod = lodOf(p)) {
  const draws = Array.from({ length: treeDraws[kind] }, rand)
  const s = 0.8 + draws[0] * 0.6
  const variants = treeVariants[kind]
  const pick = variants[Math.floor((draws[1] ?? draws[0] * 7.31) * variants.length) % variants.length]
  // Voxel cells stay near their authored size: scale 0.85-1.25.
  kitProp(p, pick, 0, 0, 0, draws[0] * 40, 0.85 + (s - 0.8) * 0.66, lod)
  return s
}
const bushKinds: Record<Theme, string[]> = {
  fair: ['bush0', 'bush1', 'bush2'],
  desert: ['sage0', 'sage1', 'dune0'],
  coast: ['dune0', 'bush0', 'sage1'],
  city: ['bush0', 'bush2'],
  snow: ['snowbush0', 'snowbush0', 'sage1'],
  jungle: ['fern0', 'fern1', 'bush0'],
  airfield: ['bush0', 'bush1', 'sage0'],
  pier: ['dune0', 'bush1', 'bush2'],
  autumn: ['bush0', 'bush2', 'sage1'],
  factory: ['sage0', 'sage1', 'bush0'],
}
/** Low bush, sagebrush, dune grass or fern for the course theme. */
export function bush(p: T.Object3D, theme: Theme, rand: () => number, lod: KitLod = lodOf(p)) {
  const kinds = bushKinds[theme]
  kitProp(p, kinds[Math.floor(rand() * kinds.length)], 0, 0, 0, rand() * 6.3, 0.8 + rand() * 0.5, lod)
}
export function rock(p: T.Object3D, color: string, rand: () => number, size = 1, lod: KitLod = lodOf(p)) {
  const r = size * (0.8 + rand() * 0.7)
  const squash = 0.7 + rand() * 0.5
  const yaw = rand() * 6
  // Spires read as hoodoos and sea stacks; keep them to the larger rocks.
  const shape = ['rock0', 'rock1', 'rock2', 'rock3'][Math.floor(yaw * 7.7) % (r > 1.6 ? 4 : 3)]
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
export function sailboat(p: T.Object3D, sail: string) {
  box(p, '#f5e6c8', 0, 0.4, 0, 2, 0.8, 6)
  box(p, '#3e5f73', 0, 0.85, 0, 2.05, 0.1, 6.05)
  cyl(p, '#8a6642', 0, 4.5, 0.4, 0.07, 0.07, 8, 4)
  const s = mesh(p, new T.ConeGeometry(1.8, 7, 3), sail, 0.6, 4.6, 0.2)
  s.scale.set(0.1, 1, 1)
}
export function lighthouse(p: T.Object3D) {
  for (let k = 0; k < 6; k++) cyl(p, k % 2 ? '#d94b3d' : '#f5e6c8', 0, 1.5 + k * 3, 0, 2.3 - k * 0.2, 2.5 - k * 0.2, 3, 10)
  cyl(p, '#2f343b', 0, 19.2, 0, 1.6, 1.6, 0.4, 10)
  glow(p, '#fff4c8', 0, 20.4, 0, 2, 2, 2)
  cone(p, '#d94b3d', 0, 22.2, 0, 1.8, 1.8, 10)
}
export function beachHut(p: T.Object3D, color: string) {
  box(p, color, 0, 1.4, 0, 3, 2.8, 3)
  box(p, '#f5e6c8', 0, 2.95, 0, 3.4, 0.3, 3.4)
  box(p, '#f5e6c8', 0, 1.1, 1.52, 1, 2, 0.05)
}
export function umbrella(p: T.Object3D, color: string) {
  cyl(p, '#f5e6c8', 0, 1.2, 0, 0.05, 0.05, 2.4, 4)
  cone(p, color, 0, 2.5, 0, 1.6, 0.6, 8)
  box(p, '#f5e6c8', 1.2, 0.1, 0.4, 1.7, 0.08, 0.8)
}
export function pumpjack(p: T.Object3D) {
  box(p, '#59636b', 0, 0.3, 0, 2.4, 0.6, 7)
  box(p, '#3e5f73', 0, 2.2, 0, 0.3, 3.6, 0.3)
  const beam = box(p, '#d94b3d', 0, 4.1, 0.3, 0.4, 0.5, 6.4)
  beam.rotation.x = 0.15
  box(p, '#2f343b', 0, 3.6, 3.4, 0.6, 1.6, 1)
  box(p, '#8d989c', 0, 1.6, -2.4, 1.4, 1.6, 1.4)
}
export function adobe(p: T.Object3D) {
  box(p, '#e0b48a', 0, 1.8, 0, 7, 3.6, 6)
  box(p, '#d4a57b', 2, 4.2, -1, 3, 1.2, 3)
  for (let i = 0; i < 5; i++) cyl(p, '#7a5236', -3 + i * 1.5, 3.3, 3.1, 0.1, 0.1, 0.7, 4).rotation.x = Math.PI / 2
  box(p, '#5a3a2a', 0, 1.1, 3.02, 1, 2.2, 0.05)
}
/** A flat window pane on a +z (or +x) wall: two triangles instead of a box. */
function pane(p: T.Object3D, c: string, lit: boolean, x: number, y: number, z: number, w: number, h: number, face: 'z' | 'x') {
  const g = new T.PlaneGeometry(w, h)
  if (face === 'x') g.rotateY(Math.PI / 2)
  if (lit) {
    if (!glowMats.has(c)) glowMats.set(c, new T.MeshBasicMaterial({ color: c }))
    const m = new T.Mesh(g, glowMats.get(c))
    m.position.set(x, y, z)
    p.add(m)
  } else mesh(p, g, c, x, y, z)
}
export function tower(p: T.Object3D, w: number, d: number, h: number, wall: string, rand: () => number) {
  box(p, wall, 0, h / 2, 0, w, h, d)
  box(p, '#59636b', 0, h + 0.4, 0, w * 0.6, 0.8, d * 0.6)
  // Lit window bands on two faces (unlit material reads like light).
  const lit = rand() < 0.5 ? '#ffe9a8' : '#bfe6ff'
  for (let y = 3; y < h - 1.5; y += 3.2)
    for (let x = -w / 2 + 1; x < w / 2 - 0.6; x += 1.8) {
      const on = rand() < 0.45
      pane(p, on ? lit : '#3e5f73', on, x, y, d / 2 + 0.03, 1, 1.4, 'z')
      if (rand() < 0.4) pane(p, lit, true, w / 2 + 0.03, y, x * (d / w), 1, 1.4, 'x')
    }
  if (rand() < 0.3) {
    cyl(p, '#8d989c', w * 0.25, h + 3, 0, 0.08, 0.08, 6, 4)
    glow(p, '#ff4a32', w * 0.25, h + 6.1, 0, 0.3, 0.3, 0.3)
  }
}
export function neonSign(p: T.Object3D, colors: string[]) {
  box(p, '#2f343b', 0, 3, 0, 0.2, 6, 0.2)
  box(p, '#263447', 0, 6.5, 0, 4.2, 2, 0.3)
  for (let i = 0; i < 4; i++) glow(p, colors[i % colors.length], -1.5 + i, 6.5, 0.17, 0.7, 1.2, 0.05)
}
export function crane(p: T.Object3D) {
  for (let k = 0; k < 10; k++) box(p, '#e8b84d', 0, 2 + k * 4, 0, 1.6, 4, 1.6)
  box(p, '#e8b84d', 8, 41, 0, 26, 1, 1)
  box(p, '#59636b', -6, 40, 0, 3, 3, 2)
  box(p, '#2f343b', 14, 30, 0, 0.1, 22, 0.1)
}
export function cabin(p: T.Object3D, snow = true) {
  box(p, '#8a5a3a', 0, 1.8, 0, 7, 3.6, 6)
  for (let y = 0.4; y < 3.5; y += 0.6) box(p, '#6b4a36', 0, y, 3.02, 7, 0.12, 0.05)
  const r = box(p, snow ? '#f4f6fb' : '#5d4a3a', 0, 4.4, 1.6, 7.8, 0.5, 3.8)
  r.rotation.x = -0.6
  box(p, snow ? '#f4f6fb' : '#5d4a3a', 0, 4.4, -1.6, 7.8, 0.5, 3.8).rotation.x = 0.6
  glow(p, '#ffd36e', -1.8, 1.9, 3.05, 1.2, 1, 0.04)
  glow(p, '#ffd36e', 1.8, 1.9, 3.05, 1.2, 1, 0.04)
  box(p, '#8d989c', 2.2, 5.4, -0.5, 0.7, 1.8, 0.7)
}
export function snowman(p: T.Object3D) {
  ball(p, '#f4f6fb', 0, 0.8, 0, 0.9)
  ball(p, '#f4f6fb', 0, 2, 0, 0.6)
  ball(p, '#f4f6fb', 0, 2.9, 0, 0.42)
  cone(p, '#e8692e', 0, 2.9, 0.5, 0.08, 0.4, 5).rotation.x = Math.PI / 2
  box(p, '#2f343b', 0, 3.4, 0, 0.6, 0.4, 0.6)
}
export function skiPylon(p: T.Object3D) {
  box(p, '#8d989c', 0, 7, 0, 0.5, 14, 0.5)
  box(p, '#8d989c', 0, 14, 0, 5, 0.4, 0.4)
  box(p, '#d94b3d', -2.2, 12.2, 0, 1, 1.2, 0.8)
  box(p, '#419e9b', 2.2, 12.2, 0, 1, 1.2, 0.8)
}
export function ruin(p: T.Object3D, rand: () => number) {
  for (let k = 0; k < 4; k++) box(p, k % 2 ? '#8f8a74' : '#a39d84', 0, 0.8 + k * 1.6, 0, 9 - k * 2, 1.6, 9 - k * 2)
  box(p, '#2f343b', 0, 1.2, 4.52, 1.4, 2, 0.05)
  for (let k = 0; k < 6; k++) box(p, '#6f7a5a', (rand() - 0.5) * 8, 0.3, (rand() - 0.5) * 8, 1 + rand(), 0.6, 1 + rand())
  kitProp(p, 'fern0', 3, 3.2, 2, 0, 1.4)
}
export function tikiHut(p: T.Object3D) {
  for (const [x, z] of [
    [-1.6, -1.6],
    [1.6, -1.6],
    [-1.6, 1.6],
    [1.6, 1.6],
  ])
    cyl(p, '#8a6642', x, 1.4, z, 0.12, 0.12, 2.8, 5)
  cone(p, '#c9a24a', 0, 3.6, 0, 3, 1.8, 6)
  box(p, '#8a6642', 0, 1.0, 1.2, 3, 0.3, 0.8)
  for (const x of [-2.6, 2.6]) {
    cyl(p, '#8a6642', x, 1, 2.6, 0.06, 0.06, 2, 4)
    glow(p, '#ffb13a', x, 2.1, 2.6, 0.25, 0.3, 0.25)
  }
}
export function hangar(p: T.Object3D, color: string) {
  box(p, color, 0, 4.5, 0, 30, 9, 22)
  const roof = mesh(p, new T.CylinderGeometry(15.2, 15.2, 22.4, 16, 1, false, -Math.PI / 2, Math.PI), color, 0, 9, 0)
  roof.rotation.x = Math.PI / 2
  roof.scale.y = 1
  roof.scale.z = 0.35
  box(p, '#3e5f73', 0, 4, 11.02, 24, 8, 0.05)
  for (let i = 0; i < 6; i++) box(p, '#59636b', -10 + i * 4, 4, 11.06, 0.12, 8, 0.05)
  box(p, '#f5e6c8', 0, 10.5, 11.1, 12, 1.4, 0.05)
}
export function plane(p: T.Object3D, body: string, trim: string) {
  box(p, body, 0, 2, 0, 1.6, 1.6, 9)
  box(p, trim, 0, 2, 0, 1.65, 0.4, 9.05)
  box(p, body, 0, 2.1, 0.5, 11, 0.2, 1.8)
  box(p, body, 0, 2.6, -4.2, 0.2, 2.2, 1.4)
  box(p, body, 0, 2.2, -4.2, 3.6, 0.15, 1)
  box(p, '#3e5f73', 0, 2.5, 3.6, 1.2, 0.5, 0.9)
  cone(p, trim, 0, 2, 5, 0.8, 1.4, 8).rotation.x = Math.PI / 2
  for (let i = 0; i < 2; i++) box(p, '#2f343b', 0, 2, 5.75, 0.15, 2.8 - i * 2.6, 0.1)
  for (const x of [-1, 1]) {
    cyl(p, '#2f343b', x, 0.35, 0.8, 0.35, 0.35, 0.25).rotation.z = Math.PI / 2
    box(p, '#8d989c', x, 0.9, 0.8, 0.1, 1.2, 0.1)
  }
}
export function controlTower(p: T.Object3D) {
  cyl(p, '#d8d0bd', 0, 9, 0, 2.2, 2.8, 18, 10)
  cyl(p, '#3e5f73', 0, 19.2, 0, 4, 3.4, 2.4, 10)
  cyl(p, '#f5e6c8', 0, 20.7, 0, 4.4, 4.4, 0.6, 10)
  cyl(p, '#8d989c', 0, 23, 0, 0.12, 0.12, 4, 4)
  glow(p, '#ff4a32', 0, 25.1, 0, 0.4, 0.4, 0.4)
}
export function windsock(p: T.Object3D) {
  cyl(p, '#d8dde0', 0, 3, 0, 0.06, 0.08, 6, 4)
  for (let k = 0; k < 4; k++) {
    const r = 0.5 - k * 0.08
    const s = cyl(p, k % 2 ? '#f5e6c8' : '#e8692e', 0.5 + k * 0.7, 5.6, 0, r, r + 0.06, 0.7, 8)
    s.rotation.z = Math.PI / 2
  }
}
export function radar(p: T.Object3D) {
  box(p, '#8d989c', 0, 3, 0, 0.6, 6, 0.6)
  const dish = mesh(p, new T.SphereGeometry(3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 3), '#f5e6c8', 0, 6.4, 0)
  dish.rotation.x = -1
}
/** Striped-roof fair kiosk (popcorn, tickets, ice cream). */
export function kiosk(p: T.Object3D, color: string) {
  box(p, '#f5e6c8', 0, 1.3, 0, 3, 2.6, 2.4)
  box(p, '#2f343b', 0, 1.5, 1.21, 2.2, 1, 0.04)
  for (let k = 0; k < 6; k++) box(p, k % 2 ? color : '#f5e6c8', -1.35 + k * 0.54, 2.85, 0.2, 0.54, 0.3, 3.2)
  box(p, color, 0, 3.4, 0, 1.4, 0.6, 0.2)
}
/** Carousel: striped canopy over a ring of horses on poles. */
export function carousel(p: T.Object3D, rand: () => number) {
  cyl(p, '#e8b84d', 0, 0.3, 0, 6, 6.2, 0.6, 16)
  cyl(p, '#f5e6c8', 0, 3, 0, 0.5, 0.5, 5, 8)
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    box(p, k % 2 ? '#d94b3d' : '#f5e6c8', Math.sin(a) * 4.6, 5.6, Math.cos(a) * 4.6, 2.6, 0.4, 1.2).rotation.y = a
    cyl(p, '#d8dde0', Math.sin(a) * 4.2, 2.6, Math.cos(a) * 4.2, 0.05, 0.05, 4.4, 4)
    box(p, crowdColors[Math.floor(rand() * crowdColors.length)], Math.sin(a) * 4.2, 1.6 + (k % 2) * 0.4, Math.cos(a) * 4.2, 0.4, 0.6, 1.2).rotation.y = a
  }
  cone(p, '#d94b3d', 0, 6.6, 0, 6.4, 2.2, 12)
}
/** Brick factory chimney with soot bands and a warning-light cap. */
export function chimney(p: T.Object3D, h = 26) {
  cyl(p, '#a3543b', 0, h / 2, 0, 1.4, 2, h, 8)
  for (const y of [h * 0.35, h * 0.7]) cyl(p, '#59636b', 0, y, 0, 1.75, 1.75, 0.6, 8)
  cyl(p, '#2f343b', 0, h + 0.3, 0, 1.5, 1.5, 0.6, 8)
  glow(p, '#ff4a32', 0, h + 0.8, 0, 0.4, 0.4, 0.4)
}
/** Saw-tooth warehouse with loading doors. */
export function warehouse(p: T.Object3D, wall: string, rand: () => number) {
  const w = 24 + Math.floor(rand() * 3) * 6
  box(p, wall, 0, 4, 0, w, 8, 16)
  for (let x = -w / 2 + 3; x < w / 2; x += 6) {
    box(p, '#8d989c', x, 9, -1, 6, 0.3, 14).rotation.z = 0.35
    box(p, '#cfe0e8', x + 2.6, 9.2, -1, 0.1, 2, 14)
  }
  for (let x = -w / 2 + 4; x < w / 2 - 2; x += 7) {
    box(p, '#59636b', x, 2.4, 8.03, 4.4, 4.8, 0.08)
    box(p, '#e8b84d', x, 5.1, 8.05, 4.4, 0.3, 0.08)
  }
}
/** Shipping container stack in two to three tiers. */
export function containers(p: T.Object3D, rand: () => number) {
  const tones = ['#c8553d', '#3f7f9f', '#e1a93f', '#4f8f6a', '#8d989c']
  for (let tier = 0; tier < 2 + Math.floor(rand() * 2); tier++)
    for (let k = 0; k < 2; k++) box(p, tones[Math.floor(rand() * tones.length)], k * 2.6 - 1.3, 1.3 + tier * 2.6, 0, 2.4, 2.5, 6)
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
export const extent = motorville
  ? { x: 315, z: 300 }
  : mountain
    ? { x: 360, z: 360 }
    : seabreeze
      ? { x: 250, z: 165 }
      : { x: bounds.x + 120, z: bounds.z + 110 }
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
  if (mountain) {
    if (Math.abs(x - railX) < 10 + r && z < 50 && z > -75) return false
    if (Math.hypot(x - (railX + 11), z - 24) < 14 + r) return false
  }
  if (seabreeze) {
    for (const [dx, dz] of [
      [0, 0],
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
    ])
      if (inWater(x + dx, z + dz, false) || z + dz > seaLine - 2) return false
    if (Math.abs(x - canal.x) < canal.half + 6 + r && z > canal.south - 6) return false
    const [x0, x1, z0, z1] = canal.marina
    if (x > x0 - 6 - r && x < x1 + 6 + r && z > z0 - 6 - r && z < z1 + 6 + r) return false
  }
  if (crossing && polyProjection(crossing.bypass, x, z).distance < 10 + r) return false
  // Circuit set pieces from circuits.ts.
  if (trackId === 'metro' && (z > 190 - r || (Math.abs(x - 10) < 62 + r && Math.abs(z - 10) < 42 + r))) return false
  if (trackId === 'alpine') {
    if (Math.hypot((x + 10) / 64, (z - 20) / 56) < 1 + r / 50) return false
    if (z > 260 && x > -230 && x < 300) return false
  }
  if (trackId === 'jungle' && (z < -200 + r || Math.hypot(x - 380, z - 330) < 190 + r)) return false
  if (trackId === 'airfield' && (Math.abs(z + 78) < 34 + r || (z < -140 + r && z > -185 - r) || (z > 125 - r && z < 185 + r && x > -170 - r && x < 20 + r)))
    return false
  if (trackId === 'pier' && (z > 195 - r || Math.hypot(x - 20, z - 40) < 40 + r)) return false
  if (trackId === 'maple' && Math.hypot(x + 20, z - 0) < 30 + r) return false
  if (trackId === 'works' && Math.hypot(x - 80, z - 60) < 34 + r) return false
  return true
}
export function dresser(scene: T.Scene, world: R.World | undefined, seed: number): Dresser {
  const art = new T.Group()
  art.name = 'Dressing'
  scene.add(art)
  const rand = seeded(seed)
  const placed = new Map<number, Placed[]>()
  const cell = (x: number, z: number) => Math.floor(x / 20) * 1000 + Math.floor(z / 20)
  const ground = (x: number, z: number) => (mountain ? roadHeight(z) - 0.2 : 0)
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
    const y = ground(x, z)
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
function trackside(d: Dresser, theme: Theme) {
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
  const stands = theme === 'city' || theme === 'airfield' || theme === 'pier' ? 5 : 3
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
  const poles = theme === 'city' || theme === 'airfield' || theme === 'coast' || theme === 'pier' || theme === 'factory' ? 60 : 26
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
  for (let k = 0; k < (theme === 'city' ? 2 : 5); k++) {
    const s = ringSpot(rand, 120, Math.min(extent.x, extent.z))
    const g = at(d.art, s.x, d.ground(s.x, s.z) + 45 + rand() * 45, s.z)
    balloon(g, tints[k % 4][0], tints[k % 4][1])
  }
}

/** Theme set pieces between the road and the backdrop. */
function farField(d: Dresser, theme: Theme) {
  const rand = d.rand
  const nearRing = () => {
    const i = Math.floor(rand() * line.length)
    const s = besideRoad(i, (rand() < 0.5 ? 1 : -1) * (22 + rand() * 60))
    return s
  }
  const wide = () => ringSpot(rand, 60, Math.max(extent.x, extent.z))
  const treeKinds: Record<Theme, TreeKind[]> = {
    fair: ['round', 'round', 'birch'],
    desert: ['cactus', 'cactus', 'dead'],
    coast: ['palm', 'palm', 'round'],
    city: ['round', 'birch'],
    snow: ['snowpine', 'snowpine', 'pine'],
    jungle: ['jungle', 'palm', 'jungle'],
    airfield: ['round', 'birch', 'pine'],
    pier: ['palm', 'palm', 'round'],
    autumn: ['maple', 'maple', 'pine', 'birch'],
    factory: ['round', 'birch', 'dead'],
  }
  const kinds = treeKinds[theme]
  // Trees: a belt near the road (solid) and scattered groves further out.
  scatter(d, theme === 'city' ? 50 : 120, 2.2, nearRing, (g) => tree(g, kinds[Math.floor(rand() * kinds.length)], rand), { radius: 0.45, h: 4 }, 2)
  for (let k = 0; k < (theme === 'city' ? 12 : 26); k++) {
    const c = wide()
    for (let j = 0; j < 7; j++) {
      const x = c.x + (rand() - 0.5) * 34,
        z = c.z + (rand() - 0.5) * 34
      if (d.free(x, z, 2, 30)) tree(d.put(x, z, 2, rand() * 6), kinds[Math.floor(rand() * kinds.length)], rand)
    }
  }
  const rockColor = { fair: '#9aa39a', desert: '#c27a4f', coast: '#a9a497', city: '#8d989c', snow: '#b9c4d2', jungle: '#4f4a4a', airfield: '#9aa39a', pier: '#a9a497', autumn: '#8f8578', factory: '#8a8f94' }[theme]
  scatter(d, 40, 2.2, wide, (g) => rock(g, rockColor, rand, 1 + rand() * 1.6), undefined, 10)
  const many = (count: number, r: number, build: (g: T.Group, k: number) => void, solid?: { w: number; h: number; d: number }, pick = wide, road = 20) =>
    scatter(d, count, r, pick, build, solid, road)
  switch (theme) {
    case 'fair':
      many(8, 12, (g) => house(g, ['#f5e6c8', '#e7c9a0', '#cfe0d8'][Math.floor(rand() * 3)], ['#b84f38', '#5d4a3a', '#3e5f73'][Math.floor(rand() * 3)]), { w: 8, h: 6, d: 7 })
      many(4, 16, (g) => barn(g), { w: 11, h: 8, d: 15 })
      many(5, 4, (g) => windmill(g), { w: 1.4, h: 18, d: 1.4 })
      many(2, 5, (g) => waterTower(g), { w: 5, h: 16, d: 5 })
      many(10, 18, (g) => cropRows(g, 24, 30, rand() < 0.5 ? '#9cbf5c' : '#e0c36a'), undefined, wide, 16)
      many(24, 1.2, (g) => hayBale(g), undefined, wide, 12)
      many(14, 12, (g) => fenceRun(g, 22), undefined, wide, 12)
      break
    case 'desert':
      many(6, 8, (g) => pumpjack(g), { w: 2.4, h: 4, d: 7 })
      many(7, 9, (g) => adobe(g), { w: 7, h: 5, d: 6 })
      many(2, 5, (g) => waterTower(g, '#c9cfd2'), { w: 5, h: 16, d: 5 })
      many(3, 4, (g) => windmill(g, '#c94a3a'), { w: 1.4, h: 18, d: 1.4 })
      many(30, 1.6, (g) => rock(g, '#b8683f', rand, 0.6), undefined, nearRing, 2)
      break
    case 'coast': {
      // Beach huts and umbrellas on the sand band, boats and buoys at sea.
      const sand = () => ({ x: -240 + rand() * 480, z: 74 + rand() * 60 })
      scatter(d, 14, 3, sand, (g, k) => beachHut(g, crowdColors[k % crowdColors.length]), { w: 3, h: 3, d: 3 }, 6)
      scatter(d, 30, 2, sand, (g, k) => umbrella(g, crowdColors[(k * 3) % crowdColors.length]), undefined, 4)
      for (let k = 0; k < 9; k++) sailboat(at(d.art, -230 + rand() * 460, -0.3, seaLine + 30 + rand() * 120, rand() * 6), crowdColors[k % crowdColors.length])
      for (let k = 0; k < 14; k++) mesh(d.art, new T.SphereGeometry(0.6, 6, 4), k % 2 ? '#d94b3d' : '#f5e6c8', -230 + rand() * 460, -0.1, seaLine + 12 + rand() * 30)
      lighthouse(at(d.art, 205, 0, seaLine - 10))
      many(8, 12, (g) => tower(g, 10, 8, 10 + rand() * 14, ['#f5e6c8', '#cfe0d8', '#e7c9a0'][Math.floor(rand() * 3)], rand), { w: 10, h: 20, d: 8 }, () => ({ x: -240 + rand() * 480, z: -160 + rand() * 100 }))
      break
    }
    case 'city':
      many(60, 13, (g) => tower(g, 12 + rand() * 8, 12 + rand() * 6, 14 + rand() * 50, ['#cfd6e0', '#9fb0c8', '#e7ddbe', '#8a9bb0', '#d8c4b0'][Math.floor(rand() * 5)], rand), { w: 14, h: 30, d: 14 }, () => {
        const s = nearRing()
        return { ...s, yaw: s.yaw }
      }, 14)
      many(40, 12, (g) => tower(g, 14, 14, 20 + rand() * 70, ['#9fb0c8', '#8a9bb0', '#cfd6e0'][Math.floor(rand() * 3)], rand), undefined, wide, 30)
      many(10, 3, (g) => neonSign(g, ['#ff4fd8', '#3ff2ff', '#ffe27a']), { w: 0.4, h: 6, d: 0.4 }, nearRing, 5)
      many(3, 8, (g) => crane(g), { w: 2, h: 40, d: 2 })
      break
    case 'snow':
      many(8, 7, (g) => cabin(g), { w: 7, h: 5, d: 6 })
      many(10, 1.5, (g) => snowman(g), undefined, nearRing, 6)
      many(30, 2.6, (g) => rock(g, '#f4f6fb', rand, 1.2), undefined, wide, 10)
      many(4, 12, (g) => fenceRun(g, 20, '#8a5a3a'), undefined, nearRing, 6)
      break
    case 'jungle':
      many(5, 12, (g) => ruin(g, rand), { w: 9, h: 6, d: 9 })
      many(9, 4, (g) => tikiHut(g), { w: 3.6, h: 4, d: 3.6 })
      many(40, 2.4, (g) => rock(g, '#3f3a3c', rand, 1.3), undefined, nearRing, 6)
      break
    case 'pier': {
      // Sea to the north, kiosks and a carousel ashore.
      box(d.art, '#3f9fc0', 0, -0.25, 330, 1000, 0.06, 260)
      for (let x = -460; x < 460; x += 4) box(d.art, '#f5f8f2', x, -0.2, 201 + (x % 3), 3, 0.04, 0.6)
      many(18, 3, (g, k) => kiosk(g, crowdColors[k % crowdColors.length]), { w: 3, h: 3, d: 2.6 }, nearRing, 6)
      many(3, 8, (g) => carousel(g, rand), { w: 12, h: 7, d: 12 })
      many(20, 2, (g, k) => umbrella(g, crowdColors[(k * 3) % crowdColors.length]), undefined, nearRing, 5)
      for (let k = 0; k < 7; k++) sailboat(at(d.art, -300 + rand() * 600, -0.3, 240 + rand() * 120, rand() * 6), crowdColors[k % crowdColors.length])
      break
    }
    case 'autumn':
      many(6, 12, (g) => house(g, ['#f5e6c8', '#e7c9a0', '#cfe0d8'][Math.floor(rand() * 3)], ['#8a3b2e', '#5d4a3a', '#3e5f73'][Math.floor(rand() * 3)]), { w: 8, h: 6, d: 7 })
      many(4, 16, (g) => barn(g), { w: 11, h: 8, d: 15 })
      many(16, 12, (g) => fenceRun(g, 22, '#8a5a3a'), undefined, nearRing, 8)
      many(26, 1.2, (g) => hayBale(g), undefined, wide, 12)
      many(8, 18, (g) => cropRows(g, 24, 30, rand() < 0.5 ? '#d9a03f' : '#b8693a'), undefined, wide, 16)
      // Extra maples so the hillsides read as autumn forest.
      scatter(d, 120, 2.2, wide, (g) => tree(g, 'maple', rand), undefined, 24)
      break
    case 'factory':
      many(16, 16, (g) => warehouse(g, ['#b8683f', '#9a5a46', '#c9bfa8', '#8d989c'][Math.floor(rand() * 4)], rand), { w: 30, h: 10, d: 17 }, nearRing, 14)
      many(10, 3, (g) => chimney(g, 18 + rand() * 16), { w: 3, h: 30, d: 3 })
      many(24, 6, (g) => containers(g, rand), { w: 5.2, h: 6, d: 6 }, nearRing, 6)
      many(4, 8, (g) => crane(g), { w: 2, h: 40, d: 2 })
      break
    case 'airfield':
      many(5, 4, (g) => windsock(g), undefined, nearRing, 8)
      many(4, 4, (g) => radar(g), { w: 0.8, h: 6, d: 0.8 })
      many(6, 12, (g) => house(g, '#e7ddbe', '#3e5f73', 10, 8, 4), { w: 11, h: 6, d: 9 })
      break
  }
}

/** Dresses the loaded course; call once after its scenery. */
export function dressTrack(scene: T.Scene, world: R.World | undefined, theme: Theme, seed = 1234) {
  const d = dresser(scene, world, seed)
  trackside(d, theme)
  farField(d, theme)
  if (motorville) fairgroundNature(d.art)
  // Continuous guardrails on both sides of the course (guardrail.ts).
  guardrails(d.art, world)
  // Ground cover last, so the placement of everything solid stays as before.
  if (theme !== 'city') {
    scatter(d, 70, 1.3, () => besideRoad(Math.floor(d.rand() * line.length), (d.rand() < 0.5 ? 1 : -1) * (12 + d.rand() * 30)), (g) => bush(g, theme, d.rand), undefined, 1.5)
    scatter(d, 50, 1.3, () => ringSpot(d.rand, 50, Math.max(extent.x, extent.z)), (g) => bush(g, theme, d.rand, 'far'), undefined, 8)
  }
  batch(d.art)
  return d.art
}
