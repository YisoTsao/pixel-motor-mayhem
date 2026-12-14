import { landscape, dinerSite, grandstandSite } from './landmarks'
import type RAPIER from '@dimforge/rapier3d-compat'
import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { box, batch } from './scenery'
import { line, heading, pitPick, trackPoint } from './track'
// The test-drive lab sits far outside every course (3D worlds span about
// ±900 m; the physics ground plane spans ±4000 m), so no course terrain or
// prop overlaps it. Test drives hide the course and show only this lab.
export const labOrigin = { x: 2600, z: 2200 }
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
/** Test-drive lab on every course: a plain field, one road and two ramps. */
export function setupLab(scene: T.Scene, world: RAPIER.World) {
  const g = new T.Group()
  g.name = 'test-lab'
  scene.add(g)
  const items: Fixture[] = []
  const lab = labOrigin
  // A wide plain field to the horizon: nothing else is drawn in a test drive.
  box(g, '#9fb27f', lab.x, -0.14, lab.z + 200, 2400, 0.2, 2400)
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
  // The M01 roadside jump ramp is gone (2026-12-11, one road, clear sides).
  for (const f of items) {
    const m = box(g, f.color, f.center.x, f.center.y, f.center.z, f.size.x, f.size.y, f.size.z)
    m.quaternion.copy(f.rotation)
    addCollider(world, f)
  }
  batch(g)
  return g
}
/** M01 (classic course) solids: diner, grandstand, trees, rails, pit. */
export function setupFixtures(world: RAPIER.World) {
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
  for (const side of [-10.4, 10.4]) {
    const p = trackPoint(0, side)
    addCollider(world, block(p.x, 2.6, p.z, 0.96, 5.2, 1, '', heading(0)))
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
      // Tyre wall flush with the guardrail: 9.85–10.95 m (scenery.ts).
      const p = trackPoint(k, 10.4)
      addCollider(world, block(p.x, 0.48, p.z, 1.1, 0.96, 2.05, '', heading(k)))
    }
  }
  const pitGarage = trackPoint(pitPick, -24)
  addCollider(world, block(pitGarage.x, 2, pitGarage.z, 16.8, 4, 5.2, '', heading(pitPick) + Math.PI / 2))
}
