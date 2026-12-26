// Collision audit: no fixed collider may sit on the driving surface of the
// loaded track (main road, pit lanes), and the road sides stay clear and
// closed. Runs on M01 by default;
// `npm run test:tracks` repeats it for M11–M13.
import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Scene } from 'three'
import { createWorld } from '../src/physics'
import {
  trackId,
  line,
  heading,
  roadHeight,
  trackPoint,
  pitEntry,
  pitExit,
  pitOffset,
  world3d, hidden, sprint, widthScale } from '../src/track'
import { setupFixtures, setupLab } from '../src/fixtures'
import { dressTrack } from '../src/props'
import { railOffsetAt } from '../src/guardrail'
import { worldScenery } from '../src/world/scenery'
await R.init()

const world = createWorld()
const scene = new Scene()
// M11–M13 build their own terrain, road, rails and set pieces.
if (world3d) worldScenery(scene, world)
else {
  setupFixtures(world)
  setupLab(scene, world)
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

const courseEnd = (i: number) => sprint && !hidden(i) && (hidden(i + 1) || hidden(i - 1))

test(`${trackId}: main road and pit lanes are free of colliders`, () => {
  const hits: string[] = []
  for (let i = 0; i < line.length; i++) {
    // The sprint's hidden return (M14) is not road; its road is narrower.
    if (hidden(i)) continue
    const w = widthScale(i)
    // A sprint's last visible points carry the walls that close the course.
    if (courseEnd(i)) {
      const p = trackPoint(i, 0)
      assert.ok(blocked(p.x, p.z, heading(i)), `end wall missing at index ${i}`)
      continue
    }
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

// One road (2026-12-11, user: nothing beside the road and no gap to drive
// off it). For every centreline point and side: no fixed collider between
// the kerb edge and 1.7 m short of the rail (M01 tyre walls sit flush with
// the rail as part of the barrier), and a ray across the kerb edge at bumper
// height meets a barrier within rail + 8 m (inside a hairpin the rail runs a
// straight chord past the dropped posts).
test(`${trackId}: road sides are clear and closed`, () => {
  const flags = R.QueryFilterFlags.EXCLUDE_DYNAMIC | R.QueryFilterFlags.EXCLUDE_SENSORS
  const small = new R.Cuboid(0.4, 0.3, 0.4)
  const obstacles: string[] = [],
    gaps: string[] = []
  for (let i = 0; i < line.length; i++) {
    if (hidden(i)) continue
    const edge = 7 * widthScale(i) + 1.3,
      yaw = heading(i)
    for (const side of [-1, 1]) {
      const rail = Math.abs(railOffsetAt(i, side))
      for (let o = edge + 0.5; o <= rail - 1.7; o += 0.5) {
        if (side < 0 && i >= pitEntry && i <= pitExit && -o >= pitOffset(i, 2) - 2) continue
        const p = trackPoint(i, side * o)
        const hit = world.intersectionWithShape(
          { x: p.x, y: roadHeight(p.z, p.x) + 0.8, z: p.z },
          { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
          small,
          flags,
        )
        if (hit) {
          obstacles.push(`${i}:${side * o}`)
          break
        }
      }
      const a = trackPoint(i, side * edge),
        b = trackPoint(i, side * (rail + 8))
      const dx = b.x - a.x,
        dz = b.z - a.z,
        len = Math.hypot(dx, dz)
      const closed = [0.35, 0.7].some((h) =>
        world.castRay(new R.Ray({ x: a.x, y: roadHeight(a.z, a.x) + h, z: a.z }, { x: dx / len, y: 0, z: dz / len }), len, true, flags),
      )
      if (!closed) gaps.push(`${i}:${side}`)
    }
  }
  assert.deepEqual({ obstacles, gaps }, { obstacles: [], gaps: [] })
})
