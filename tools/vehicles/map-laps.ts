// Phase 8 regression: every car alone, three laps on the current map (the
// track comes from the location import, as in tests/pack.test.ts) with the
// race bot (Entry.drive), the real world colliders and the race's recovery
// rule. Records finish time, best lap, resets and the bot's worst tilt.
// Usage: node [--import ./tools/<site>-test-location.mjs] --import tsx tools/vehicles/map-laps.ts
//   -> reports/vehicles-laps-<trackId>.json
import R from '@dimforge/rapier3d-compat'
import { writeFileSync } from 'node:fs'
import { Scene } from 'three'
import { setupFixtures } from '../../src/fixtures'
import { Car, createWorld, dt, idle } from '../../src/physics'
import { dressTrack } from '../../src/props'
import { Entry } from '../../src/race'
import { bounds, hidden, roadHeight, route, trackId, trackSurface, world3d } from '../../src/track'
import { vehicleIds } from '../../src/vehicles'
import { worldScenery } from '../../src/world/scenery'

await R.init()
const rows = []
for (const id of vehicleIds.filter((v) => !process.env.ONLY || process.env.ONLY.split(',').includes(v))) {
  const world = createWorld()
  if (world3d) worldScenery(new Scene(), world)
  else {
    setupFixtures(new Scene(), world)
    dressTrack(new Scene(), world)
  }
  const t = 1 - 4 / route.getLength(),
    p = route.getPointAt(t),
    v = route.getTangentAt(t),
    a = Math.atan2(v.x, v.z)
  const car = new Car(world, p.x, p.z, a, trackSurface, id)
  if (world3d) car.reset(p.x, p.z, a, roadHeight(p.z, p.x))
  const e = new Entry(car, id, 0)
  e.seed = 1
  let tilt = 0
  const laps: number[] = []
  let last = 0,
    lap = e.lap
  const seconds = Math.max(300, Math.ceil((route.getLength() * 3) / 15))
  for (let i = 0; i < 60 * seconds && !e.finish; i++) {
    car.step(i < 180 ? idle() : e.drive())
    world.step()
    const now = (i + 1) * dt
    e.update(now)
    if (e.lap !== lap) {
      if (lap > 0) laps.push(now - last)
      last = now
      lap = e.lap
    }
    const q = car.body.rotation()
    // Angle between the car's up axis and world up.
    const now_ = (Math.acos(Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z))) * 180) / Math.PI
    tilt = Math.max(tilt, now_)
    // TRACE=V07: print the moments a car leans past 30 degrees.
    if (process.env.TRACE?.split(",").includes(id) && now_ > Number(process.env.TILT ?? 30) && i % 12 === 0)
      console.log('trace', id, (i * dt).toFixed(2), 'index', e.index, 'hidden', hidden(e.index), 'tilt', now_.toFixed(1), 'speed', car.speed.toFixed(1), 'air', car.airTicks)
    const at = car.body.translation()
    const outside = at.y < -3 || Math.abs(at.x) > bounds.x || Math.abs(at.z) > bounds.z
    if (i > 180 && e.needsRecovery(true, outside, true)) e.reset([e])
  }
  world.free()
  rows.push({ id, finish: e.finish ? +(e.finish - 3).toFixed(2) : null, bestLap: laps.length ? +Math.min(...laps).toFixed(2) : null, resets: e.resets, maxTiltDeg: +tilt.toFixed(1) })
  console.log(trackId, id, JSON.stringify(rows.at(-1)))
}
const fastest = Math.min(...rows.filter((r) => r.finish).map((r) => r.finish!))
for (const r of rows) Object.assign(r, { gapPct: r.finish ? +((r.finish / fastest - 1) * 100).toFixed(1) : null })
writeFileSync(`reports/vehicles-laps-${trackId}.json`, JSON.stringify({ date: new Date().toISOString(), track: trackId, lapMetres: Math.round(route.getLength()), rows }, null, 1) + '\n')
