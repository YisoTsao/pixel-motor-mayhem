// M01 lap times for every car: the race bot (src/race.ts Entry.drive) drives
// three laps under the real wheel physics on the flat M01 line, as in
// tests/race.test.ts, from three grid lanes. The bot follows its pace plan
// scaled by grip and centre-of-mass height, so this measures straight-line
// pace, braking and that grip term; cornering at the limit and hand feel stay
// for the manual sign-off. Usage: npx tsx tools/vehicles/lap-report.ts [--json out.json]
import R from '@dimforge/rapier3d-compat'
import { writeFileSync } from 'node:fs'
import { Car, createWorld, dt } from '../../src/physics'
import { Entry } from '../../src/race'
import { heading, line, nearby } from '../../src/track'
import { vehicleIds } from '../../src/vehicles'

await R.init()
const lanes = [-1.2, 0, 1.2]
const rows = []
for (const id of vehicleIds) {
  const finishes: number[] = [],
    best: number[] = []
  for (const lane of lanes) {
    const w = createWorld(),
      p = line[0]
    const car = new Car(w, p.x, p.z, heading(0), (x, z) => (nearby(x, z).distance < 7 ? 'road' : 'grass'), id)
    const e = new Entry(car, 'Bot', lane)
    for (let i = 0; i < 60 * 300 && !e.finish; i++) {
      car.step(e.drive())
      w.step()
      e.update((i + 1) * dt)
    }
    finishes.push(e.finish)
    best.push(e.bestLap)
    w.free()
  }
  const median = [...finishes].sort((a, b) => a - b)[1]
  rows.push({ id, finishes: finishes.map((f) => +f.toFixed(2)), median: +median.toFixed(2), bestLap: +Math.min(...best).toFixed(2) })
}
const ref = Math.min(...rows.map((r) => r.median))
console.log('| car | 3-lap finish s (lanes -1.2 / 0 / 1.2) | median s | vs fastest | best lap s |')
console.log('| --- | --- | --- | --- | --- |')
for (const r of rows) console.log(`| ${r.id} | ${r.finishes.join(' / ')} | ${r.median} | +${(((r.median - ref) / ref) * 100).toFixed(1)} % | ${r.bestLap} |`)
const spread = (Math.max(...rows.map((r) => r.median)) / ref - 1) * 100
console.log(`spread (slowest vs fastest median): ${spread.toFixed(1)} %`)
const at = process.argv.indexOf('--json')
if (at >= 0) writeFileSync(process.argv[at + 1], JSON.stringify({ rows, spread }, null, 1) + '\n')
