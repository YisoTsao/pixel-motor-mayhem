import { landscape, dinerSite, grandstandSite } from './landmarks'
import type RAPIER from '@dimforge/rapier3d-compat'
import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { box, batch } from './scenery'
import { line, heading, pitPick, trackPoint } from './track'
export const labOrigin = { x: 420, z: -180 }
export interface Fixture {
  center: T.Vector3
  size: T.Vector3
  rotation: T.Quaternion
  color: string
}
function block(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
  yaw = 0,
  pitch = 0,
): Fixture {
  return {
    center: new T.Vector3(x, y, z),
    size: new T.Vector3(w, h, d),
    rotation: new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ')),
    color,
  }
}
export function ramp(
  x: number,
  z: number,
  yaw: number,
  degrees: number,
  length: number,
  width: number,
) {
  const angle = (degrees * Math.PI) / 180
  return block(
    x,
    (Math.sin(angle) * length) / 2 - 0.12,
    z,
    width,
    0.24,
    length,
    '#c68b53',
    yaw,
    -angle,
  )
}
export function addCollider(world: RAPIER.World, f: Fixture) {
  const { center: p, size: s } = f
  return world.createCollider(
    R.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2)
      .setTranslation(p.x, p.y, p.z)
      .setRotation(f.rotation),
  )
}
export function setupFixtures(scene: T.Scene, world: RAPIER.World) {
  const g = new T.Group()
  scene.add(g)
  const items: Fixture[] = []
  const lab = labOrigin
  box(g, '#8d9d78', lab.x, -0.1, lab.z + 200, 110, 0.18, 570)
  box(g, '#56616a', lab.x, 0.013, lab.z + 205, 17, 0.026, 535)
  for (let i = 0; i <= 50; i++) {
    const z = lab.z + i * 10
    for (const sign of [-1, 1])
      box(
        g,
        i % 5 ? '#e1d2b4' : '#e8b84d',
        lab.x + sign * 7.6,
        0.036,
        z,
        i % 5 ? 0.62 : 1.5,
        0.04,
        0.3,
      )
  }
  for (const side of [-1, 1]) {
    const x = lab.x + side * 21
    box(g, '#64717a', x, 0.02, lab.z + 65, 11, 0.04, 157)
    items.push(ramp(x, lab.z + 45, 0, side < 0 ? 8 : 15, 12, 8))
  }
  items.push(block(lab.x, 1, lab.z + 475, 17, 2, 0.2, '#963b34'))
  const jump = trackPoint(224, -9.4)
  const jumpRamp = ramp(jump.x, jump.z, heading(224), 12, 8, 5)
  items.push(jumpRamp)
  for (const f of items) {
    const m = box(g, f.color, f.center.x, f.center.y, f.center.z, f.size.x, f.size.y, f.size.z)
    m.quaternion.copy(f.rotation)
    addCollider(world, f)
    if (f === jumpRamp) {
      // Painted ramp edges follow the pitch of the physical jump surface.
      for (const side of [-1, 1]) {
        const local = new T.Vector3(side * (f.size.x / 2 - 0.24), f.size.y / 2 + 0.012, 0)
        const stripe = local.applyQuaternion(f.rotation).add(f.center)
        box(g, '#f5e6c8', stripe.x, stripe.y, stripe.z, 0.2, 0.022, f.size.z).quaternion.copy(f.rotation)
      }
    }
  }
  const { x: dx, z: dz, yaw: da } = dinerSite
  addCollider(world, block(dx, 1.77, dz, 16, 3.54, 6.7, '', da))
  for (const end of [-8, 8])
    world.createCollider(
      R.ColliderDesc.cylinder(1.77, 3.35).setTranslation(
        dx + Math.cos(da) * end,
        1.77,
        dz - Math.sin(da) * end,
      ),
    )
  const { origin, yaw } = grandstandSite
  for (let row = 0; row < 5; row++) {
    const depth = -row * 0.95,
      height = 0.69 + row * 0.98
    addCollider(
      world,
      block(
        origin.x + Math.sin(yaw) * depth,
        height / 2,
        origin.z + Math.cos(yaw) * depth,
        18.3,
        height,
        1.04,
        '',
        yaw,
      ),
    )
  }
  for (const { x, z, s } of landscape.trees)
    world.createCollider(R.ColliderDesc.cylinder(1.1 * s, 0.3 * (0.75 + s * 0.32)).setTranslation(x, 1.1 * s, z))
  for (const side of [-7.5, 7.5]) {
    const p = trackPoint(0, side)
    addCollider(world, block(p.x, 2.6, p.z, 0.62, 5.2, 0.7, '', heading(0)))
  }
  // These solids match the station and tent footprint, keeping their access aisles open.
  const a = -0.92,
    station = (x: number, z: number) => ({
      x: -89 + Math.cos(a) * x + Math.sin(a) * z,
      z: 25 + Math.cos(a) * z - Math.sin(a) * x,
    })
  for (const [x, z, w, h, d] of [
    [0, 0, 13, 4, 6],
    [8, -1, 3.5, 12, 3.5],
    [-4, 7, 1.15, 2.6, 1],
    [4, 7, 1.15, 2.6, 1],
  ]) {
    const p = station(x, z)
    addCollider(world, block(p.x, h / 2, p.z, w, h, d, '', a))
  }
  for (let i = 0; i < 9; i++)
    addCollider(
      world,
      block((-2 + (i % 4)) * 12, 0.82, (-1 + Math.floor(i / 4)) * 14 + 0.8, 5.8, 1.64, 1.8, ''),
    )
  for (let i = 0; i < line.length; i += 4) {
    const p = trackPoint(i, 11.5)
    addCollider(world, block(p.x, 0.64, p.z, 0.32, 1.28, 7.5, '', heading(i)))
  }
  for (const index of [76, 94, 153, 166, 208, 239]) {
    for (let k = index; k < index + 5; k++) {
      const p = trackPoint(k, 9.6)
      addCollider(world, block(p.x, 0.48, p.z, 0.7, 0.96, 2.05, '', heading(k)))
      // Tyre stack 0.75 m inside the wall.
      const q = trackPoint(k, 8.85)
      addCollider(world, block(q.x, 0.4, q.z, 0.72, 0.8, 2.05, '', heading(k)))
    }
  }
  const pitGarage = trackPoint(pitPick, -24)
  addCollider(world, block(pitGarage.x, 2, pitGarage.z, 16.8, 4, 5.2, '', heading(pitPick) + Math.PI / 2))
  batch(g)
}
