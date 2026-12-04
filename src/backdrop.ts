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
  /** Ridge shape: 'peaks' (pointed), 'mesa' (flat tops), 'trees' (bumpy). */
  shape: 'peaks' | 'mesa' | 'trees'
  seed: number
}

const palettes: Record<TrackId, Layer[]> = {
  motorville: [
    { radius: 440, follow: 1, color: '#8eadc3', base: 30, lift: 95, step: 5, shape: 'peaks', seed: 3 },
    { radius: 390, follow: 0.93, color: '#7d9f97', base: 16, lift: 42, step: 3, shape: 'peaks', seed: 11 },
    { radius: 340, follow: 0.86, color: '#5b8763', base: 9, lift: 9, step: 1.5, shape: 'trees', seed: 23 },
  ],
  cactus: [
    { radius: 440, follow: 1, color: '#e9b79a', base: 25, lift: 80, step: 5, shape: 'mesa', seed: 5 },
    { radius: 390, follow: 0.93, color: '#d69873', base: 12, lift: 42, step: 3, shape: 'mesa', seed: 17 },
    { radius: 340, follow: 0.86, color: '#bf7f5c', base: 5, lift: 14, step: 1.5, shape: 'peaks', seed: 29 },
  ],
  seabreeze: [
    { radius: 440, follow: 1, color: '#97bfcf', base: 14, lift: 70, step: 5, shape: 'peaks', seed: 7 },
    { radius: 390, follow: 0.93, color: '#84ada3', base: 5, lift: 26, step: 2, shape: 'peaks', seed: 13 },
    { radius: 340, follow: 0.86, color: '#6f9a7d', base: 1, lift: 6, step: 1.5, shape: 'trees', seed: 31 },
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
    const h = layer.base + layer.lift * v
    heights.push(Math.max(layer.step, Math.round(h / layer.step) * layer.step))
  }
  return heights
}

function ring(layer: Layer) {
  const segments = layer.shape === 'trees' ? 360 : 240
  const heights = ridge(layer, segments)
  const positions: number[] = []
  const bottom = -40
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2,
      a1 = ((i + 1) / segments) * Math.PI * 2,
      h = heights[i]
    const x0 = Math.sin(a0) * layer.radius,
      z0 = Math.cos(a0) * layer.radius,
      x1 = Math.sin(a1) * layer.radius,
      z1 = Math.cos(a1) * layer.radius
    // Facing the centre: wind so the inside is the front face.
    positions.push(x0, bottom, z0, x1, bottom, z1, x1, h, z1, x0, bottom, z0, x1, h, z1, x0, h, z0)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ color: layer.color, fog: false, side: T.DoubleSide }),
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
  constructor(track: TrackId) {
    this.rings = palettes[track].map((layer) => {
      const mesh = ring(layer)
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
