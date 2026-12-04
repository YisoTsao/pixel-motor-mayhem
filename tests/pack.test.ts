import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { Car, createWorld, dt, idle, type ChassisId } from '../src/physics'
import { gridVehicle } from '../src/vehicles'
import { mountain, seabreeze, motorville, trackId, roadHeight, route, trackSurface, nearby, inWater, bounds } from '../src/track'
import { Scene } from 'three'
import { mountainScenery } from '../src/mountain'
import { seabreezeScenery } from '../src/seabreeze'
import { setupFixtures } from '../src/fixtures'
import { Entry } from '../src/race'
await R.init()
function runPack(seed: number, grid: (i: number) => ChassisId = () => 'V01') {
  const world = createWorld()
  const crossing = seabreeze
    ? seabreezeScenery(new Scene(), world)
    : mountain
      ? mountainScenery(new Scene(), world)
      : undefined
  if (!crossing) setupFixtures(new Scene(), world)
  const pack = Array.from({ length: 8 }, (_, i) => {
    const t = 1 - (4 + Math.floor(i / 2) * 5.5) / route.getLength(),
      p = route.getPointAt(t),
      v = route.getTangentAt(t),
      a = Math.atan2(v.x, v.z),
      off = i % 2 ? 2 : -2
    const car = new Car(
      world,
      p.x + off * Math.cos(a),
      p.z - off * Math.sin(a),
      a,
      trackSurface,
      grid(i),
    )
    if (mountain) {
      const pos = car.body.translation()
      car.reset(pos.x, pos.z, a, roadHeight(pos.z))
    }
    return new Entry(car, String(i), (i % 2 ? 1 : -1) * (1.4 + i * 0.12))
  })
  for (const e of pack) e.seed = seed
  for (let i = 0; i < 60 * 260; i++) {
    for (const e of pack) e.car.step(i < 180 || e.finish ? idle() : e.drive())
    world.step()
    if (i >= 180) crossing?.update(dt, pack.map((e) => e.car.body.translation()))
    for (const e of pack) {
      e.update((i + 1) * dt)
      const p = e.car.body.translation()
      const outside =
        p.y < -3 || Math.abs(p.x) > bounds.x || Math.abs(p.z) > bounds.z || inWater(p.x, p.z, crossing?.deckDown ?? true)
      if (i > 180 && e.needsRecovery(true, outside)) e.reset(pack)
    }
    if (pack.every((e) => e.finish)) break
  }
  const results = pack.map((e) => ({
    bypassCount: e.bypassCount,
    resets: e.resets,
    name: e.name,
    lap: e.lap,
    finish: e.finish,
    next: e.next,
    branchCount: e.branchCount,
    kit: e.car.kit,
    vehicle: e.car.vehicleId,
    pitLap: e.pitLap,
    index: e.index,
  }))
  world.free()
  return results
}
test('eight V01 drivers finish the three lap perimeter with seeded pit choices', () => {
  const total = process.env.PMM_FULL_QA === '1' ? 20 : 1
  const runs = Array.from({ length: total }, (_, seed) => ({ seed, drivers: runPack(seed) }))
  const prefix = motorville ? 'reports/pack' : `reports/${trackId}-pack`
  writeFileSync(prefix + '.json', JSON.stringify(runs[0].drivers, null, 2))
  if (total > 1) writeFileSync(prefix + '-20.json', JSON.stringify(runs, null, 2))
  for (const run of runs)
    assert.ok(
      run.drivers.every((e) => e.finish),
      'seed ' + run.seed,
    )
})
test(
  'P19 eight dynamic cars run for three five-minute sessions',
  { skip: process.env.PMM_FULL_QA !== '1' },
  () => {
    const sessions = []
    for (let seed = 0; seed < 3; seed++) {
      const w = createWorld()
      setupFixtures(new Scene(), w)
      const pack = Array.from({ length: 8 }, (_, i) => {
        const t = 0.04 + seed / 60 + i / 8,
          p = route.getPointAt(t),
          v = route.getTangentAt(t)
        return new Entry(
          new Car(w, p.x, p.z, Math.atan2(v.x, v.z), trackSurface),
          String(i),
          i % 2 ? 2 : -2,
        )
      })
      let max = 0
      for (let tick = 0; tick < 18000; tick++) {
        for (const e of pack) e.car.step(e.drive())
        w.step()
        for (const e of pack) {
          const p = e.car.body.translation()
          e.index = nearby(p.x, p.z).index
          max = Math.max(max, Math.abs(e.car.speed))
          assert.ok(Number.isFinite(p.x) && Math.abs(p.x) < 250 && p.y >= 0 && p.y < 5)
        }
      }
      sessions.push({
        seed,
        ticks: 18000,
        maxSpeed: max,
        ends: pack.map((e) => e.car.body.translation()),
      })
      w.free()
    }
    writeFileSync('reports/physics/v01-r1/P19-pack.json', JSON.stringify(sessions, null, 2))
  },
)

test('a mixed V01/V02/V03 grid finishes three laps with seeded pit choices', () => {
  const total = process.env.PMM_FULL_QA === '1' ? 20 : 1
  const runs = Array.from({ length: total }, (_, seed) => ({
    seed,
    drivers: runPack(seed, (i) => gridVehicle(i, 'V01')),
  }))
  const prefix = motorville ? 'reports/mixed-pack' : `reports/${trackId}-mixed-pack`
  writeFileSync(prefix + '.json', JSON.stringify(runs, null, 2))
  for (const run of runs)
    for (const d of run.drivers)
      assert.ok(d.finish, `seed ${run.seed} driver ${d.name} (${d.vehicle}) lap ${d.lap} next ${d.next}`)
})
