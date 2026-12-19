import { heroExhaust, heroRim, heroWheel, heroWing } from './vehicleFactory'
import * as T from 'three'
import { parts, slots, stock, type Part, type Slot } from './parts'
import { mesh } from './scenery'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { combinePaintedParts } from './coloredMesh'
import { vehicle, type VehicleId } from './vehicles'
import { decalModel, isV2Look, mountsOf, rimModel, roofModel, scoopModel, spoilerModel, tipModel, tyreModel } from './partsV2'
// Part meshes for the garage preview and races. The first parts were authored
// on the V01 body and shift onto each car's hood and tail; later parts are
// placed from a coarse body frame per car (half width, hood, roof, nose, tail).
interface Fit {
  engine: [number, number]
  rear: [number, number]
  wheelX: number
  wheelZ: number
  radius: number
  springX: number
  springZ: number
  /** R03 stabilizer fin height, length and base height (m, V01 frame). */
  fin: [number, number, number]
  body: Body
}
interface Body {
  /** Half width of the body sides, m. */
  half: number
  /** Hood top height and its front/back edge. */
  hood: number
  hoodFront: number
  hoodBack: number
  /** Rear deck (trunk or engine cover) height and its z centre. */
  deck: number
  deckZ: number
  roof: number
  nose: number
  tail: number
  /** Sill (lower body edge) height. */
  sill: number
}
// V2.0 cars carry their frame in the vehicle definition (vehicle(id).kit).
const anchors: Partial<Record<VehicleId, Pick<Fit, 'engine' | 'rear' | 'fin' | 'body'>>> = {
  V01: {
    engine: [0, 0],
    rear: [0, 0],
    fin: [0.46, 0.66, 0.85],
    body: {
      half: 1.0,
      hood: 1.0,
      hoodFront: 2.0,
      hoodBack: 0.6,
      deck: 1.02,
      deckZ: -1.55,
      roof: 1.44,
      nose: 2.12,
      tail: -2.12,
      sill: 0.42,
    },
  },
  // The buggy's open tail is short, so full-size fins read as side walls.
  V02: {
    engine: [0, -0.12],
    rear: [0.05, 0.6],
    fin: [0.28, 0.42, 0.95],
    body: {
      half: 0.95,
      hood: 1.0,
      hoodFront: 1.7,
      hoodBack: 0.7,
      deck: 1.05,
      deckZ: -1.2,
      roof: 1.88,
      nose: 1.81,
      tail: -1.75,
      sill: 0.6,
    },
  },
  V03: {
    engine: [-0.25, -2.18],
    rear: [-0.2, 0.75],
    fin: [0.46, 0.66, 0.85],
    body: {
      half: 0.52,
      hood: 0.55,
      hoodFront: 1.35,
      hoodBack: 0.5,
      deck: 0.72,
      deckZ: -1.05,
      roof: 0.94,
      nose: 1.44,
      tail: -1.44,
      sill: 0.22,
    },
  },
}
function fitFor(id: VehicleId): Fit {
  const { chassis, tireWidth, kit } = vehicle(id)
  let frame: Pick<Fit, 'engine' | 'rear' | 'fin' | 'body'> = anchors[id] ?? {
    engine: [...kit!.engine],
    rear: [...kit!.rear],
    fin: [...kit!.fin],
    body: { ...kit!.body },
  }
  if (kit?.flags.engineDeck) {
    // Mid-engine car (V07): hood looks go on the rear engine cover.
    const b = kit.body
    frame = { ...frame, engine: [b.deck - 1.0, b.deckZ - 1.1], body: { ...b, hood: b.deck, hoodFront: b.deckZ + 0.45, hoodBack: b.deckZ - 0.45 } }
  }
  return {
    ...frame,
    wheelX: chassis.track / 2 + tireWidth / 2 + 0.018,
    wheelZ: chassis.base / 2,
    radius: chassis.radius,
    springX: chassis.track / 2 + 0.11,
    springZ: chassis.base / 2.65,
  }
}
/** Exhaust outlet in model space (m; +z forward, y up from the ground). */
export interface ExhaustSocket {
  /** Tip centre. */
  x: number
  y: number
  z: number
  /** Unit direction of the jet (model space). */
  dx: number
  dz: number
  /** Bore radius, m (scales the flame width). */
  r: number
}
/**
 * Exhaust tips of a car with its fitted exhaust part, from the same numbers
 * that place the pipes: heroExhaust for V01, the shop tubes in extended()
 * for V02/V03 and the stock pipes modelled in tools/blender_smooth_cars.py.
 * Read by the nitro flames (src/vfx/nitro.ts).
 */
export function exhaustSockets(id: VehicleId, part: Part = 'X01'): ExhaustSocket[] {
  // V2.0 cars: exhaust parts are performance only, the tips stay where the
  // car's blueprint puts them (VEHICLE_COMPATIBILITY_SPEC §4.2).
  const own = vehicle(id).exhaust
  if (own) return own.map((s) => ({ ...s }))
  const back = { dx: 0, dz: -1 }
  if (id === 'V01') {
    if (part === 'X04') return [-1, 1].map((s) => ({ x: s * 1.01, y: 0.3, z: -0.67, r: 0.05, ...back }))
    if (part === 'X03') return [{ x: 0.42, y: 0.28, z: -2.21, r: 0.11, ...back }]
    const xs = part === 'X01' ? [-0.62, -0.46, 0.46, 0.62] : [-0.59, 0.59]
    return xs.map((x) => ({ x, y: 0.28, z: -2.21, r: 0.067, ...back }))
  }
  const fit = fitFor(id),
    b = fit.body
  switch (part) {
    case 'X02':
      return [-0.5, 0.5].map((x) => ({ x: x * b.half, y: b.sill - 0.04, z: b.tail - 0.06 - 0.13, r: 0.075, ...back }))
    case 'X03':
      return [{ x: 0.35 * b.half, y: b.sill - 0.02, z: b.tail - 0.08 - 0.16, r: 0.12, ...back }]
    case 'X04':
      return [-1, 1].map((s) => ({
        x: s * (b.half + 0.05),
        y: b.sill - 0.06,
        z: 0.1 * fit.wheelZ - fit.wheelZ * 0.55,
        r: 0.07,
        ...back,
      }))
  }
  // Stock pipes from the Blender car script.
  if (id === 'V02') return [{ x: -0.4, y: 0.46, z: -1.84, r: 0.055, ...back }]
  const len = Math.hypot(0.12, 0.34)
  return [{ x: 0.3, y: 0.34, z: -1.56, r: 0.045, dx: 0.12 / len, dz: -0.34 / len }]
}
/**
 * Part block with rounded edges (hybrid style, ART_DIRECTION §0): parts are
 * merged by combinePaintedParts(…, smooth) so the bevels shade round.
 */
function box(g: T.Object3D, color: string, x: number, y: number, z: number, w: number, h: number, d: number) {
  const r = Math.min(0.025, Math.min(w, h, d) * 0.3)
  return mesh(g, new RoundedBoxGeometry(w, h, d, 2, r), color, x, y, z)
}
const chrome = '#d8dde0',
  carbon = '#2a2d33',
  steel = '#8d989c'
/** A cylinder lying along z (exhaust tips, bottles). */
function tube(
  g: T.Group,
  color: string,
  x: number,
  y: number,
  z: number,
  r: number,
  len: number,
  axis: 'x' | 'z' = 'z',
) {
  const m = mesh(g, new T.CylinderGeometry(r, r, len, 18), color, x, y, z)
  if (axis === 'z') m.rotation.x = Math.PI / 2
  else m.rotation.z = Math.PI / 2
  return m
}
function legacy(g: T.Group, part: Part, fit: Fit) {
  const k = fit.radius / 0.34
  switch (part) {
    case 'E02':
      box(g, '#9aa8a5', 0, 0.995, 1.12, 0.68, 0.18, 0.65)
      box(g, '#293947', 0, 1.04, 1.46, 0.54, 0.095, 0.04)
      for (const x of [-0.17, 0, 0.17]) box(g, '#d0c4ae', x, 1.04, 1.49, 0.035, 0.09, 0.02)
      return true
    case 'E03':
      for (const x of [-0.18, 0.18]) {
        mesh(g, new T.CylinderGeometry(0.14, 0.1, 0.19, 20), '#a1aca8', x, 1.04, 1.08)
        mesh(g, new T.CylinderGeometry(0.115, 0.115, 0.02, 20), '#31404a', x, 1.145, 1.08)
      }
      return true
    case 'T02':
    case 'T03':
      for (const side of [-1, 1])
        for (const z of [-fit.wheelZ, fit.wheelZ]) {
          const ring = mesh(
            g,
            new T.TorusGeometry(0.24 * k, part === 'T02' ? 0.02 : 0.033, 8, 32),
            part === 'T02' ? '#e8b84d' : '#765f47',
            side * fit.wheelX,
            fit.radius,
            z,
          )
          ring.rotation.y = Math.PI / 2
          if (part === 'T03')
            for (let i = 0; i < 12; i++) {
              const a = (i * Math.PI) / 6
              box(
                g,
                '#333b40',
                side * (fit.wheelX - 0.003),
                fit.radius + 0.28 * k * Math.cos(a),
                z + 0.28 * k * Math.sin(a),
                0.04,
                0.05,
                0.064,
              ).rotation.x = a
            }
        }
      return true
    case 'S02':
    case 'S03':
      for (const side of [-1, 1])
        box(
          g,
          part === 'S02' ? '#b94739' : '#c6a04d',
          side * fit.springX,
          (part === 'S02' ? 0.26 : 0.39) * k,
          0,
          0.15,
          0.1,
          1.78 * fit.springZ,
        )
      return true
    case 'R02':
    case 'R03':
      for (const x of [-0.56, 0.56]) {
        if (part === 'R02') {
          tube(g, '#4d6770', x, 0.74, -1.93, 0.16, 0.68)
          tube(g, '#d99b46', x, 0.74, -2.27, 0.14, 0.07)
        } else {
          // Fins keep the V01 tail edge (z -2.16).
          const [h, l, base] = fit.fin
          box(g, '#417c7a', x, base + h / 2, -2.16 + l / 2, 0.075, h, l).rotation.x = -0.17
        }
      }
      return true
  }
  return false
}
/** Parts added in the 2026-12-05 shop, placed from the body frame. */
function extended(g: T.Group, part: Part, fit: Fit) {
  const b = fit.body,
    k = fit.radius / 0.34,
    hoodMid = (b.hoodFront + b.hoodBack) / 2,
    hoodLen = b.hoodFront - b.hoodBack
  switch (part) {
    case 'E04': {
      // Blower through the hood with a red scoop and twin intakes.
      box(g, '#b8bfc2', 0, b.hood + 0.12, hoodMid, 0.5, 0.24, 0.6)
      box(g, '#c63832', 0, b.hood + 0.31, hoodMid + 0.05, 0.42, 0.14, 0.42)
      for (const x of [-0.12, 0.12])
        box(g, carbon, x, b.hood + 0.33, hoodMid + 0.27, 0.16, 0.1, 0.03)
      break
    }
    case 'I02':
      box(g, carbon, 0, b.sill + 0.12, b.nose - 0.02, 0.9 * b.half, 0.16, 0.06)
      for (let i = 0; i < 4; i++)
        box(g, chrome, 0, b.sill + 0.06 + i * 0.04, b.nose + 0.01, 0.9 * b.half, 0.012, 0.02)
      break
    case 'I03':
      // Front-mount intercooler behind the bumper plus turbo bulges on the hood.
      box(g, steel, 0, b.sill + 0.14, b.nose - 0.03, 1.3 * b.half, 0.24, 0.08)
      for (let i = 0; i < 6; i++)
        box(g, '#5b666b', 0, b.sill + 0.04 + i * 0.04, b.nose + 0.01, 1.3 * b.half, 0.012, 0.02)
      for (const x of [-0.42, 0.42]) {
        const bulge = mesh(
          g,
          new T.SphereGeometry(0.16, 18, 10),
          '#9aa8a5',
          x * b.half,
          b.hood + 0.02,
          hoodMid,
        )
        bulge.scale.set(1, 0.55, 1.5)
      }
      break
    case 'I04':
      box(g, '#c9a24a', 0, b.hood + 0.08, b.hoodBack + hoodLen * 0.25, 0.36, 0.16, 0.3)
      box(g, carbon, 0, b.hood + 0.2, b.hoodBack + hoodLen * 0.25, 0.3, 0.08, 0.22)
      break
    case 'X02':
      for (const x of [-0.5, 0.5])
        tube(g, '#5d6fb6', x * b.half, b.sill - 0.04, b.tail - 0.06, 0.075, 0.26)
      break
    case 'X03':
      tube(g, chrome, 0.35 * b.half, b.sill - 0.02, b.tail - 0.08, 0.12, 0.32)
      tube(g, carbon, 0.35 * b.half, b.sill - 0.02, b.tail - 0.23, 0.09, 0.03)
      break
    case 'X04':
      for (const side of [-1, 1]) {
        tube(
          g,
          chrome,
          side * (b.half + 0.05),
          b.sill - 0.06,
          0.1 * fit.wheelZ,
          0.07,
          fit.wheelZ * 1.1,
        )
        box(
          g,
          carbon,
          side * (b.half + 0.05),
          b.sill - 0.06,
          0.1 * fit.wheelZ,
          0.12,
          0.1,
          fit.wheelZ * 0.5,
        )
      }
      break
    case 'G02':
    case 'G03':
    case 'G04': {
      // Gearbox parts show at the tail: a tow hook and a rear diffuser.
      if (part !== 'G03')
        box(g, '#d94b3d', 0.55 * b.half, b.sill + 0.02, b.tail - 0.04, 0.06, 0.18, 0.06)
      if (part !== 'G02')
        for (let i = -2; i <= 2; i++)
          box(g, carbon, i * 0.18 * b.half, b.sill - 0.12, b.tail + 0.15, 0.03, 0.12, 0.34)
      break
    }
    case 'T04':
      for (const side of [-1, 1])
        for (const z of [-fit.wheelZ, fit.wheelZ]) {
          const ring = mesh(
            g,
            new T.TorusGeometry(0.31 * k, 0.012, 6, 32),
            '#f2c94c',
            side * fit.wheelX,
            fit.radius,
            z,
          )
          ring.rotation.y = Math.PI / 2
        }
      break
    case 'S04':
      for (const side of [-1, 1])
        for (const z of [-fit.wheelZ, fit.wheelZ])
          mesh(
            g,
            new T.CylinderGeometry(0.06, 0.06, 0.34 * k, 14),
            '#d94b8a',
            side * (fit.springX - 0.12),
            fit.radius + 0.1 * k,
            z * 0.82,
          )
      break
    case 'B02':
    case 'B03':
    case 'B04': {
      // Caliper tucked inside the rim, high and to the rear of the hub, so it
      // reads through the spokes instead of covering the wheel face.
      const color = part === 'B02' ? '#d94b3d' : part === 'B03' ? '#f2c94c' : '#e7e3d8'
      const size = part === 'B02' ? 0.1 : 0.13
      for (const side of [-1, 1])
        for (const z of [-fit.wheelZ, fit.wheelZ]) {
          const caliper = box(
            g,
            color,
            side * (fit.wheelX - 0.035),
            fit.radius + 0.13 * k,
            z - 0.09 * k,
            0.035,
            size * k,
            size * 1.6 * k,
          )
          caliper.rotation.x = 0.6
        }
      break
    }
    case 'R04':
      // Swan-neck GT wing above the tail.
      for (const x of [-0.42, 0.42])
        box(g, carbon, x * b.half, b.deck + 0.28, b.tail + 0.35, 0.06, 0.56, 0.1).rotation.x = -0.25
      box(g, carbon, 0, b.deck + 0.56, b.tail + 0.25, 2 * b.half + 0.1, 0.06, 0.42).rotation.x =
        0.12
      for (const side of [-1, 1])
        box(g, '#d94b3d', side * (b.half + 0.06), b.deck + 0.5, b.tail + 0.25, 0.04, 0.3, 0.5)
      break
    case 'N02':
    case 'N03':
    case 'N04': {
      const color = part === 'N03' ? '#d94b3d' : '#3a7bd5'
      const xs = part === 'N04' ? [-0.4, 0.4] : [0]
      for (const x of xs) {
        tube(g, color, x * b.half, b.deck + 0.12, b.deckZ, 0.11, 0.62)
        tube(g, chrome, x * b.half, b.deck + 0.12, b.deckZ + 0.34, 0.05, 0.08)
      }
      break
    }
    case 'W02':
      // Roll hoop behind the seats.
      for (const x of [-0.5, 0.5])
        box(
          g,
          '#e8b84d',
          x * b.half,
          (b.roof + b.sill) / 2 + 0.2,
          b.hoodBack - 1.2,
          0.06,
          b.roof - b.sill - 0.3,
          0.06,
        )
      box(g, '#e8b84d', 0, b.roof - 0.12, b.hoodBack - 1.2, b.half, 0.06, 0.06)
      break
    case 'W03':
    case 'W04':
      box(g, carbon, 0, b.hood + 0.015, hoodMid, 1.5 * b.half, 0.03, hoodLen * 0.85)
      box(g, carbon, 0, b.deck + 0.015, b.deckZ, 1.4 * b.half, 0.03, 0.7)
      if (part === 'W04')
        for (const x of [-0.6, 0.6]) {
          box(g, chrome, x * b.half, b.hood + 0.04, b.hoodFront - 0.15, 0.06, 0.04, 0.06)
          box(g, '#d94b3d', x * b.half, b.sill + 0.05, b.nose + 0.02, 0.05, 0.1, 0.05)
        }
      break
    case 'D02':
      for (const x of [-0.16, 0.16]) {
        box(g, '#f5f1e6', x, b.hood + 0.02, hoodMid, 0.16, 0.02, hoodLen * 0.95)
        box(g, '#f5f1e6', x, b.deck + 0.02, b.deckZ, 0.16, 0.02, 0.8)
      }
      break
    case 'D03':
      // Stepped flame tongues on both doors, licking back from the front wheel.
      for (const side of [-1, 1])
        for (let i = 0; i < 5; i++) {
          const len = 0.78 - i * 0.12
          box(
            g,
            i % 2 ? '#f2c94c' : '#e8692e',
            side * (b.half + 0.012),
            b.sill + 0.18 + i * 0.07,
            fit.wheelZ - 0.42 - len / 2,
            0.02,
            0.07,
            len,
          )
        }
      break
    case 'D04': {
      // A big roundel with a "7" on the hood.
      const disc = mesh(g, new T.CylinderGeometry(0.3, 0.3, 0.02, 32), '#f5f1e6', 0, b.hood + 0.03, hoodMid)
      disc.scale.z = 0.9
      box(g, '#263447', 0, b.hood + 0.045, hoodMid + 0.12, 0.26, 0.02, 0.06)
      box(g, '#263447', 0.02, b.hood + 0.045, hoodMid - 0.03, 0.06, 0.02, 0.28).rotation.y = -0.45
      break
    }
    default:
      return false
  }
  return true
}
const rimColors: Partial<Record<Part, string>> = { M02: '#e9eef0', M03: '#e8b84d', M04: '#24272c' }
const glow: Partial<Record<Part, string>> = { L02: '#3ff2ff', L03: '#ff4fd8', L04: '#a6ff3a' }
const templates = new Map<string, T.Group>()

// Underglow (L02-L04). A neon kit reads as light, not paint: hot tubes
// tucked under the sills, a haze sheet between the wheels, and a pool of
// light on the ground that is brightest at the sills and fades about a
// metre past the body. Everything is additive (it brightens whatever is
// below it, like the street-lamp pools) and unlit, so no real lights and
// no shader recompiles when a part changes.
/** Additive underglow materials and their garage opacity (shared by clones). */
const glowMaterials = new Map<string, { material: T.MeshBasicMaterial; base: number }>()
let underglowLevel = 1
/**
 * Brightness of every underglow (1 = garage). Night and sunset courses run
 * it hotter, daylight courses lower so it does not wash out pale asphalt.
 */
export function setUnderglowLevel(level: number) {
  if (level === underglowLevel) return
  underglowLevel = level
  for (const { material, base } of glowMaterials.values()) material.opacity = Math.min(1, base * level)
}
function glowMaterial(key: string, base: number, make: () => T.MeshBasicMaterial) {
  let m = glowMaterials.get(key)
  if (!m) {
    m = { material: make(), base }
    m.material.opacity = Math.min(1, base * underglowLevel)
    glowMaterials.set(key, m)
  }
  return m.material
}
const glowTextures = new Map<string, T.Texture>()
/** Rounded-rectangle falloff (white, alpha = light), sized to one body. */
function poolTexture(key: string, width: number, length: number, halfX: number, halfZ: number, spill: number) {
  let tex = glowTextures.get(key)
  if (tex || typeof document === 'undefined') return tex
  const w = 64,
    h = Math.max(64, Math.min(256, Math.round((64 * length) / width / 8) * 8))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const image = g.createImageData(w, h)
  const corner = Math.min(0.45, halfX * 0.5)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = ((x + 0.5) / w - 0.5) * width,
        pz = ((y + 0.5) / h - 0.5) * length
      // Signed distance to the rounded footprint (metres, + outside).
      const qx = Math.abs(px) - (halfX - corner),
        qz = Math.abs(pz) - (halfZ - corner)
      const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - corner
      // Inside: brighter towards the sills (the tubes sit there). Outside:
      // a hot line where the tube shines straight down, then a long soft
      // tail that reaches nothing at `spill`.
      const a =
        d < 0
          ? 0.6 + 0.4 * Math.exp(d / 0.3)
          : (0.35 / (1 + (d / 0.16) ** 2) + 0.65 / (1 + (d / 0.45) ** 2)) * Math.max(0, 1 - d / spill) ** 1.5
      const k = (y * w + x) * 4
      image.data.set([255, 255, 255, Math.round(255 * a)], k)
    }
  g.putImageData(image, 0, 0)
  tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  glowTextures.set(key, tex)
  return tex
}
/** Vertical haze: bright under the tube, fading to the ground and the ends. */
function hazeTexture() {
  let tex = glowTextures.get('haze')
  if (tex || typeof document === 'undefined') return tex
  const w = 64,
    h = 32
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const image = g.createImageData(w, h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w,
        v = 1 - (y + 0.5) / h // 0 ground, 1 sill
      const along = Math.pow(Math.sin(Math.PI * u), 0.6)
      const up = Math.pow(v, 1.4) * 0.8 + 0.2 * Math.pow(1 - v, 3)
      const k = (y * w + x) * 4
      image.data.set([255, 255, 255, Math.round(255 * along * up)], k)
    }
  g.putImageData(image, 0, 0)
  tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  glowTextures.set('haze', tex)
  return tex
}
const additive = { transparent: true, blending: T.AdditiveBlending, depthWrite: false } as const
function underglow(neon: string, fit: Fit) {
  const b = fit.body,
    g = new T.Group(),
    mid = (b.nose + b.tail) / 2,
    length = b.nose - b.tail,
    spill = 1.4
  // Ground pool, one texture per car body.
  const width = 2 * (b.half + spill),
    poolLength = length + 2 * spill,
    key = `${b.half.toFixed(2)}:${length.toFixed(2)}`
  const poolMat = glowMaterial(`pool:${neon}:${key}`, 0.85, () =>
    new T.MeshBasicMaterial({
      ...additive,
      color: neon,
      map: poolTexture(key, width, poolLength, b.half - 0.08, length / 2 - 0.2, spill) ?? null,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  )
  const haze = glowMaterial(`haze:${neon}`, 0.42, () =>
    new T.MeshBasicMaterial({ ...additive, color: neon, side: T.DoubleSide, map: hazeTexture() ?? null }),
  )
  const ground = new T.Mesh(new T.PlaneGeometry(width, poolLength), poolMat)
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, 0.05, mid)
  ground.renderOrder = 1
  g.add(ground)
  // Hot tubes: a pale core of the neon colour, tucked under the sills and
  // across both bumpers.
  const core = new T.MeshBasicMaterial({ color: new T.Color(neon).lerp(new T.Color('#ffffff'), 0.55) })
  const y = Math.max(0.12, b.sill - 0.1),
    tube = length - 0.9,
    inset = b.half - 0.14
  for (const x of [-inset, inset]) {
    const side = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, tube, 6), core)
    side.rotation.x = Math.PI / 2
    side.position.set(x, y, mid)
    g.add(side)
  }
  for (const z of [b.tail + 0.42, b.nose - 0.42]) {
    const end = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 2 * inset - 0.2, 6), core)
    end.rotation.z = Math.PI / 2
    end.position.set(0, y, z)
    g.add(end)
  }
  // Haze sheets inside the body sides and under the tail: the lit air and
  // underbody between the wheels, seen from the chase camera. They sit well
  // behind the rocker panels: at 6 cm in, the sheet and the rounded sill were
  // almost the same depth and the glow broke through the dark sill in
  // flickering dashes (2026-12-19, user: black shadow on the side strip).
  const sheetX = b.half - 0.24
  for (const x of [-sheetX, sheetX]) {
    const sheet = new T.Mesh(new T.PlaneGeometry(tube + 0.4, y + 0.04), haze)
    sheet.rotation.y = Math.PI / 2
    sheet.position.set(x, (y + 0.04) / 2, mid)
    g.add(sheet)
  }
  for (const z of [b.tail + 0.32, b.nose - 0.32]) {
    const sheet = new T.Mesh(new T.PlaneGeometry(2 * b.half - 0.2, y + 0.04), haze)
    sheet.position.set(0, (y + 0.04) / 2, z)
    g.add(sheet)
  }
  for (const m of g.children) {
    m.userData.noShadow = true
    m.userData.glow = true
  }
  g.name = 'Underglow'
  return g
}
/** Engine-bay and intake looks that sit on the hood. */
const hoodLooks: readonly Part[] = ['E02', 'E03', 'E04', 'I03', 'I04']
/**
 * V2.0 compatibility (VEHICLE_COMPATIBILITY_SPEC §4): performance still
 * applies, but some looks do not fit a car. Exhaust parts never move the
 * pipes of a V2.0 car; hood looks are hidden where a stock engine already
 * sits in the bay (V04 blower, V11 open V8).
 */
function hiddenOn(part: Part, id: VehicleId) {
  const def = vehicle(id)
  if (def.exhaust && (part === 'X02' || part === 'X03' || part === 'X04')) return true
  return !!def.kit?.flags.exposedEngine && hoodLooks.includes(part)
}
function attachment(part: Part, id: VehicleId) {
  let cached = templates.get(id + part)
  if (cached) return cached.clone()
  const fit = fitFor(id)
  cached = new T.Group()
  if (!hiddenOn(part, id) && !legacy(cached, part, fit)) extended(cached, part, fit)
  // Engine and rear parts were authored on the V01 hood and tail.
  if (part === 'E02' || part === 'E03') cached.position.set(0, fit.engine[0], fit.engine[1])
  if (part === 'R02' || part === 'R03') cached.position.set(0, fit.rear[0], fit.rear[1])
  if (cached.children.length) combinePaintedParts(cached, false, true)
  const neon = glow[part]
  if (neon) cached.add(underglow(neon, fit))
  const placed = new T.Group()
  placed.add(cached)
  templates.set(id + part, placed)
  return placed.clone()
}
/** A rim face for one wheel, in the wheel's local frame (axle along x). */
function rim(part: Part, id: VehicleId) {
  const { radius, tireWidth } = {
      radius: vehicle(id).chassis.radius,
      tireWidth: vehicle(id).tireWidth,
    },
    k = radius / 0.34,
    color = rimColors[part]!,
    g = new T.Group()
  const face = mesh(
    g,
    new T.CylinderGeometry(0.2 * k, 0.2 * k, 0.03, 28),
    color,
    tireWidth / 2 + 0.05,
    0,
    0,
  )
  face.rotation.z = Math.PI / 2
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5
    box(
      g,
      part === 'M04' ? '#4a4f57' : '#9aa3a8',
      tireWidth / 2 + 0.07,
      Math.cos(a) * 0.11 * k,
      Math.sin(a) * 0.11 * k,
      0.02,
      0.05 * k,
      0.17 * k,
    ).rotation.x = -a
  }
  const cap = mesh(
    g,
    new T.CylinderGeometry(0.05 * k, 0.05 * k, 0.03, 16),
    part === 'M03' ? '#c63832' : '#f5f1e6',
    tireWidth / 2 + 0.08,
    0,
    0,
  )
  cap.rotation.z = Math.PI / 2
  combinePaintedParts(g, false, true)
  return g
}
const modular = new Map<string, T.Group>()
function moduleFor(part: Part, paint: string, lod = 0) {
  const key = part + (part === 'R01' || part === 'R04' ? paint : '') + lod
  let group = modular.get(key)
  if (!group) {
    group = part.startsWith('M') ? heroRim(part, lod ? 14 : 20)
      : part.startsWith('T') ? heroWheel(lod, part)
        : part.startsWith('X') ? heroExhaust(part) : heroWing(part, paint)
    if (group.children.length) combinePaintedParts(group, false, true)
    modular.set(key, group)
  }
  return group.clone()
}

export function partModel(part: Part, id: VehicleId) {
  // V2.0 shared looks: the same model the car gets, for the shop thumbnail.
  if (isV2Look(part)) {
    const root = new T.Group(),
      wheel = new T.Group()
    if (part.endsWith('01')) return root // stock: the car's own part, no shop model
    v2Look(root, parts[part].slot, part, id, [wheel], { ...stock(), [parts[part].slot]: part })
    if (wheel.children.length) root.add(wheel)
    return root
  }
  if (id === 'V01' && (part.startsWith('M') || part.startsWith('T') || part.startsWith('X') || part === 'R01' || part === 'R04'))
    return moduleFor(part, '#bd392a')
  if (rimColors[part]) return rim(part, id)
  return attachment(part, id)
}

export function vehicleKit(
  root: T.Group,
  vehicleId: VehicleId = 'V01',
  wheels: readonly T.Object3D[] = [],
  heroPaint?: string,
  lod = 0,
) {
  const fitted = stock(),
    keys: Partial<Record<Slot, string>> = {},
    attached: Partial<Record<Slot, T.Object3D[]>> = {}
  return (kit: Partial<Record<Slot, Part>>) => {
    const spoilerOn = (kit.spoiler ?? 'P01') !== 'P01'
    for (const slot of slots) {
      const id = kit[slot] ?? fitted[slot]
      // A look that depends on another slot re-fits when that slot changes:
      // tips follow the exhaust part's sockets, a shop spoiler hides V01's stock wing.
      const key = id + (slot === 'tips' ? ':' + (kit.exhaust ?? 'X01') : slot === 'rear' && spoilerOn ? ':P' : '')
      if (keys[slot] === key) continue
      for (const old of attached[slot] ?? []) old.removeFromParent()
      delete attached[slot]
      keys[slot] = key
      if (slot === 'bodykit') continue
      if (isV2Look(id)) {
        if (!id.endsWith('01')) attached[slot] = v2Look(root, slot, id, vehicleId, wheels, kit)
        continue
      }
      if (slot === 'rear' && id === 'R01' && spoilerOn) continue
      const replacement = heroPaint && (slot === 'rims' || slot === 'tires' || slot === 'exhaust' || id === 'R01' || id === 'R04')
      if (replacement || !id.endsWith('01')) {
        if (slot === 'rims' || (slot === 'tires' && replacement)) {
          const template = replacement ? moduleFor(id, heroPaint, lod) : rim(id, vehicleId)
          attached[slot] = wheels.map((wheel) => {
            const item = template.clone()
            wheel.add(item)
            return item
          })
        } else {
          const item = replacement ? moduleFor(id, heroPaint, lod) : attachment(id, vehicleId)
          root.add(item)
          attached[slot] = [item]
        }
      }
    }
  }
}

const v2Cache = new Map<string, T.Group>()
const cached = (key: string, build: () => T.Group) => {
  let g = v2Cache.get(key)
  if (!g) v2Cache.set(key, (g = build()))
  return g.clone()
}
/** Places a V2.0 shared look (src/partsV2.ts) on a car; returns what it added. */
function v2Look(root: T.Group, slot: Slot, part: Part, id: VehicleId, wheels: readonly T.Object3D[], kit: Partial<Record<Slot, Part>>): T.Object3D[] {
  const def = vehicle(id),
    m = mountsOf(id)
  const at = (item: T.Object3D, pos: readonly number[]) => {
    item.position.set(pos[0], pos[1], pos[2])
    root.add(item)
    return [item]
  }
  switch (slot) {
    case 'rims':
    case 'tireLook':
      return wheels.map((wheel) => {
        // Each wheel at its own size (hot rod: small fronts, big rears).
        const r = (wheel.userData.radius as number | undefined) ?? def.chassis.radius,
          w = (wheel.userData.width as number | undefined) ?? def.tireWidth
        const item = cached(`${part}:${r}:${w}`, () => (slot === 'rims' ? rimModel(part, r, w) : tyreModel(part, r, w)))
        // V02/V03 voxel wheels carry a hub cap proud of the tyre: sit the rim on it.
        if (!def.art && id !== 'V01') item.position.x = 0.06
        wheel.add(item)
        return item
      })
    case 'spoiler':
      return m.spoiler ? at(cached(`${part}:${m.spoiler.span}`, () => spoilerModel(part, m.spoiler!.span ?? 1.8)), m.spoiler.pos) : []
    case 'hood':
      return m.hood ? at(cached(part, () => scoopModel(part)), m.hood.pos) : []
    case 'roof':
      return part !== 'U11' && m.roof ? at(cached(part, () => roofModel(part)), m.roof.pos) : []
    case 'tips':
      return exhaustSockets(id, kit.exhaust ?? 'X01').map((s) => {
        const item = cached(`${part}:${s.r}`, () => tipModel(part, s.r))
        item.position.set(s.x, s.y, s.z)
        item.rotation.y = Math.atan2(s.dx, s.dz)
        root.add(item)
        return item
      })
    case 'decal':
      return at(cached(`${id}:${part}`, () => decalModel(part, fitFor(id).body)), [0, 0, 0])
  }
  return []
}
