import * as T from 'three'
import { batch, mesh } from './scenery'
import { factoryProp } from './natureKit'
import { heading, line, nearby, trackPoint } from './track'
import { libraryGround } from './world/libraryGround'
import type { Dresser } from './props'
import { dinerSite, grandstandSite } from './landmarks'
import { addSpinner, carnivalSet, carnivalStats, plaza } from './carnivalSet'
// Environment Art V7, Phase 4 (M01 Motorville, ENV_ART_001): the hybrid
// picture's fairground set dressing. Only built when the material library
// and the factory kit are loaded (props.ts dressTrack); the pixel picture
// keeps the voxel set. Everything here is visual: it stands behind the
// guardrails (11 m) or far in the infield, and is placed after every solid
// prop, so no collider and no earlier placement moves.
//
//  - white picket fence along the outer fence line (baked posts, scenery.ts)
//  - red, white and blue bunting on the start straight and grandstand stretch
//  - flowerbeds outside the fence
//  - stone retaining walls holding raised lawns with flowers
//  - a Ferris wheel and a carousel in the infield
//  - smooth forested hills ringing the fairgrounds (replaces voxel mounds)

const cream = '#f5e6c8',
  red = '#d94b3d',
  gold = '#e8b84d',
  teal = '#419e9b',
  navy = '#2f4f8f',
  white = '#f3efe4'

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Merges flat triangle lists per colour into `parent` (one mesh each). */
class Tris {
  private lists = new Map<string, number[]>()
  add(color: string, ...v: number[]) {
    if (!this.lists.has(color)) this.lists.set(color, [])
    this.lists.get(color)!.push(...v)
  }
  /** Quad a-b-c-d, both windings when `twoSided`. */
  quad(color: string, a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3, twoSided = false) {
    this.add(color, ...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray())
    if (twoSided) this.add(color, ...a.toArray(), ...c.toArray(), ...b.toArray(), ...a.toArray(), ...d.toArray(), ...c.toArray())
  }
  flush(parent: T.Object3D) {
    for (const [color, v] of this.lists) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
      g.computeVertexNormals()
      mesh(parent, g, color, 0, 0, 0)
    }
    this.lists.clear()
  }
}

/** A cylinder strut between two points. */
function strut(p: T.Object3D, color: string, a: T.Vector3, b: T.Vector3, r: number, sides = 6) {
  const len = a.distanceTo(b)
  const m = mesh(p, new T.CylinderGeometry(r, r, len, sides), color, 0, 0, 0)
  m.position.copy(a).add(b).multiplyScalar(0.5)
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  return m
}

/** What was placed (logged once with ?telemetry for the capture tools). */
const stats = { rides: [] as [number, number][], terraces: [] as [number, number][] }

/* ---------- Fence line ---------- */

const fenceOffset = 11.55
/** Fence spans: baked posts every 4 line points on the outside (+) of the loop. */
function fenceSpans() {
  const n = line.length,
    spans: [T.Vector3, T.Vector3, number][] = []
  for (let i = 0; i < n; i += 4) {
    const a = trackPoint(i, fenceOffset),
      b = trackPoint((i + 4) % n, fenceOffset)
    if (a.distanceTo(b) < 14) spans.push([a, b, i])
  }
  return spans
}

/** Pointed pickets (flat two-sided cards) and two rails between the posts. */
function pickets(art: T.Object3D) {
  const tris = new Tris()
  const w = 0.11,
    h = 1.02,
    tip = 0.12,
    spacing = 0.3
  for (const [a, b] of fenceSpans()) {
    const dir = b.clone().sub(a),
      len = dir.length()
    dir.normalize()
    // Rails (front faces both ways) at knee and top height.
    for (const y of [0.32, 0.8]) {
      const lo = new T.Vector3(0, y, 0),
        hi = new T.Vector3(0, y + 0.08, 0)
      tris.quad(white, a.clone().add(lo), b.clone().add(lo), b.clone().add(hi), a.clone().add(hi), true)
    }
    const count = Math.floor(len / spacing)
    for (let k = 1; k < count; k++) {
      const c = a.clone().addScaledVector(dir, (k * len) / count)
      const sideAlong = dir.clone().multiplyScalar(w / 2)
      const p0 = c.clone().sub(sideAlong),
        p1 = c.clone().add(sideAlong)
      const q0 = p0.clone().setY(h - tip),
        q1 = p1.clone().setY(h - tip),
        apex = c.clone().setY(h)
      p0.y = p1.y = 0.04
      tris.quad(white, p0, p1, q1, q0, true)
      tris.add(white, ...q0.toArray(), ...q1.toArray(), ...apex.toArray(), ...q0.toArray(), ...apex.toArray(), ...q1.toArray())
    }
  }
  tris.flush(art)
}

/** Red, white and blue bunting swagged between the posts at the start and the grandstand. */
function bunting(art: T.Object3D) {
  const n = line.length,
    top = 1.55,
    steps = 8,
    tris = new Tris()
  const bands = [navy, cream, red]
  const wanted = new Set<number>()
  for (let i = -28; i <= 28; i += 4) wanted.add((i + n) % n)
  for (let i = 8; i <= 36; i += 4) wanted.add(i)
  for (const [a0, b0, i] of fenceSpans()) {
    if (!wanted.has(i)) continue
    // Just inside the posts, over the guardrail.
    const inward = (p: T.Vector3, k: number) => trackPoint(k, 11.3).setY(p.y)
    const a = inward(a0, i),
      b = inward(b0, (i + 4) % n)
    const depth = (t: number) => 0.22 + 0.68 * Math.sin(Math.PI * t)
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps,
        t1 = (s + 1) / steps
      const x0 = a.clone().lerp(b, t0),
        x1 = a.clone().lerp(b, t1)
      bands.forEach((color, k) => {
        const v = (x: T.Vector3, t: number, f: number) => x.clone().setY(top - (depth(t) * f) / 3)
        tris.quad(color, v(x0, t0, k), v(x0, t0, k + 1), v(x1, t1, k + 1), v(x1, t1, k), true)
      })
    }
  }
  tris.flush(art)
}

/** Flowering shrub ringed by flower and grass clumps just outside the fence. */
function flowerbeds(d: Dresser, besideRoad: (i: number, o: number) => { x: number; z: number; yaw: number }) {
  const rand = seeded(9011)
  const n = line.length
  let made = 0
  for (let tries = 0; tries < 400 && made < 30; tries++) {
    const i = Math.floor(rand() * n),
      side = rand() < 0.55 ? 1 : -1
    const s = besideRoad(i, side * (12.8 + rand() * 2.4))
    if (!d.free(s.x, s.z, 2, 0.5)) continue
    const g = d.put(s.x, s.z, 2, s.yaw)
    clumpRing(g, rand, 0)
    made++
  }
}
function clumpRing(g: T.Object3D, rand: () => number, y: number) {
  factoryProp(g, rand() < 0.5 ? 'shrub_flowering' : 'shrub_azalea', 0, y, 0, rand() * 6.3, 1.5 + rand() * 0.4)
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + rand() * 0.5,
      r = 1.2 + rand() * 0.8
    factoryProp(g, k % 3 === 2 ? 'grass_clump' : 'flower_clump', Math.cos(a) * r, y, Math.sin(a) * r, rand() * 6.3, 1.5 + rand() * 0.7)
  }
}

/* ---------- Retaining walls and raised lawns ---------- */

let lawnMaterial: T.MeshLambertMaterial | undefined
function lawn() {
  return (lawnMaterial ??= libraryGround(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })))
}

/**
 * Raised lawn held by a dry-stone wall (factory wall_stone, 6.7 m modules)
 * outside the fence: the wall at 13.9 m, a flat lawn to 19 m, then a grass
 * bank down to the field at 23.5 m. Ends ramp down over 3 points.
 */
function terraces(d: Dresser) {
  const n = line.length,
    rand = seeded(5150),
    H = 1.6
  // Free 10-point stretches (about 22 m) outside the fence, up to four; the
  // bank foot may run under a tree, the wall and lawn may not.
  const stretches: [number, number][] = []
  const clear = (i: number) => [15.5, 18.5].every((o) => {
    const p = trackPoint(i % n, o)
    return d.free(p.x, p.z, 1.6, 0.5)
  })
  for (let start = 30; start < 30 + n && stretches.length < 4; start += 1) {
    let ok = true
    for (let i = start; i <= start + 10 && ok; i++) ok = clear(i)
    if (!ok) continue
    stretches.push([start, start + 10])
    start += 30
  }
  stats.terraces = stretches
  const grass = new T.Color('#8fa966'),
    bank = new T.Color('#7f9a5c')
  for (const [i0, i1] of stretches) {
    for (let i = i0; i <= i1; i++)
      for (const o of [15.5, 18.5]) {
        const p = trackPoint(i % n, o)
        d.put(p.x, p.z, 1.6)
      }
    const height = (t: number) => H * T.MathUtils.smoothstep(t - i0, 0, 3) * T.MathUtils.smoothstep(i1 - t, 0, 3)
    // Lawn strip: rows across (wall back, lawn edge, bank foot) per 0.5 point.
    const pos: number[] = [],
      col: number[] = []
    const across = [14.25, 19, 23.5]
    const row = (t: number) => {
      const k = Math.floor(t),
        f = t - k,
        h = height(t)
      return across.map((o, j) => {
        const a = trackPoint(k % n, o),
          b = trackPoint((k + 1) % n, o)
        return a.lerp(b, f).setY(j < 2 ? h + 0.02 : 0.01)
      })
    }
    for (let t = i0; t < i1; t += 0.5) {
      const r0 = row(t),
        r1 = row(t + 0.5)
      for (let j = 0; j < 2; j++) {
        const c = j === 0 ? grass : bank
        for (const v of [r0[j], r0[j + 1], r1[j + 1], r0[j], r1[j + 1], r1[j]]) {
          pos.push(v.x, v.y, v.z)
          col.push(c.r, c.g, c.b)
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    d.art.add(new T.Mesh(g, lawn()))
    // Wall modules along the face, scaled to the lawn height.
    const pathLen = trackPoint(i0, 13.9).distanceTo(trackPoint(i1, 13.9))
    const modules = Math.max(1, Math.round(pathLen / 6.2))
    for (let m = 0; m < modules; m++) {
      const t = i0 + ((m + 0.5) / modules) * (i1 - i0)
      const k = Math.floor(t),
        p = trackPoint(k % n, 13.9).lerp(trackPoint((k + 1) % n, 13.9), t - k)
      const h = height(t)
      if (h < 0.25) continue
      const yaw = heading(k % n) - Math.PI / 2
      factoryProp(d.art, 'wall_stone', p.x, 0, p.z, yaw, [((pathLen / modules) * 1.04) / 6.7, (h + 0.12) / 2.85, 0.75])
    }
    // Flowers and shrubs on the lawn.
    for (let t = i0 + 2; t < i1 - 1; t += 2.2) {
      const k = Math.floor(t),
        p = trackPoint(k % n, 15.8 + rand() * 2.4)
      const g2 = new T.Group()
      g2.position.set(p.x, 0, p.z)
      d.art.add(g2)
      if (rand() < 0.45) clumpRing(g2, rand, height(t))
      else
        for (let c = 0; c < 4; c++)
          factoryProp(g2, c % 2 ? 'grass_clump' : 'flower_clump', (rand() - 0.5) * 2.4, height(t), (rand() - 0.5) * 2.4, rand() * 6.3, 1.6)
    }
  }
}

/* ---------- Rides ---------- */

/**
 * Parts that move (Ferris wheel rotor and cabins, carousel top): kept out of
 * the static batch and handed to the live group in fairgroundArt.
 */
const moving: { object: T.Object3D; axis: 'y' | 'z'; speed: number; level?: T.Object3D[] }[] = []

/** Ferris wheel facing +z in local space, about 23 m tall (built at 1.3x). */
function ferrisWheel(frame: T.Object3D) {
  const R = 10,
    hubY = 12.4
  const g = frame
  // The wheel turns about its hub: rings, spokes and cabin pivots live in
  // `wheel` (hub at its origin); each cabin hangs level in its own group.
  const rotor = new T.Group()
  rotor.position.set(0, hubY, 0)
  g.add(rotor)
  const wheel = new T.Group()
  rotor.add(wheel)
  const hub = new T.Vector3(0, 12.4, 0)
  // Base deck and ticket booth.
  mesh(g, new T.BoxGeometry(15, 0.45, 7), cream, 0, 0.22, 0)
  mesh(g, new T.BoxGeometry(15.2, 0.16, 7.2), red, 0, 0.5, 0)
  mesh(g, new T.BoxGeometry(2, 2.4, 1.6), teal, 5.4, 1.65, 2.2)
  mesh(g, new T.BoxGeometry(2.3, 0.3, 1.9), red, 5.4, 3, 2.2)
  // A-frame legs on both faces.
  for (const z of [-1.7, 1.7]) {
    for (const x of [-5.8, 5.8]) strut(g, white, new T.Vector3(x, 0.5, z), hub.clone().setZ(z), 0.22, 8)
    strut(g, white, new T.Vector3(-3.4, 6, z), new T.Vector3(3.4, 6, z), 0.14, 6)
  }
  strut(g, '#9aa3a8', hub.clone().setZ(-2.1), hub.clone().setZ(2.1), 0.55, 12)
  const o = new T.Vector3()
  for (const z of [-1.25, 1.25]) {
    mesh(wheel, new T.TorusGeometry(R, 0.17, 6, 72), z > 0 ? red : white, 0, 0, z)
    mesh(wheel, new T.TorusGeometry(R * 0.55, 0.11, 6, 48), gold, 0, 0, z)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2
      strut(wheel, white, o.clone().setZ(z), new T.Vector3(Math.cos(a) * R, Math.sin(a) * R, z), 0.07, 4)
    }
    // Star medallion on the hub.
    mesh(wheel, new T.CylinderGeometry(1.5, 1.5, 0.12, 10), gold, 0, 0, z * 1.45).rotation.x = Math.PI / 2
  }
  // Marquee bulbs round the rim.
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2
    const b = new T.Mesh(bulbGeometry, bulbMaterial)
    b.position.set(Math.cos(a) * (R + 0.2), Math.sin(a) * (R + 0.2), 1.3)
    wheel.add(b)
  }
  const cabins = [red, gold, teal, navy, '#e8692e', '#a64d67']
  const level: T.Object3D[] = []
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.13
    const pivot = new T.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0)
    strut(wheel, '#9aa3a8', pivot.clone().setZ(-1.3), pivot.clone().setZ(1.3), 0.06, 4)
    const c = cabins[k % cabins.length]
    const cabin = new T.Group()
    cabin.position.copy(pivot)
    rotor.add(cabin)
    level.push(cabin)
    mesh(cabin, new T.CylinderGeometry(0.72, 0.62, 1.05, 10), c, 0, -1.25, 0)
    mesh(cabin, new T.CylinderGeometry(0.66, 0.66, 0.12, 10), cream, 0, -0.98, 0)
    mesh(cabin, new T.ConeGeometry(0.86, 0.55, 10), c, 0, -0.45, 0)
    strut(cabin, '#9aa3a8', new T.Vector3(), new T.Vector3(0, -0.5, 0), 0.04, 4)
  }
  // Cabins orbit with the wheel: they are re-parented beside it and follow
  // its angle in carnivalFrame (see addSpinner keepLevel).
  moving.push({ object: rotor, axis: 'z', speed: 0.12, level })
}
const bulbMaterial = new T.MeshBasicMaterial({ color: '#fff1b8' })
const bulbGeometry = new T.IcosahedronGeometry(0.13, 0)

/** Carousel with a striped canopy and horses on gilded poles, 7 m across. */
function carousel(base: T.Object3D) {
  mesh(base, new T.CylinderGeometry(6.3, 6.5, 0.55, 32), cream, 0, 0.28, 0)
  // Everything above the deck turns.
  const g = new T.Group()
  base.add(g)
  moving.push({ object: g, axis: 'y', speed: 0.35 })
  mesh(g, new T.CylinderGeometry(6.35, 6.35, 0.16, 32), red, 0, 0.5, 0)
  mesh(g, new T.CylinderGeometry(1.25, 1.25, 4.4, 16), teal, 0, 2.75, 0)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    mesh(g, new T.BoxGeometry(0.7, 1.4, 0.06), '#cfe0d8', Math.sin(a) * 1.27, 3, Math.cos(a) * 1.27).rotation.y = a
  }
  // Canopy: 16 striped wedges, a gilded band and a scalloped valance.
  const wedges = 16
  for (let k = 0; k < wedges; k++) {
    const cone = new T.ConeGeometry(7.1, 2.4, 3, 1, false, (k / wedges) * Math.PI * 2, (Math.PI * 2) / wedges)
    mesh(g, cone, k % 2 ? cream : red, 0, 6.15, 0)
  }
  mesh(g, new T.CylinderGeometry(7.1, 7.1, 0.5, 32, 1, true), gold, 0, 4.7, 0)
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2
    const s = mesh(g, new T.CylinderGeometry(0.42, 0.42, 0.08, 8, 1, false, 0, Math.PI), k % 2 ? red : cream, Math.sin(a) * 7.12, 4.45, Math.cos(a) * 7.12)
    s.rotation.set(Math.PI / 2, 0, 0)
    s.rotation.y = a
  }
  mesh(g, new T.SphereGeometry(0.4, 10, 8), gold, 0, 7.55, 0)
  strut(g, cream, new T.Vector3(0, 7.5, 0), new T.Vector3(0, 9, 0), 0.05)
  const flag = new T.BufferGeometry()
  flag.setAttribute('position', new T.Float32BufferAttribute([0, 9, 0, 0, 8.4, 0, 1, 8.7, 0, 0, 9, 0, 1, 8.7, 0, 0, 8.4, 0], 3))
  flag.computeVertexNormals()
  mesh(g, flag, red, 0, 0, 0)
  // Horses on poles, two rings.
  const coats = [white, '#c79a62', cream, '#5b4636']
  for (let k = 0; k < 12; k++) {
    const ring = k % 2 ? 3.2 : 4.9,
      a = (k / 12) * Math.PI * 2
    const x = Math.sin(a) * ring,
      z = Math.cos(a) * ring
    strut(g, gold, new T.Vector3(x, 0.55, z), new T.Vector3(x, 4.5, z), 0.05, 6)
    const horse = new T.Group()
    horse.position.set(x, 1.35 + (k % 3) * 0.25, z)
    horse.rotation.y = a + Math.PI / 2
    g.add(horse)
    const coat = coats[k % coats.length]
    mesh(horse, new T.CapsuleGeometry(0.26, 0.75, 4, 8), coat, 0, 0, 0).rotation.z = Math.PI / 2
    mesh(horse, new T.CapsuleGeometry(0.12, 0.38, 3, 6), coat, 0.52, 0.35, 0).rotation.z = -0.6
    mesh(horse, new T.BoxGeometry(0.42, 0.2, 0.2), coat, 0.74, 0.55, 0)
    mesh(horse, new T.BoxGeometry(0.42, 0.08, 0.56), red, -0.05, 0.27, 0)
    for (const lx of [-0.32, 0.32])
      for (const lz of [-0.12, 0.12]) mesh(horse, new T.CylinderGeometry(0.05, 0.04, 0.6, 5), coat, lx, -0.42, lz).rotation.z = lx > 0 ? -0.5 : 0.5
    mesh(horse, new T.BoxGeometry(0.1, 0.32, 0.08), gold, -0.6, 0.05, 0).rotation.z = 0.6
  }
}

/**
 * Places the rides where the dressing left room: a 4 m grid search for a
 * free footprint 30-80 m from the racing line, preferring about 45 m (big
 * enough to read from the road, clear of the guardrail and every prop).
 */
function rides(d: Dresser, group: T.Group) {
  const look = trackPoint(0, 0)
  const place = (r: number, want: number, build: (g: T.Group) => void) => {
    let best: { x: number; z: number; score: number } | undefined
    for (let x = -300; x <= 300; x += 4)
      for (let z = -290; z <= 290; z += 4) {
        const dist = nearby(x, z).distance
        if (dist < 30 + r || dist > 80) continue
        if (!d.free(x, z, r, 14)) continue
        const score = Math.abs(dist - want) + Math.hypot(x - look.x, z - look.z) * 0.05
        if (!best || score < best.score) best = { x, z, score }
      }
    if (!best) return false
    const g = d.put(best.x, best.z, r)
    // Face the start straight: local +z toward it.
    const holder = new T.Group()
    holder.position.copy(g.position)
    holder.rotation.y = Math.atan2(look.x - best.x, look.z - best.z)
    group.add(holder)
    plaza(holder, r + 3)
    build(holder)
    stats.rides.push([best.x, best.z])
    return true
  }
  place(11, 36, (g) => {
    g.scale.setScalar(1.3)
    ferrisWheel(g)
  })
  place(7.5, 34, carousel)
}

/* ---------- Buildings ---------- */

/**
 * Asset-factory diner and grandstand at the baked buildings' spots (main.ts
 * hides the baked versions, keeping the diner's sign board), with a seated
 * crowd on the stand. Same footprints, so colliders are unchanged.
 */
function buildings(d: Dresser, smooth: T.Group) {
  factoryProp(d.art, 'diner_streamline', dinerSite.x, 0, dinerSite.z, dinerSite.yaw)
  const o = grandstandSite.origin
  factoryProp(d.art, 'grandstand_club', o.x, 0, o.z, grandstandSite.yaw)
  const crowd = new T.Group()
  crowd.position.set(o.x, 0, o.z)
  crowd.rotation.y = grandstandSite.yaw
  smooth.add(crowd)
  const shirts = [red, gold, teal, navy, cream, '#e8692e', '#78996b'],
    skin = ['#deb38a', '#c58c62', '#f0c8a0', '#8d5a3b']
  const rand = seeded(2718)
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 11; j++) {
      if (rand() < 0.3) continue
      const x = (j - 5) * 1.55 + (rand() - 0.5) * 0.4,
        y = 0.575 + 0.98 * i + 0.42,
        z = -i * 0.95 - 0.12
      mesh(crowd, new T.CapsuleGeometry(0.2, 0.32, 3, 8), shirts[Math.floor(rand() * shirts.length)], x, y + 0.36, z)
      mesh(crowd, new T.SphereGeometry(0.17, 10, 8), skin[Math.floor(rand() * skin.length)], x, y + 0.82, z)
      if (rand() < 0.25) mesh(crowd, new T.CylinderGeometry(0.2, 0.22, 0.1, 10), shirts[Math.floor(rand() * shirts.length)], x, y + 0.98, z)
    }
}

/* ---------- Hills ---------- */

/** Smooth hill height around the fairgrounds (0 inside ~255 m). */
export function fairgroundHill(x: number, z: number, hills: readonly number[]) {
  const ex = x,
    ez = z / 0.92
  const r = Math.hypot(ex, ez)
  if (r < 250) return 0
  const a = Math.atan2(ex, ez)
  const u = ((a / (Math.PI * 2)) * hills.length + hills.length) % hills.length
  const k = Math.floor(u),
    f = u - k
  const s = f * f * (3 - 2 * f)
  const peak = hills[k] * (1 - s) + hills[(k + 1) % hills.length] * s
  const ripple = 0.12 * Math.sin(a * 23 + r * 0.05) + 0.08 * Math.sin(a * 41 - r * 0.09)
  const rise = T.MathUtils.smoothstep(r, 250, 300)
  return Math.max(0, (peak - 4) * rise * (1 + ripple))
}

function hillsMesh(art: T.Object3D, hills: readonly number[]) {
  const seg = 200,
    radial = [250, 262, 274, 286, 298, 312, 330, 350]
  const low = new T.Color('#8fa966'),
    high = new T.Color('#5f8a45'),
    rock = new T.Color('#8d9188')
  const pos: number[] = [],
    col: number[] = []
  const at = (i: number, j: number) => {
    const a = (i / seg) * Math.PI * 2,
      r = radial[j]
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r * 0.92
    return new T.Vector3(x, fairgroundHill(x, z, hills), z)
  }
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < radial.length - 1; j++) {
      const a = at(i, j),
        b = at(i + 1, j),
        c = at(i + 1, j + 1),
        e = at(i, j + 1)
      for (const tri of [
        [a, c, b],
        [a, e, c],
      ]) {
        const n = new T.Vector3().subVectors(tri[1], tri[0]).cross(new T.Vector3().subVectors(tri[2], tri[0])).normalize()
        const h = (tri[0].y + tri[1].y + tri[2].y) / 3
        const c0 = n.y < 0.72 ? rock : low.clone().lerp(high, T.MathUtils.clamp(h / 30, 0, 1))
        for (const v of tri) {
          pos.push(v.x, v.y, v.z)
          col.push(c0.r, c0.g, c0.b)
        }
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  const m = new T.Mesh(g, lawn())
  m.userData.receiveOnly = true
  art.add(m)
}

/** Forest on the hills: far-LOD conifers and broadleaves, a few outcrops. */
function hillForest(art: T.Object3D, hills: readonly number[]) {
  const rand = seeded(4471)
  const kinds = ['conifer_tall', 'conifer_mid', 'conifer_wide', 'conifer_mid', 'broadleaf_round']
  let made = 0
  for (let tries = 0; tries < 3000 && made < 230; tries++) {
    const a = rand() * Math.PI * 2,
      r = 262 + rand() * 80
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r * 0.92
    const y = fairgroundHill(x, z, hills)
    if (y < 3) continue
    // Clumps: keep trees where a slow noise says forest.
    if (Math.sin(a * 9) + Math.sin(a * 23 + 1.3) < -0.6) continue
    const name = kinds[Math.floor(rand() * kinds.length)]
    factoryProp(art, name, x, y - 0.4, z, rand() * 6.3, 0.9 + rand() * 0.5, 'far')
    made++
  }
  for (let k = 0; k < 18; k++) {
    const a = rand() * Math.PI * 2,
      r = 270 + rand() * 50
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r * 0.92
    factoryProp(art, 'boulder_granite', x, fairgroundHill(x, z, hills) - 0.6, z, rand() * 6.3, 1.2 + rand() * 1.2, 'far')
  }
}

/** M01 hybrid set dressing; call from dressTrack after every solid prop. */
export function fairgroundArt(
  d: Dresser,
  hills: readonly number[],
  besideRoad: (i: number, o: number) => { x: number; z: number; yaw: number },
) {
  // Far-field props past 250 m stand on the new hills (visual only; their
  // colliders are far outside the guardrails).
  for (const child of d.art.children) child.position.y += fairgroundHill(child.position.x, child.position.z, hills)
  pickets(d.art)
  bunting(d.art)
  terraces(d)
  flowerbeds(d, besideRoad)
  hillsMesh(d.art, hills)
  hillForest(d.art, hills)
  // Rides keep their curved parts smooth: their own smooth-shaded batch.
  const ridesGroup = new T.Group()
  ridesGroup.name = 'FairgroundRides'
  d.art.parent?.add(ridesGroup)
  rides(d, ridesGroup)
  buildings(d, ridesGroup)
  // Carnival daylight pass (carnivalSet.ts): arch, coaster, signs, crowds.
  const live = new T.Group()
  live.name = 'CarnivalLive'
  d.art.parent?.add(live)
  carnivalSet(d, ridesGroup, live)
  for (const m of moving) {
    // Out of the static batch, same place in the world.
    live.attach(m.object)
    const level = m.level ?? []
    for (const cabin of level) batch(cabin as T.Group, true)
    if (m.level) {
      // Cabins keep only their orbit position: rotor spins the rest.
      const frame = m.object.children.filter((c) => !level.includes(c))
      const spokes = new T.Group()
      for (const c of frame) spokes.add(c)
      m.object.add(spokes)
      batch(spokes, true)
    } else batch(m.object as T.Group, true)
    addSpinner(m.object, m.axis, m.speed, m.level)
  }
  moving.length = 0
  batch(ridesGroup, true)
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('telemetry'))
    console.info('fairgroundArt', JSON.stringify({ ...stats, carnival: carnivalStats }))
}
