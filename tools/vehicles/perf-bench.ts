// Phase 9 CPU check (Node; this machine's Chrome has no JIT, so browser
// timings are not a performance conclusion): physics step cost of an 8-car
// grid on the flat test world, old roster (V01-V03) against the V2.0 mix.
// Cars drive full throttle with a weave so wheels slip and contacts change.
// Usage: npx tsx tools/vehicles/perf-bench.ts  -> reports/vehicles-perf.json
import R from '@dimforge/rapier3d-compat'
import { writeFileSync } from 'node:fs'
import { Car, createWorld, idle } from '../../src/physics'
import type { VehicleId } from '../../src/vehicles'

await R.init()
const grids: Record<string, VehicleId[]> = {
  old: ['V01', 'V02', 'V03', 'V01', 'V02', 'V03', 'V01', 'V02'],
  v2: ['V04', 'V05', 'V06', 'V07', 'V11', 'V12', 'V01', 'V03'],
}
const ticks = 3600
const result: Record<string, { meanMs: number; p95Ms: number }> = {}
for (let round = 0; round < 2; round++)
  for (const [name, ids] of Object.entries(grids)) {
    const world = createWorld()
    const cars = ids.map((id, i) => new Car(world, (i % 4) * 6 - 9, 0, Math.floor(i / 4) * 12, () => 'road', id))
    const times: number[] = []
    for (let t = 0; t < ticks; t++) {
      const t0 = performance.now()
      for (const [i, c] of cars.entries()) c.step({ ...idle(), gas: 1, steer: Math.sin(t / 50 + i) * 0.6 })
      world.step()
      times.push(performance.now() - t0)
    }
    world.free()
    times.sort((a, b) => a - b)
    // Second round only (the first warms the JIT).
    if (round) result[name] = { meanMs: +(times.reduce((a, b) => a + b, 0) / ticks).toFixed(4), p95Ms: +times[Math.floor(ticks * 0.95)].toFixed(4) }
  }
const report = { date: new Date().toISOString(), node: process.version, ticks, grids, result, budgetMs: 1000 / 60 }
writeFileSync('reports/vehicles-perf.json', JSON.stringify(report, null, 1) + '\n')
console.log(JSON.stringify(result))
