// Analog steering sweep (STEERING_PHYSICS_SPEC): yaw rate after 2 s of a held
// input at several speeds, keyboard ±1 vs analog stick values mapped through
// analogTurn(stick, Car.analogRange(margin)). Usage: npx tsx tools/analog-steer-sweep.ts [margins]
import R from '@dimforge/rapier3d-compat'
import { Car, createWorld, dt, idle } from '../src/physics'
import { analogTurn } from '../src/vehicleInput'
await R.init()
function corner(speed: number, stick: number, digital: boolean, margin: number) {
  const w = createWorld(),
    c = new Car(w, 0, 0, 0, () => 'road')
  const step = (i = idle()) => {
    c.step(i)
    w.step()
  }
  for (let i = 0; i < 300; i++) step()
  for (let i = 0; i < 1500 && c.speed < speed; i++) step({ ...idle(), gas: 1 })
  let yaw = 0,
    slip = 0
  const range = c.analogRange(margin)
  for (let i = 0; i < 120; i++) {
    const turn = digital ? stick : analogTurn(stick, c.analogRange(margin))
    step({ ...idle(), turn, gas: c.speed < speed ? 1 : 0 })
    yaw += c.actualYaw * dt
    slip = Math.max(slip, Math.abs(c.slip))
  }
  w.free()
  return { range: +range.toFixed(2), rate: +((yaw / 2) * 180 / Math.PI).toFixed(1), slip: +((slip * 180) / Math.PI).toFixed(1) }
}
const margins = (process.argv[2] ?? '1.3').split(',').map(Number)
const rows = []
for (const margin of margins)
  for (const v of [8, 15, 30, 45]) {
    const row: Record<string, unknown> = { margin, speed: v, keyboard: corner(v, 1, true, margin).rate }
    for (const s of [1, 0.5, 0.15]) {
      const r = corner(v, s, false, margin)
      row['stick' + s] = r.rate
      row.range = r.range
      row['slip' + s] = r.slip
    }
    rows.push(row)
  }
console.table(rows)
