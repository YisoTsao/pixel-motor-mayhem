import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { Car, createWorld, dt } from '../src/physics'
import { line, heading, nearby } from '../src/track'
import { Entry } from '../src/race'
await R.init()
test('V01 bot drives three ordered laps under wheel physics', () => {
  const w = createWorld(),
    p = line[0],
    car = new Car(w, p.x, p.z, heading(0), (x, z) => (nearby(x, z).distance < 7 ? 'road' : 'grass'))
  const e = new Entry(car, 'Penny', 1.2),
    splits: number[] = []
  for (let i = 0; i < 60 * 240 && !e.finish; i++) {
    const last = e.next
    car.step(e.drive())
    w.step()
    e.update((i + 1) * dt)
    if (last !== e.next) splits.push((i + 1) * dt)
  }
  writeFileSync(
    'reports/bot-gp.json',
    JSON.stringify(
      { finish: e.finish, lap: e.lap, splits, position: car.body.translation() },
      null,
      2,
    ),
  )
  assert.equal(splits.length, 27)
  assert.ok(e.finish > 0)
  w.free()
})

test('P13 recovery counts consecutive ticks and preserves the earned branch and pit award', () => {
  const world = createWorld()
  try {
    const entry = new Entry(new Car(world), 'Player', 0)
    const car = entry.car
    world.step()
    for (let i = 0; i < 300; i++) assert.equal(entry.needsRecovery(false, false), false)
    for (let i = 1; i < 240; i++) assert.equal(entry.needsRecovery(true, false), false)
    assert.equal(entry.needsRecovery(true, false), true)
    car.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true)
    for (let i = 1; i < 72; i++) assert.equal(entry.needsRecovery(false, false), false)
    assert.equal(entry.needsRecovery(false, false), true)
    entry.savedBranch = 0
    entry.next = 4
    entry.pitLap = 1
    assert.ok(entry.reset())
    const anchor = car.body.translation()
    const other = new Entry(new Car(world, anchor.x, anchor.z), 'Bot', 1)
    assert.ok(entry.reset([other]))
    const spot = car.body.translation()
    assert.ok(Math.hypot(spot.x - anchor.x, spot.z - anchor.z) >= 2.39)
    assert.equal(entry.next, 4)
    assert.equal(entry.savedBranch, 0)
    assert.equal(entry.pitLap, 1)
    assert.equal(entry.needsRecovery(true, false), false)
    assert.equal(entry.needsRecovery(false, true), true)
  } finally {
    world.free()
  }
})
