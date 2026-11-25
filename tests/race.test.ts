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
