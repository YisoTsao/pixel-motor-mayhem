// Collision audit: no fixed collider may sit on the driving surface of the
// loaded track (main road, pit lanes, M01 shortcut). Runs on M01 by default;
// `npm run test:tracks` repeats it for M11–M13.
import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Scene, Vector3 } from 'three'
import { createWorld } from '../src/physics'
import {
  trackId,
  motorville,
  line,
  heading,
  roadHeight,
  trackPoint,
  pitEntry,
  pitExit,
  pitOffset,
  shortcut,
  world3d, hidden, widthScale } from '../src/track'
import { setupFixtures } from '../src/fixtures'
import { pathLength, pointAlong } from '../src/scenery'
import { dressTrack } from '../src/props'
import { worldScenery } from '../src/world/scenery'
await R.init()

const world = createWorld()
const scene = new Scene()
// M11–M13 build their own terrain, road, rails and set pieces.
if (world3d) worldScenery(scene, world)
else {
  setupFixtures(scene, world)
  // Trackside props and far-field set pieces carry colliders too.
  dressTrack(scene, world)
}
world.step()

// A car-sized probe (2.0 × 0.6 × 4.0 m) floating 0.5 m above the surface,
// so the ground and terrain never count.
const probe = new R.Cuboid(1, 0.3, 2)
function blocked(x: number, z: number, yaw: number) {
  const rotation = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }
  // The probe stays level: on steep grades (M14 reaches 15 %) lift it by
  // the rise over its half length so it never touches the slope itself.
  const dx = Math.sin(yaw) * 2,
    dz = Math.cos(yaw) * 2
  const rise = Math.max(Math.abs(roadHeight(z + dz, x + dx) - roadHeight(z, x)), Math.abs(roadHeight(z - dz, x - dx) - roadHeight(z, x)))
  const hit = world.intersectionWithShape(
    { x, y: roadHeight(z, x) + 0.8 + rise, z },
    rotation,
    probe,
    R.QueryFilterFlags.EXCLUDE_DYNAMIC | R.QueryFilterFlags.EXCLUDE_SENSORS,
  )
  return hit !== null && hit !== undefined
}

test(`${trackId}: main road and pit lanes are free of colliders`, () => {
  const hits: string[] = []
  for (let i = 0; i < line.length; i++) {
    // The sprint's hidden return (M14) is not road; its road is narrower.
    if (hidden(i)) continue
    const w = widthScale(i)
    const offsets = [-5.5, -2.75, 0, 2.75, 5.5].map((o) => o * w)
    if (i >= pitEntry && i <= pitExit)
      for (let lane = 0; lane < 3; lane++) offsets.push(pitOffset(i, lane))
    for (const offset of offsets) {
      const p = trackPoint(i, offset)
      if (blocked(p.x, p.z, heading(i))) hits.push(`index ${i} offset ${offset.toFixed(1)}`)
    }
  }
  assert.deepEqual(hits, [])
})

test(`${trackId}: the shortcut is free of colliders`, () => {
  const routes: Vector3[][] = []
  if (motorville) routes.push(shortcut)
  const hits: string[] = []
  for (const route of routes)
    for (let m = 0; m < pathLength(route); m += 2) {
      const p = pointAlong(route, m),
        q = pointAlong(route, m + 1)
      const yaw = Math.atan2(q.x - p.x, q.z - p.z)
      for (const side of [-1.5, 0, 1.5]) {
        const x = p.x + Math.cos(yaw) * side,
          z = p.z - Math.sin(yaw) * side
        if (blocked(x, z, yaw)) hits.push(`${m} m side ${side}`)
      }
    }
  assert.deepEqual(hits, [])
})

