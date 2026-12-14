// Distant parallax backdrop: three stepped silhouette rings (far range, mid
// hills, near tree line) around the camera. Each ring follows the camera by a
// different fraction, so the layers slide against each other while driving.
// Flat unlit colours already blended toward the sky stand in for haze; the
// rings ignore fog and are visual only (no colliders).
import * as T from 'three'
import type { TrackId } from './track'

interface Layer {
  radius: number
  /** Share of the camera's movement the ring follows (1 = at infinity). */
  follow: number
  color: string
  /** Base height and the amplitude of the ridge profile, metres. */
  base: number
  lift: number
  /** Height step of the silhouette, metres: keeps the edge pixel-stepped. */
  step: number
  /**
   * Ridge shape: 'peaks' (pointed), 'mesa' (flat tops), 'trees' (bumpy),
   * 'pines' (saw-tooth conifers), 'city' (blocks with lit windows) or
   * 'volcano' (one great cone at `at` radians with a glowing crater).
   */
  shape: 'peaks' | 'mesa' | 'trees' | 'pines' | 'city' | 'volcano'
  seed: number
  /** Height above which the ridge is capped with snow, metres. */
  snow?: number
  /** Cap colour (snow, lava) and window colour for cities. */
  cap?: string
  /** Volcano azimuth, radians. */
  at?: number
  /** City window size and spacing multiplier (far night towns read as lights). */
  lamp?: number
}

const palettes: Record<TrackId, Layer[]> = {
  motorville: [
    {
      radius: 440,
      follow: 1,
      color: '#6f97c4',
      base: 30,
      lift: 95,
      step: 5,
      shape: 'peaks',
      seed: 3,
      // Only the tallest far peaks carry snow; a full white band read as cloud.
      snow: 104,
    },
    {
      radius: 400,
      follow: 0.94,
      color: '#5f9a86',
      base: 16,
      lift: 42,
      step: 3,
      shape: 'peaks',
      seed: 11,
    },
    {
      radius: 370,
      follow: 0.9,
      color: '#7f99b4',
      base: 4,
      lift: 22,
      step: 2,
      shape: 'city',
      seed: 41,
      cap: '#f6e7a8',
    },
    {
      radius: 340,
      follow: 0.86,
      color: '#3f7f4f',
      base: 9,
      lift: 9,
      step: 1.5,
      shape: 'trees',
      seed: 23,
    },
  ],
  // M11 Pinewood Summit: only the far ranges; the near mountains are real
  // terrain and Blender massifs (src/world/), so the rings sit beyond them.
  pinewood: [
    {
      radius: 3700,
      follow: 1,
      color: '#9785a2',
      base: 120,
      lift: 820,
      step: 24,
      shape: 'peaks',
      seed: 131,
      snow: 780,
      cap: '#eef4fb',
    },
  ],
  // M12 Saltwater Harbor: low blue hills inland beyond the far terrain; the
  // sea horizon to the north stays open.
  harbor: [
    {
      radius: 3700,
      follow: 1,
      color: '#a3bcd6',
      base: 60,
      lift: 260,
      step: 30,
      shape: 'peaks',
      seed: 141,
    },
  ],
  // M13 Emberfall Caldera: open ocean; the far islands are real terrain.
  caldera: [],
  // M14 Moonlit Pass: night ranges in silhouette, and the lights of the
  // towns on the plain far below the pass.
  fjord: [{ radius: 3400, follow: 1, color: '#182449', base: 80, lift: 560, step: 18, shape: 'peaks', seed: 315 }],
  moonlit: [
    {
      radius: 3700,
      follow: 1,
      color: '#1b2647',
      base: 120,
      lift: 520,
      step: 24,
      shape: 'peaks',
      seed: 151,
    },
    {
      radius: 3300,
      follow: 1,
      color: '#0d1428',
      // Sits above the far terrain's rim (about 60-110 m) so the towns
      // read over the plain from the summit.
      base: 95,
      lift: 50,
      step: 8,
      shape: 'city',
      seed: 157,
      cap: '#ffc46a',
      // Windows 8 m tall every 20 m: 1-2 px lights at 3.3 km (V7.1 city lights).
      lamp: 5,
    },
  ],
}

/** Small deterministic generator so every load draws the same skyline. */
function random(seed: number) {
  let s = seed * 2654435761
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let x = Math.imul(s ^ (s >>> 15), 1 | s)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** Ridge heights around the ring, one per segment, before stepping. */
export function ridge(layer: Layer, segments: number) {
  const rand = random(layer.seed)
  const waves = Array.from({ length: 5 }, (_, k) => ({
    freq: [2, 3, 5, 8, 13][k],
    phase: rand() * Math.PI * 2,
    amp: [1, 0.7, 0.45, 0.25, 0.15][k] * (0.6 + rand() * 0.8),
  }))
  const total = waves.reduce((s, w) => s + w.amp, 0)
  const heights: number[] = []
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2
    let v = 0
    for (const w of waves) {
      const s = Math.sin(a * w.freq + w.phase)
      v += w.amp * (layer.shape === 'peaks' ? 1 - Math.abs(s) ** 0.7 : (s + 1) / 2)
    }
    v /= total
    if (layer.shape === 'mesa') v = v > 0.55 ? 0.75 + (v - 0.55) * 0.3 : v * 0.8
    if (layer.shape === 'trees') v = v * 0.5 + rand() * 0.5
    if (layer.shape === 'pines') v = v * 0.4 + rand() * 0.6
    if (layer.shape === 'volcano') {
      // One wide cone over low hills, with a notched crater at the top.
      const d = Math.abs(Math.atan2(Math.sin(a - (layer.at ?? 0)), Math.cos(a - (layer.at ?? 0))))
      const cone = Math.max(0, 1 - d / 0.55)
      v = Math.max(v * 0.18, cone ** 1.4 * (d < 0.05 ? 0.9 : 1))
    }
    const h = layer.base + layer.lift * v
    heights.push(Math.max(layer.step, Math.round(h / layer.step) * layer.step))
  }
  return heights
}

/**
 * Hybrid-picture ridge (Environment Art V7, M01): the same profile without
 * the pixel steps, at twice the resolution, and tree lines drawn as rounded
 * crowns instead of square teeth.
 */
function smoothRidge(layer: Layer, segments: number) {
  const coarse = ridge({ ...layer, step: 0.01 }, segments / 2)
  const heights: number[] = []
  for (let i = 0; i < segments; i++) {
    const u = i / 2,
      k = Math.floor(u),
      f = u - k,
      s = f * f * (3 - 2 * f)
    heights.push(coarse[k] * (1 - s) + coarse[(k + 1) % coarse.length] * s)
  }
  if (layer.shape === 'trees') {
    const rand = random(layer.seed + 77)
    let i = 0
    while (i < segments) {
      const w = 3 + Math.floor(rand() * 4),
        lift = 1 + rand() * 2.5
      for (let j = 0; j < w && i + j < segments; j++) heights[i + j] += lift * Math.sin(((j + 0.5) / w) * Math.PI) ** 0.6
      i += w
    }
  }
  return heights
}

function ring(layer: Layer, smooth = false) {
  const segments =
    (layer.shape === 'trees' || layer.shape === 'pines' ? 360 : layer.shape === 'city' ? 300 : 240) * (smooth && layer.shape !== 'city' ? 2 : 1)
  const heights = smooth && layer.shape !== 'city' ? smoothRidge(layer, segments) : ridge(layer, segments)
  const positions: number[] = [],
    colors: number[] = []
  const bottom = -40,
    rock = new T.Color(layer.color),
    snow = new T.Color(layer.cap ?? '#f4f6fb'),
    lit = new T.Color(layer.cap ?? '#ffe9a8'),
    roof = rock.clone().multiplyScalar(0.82)
  const quad = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y0: number,
    y1: number,
    c: T.Color,
  ) => {
    positions.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z0)
    for (let k = 0; k < 6; k++) colors.push(c.r, c.g, c.b)
  }
  const tri = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y: number,
    tip: number,
    c: T.Color,
  ) => {
    positions.push(x0, y, z0, x1, y, z1, (x0 + x1) / 2, tip, (z0 + z1) / 2)
    for (let k = 0; k < 3; k++) colors.push(c.r, c.g, c.b)
  }
  const rand = random(layer.seed + 1000)
  // Cities group segments into buildings of one height.
  let building = 0,
    tall = 0
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2,
      a1 = ((i + 1) / segments) * Math.PI * 2
    let h = heights[i]
    const x0 = Math.sin(a0) * layer.radius,
      z0 = Math.cos(a0) * layer.radius,
      x1 = Math.sin(a1) * layer.radius,
      z1 = Math.cos(a1) * layer.radius
    // Facing the centre: wind so the inside is the front face.
    if (layer.shape === 'city') {
      if (building-- <= 0) {
        building = 1 + Math.floor(rand() * 4)
        tall = h * (0.5 + rand() * 0.8)
      }
      h = Math.max(layer.step * 2, Math.round(tall / layer.step) * layer.step)
      quad(x0, z0, x1, z1, bottom, h, building % 2 ? rock : roof)
      // Window rows: a lit cell every 4 m on alternate floors.
      const k = layer.lamp ?? 1
      for (let y = 3 * k; y < h - 2 * k; y += 4 * k)
        if (rand() < 0.55) {
          const t0 = 0.25,
            t1 = 0.75
          quad(
            x0 + (x1 - x0) * t0,
            z0 + (z1 - z0) * t0,
            x0 + (x1 - x0) * t1,
            z0 + (z1 - z0) * t1,
            y,
            y + 1.6 * k,
            lit,
          )
        }
      continue
    }
    const line = layer.snow ?? Infinity
    if (layer.shape === 'pines') {
      const trunk = h * 0.55
      quad(x0, z0, x1, z1, bottom, trunk, rock)
      tri(x0, z0, x1, z1, trunk, h, rock)
      if (h > line)
        tri(
          x0 + (x1 - x0) * 0.3,
          z0 + (z1 - z0) * 0.3,
          x0 + (x1 - x0) * 0.7,
          z0 + (z1 - z0) * 0.7,
          h - (h - trunk) * 0.4,
          h,
          snow,
        )
      continue
    }
    if (layer.shape === 'volcano' && layer.cap) {
      const crater = layer.base + layer.lift * 0.86
      quad(x0, z0, x1, z1, bottom, Math.min(h, crater), rock)
      if (h > crater) quad(x0, z0, x1, z1, crater, h, snow)
      continue
    }
    if (smooth) {
      // Sloped tops between neighbouring heights, lighter toward the crest
      // (sky-lit haze) so the ranges read as rounded forms.
      const h1 = heights[(i + 1) % segments],
        crest = rock.clone().lerp(new T.Color('#ffffff'), 0.12),
        foot = rock.clone().multiplyScalar(0.9)
      const top0 = Math.min(h, line),
        top1 = Math.min(h1, line)
      positions.push(x0, bottom, z0, x1, bottom, z1, x1, top1, z1, x0, bottom, z0, x1, top1, z1, x0, top0, z0)
      for (const c of [foot, foot, crest, foot, crest, crest]) colors.push(c.r, c.g, c.b)
      if (h > line || h1 > line) {
        positions.push(x0, top0, z0, x1, top1, z1, x1, Math.max(h1, line), z1, x0, top0, z0, x1, Math.max(h1, line), z1, x0, Math.max(h, line), z0)
        for (let k = 0; k < 6; k++) colors.push(snow.r, snow.g, snow.b)
      }
      continue
    }
    quad(x0, z0, x1, z1, bottom, Math.min(h, line), rock)
    if (h > line) quad(x0, z0, x1, z1, line, h, snow)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide }),
  )
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = -1
  mesh.userData.noShadow = true
  return mesh
}

export class Backdrop {
  readonly group = new T.Group()
  private readonly rings: { mesh: T.Mesh; follow: number }[]
  /** `smooth`: hybrid-picture ridges without pixel steps (M01, V7). */
  constructor(track: TrackId, smooth = false) {
    this.rings = palettes[track].map((layer) => {
      const mesh = ring(layer, smooth || track === 'pinewood')
      this.group.add(mesh)
      return { mesh, follow: layer.follow }
    })
  }
  /** Re-centre the rings on the camera; hidden for the top-down views. */
  update(camera: T.Camera) {
    const visible = camera instanceof T.PerspectiveCamera
    this.group.visible = visible
    if (!visible) return
    for (const { mesh, follow } of this.rings) {
      mesh.position.set(camera.position.x * follow, 0, camera.position.z * follow)
      mesh.updateMatrix()
    }
  }
}
