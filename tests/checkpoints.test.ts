import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { Scene } from 'three'
import { CheckpointRush } from '../src/checkpoints'
import { Entry } from '../src/race'
import { Car, createWorld } from '../src/physics'
import { trackSurface, trackPoint, heading, nearby } from '../src/track'
import { setupFixtures, setupLab } from '../src/fixtures'
await R.init()
test('CP reachable seeded gates award the first three only and close after three minutes', () => {
  const world = createWorld()
  setupFixtures(world)
  setupLab(new Scene(), world)
  const pack = Array.from({ length: 8 }, (_, i) => {
    const index = (300 - Math.floor(i / 2) * 2) % 300,
      offset = i % 2 ? 2 : -2,
      p = trackPoint(index, offset)
    const e = new Entry(new Car(world, p.x, p.z, heading(index), trackSurface), String(i), offset)
    e.index = index
    return e
  })
  const mode = new CheckpointRush(75, 8),
    windows: number[] = []
  let total = 0
  for (let tick = 0; tick < 10800; tick++) {
    const gate = mode.cycle
    for (const e of pack) e.car.step(mode.drive(e))
    world.step()
    for (const e of pack) {
      const p = e.car.body.translation()
      e.index = nearby(p.x, p.z).index
    }
    mode.tick(pack)
    const score = mode.scores.reduce((sum, n) => sum + n, 0)
    if (gate !== mode.cycle) {
      windows.push(score - total)
      total = score
    }
  }
  assert.ok(mode.done && mode.cycle > 15)
  assert.ok(windows.every((n) => [0, 5, 8, 9].includes(n)) && windows.includes(9))
  assert.equal(new Set(mode.order(pack)).size, 8)
  writeFileSync(
    'reports/checkpoints.json',
    JSON.stringify({ seed: 75, scores: mode.scores, order: mode.order(pack), windows }, null, 2),
  )
  world.free()
})
