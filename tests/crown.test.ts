import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { writeFileSync } from 'node:fs'
import { Crown, crownGrid } from '../src/crown'
import { Car, createWorld } from '../src/physics'
import { Entry } from '../src/race'
import { nearby, trackSurface } from '../src/track'
await R.init()
test('eight physical drivers contest a timed crown and produce ranked scores', () => {
  const w = createWorld(),
    mode = new Crown(8)
  const pack = Array.from({ length: 8 }, (_, i) => {
    const g = crownGrid(i)
    return new Entry(new Car(w, g.x, g.z, g.yaw, trackSurface), String(i), (i % 3) - 1)
  })
  let transfers = 0,
    last = -1,
    lastTime = 0
  for (let i = 0; i < 10000 && !mode.done; i++) {
    pack.forEach((e, j) => {
      const p = e.car.body.translation()
      e.index = nearby(p.x, p.z).index
      e.car.step(mode.drive(pack, j))
    })
    w.step()
    mode.tick(pack)
    if (mode.holder !== last) {
      if (last >= 0) {
        transfers++
        assert.ok(mode.time - lastTime >= 1.99)
      }
      lastTime = mode.time
      last = mode.holder
    }
  }
  writeFileSync(
    'reports/crown.json',
    JSON.stringify(
      { scores: mode.scores, transfers, time: mode.time, rank: pack.map((_, i) => mode.rank(i)) },
      null,
      2,
    ),
  )
  assert.ok(mode.done && Math.abs(mode.time - 150) < 0.02 && mode.scores.some((s) => s > 0))
  assert.ok(transfers > 0)
  w.free()
})
