import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mesh } from './scenery'
import { heading, line, nearby, start, trackPoint } from './track'
import { dinerSite } from './landmarks'
import type { Dresser } from './props'
import { platform } from './platform'

// Carnival daylight pass (2026-12-14, user reference ENV_ART_001 master
// visual): M01 Motorville gets the fairground set pieces of the key art.
//  - an arched MOTORVILLE gateway over the start gantry with checkered flags
//  - a wooden-white roller coaster with a running train
//  - a GAS pylon and forecourt dressing at the soda station
//  - a neon DINER pylon, patio and palms at the diner
//  - standing crowds along the outer fence and around the midway
//  - a striped big top, food stalls and a Driftfizz blimp overhead
// Everything is visual: it stands outside the guardrails (or above the start
// gantry, over 5 m up) and adds no collider, so the race is unchanged.

const cream = '#f5e6c8',
  red = '#d94b3d',
  deepRed = '#a8322c',
  gold = '#e8b84d',
  teal = '#419e9b',
  navy = '#2f4f8f',
  white = '#f3efe4',
  ink = '#263447',
  steel = '#9aa3a8'

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function rbox(p: T.Object3D, c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
  const r = Math.min(0.08, Math.min(w, h, d) * 0.22)
  return mesh(p, new RoundedBoxGeometry(w, h, d, 1, r), c, x, y, z)
}
function strut(p: T.Object3D, color: string, a: T.Vector3, b: T.Vector3, r: number, sides = 6) {
  const m = mesh(p, new T.CylinderGeometry(r, r, a.distanceTo(b), sides), color, 0, 0, 0)
  m.position.copy(a).add(b).multiplyScalar(0.5)
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  return m
}
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

/* ---------- Painted signs (canvas textures, lit so they shade with the set) ---------- */

type Paint = (pen: CanvasRenderingContext2D, w: number, h: number) => void
function painted(w: number, h: number, paint: Paint, px = 512) {
  const canvas = document.createElement('canvas')
  canvas.width = px
  canvas.height = Math.max(16, Math.round((px * h) / w))
  paint(canvas.getContext('2d')!, canvas.width, canvas.height)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
/** Bold retro lettering with a drop shadow and outline. */
function lettering(pen: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill: string, edge: string, max: number) {
  pen.font = 'italic 900 ' + size + 'px Georgia, serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.lineJoin = 'round'
  pen.fillStyle = 'rgba(20,24,40,0.45)'
  pen.fillText(text, x + size * 0.06, y + size * 0.07, max)
  pen.lineWidth = size * 0.16
  pen.strokeStyle = edge
  pen.strokeText(text, x, y, max)
  pen.fillStyle = fill
  pen.fillText(text, x, y, max)
}
function panel(p: T.Object3D, map: T.Texture, x: number, y: number, z: number, w: number, h: number, glow = false) {
  const material = glow
    ? new T.MeshBasicMaterial({ map, side: T.DoubleSide })
    : new T.MeshLambertMaterial({ map, side: T.DoubleSide })
  const m = new T.Mesh(new T.PlaneGeometry(w, h), material)
  m.position.set(x, y, z)
  p.add(m)
  return m
}
const bulbMaterial = new T.MeshBasicMaterial({ color: '#fff1b8' })
const bulbGeometry = new T.IcosahedronGeometry(0.11, 0)
function bulb(p: T.Object3D, x: number, y: number, z: number, s = 1) {
  const m = new T.Mesh(bulbGeometry, bulbMaterial)
  m.position.set(x, y, z)
  m.scale.setScalar(s)
  p.add(m)
  return m
}
const checker = () =>
  painted(2, 1.3, (pen, w, h) => {
    const n = 8,
      cell = w / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < Math.ceil(h / cell); j++) {
        pen.fillStyle = (i + j) % 2 ? '#1d2230' : '#f7f3ea'
        pen.fillRect(i * cell, j * cell, cell, cell)
      }
  }, 128)
let checkerMap: T.Texture | undefined
/** A waving flag on a pole; `map` or a flat colour. */
function flag(p: T.Object3D, x: number, y: number, z: number, h: number, lean: number, yaw: number, color?: string) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.set(0, yaw, lean)
  p.add(g)
  strut(g, white, v(0, 0, 0), v(0, h, 0), 0.06)
  mesh(g, new T.SphereGeometry(0.12, 8, 6), gold, 0, h + 0.08, 0)
  const cloth = new T.PlaneGeometry(2.2, 1.4, 10, 2)
  const pos = cloth.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + 1.1) / 2.2
    pos.setZ(i, Math.sin(u * 5.2) * 0.22 * u)
    pos.setY(i, pos.getY(i) - u * 0.18)
  }
  cloth.computeVertexNormals()
  const material = color
    ? new T.MeshLambertMaterial({ color, side: T.DoubleSide })
    : new T.MeshLambertMaterial({ map: (checkerMap ??= checker()), side: T.DoubleSide })
  const m = new T.Mesh(cloth, material)
  m.position.set(1.12, h - 0.75, 0)
  g.add(m)
  return g
}

/* ---------- Start gateway ---------- */

/**
 * The key art's red MOTORVILLE arch over the baked start gantry (legs at
 * ±10.4 m, beam at 5.4 m): brick-and-cream pillars clad round the legs, a
 * curved sign board with marquee bulbs, lamp globes and crossed checkered
 * flags on top. Nothing reaches below the beam over the road.
 */
function startArch(art: T.Object3D) {
  const g = new T.Group()
  g.position.copy(start)
  g.rotation.y = heading(0)
  art.add(g)
  for (const x of [-10.4, 10.4]) {
    // Pillar: brick plinth, cream shaft with red bands, a gilded crown.
    // Kept within the baked leg's base (0.96 m) up to the beam, so nothing
    // reaches toward the kerb.
    rbox(g, '#b4533f', x, 0.7, 0, 1.0, 1.4, 1.4)
    rbox(g, cream, x, 1.48, 0, 1.06, 0.16, 1.5)
    rbox(g, cream, x, 4.1, 0, 0.84, 5.0, 1.0)
    for (const y of [2.3, 3.4, 4.5, 5.6]) rbox(g, red, x, y, 0, 0.92, 0.2, 1.08)
    rbox(g, deepRed, x, 6.75, 0, 1.55, 0.5, 1.55)
    rbox(g, gold, x, 7.08, 0, 1.7, 0.16, 1.7)
    mesh(g, new T.CylinderGeometry(0.16, 0.24, 0.9, 10), ink, x, 7.6, 0)
    const lamp = new T.Mesh(new T.SphereGeometry(0.42, 16, 12), new T.MeshBasicMaterial({ color: '#fff3c4' }))
    lamp.position.set(x, 8.3, 0)
    g.add(lamp)
    mesh(g, new T.ConeGeometry(0.5, 0.36, 12), ink, x, 8.82, 0)
    // Crossed checkered flags leaning outward.
    const out = Math.sign(x)
    flag(g, x, 7.2, 0.3, 4.2, -0.45, out > 0 ? 0 : Math.PI)
    flag(g, x, 7.2, -0.3, 3.8, -0.2, out > 0 ? 0.5 : Math.PI - 0.5)
  }
  // Curved arch: a ring band between the pillar tops, 3.4 m rise.
  const half = 10.4,
    rise = 3.3,
    R = (half * half + rise * rise) / (2 * rise),
    cy = 6.95 + rise - R,
    a0 = Math.asin(half / R)
  const band = (r0: number, r1: number, depth: number, color: string, zOff: number) => {
    const shape = new T.Shape()
    const n = 40
    for (let i = 0; i <= n; i++) {
      const a = -a0 + (2 * a0 * i) / n
      const px = Math.sin(a) * r1,
        py = Math.cos(a) * r1 + cy
      if (i === 0) shape.moveTo(px, py)
      else shape.lineTo(px, py)
    }
    for (let i = n; i >= 0; i--) {
      const a = -a0 + (2 * a0 * i) / n
      shape.lineTo(Math.sin(a) * r0, Math.cos(a) * r0 + cy)
    }
    const geo = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 })
    geo.translate(0, 0, -depth / 2 + zOff)
    return mesh(g, geo, color, 0, 0, 0)
  }
  band(R - 1.9, R, 0.7, red, 0)
  band(R, R + 0.22, 0.8, cream, 0)
  band(R - 2.1, R - 1.9, 0.8, cream, 0)
  // Lettered board following the arch on both faces.
  const map = painted(20, 1.7, (pen, w, h) => {
    pen.fillStyle = '#c7372f'
    pen.fillRect(0, 0, w, h)
    lettering(pen, 'MOTORVILLE', w / 2, h * 0.56, h * 0.78, '#fff4dc', '#7a1f1c', w * 0.92)
  }, 1024)
  for (const side of [-1, 1]) {
    const geo = new T.PlaneGeometry(1, 1, 32, 1)
    const pos = geo.getAttribute('position')
    const rMid = R - 0.95
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5,
        h = pos.getY(i)
      const a = (-a0 * 0.78 + 1.56 * a0 * u) * (side > 0 ? 1 : -1)
      const r = rMid + h * 1.55
      pos.setXYZ(i, Math.sin(a) * r, Math.cos(a) * r + cy, side * 0.42)
    }
    geo.computeVertexNormals()
    const m = new T.Mesh(geo, new T.MeshLambertMaterial({ map, side: T.DoubleSide }))
    g.add(m)
  }
  // Marquee bulbs along both edges of the band.
  for (let i = 0; i <= 34; i++) {
    const a = -a0 + (2 * a0 * i) / 34
    for (const side of [-0.47, 0.47]) {
      bulb(g, Math.sin(a) * (R + 0.08), Math.cos(a) * (R + 0.08) + cy, side)
      bulb(g, Math.sin(a) * (R - 1.98), Math.cos(a) * (R - 1.98) + cy, side, 0.8)
    }
  }
  // Pennant string from crown to crown under the arch.
  pennants(g, v(-10.4, 6.9, 0.7), v(10.4, 6.9, 0.7), 1.1, 22)
}

/** A sagging line of triangular pennants between two points. */
function pennants(p: T.Object3D, a: T.Vector3, b: T.Vector3, sag: number, n: number) {
  const colors = [red, gold, teal, cream, navy]
  const at = (t: number) => a.clone().lerp(b, t).add(v(0, -Math.sin(t * Math.PI) * sag, 0))
  for (let i = 0; i < n; i++) {
    const t0 = i / n,
      t1 = (i + 0.5) / n,
      tm = (i + 0.25) / n
    strut(p, ink, at(t0), at((i + 1) / n), 0.015, 3)
    const tri = new T.BufferGeometry()
    const p0 = at(t0),
      p1 = at(t1),
      pm = at(tm).add(v(0, -0.55, 0))
    tri.setAttribute('position', new T.Float32BufferAttribute([...p0.toArray(), ...pm.toArray(), ...p1.toArray(), ...p0.toArray(), ...p1.toArray(), ...pm.toArray()], 3))
    tri.computeVertexNormals()
    mesh(p, tri, colors[i % colors.length], 0, 0, 0)
  }
}

/* ---------- Roller coaster ---------- */

/**
 * Coaster circuit in local space (+z toward the race track): station, lift
 * hill, first drop, camel humps, a banked turnaround and the brake run.
 */
const coasterPath = [
  [-24, 3.2, 8], [-12, 3.2, 8], [-4, 6, 8], [6, 15, 8], [14, 23, 8], [19, 22.5, 7], [23, 15, 4],
  [27, 3, -1], [30, 4, -8], [27, 13, -13], [19, 15, -14], [10, 6, -14], [2, 3.5, -12], [-6, 11, -12],
  [-13, 12.5, -11], [-21, 6, -10], [-29, 4, -6], [-33, 7, 0], [-31, 5.5, 6],
] as const
export interface CoasterTrain {
  curve: T.CatmullRomCurve3
  cars: T.Object3D[]
  s: number
  length: number
  top: number
}
function rollerCoaster(g: T.Group, rand: () => number) {
  const curve = new T.CatmullRomCurve3(coasterPath.map(([x, y, z]) => v(x, y, z)), true, 'centripetal', 0.5)
  const length = curve.getLength()
  const steps = Math.round(length / 0.9)
  const frames = curve.computeFrenetFrames(steps, true)
  const up = new T.Vector3(0, 1, 0)
  // Side vectors from world up, so the rails stay level except in turns.
  const side = (i: number) => {
    const t = frames.tangents[i]
    const s = new T.Vector3().crossVectors(t, up)
    if (s.lengthSq() < 1e-4) s.copy(frames.binormals[i])
    return s.normalize()
  }
  const points = curve.getSpacedPoints(steps)
  const rail = (offset: number, drop: number) =>
    new T.CatmullRomCurve3(
      points.slice(0, -1).map((p, i) => p.clone().addScaledVector(side(i), offset).add(v(0, -drop, 0))),
      true,
    )
  for (const o of [-0.62, 0.62]) mesh(g, new T.TubeGeometry(rail(o, 0), steps, 0.1, 5, true), white, 0, 0, 0)
  mesh(g, new T.TubeGeometry(rail(0, 0.42), steps, 0.2, 6, true), red, 0, 0, 0)
  // Ties and supports.
  for (let i = 0; i < steps; i++) {
    const p = points[i],
      s = side(i)
    const tie = mesh(g, new T.BoxGeometry(1.5, 0.1, 0.22), '#7b5a3e', p.x, p.y - 0.12, p.z)
    tie.rotation.y = Math.atan2(-s.z, s.x)
    if (i % 6 !== 0 || p.y < 2) continue
    const lean = rand() * 0.1
    for (const o of [-0.7, 0.7]) {
      const top = p.clone().addScaledVector(s, o).add(v(0, -0.45, 0))
      const foot = top.clone().addScaledVector(s, o * (0.12 + lean) * Math.min(1, p.y / 10)).setY(0)
      strut(g, white, foot, top, 0.13, 5)
      mesh(g, new T.CylinderGeometry(0.28, 0.32, 0.3, 6), '#c9c2b2', foot.x, 0.15, foot.z)
    }
    // Cross bracing on the tall bents.
    const a = p.clone().addScaledVector(s, -0.75),
      b = p.clone().addScaledVector(s, 0.75)
    for (let y = 3; y < p.y - 1.5; y += 4) {
      strut(g, red, a.clone().setY(y), b.clone().setY(y + 3), 0.05, 4)
      strut(g, red, b.clone().setY(y), a.clone().setY(y + 3), 0.05, 4)
    }
  }
  // Station house on the low run (x -24 to -12 at z 8).
  rbox(g, cream, -18, 1.4, 10.4, 13, 2.8, 2.6)
  rbox(g, '#d8cbb0', -18, 2.86, 10.4, 13.2, 0.12, 2.8)
  for (let i = 0; i < 7; i++) mesh(g, new T.BoxGeometry(1.9, 0.14, 5.4), i % 2 ? red : cream, -23.7 + i * 1.9, 6.3, 8)
  for (const x of [-24.2, -18, -11.8]) for (const z of [5.7, 10.3]) strut(g, white, v(x, 3, z), v(x, 6.2, z), 0.12, 8)
  const sign = painted(9, 1.4, (pen, w, h) => {
    pen.fillStyle = '#1f3557'
    pen.fillRect(0, 0, w, h)
    pen.strokeStyle = '#e8b84d'
    pen.lineWidth = h * 0.08
    pen.strokeRect(6, 6, w - 12, h - 12)
    lettering(pen, 'THUNDER LOOP', w / 2, h * 0.54, h * 0.62, '#ffd56a', '#7a1f1c', w * 0.9)
  })
  panel(g, sign, -18, 7.3, 8.1, 9, 1.4)
  for (const z of [5.4, 10.6]) for (let i = 0; i < 12; i++) bulb(g, -23.6 + i * 1.04, 6.45, z, 0.9)
  // Queue line with a fence and people.
  for (let i = 0; i < 9; i++) rbox(g, white, -22 + i * 1.6, 0.5, 13.8, 0.1, 1, 0.1)
  rbox(g, red, -15.6, 0.92, 13.8, 12.9, 0.1, 0.08)
  people(g, rand, 14, (k) => ({ x: -22.5 + k * 0.9 + rand() * 0.2, z: 14.6 + rand() * 0.4, yaw: Math.PI / 2 }))
  // The train, animated by carnivalFrame.
  const cars: T.Object3D[] = []
  const paints = [red, gold, teal, navy, red]
  for (let k = 0; k < 5; k++) {
    const car = new T.Group()
    rbox(car, paints[k], 0, 0.55, 0, 1.3, 0.6, 1.6)
    rbox(car, cream, 0, 0.88, 0.55, 1.34, 0.12, 0.3)
    if (k === 0) rbox(car, gold, 0, 0.7, 0.85, 1.1, 0.5, 0.2)
    for (const x of [-0.32, 0.32]) {
      const shirt = [red, teal, gold, navy, cream][Math.floor(rand() * 5)]
      mesh(car, personParts.torso, shirt, x, 1.1, -0.1)
      mesh(car, personParts.head, skins[Math.floor(rand() * skins.length)], x, 1.48, -0.1)
      strut(car, skins[Math.floor(rand() * skins.length)], v(x, 1.25, -0.1), v(x * 1.6, 1.85, 0.05), 0.05, 4)
    }
    g.add(car)
    cars.push(car)
  }
  const top = Math.max(...coasterPath.map((p) => p[1]))
  return { curve, cars, s: 0, length, top } satisfies CoasterTrain
}

/* ---------- People ---------- */

const personParts = {
  legs: new T.BoxGeometry(0.34, 0.78, 0.2),
  torso: new T.CylinderGeometry(0.2, 0.24, 0.72, 6),
  head: new T.IcosahedronGeometry(0.18, 0),
  cap: new T.CylinderGeometry(0.19, 0.2, 0.08, 6),
  hair: new T.IcosahedronGeometry(0.17, 0),
}
const skins = ['#f0c8a0', '#deb38a', '#c58c62', '#8d5a3b', '#f5d2b3']
const shirts = [red, gold, teal, navy, cream, '#e8692e', '#78996b', '#a64d67', '#89b9d1', white]
const pants = ['#2f3e5c', '#4a5b75', '#6b5844', '#2c2f36', '#8a7a5c']
/**
 * Standing figures: legs, torso, head, arms (some raised and cheering), the
 * odd cap or flag. `spot(k)` gives each one's place and facing.
 */
function people(p: T.Object3D, rand: () => number, n: number, spot: (k: number) => { x: number; z: number; yaw: number } | undefined, y0 = 0) {
  let made = 0
  for (let k = 0; k < n; k++) {
    const s = spot(k)
    if (!s) continue
    const f = new T.Group()
    f.position.set(s.x, y0, s.z)
    f.rotation.y = s.yaw + (rand() - 0.5) * 0.6
    const h = 0.88 + rand() * 0.22
    f.scale.setScalar(h)
    p.add(f)
    const shirt = shirts[Math.floor(rand() * shirts.length)],
      skin = skins[Math.floor(rand() * skins.length)],
      leg = pants[Math.floor(rand() * pants.length)]
    // Low poly on purpose (about 90 triangles a figure): legs as one block,
    // a tapered torso, a faceted head.
    mesh(f, personParts.legs, leg, 0, 0.39, 0)
    mesh(f, personParts.torso, shirt, 0, 1.08, 0)
    mesh(f, personParts.head, skin, 0, 1.6, 0)
    const style = rand()
    if (style < 0.22) mesh(f, personParts.cap, shirts[Math.floor(rand() * shirts.length)], 0, 1.76, 0)
    else if (style < 0.4) mesh(f, personParts.hair, '#4a3426', 0, 1.66, -0.02)
    const cheer = rand()
    for (const x of [-1, 1]) {
      const up = cheer < 0.35 || (cheer < 0.55 && x > 0)
      const a = v(x * 0.25, 1.3, 0),
        b = up ? v(x * 0.42, 1.95, 0.08) : v(x * 0.3, 0.82, 0.05)
      strut(f, skin, a, b, 0.06, 3)
    }
    if (cheer > 0.9) flag(f, 0.42, 1.4, 0.1, 0.9, 0, 0, shirts[Math.floor(rand() * shirts.length)]).scale.setScalar(0.35)
    made++
  }
  return made
}

/** Spectators behind the outer fence on the start and finish stretches. */
function fenceCrowds(d: Dresser, g: T.Object3D, rand: () => number) {
  // Phones and tablets get half the crowd (about 45k fewer triangles).
  const keep = typeof location !== 'undefined' && platform.touchControls ? 0.5 : 1
  let made = 0
  for (const [from, to] of [
    [276, 299],
    [1, 12],
    [26, 34],
    [118, 128],
  ] as const) {
    made += people(g, rand, (to - from) * 7, (k) => {
      const i = from + ((k / 7) | 0)
      const off = 13.2 + (k % 7) * 0.95 + rand() * 0.4
      const along = (rand() - 0.5) * 0.8
      const pt = trackPoint(i % line.length, off)
      const a = heading(i % line.length)
      const x = pt.x - Math.sin(a) * along * 2,
        z = pt.z - Math.cos(a) * along * 2
      if (rand() > keep || !d.free(x, z, 0.3, 0.2)) return undefined
      return { x, z, yaw: a - Math.PI / 2 }
    })
  }
  return made
}

/* ---------- Gas station, diner, midway ---------- */

function pylonSign(g: T.Object3D, text: string, sub: string, x: number, z: number, yaw: number, h: number, colors: { face: string; ink: string; edge: string; neon: string }) {
  const s = new T.Group()
  s.position.set(x, 0, z)
  s.rotation.y = yaw
  g.add(s)
  rbox(s, cream, 0, 0.5, 0, 1.6, 1, 1.6)
  rbox(s, ink, 0, h / 2, 0, 0.5, h, 0.5)
  const w = text.length * 1.25 + 1.6
  rbox(s, colors.edge, 0, h + 1.2, 0, w + 0.4, 2.9, 0.75)
  const face = painted(w, 2.4, (pen, cw, ch) => {
    pen.fillStyle = colors.face
    pen.fillRect(0, 0, cw, ch)
    pen.strokeStyle = colors.neon
    pen.lineWidth = ch * 0.06
    pen.strokeRect(ch * 0.06, ch * 0.06, cw - ch * 0.12, ch - ch * 0.12)
    lettering(pen, text, cw / 2, ch * 0.45, ch * 0.62, colors.ink, '#ffffff', cw * 0.9)
    pen.font = '900 ' + Math.round(ch * 0.16) + 'px sans-serif'
    pen.fillStyle = colors.neon
    pen.textAlign = 'center'
    pen.fillText(sub, cw / 2, ch * 0.84, cw * 0.8)
  })
  for (const zz of [-0.39, 0.39]) panel(s, face, 0, h + 1.2, zz, w, 2.4, true).rotation.y = zz < 0 ? Math.PI : 0
  for (let i = 0; i <= Math.round(w / 0.6); i++)
    for (const zz of [-0.4, 0.4]) {
      bulb(s, -w / 2 - 0.1 + i * 0.6, h + 2.7, zz)
      bulb(s, -w / 2 - 0.1 + i * 0.6, h - 0.3, zz)
    }
  // Neon star on top.
  mesh(s, new T.CylinderGeometry(0.6, 0.6, 0.16, 5), gold, 0, h + 3.4, 0).rotation.x = Math.PI / 2
  return s
}

/** Pylon, pumps island trim and tyre stacks round the soda station (-89, 25). */
function gasStation(g: T.Object3D, rand: () => number) {
  const site = new T.Group()
  site.position.set(-89, 0, 25)
  site.rotation.y = -0.92
  g.add(site)
  pylonSign(site, 'GAS', 'MOTORVILLE SERVICE', 9.5, 9.5, 0.25, 6.5, { face: '#fff4dc', ink: '#d63a30', edge: red, neon: '#1f8f8a' })
  // Forecourt: oil cans, tyre stacks, a striped awning bench.
  for (const [x, z] of [
    [-8, 7.5],
    [-9.2, 6.4],
  ]) {
    for (let k = 0; k < 4; k++) mesh(site, new T.TorusGeometry(0.42, 0.18, 8, 16), k % 2 ? '#2f343b' : '#3a4048', x, 0.2 + k * 0.33, z).rotation.x = Math.PI / 2
    mesh(site, new T.TorusGeometry(0.42, 0.06, 6, 16), k3(), x, 1.46, z).rotation.x = Math.PI / 2
  }
  function k3() {
    return [red, white, gold][Math.floor(rand() * 3)]
  }
  for (let i = 0; i < 5; i++) mesh(site, new T.CylinderGeometry(0.3, 0.3, 0.85, 12), [red, teal, gold][i % 3], 4.2 + i * 0.7, 0.43, 5.6)
  // Forecourt canopy over two pump islands, GAS on its fascia.
  const cx = -2,
    cz = 8.8
  mesh(site, new T.BoxGeometry(12, 0.06, 6.4), '#cfc8b6', cx, 0.03, cz)
  for (const x of [-4.6, 4.6]) {
    rbox(site, white, cx + x, 2.3, cz, 0.42, 4.6, 0.42)
    rbox(site, red, cx + x, 0.4, cz, 0.6, 0.8, 0.6)
  }
  rbox(site, white, cx, 4.75, cz, 11.4, 0.45, 5.2)
  rbox(site, red, cx, 5.15, cz, 11.6, 0.38, 5.4)
  const fascia = painted(11.4, 0.7, (pen, w, h) => {
    pen.fillStyle = '#d63a30'
    pen.fillRect(0, 0, w, h)
    pen.fillStyle = '#fff4dc'
    pen.fillRect(0, h * 0.08, w, h * 0.08)
    pen.fillRect(0, h * 0.84, w, h * 0.08)
    lettering(pen, 'GAS  •  OIL  •  SERVICE', w / 2, h * 0.52, h * 0.6, '#fff4dc', '#7a1f1c', w * 0.8)
  }, 1024)
  for (const z of [cz - 2.73, cz + 2.73]) panel(site, fascia, cx, 5.15, z, 11.4, 0.36).rotation.y = z < cz ? Math.PI : 0
  for (let i = 0; i < 12; i++) bulb(site, cx - 5.5 + i, 4.5, cz + 2.62, 0.9)
  for (const x of [-2.6, 2.6]) {
    rbox(site, '#d8cbb0', cx + x, 0.12, cz, 1.2, 0.24, 3.6)
    for (const z of [-0.9, 0.9]) {
      const pump = new T.Group()
      pump.position.set(cx + x, 0.24, cz + z)
      site.add(pump)
      rbox(pump, z > 0 ? red : teal, 0, 0.8, 0, 0.62, 1.6, 0.5)
      rbox(pump, cream, 0, 1.75, 0, 0.66, 0.36, 0.54)
      mesh(pump, new T.SphereGeometry(0.2, 10, 8), '#fff6dc', 0, 2.12, 0)
      rbox(pump, ink, 0, 1.1, 0.26, 0.4, 0.3, 0.03)
      strut(pump, ink, v(0.32, 1.1, 0), v(0.42, 0.3, 0.2), 0.03, 4)
    }
  }
  strut(site, white, v(-9, 0, 8.2), v(-9, 4.7, 8.2), 0.07)
  pennants(site, v(-9, 4.5, 8.2), v(9.5, 6.2, 9.5), 0.8, 20)
  palm(site, -10.5, 3.5, 9, rand)
  palm(site, 13.5, 3.5, 10.5, rand)
  people(site, rand, 5, (k) => ({ x: -6 + k * 2.2, z: 11.6 + rand() * 0.8, yaw: Math.PI }))
}

/** Neon DINER pylon, patio umbrellas and diners at the streamline diner. */
function dinerDressing(g: T.Object3D, rand: () => number) {
  const site = new T.Group()
  site.position.set(dinerSite.x, 0, dinerSite.z)
  site.rotation.y = dinerSite.yaw
  g.add(site)
  pylonSign(site, 'DINER', 'OPEN • SHAKES • BURGERS', -10.5, 7.5, 0.3, 7, { face: '#2a2142', ink: '#ff6fa8', edge: '#e05a8a', neon: '#6fe3e0' })
  // Patio between the diner and the road, on the side where the road leaves
  // room behind the outer fence (13 m from the centreline).
  const behindFence = (x: number, z: number) => {
    const p = v(x, 0, z).applyAxisAngle(new T.Vector3(0, 1, 0), dinerSite.yaw)
    return nearby(p.x + dinerSite.x, p.z + dinerSite.z).distance > 13.2
  }
  for (let i = 0; i < 3; i++) {
    const x = -8.4 + i * 3.4,
      z = 6.1
    mesh(site, new T.CylinderGeometry(0.55, 0.55, 0.06, 14), white, x, 0.8, z)
    strut(site, steel, v(x, 0, z), v(x, 2.6, z), 0.04, 5)
    const shade = mesh(site, new T.ConeGeometry(1.5, 0.55, 8), i % 2 ? red : teal, x, 2.75, z)
    shade.rotation.y = 0.2
    for (const dx of [-0.8, 0.8]) mesh(site, new T.CylinderGeometry(0.22, 0.22, 0.45, 10), red, x + dx, 0.23, z)
  }
  people(site, rand, 10, (k) => {
    const x = -9.2 + (k >> 1) * 3.4 + (k % 2 ? 1.6 : 0),
      z = 5.3 + (k % 2) * 1.6
    return behindFence(x, z) ? { x, z, yaw: k % 2 ? Math.PI : 0 } : undefined
  })
  palm(site, -12.5, 3, 9.5, rand)
  palm(site, 12, 2.5, 8.5, rand)
  palm(site, 11, -4.5, 10, rand)
  // A checkered walk toward the road, up to the fence.
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++) mesh(site, new T.BoxGeometry(0.9, 0.04, 0.9), (i + j) % 2 ? ink : white, -0.45 + j * 0.9, 0.02, 3.8 + i * 0.9)
}

/** Big top circus tent with stripes, a pennant and its bunting stays. */
function bigTop(g: T.Object3D) {
  const R = 9,
    wall = 3.2
  const n = 20
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2,
      a1 = ((k + 1) / n) * Math.PI * 2
    mesh(g, new T.CylinderGeometry(R, R, wall, 2, 1, true, a0, a1 - a0), k % 2 ? red : white, 0, wall / 2, 0)
    mesh(g, new T.ConeGeometry(R + 0.5, 5.2, 2, 1, true, a0, a1 - a0), k % 2 ? red : white, 0, wall + 2.6, 0)
  }
  // Scalloped valance and the entrance.
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2
    const s = mesh(g, new T.CylinderGeometry(0.75, 0.75, 0.06, 8, 1, false, 0, Math.PI), k % 2 ? gold : red, Math.sin(a) * (R + 0.45), wall - 0.05, Math.cos(a) * (R + 0.45))
    s.rotation.set(Math.PI / 2, 0, 0)
    s.rotation.y = a
  }
  rbox(g, ink, 0, 1.4, R - 0.1, 3, 2.8, 0.3)
  rbox(g, gold, 0, 3, R + 0.05, 3.6, 0.4, 0.3)
  strut(g, cream, v(0, wall + 5, 0), v(0, wall + 7.5, 0), 0.08)
  flag(g, 0, wall + 6.4, 0, 1.3, 0, 0.4, red)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    strut(g, '#c9c2b2', v(Math.sin(a) * (R + 0.3), wall + 0.2, Math.cos(a) * (R + 0.3)), v(Math.sin(a) * (R + 3), 0, Math.cos(a) * (R + 3)), 0.03, 3)
  }
  const sign = painted(6, 1.2, (pen, w, h) => {
    pen.fillStyle = '#1f3557'
    pen.fillRect(0, 0, w, h)
    lettering(pen, 'BIG TOP', w / 2, h * 0.54, h * 0.7, '#ffd56a', '#7a1f1c', w * 0.9)
  })
  panel(g, sign, 0, 3.9, R + 0.25, 4.4, 0.9)
}

/** Midway food stall with a striped awning and a painted board. */
function stall(g: T.Object3D, title: string, stripe: string) {
  rbox(g, cream, 0, 1, 0, 3.4, 2, 2.4)
  rbox(g, '#d8cbb0', 0, 1.05, 1.25, 3.2, 0.12, 0.5)
  for (let i = 0; i < 6; i++) {
    const a = mesh(g, new T.BoxGeometry(0.58, 0.08, 1.5), i % 2 ? stripe : white, -1.45 + i * 0.58, 2.55, 1.35)
    a.rotation.x = 0.35
  }
  strut(g, white, v(-1.6, 0, 2), v(-1.6, 2.3, 2), 0.05)
  strut(g, white, v(1.6, 0, 2), v(1.6, 2.3, 2), 0.05)
  const map = painted(3.4, 0.8, (pen, w, h) => {
    pen.fillStyle = stripe
    pen.fillRect(0, 0, w, h)
    lettering(pen, title, w / 2, h * 0.54, h * 0.66, '#fff6e0', '#3a1d1a', w * 0.88)
  }, 256)
  panel(g, map, 0, 3.1, 0.9, 3.2, 0.75)
}

/** Fan palm with a curved ringed trunk and drooping fronds. */
function palm(g: T.Object3D, x: number, z: number, h: number, rand: () => number) {
  const lean = (rand() - 0.5) * 0.5,
    dir = rand() * Math.PI * 2
  const pts: T.Vector3[] = []
  for (let i = 0; i <= 6; i++) {
    const t = i / 6
    pts.push(v(x + Math.cos(dir) * lean * h * t * t, h * t, z + Math.sin(dir) * lean * h * t * t))
  }
  for (let i = 0; i < 6; i++) {
    strut(g, i % 2 ? '#9c7652' : '#8a6646', pts[i], pts[i + 1], 0.26 - i * 0.022, 7)
    mesh(g, new T.TorusGeometry(0.25 - i * 0.022, 0.04, 4, 8), '#6f5238', pts[i].x, pts[i].y + 0.2, pts[i].z).rotation.x = Math.PI / 2
  }
  const crown = pts[6]
  mesh(g, new T.SphereGeometry(0.4, 8, 6), '#5d7a3a', crown.x, crown.y, crown.z)
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + rand() * 0.3
    const frond = new T.PlaneGeometry(4.6, 1.3, 6, 1)
    const pos = frond.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) + 2.3) / 4.6
      const w = pos.getY(i) * (0.35 + Math.sin(u * Math.PI) * 0.9)
      pos.setXYZ(i, u * 4.2, 0.6 * Math.sin(u * 2.2) - u * u * 2, w)
    }
    frond.computeVertexNormals()
    const m = new T.Mesh(frond, new T.MeshLambertMaterial({ color: k % 2 ? '#4f8a3a' : '#6aa446', side: T.DoubleSide }))
    m.position.copy(crown)
    m.rotation.y = a
    g.add(m)
  }
  for (let k = 0; k < 3; k++) mesh(g, new T.SphereGeometry(0.15, 6, 4), '#7a5532', crown.x + Math.cos(k * 2) * 0.3, crown.y - 0.25, crown.z + Math.sin(k * 2) * 0.3)
}

/* ---------- Blimp ---------- */

function blimp() {
  const g = new T.Group()
  const body = new T.Mesh(new T.SphereGeometry(1, 28, 16), new T.MeshLambertMaterial({ color: '#d9473c' }))
  body.scale.set(14, 4.4, 4.4)
  body.rotation.z = 0
  g.add(body)
  const stripe = new T.Mesh(new T.CylinderGeometry(4.46, 4.46, 1.2, 28, 1, true), new T.MeshLambertMaterial({ color: cream }))
  stripe.rotation.z = Math.PI / 2
  stripe.position.x = -3
  g.add(stripe)
  const map = painted(14, 3, (pen, w, h) => {
    pen.clearRect(0, 0, w, h)
    lettering(pen, 'DRIFTFIZZ', w / 2, h * 0.55, h * 0.72, '#fff4dc', '#7a1f1c', w * 0.94)
  }, 1024)
  for (const side of [-1, 1]) {
    const geo = new T.PlaneGeometry(1, 1, 16, 4)
    const pos = geo.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * 15,
        y = pos.getY(i) * 3.4
      const rx = 1 - (x / 14) ** 2
      const r = 4.42 * Math.sqrt(Math.max(0.05, rx))
      const a = Math.asin(Math.max(-0.95, Math.min(0.95, y / r)))
      pos.setXYZ(i, x * side, Math.sin(a) * r, Math.cos(a) * (r + 0.03) * side)
    }
    geo.computeVertexNormals()
    g.add(new T.Mesh(geo, new T.MeshLambertMaterial({ map, transparent: true, side: T.DoubleSide, depthWrite: false })))
  }
  const fin = new T.MeshLambertMaterial({ color: cream, side: T.DoubleSide })
  for (let k = 0; k < 4; k++) {
    const s = new T.Shape()
    s.moveTo(0, 0)
    s.lineTo(-4, 0)
    s.lineTo(-4.6, 3.2)
    s.lineTo(-2.4, 3.2)
    s.closePath()
    const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }), fin)
    m.position.x = -10
    m.rotation.x = (k * Math.PI) / 2
    g.add(m)
  }
  const gondola = new T.Mesh(new RoundedBoxGeometry(4, 1.2, 1.6, 2, 0.3), new T.MeshLambertMaterial({ color: ink }))
  gondola.position.set(1, -4.8, 0)
  g.add(gondola)
  for (let i = 0; i < 4; i++) {
    const w = new T.Mesh(new T.BoxGeometry(0.6, 0.5, 1.64), new T.MeshBasicMaterial({ color: '#bfe6f2' }))
    w.position.set(-0.4 + i * 0.95, -4.75, 0)
    g.add(w)
  }
  return g
}

/**
 * Midway plaza under a ride: a sandy round, lamp posts on its rim and
 * pennant strings between them.
 */
export function plaza(g: T.Object3D, r: number, posts = 8) {
  const ground = mesh(g, new T.CircleGeometry(r, 40).rotateX(-Math.PI / 2), '#dcc59b', 0, 0.035, 0)
  ground.userData.receiveOnly = true
  mesh(g, new T.RingGeometry(r, r + 0.5, 40).rotateX(-Math.PI / 2), '#c9ab7c', 0, 0.04, 0)
  const tops: T.Vector3[] = []
  for (let k = 0; k < posts; k++) {
    const a = (k / posts) * Math.PI * 2 + 0.3
    const x = Math.sin(a) * (r + 0.3),
      z = Math.cos(a) * (r + 0.3)
    strut(g, ink, v(x, 0, z), v(x, 4.2, z), 0.07, 5)
    mesh(g, new T.CylinderGeometry(0.22, 0.3, 0.25, 6), ink, x, 0.12, z)
    bulb(g, x, 4.4, z, 2.2)
    mesh(g, new T.ConeGeometry(0.34, 0.2, 6), ink, x, 4.7, z)
    tops.push(v(x, 4.1, z))
  }
  // Skip the strand in front (+z, toward the race track) so the ride shows.
  for (let k = 0; k < posts; k++) {
    const a = tops[k],
      b = tops[(k + 1) % posts]
    if (a.z + b.z > r * 1.2) continue
    pennants(g, a, b, 0.7, Math.max(4, Math.round(a.distanceTo(b) / 1.1)))
  }
}

/* ---------- Placement ---------- */

/** Best free spot for a footprint `r` about `want` m off the racing line, near `prefer`. */
function siteFor(d: Dresser, r: number, min: number, max: number, want: number, prefer: { x: number; z: number }, road = 14) {
  let best: { x: number; z: number; score: number } | undefined
  for (let x = -300; x <= 300; x += 4)
    for (let z = -290; z <= 290; z += 4) {
      const dist = nearby(x, z).distance
      if (dist < min + r || dist > max) continue
      if (!d.free(x, z, r, road)) continue
      const score = Math.abs(dist - want) + Math.hypot(x - prefer.x, z - prefer.z) * 0.12
      if (!best || score < best.score) best = { x, z, score }
    }
  return best
}
function holderAt(d: Dresser, parent: T.Object3D, x: number, z: number, r: number) {
  d.put(x, z, r)
  const near = line[nearby(x, z).index]
  const g = new T.Group()
  g.position.set(x, 0, z)
  g.rotation.y = Math.atan2(near.x - x, near.z - z)
  parent.add(g)
  return g
}

export interface CarnivalAnimation {
  coaster?: CoasterTrain
  blimp: T.Object3D
  spinners: { object: T.Object3D; axis: 'y' | 'z'; speed: number; keepLevel?: T.Object3D[] }[]
  time: number
}
let animation: CarnivalAnimation | undefined
export const carnivalStats = { coaster: null as null | [number, number], bigTop: null as null | [number, number], stalls: 0, crowd: 0, palms: 0 }

/**
 * M01 carnival set pieces. `smooth` is batched by the caller; animated parts
 * go to `live`, which stays unbatched.
 */
export function carnivalSet(d: Dresser, smooth: T.Group, live: T.Group) {
  const rand = seeded(9127)
  startArch(smooth)
  gasStation(smooth, rand)
  dinerDressing(smooth, rand)
  // Roller coaster: big footprint off the far (north) straight, seen along
  // the whole back stretch.
  const coasterSite = siteFor(d, 30, 22, 120, 48, { x: 20, z: 150 })
  let coaster: CoasterTrain | undefined
  if (coasterSite) {
    const holder = holderAt(d, smooth, coasterSite.x, coasterSite.z, 30)
    holder.scale.setScalar(1.2)
    coaster = rollerCoaster(holder, rand)
    // The cars ride in the live group with the holder's transform.
    const train = new T.Group()
    train.position.copy(holder.position)
    train.rotation.copy(holder.rotation)
    train.scale.copy(holder.scale)
    live.add(train)
    for (const car of coaster.cars) train.add(car)
    carnivalStats.coaster = [coasterSite.x, coasterSite.z]
  }
  // Big top and a midway of food stalls on the south side near the rides.
  const topSite = siteFor(d, 12, 22, 70, 34, { x: -20, z: 135 })
  if (topSite) {
    const g = holderAt(d, smooth, topSite.x, topSite.z, 12)
    plaza(g, 13, 10)
    bigTop(g)
    people(g, rand, 16, (k) => {
      const a = (k / 16) * 1.6 - 0.8
      return { x: Math.sin(a) * (11 + rand() * 1.5), z: Math.cos(a) * (11 + rand() * 1.5), yaw: a + Math.PI }
    })
    carnivalStats.bigTop = [topSite.x, topSite.z]
  }
  const stalls: [string, string][] = [
    ['CORN DOGS', red],
    ['POPCORN', '#e8692e'],
    ['ICE CREAM', teal],
    ['LEMONADE', gold],
    ['COTTON CANDY', '#d0608c'],
  ]
  for (const [title, stripe] of stalls) {
    const s = siteFor(d, 3.5, 14, 40, 18, { x: rand() * 200 - 100, z: 110 + rand() * 30 }, 6)
    if (!s) continue
    const g = holderAt(d, smooth, s.x, s.z, 3.5)
    stall(g, title, stripe)
    people(g, rand, 5, (k) => ({ x: -1.6 + k * 0.8, z: 3.2 + rand() * 1.2, yaw: Math.PI }))
    carnivalStats.stalls++
  }
  carnivalStats.crowd = fenceCrowds(d, smooth, rand)
  // Palms round the diner, the station and the start.
  const palmSpots: [number, number][] = [
    [trackPoint(4, 24).x, trackPoint(4, 24).z],
    [trackPoint(292, 26).x, trackPoint(292, 26).z],
    [trackPoint(270, 24).x, trackPoint(270, 24).z],
    [trackPoint(40, 26).x, trackPoint(40, 26).z],
    [trackPoint(60, 24).x, trackPoint(60, 24).z],
  ]
  for (const [x, z] of palmSpots)
    if (d.free(x, z, 1.5, 1)) {
      d.put(x, z, 1.5)
      palm(smooth, x, z, 8 + rand() * 4, rand)
      carnivalStats.palms++
    }
  const ship = blimp()
  live.add(ship)
  animation = { coaster, blimp: ship, spinners: [], time: rand() * 100 }
  return animation
}

/** Registers a spinning ride part (Ferris wheel rotor, carousel deck). */
export function addSpinner(object: T.Object3D, axis: 'y' | 'z', speed: number, keepLevel?: T.Object3D[]) {
  animation?.spinners.push({ object, axis, speed, keepLevel })
}

/** Per-frame carnival motion: coaster train, blimp, spinning rides. */
export function carnivalFrame(seconds: number) {
  if (!animation) return
  const dt = Math.min(0.1, Math.max(0, seconds))
  animation.time += dt
  const c = animation.coaster
  if (c) {
    // Energy-based speed: slow up the lift, fast down the drops.
    const u = c.s / c.length
    const h = c.curve.getPointAt(((u % 1) + 1) % 1).y
    const speed = 3.2 + Math.sqrt(Math.max(0, 2 * 9.8 * (c.top - h))) * 0.85
    c.s = (c.s + speed * dt) % c.length
    const ahead = new T.Vector3()
    c.cars.forEach((car, k) => {
      const t = (((c.s - k * 1.85) / c.length) % 1 + 1) % 1
      c.curve.getPointAt(t, car.position)
      c.curve.getPointAt((t + 0.002) % 1, ahead)
      car.lookAt(car.parent!.localToWorld(ahead))
      car.position.y -= 0.2
    })
  }
  const a = animation.time * 0.035
  animation.blimp.position.set(Math.cos(a) * 170, 74 + Math.sin(a * 3) * 2, Math.sin(a) * 150)
  animation.blimp.rotation.y = -a - Math.PI / 2
  for (const s of animation.spinners) {
    s.object.rotation[s.axis] += s.speed * dt
    if (s.keepLevel) for (const k of s.keepLevel) k.rotation.z = -s.object.rotation.z
  }
}
