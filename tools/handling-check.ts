import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { Car, createWorld, dt, idle } from '../src/physics'

await R.init()

const trials = [
  { name: 'S turn', entrySpeed: 17, boost: false, reverse: true },
  { name: 'fast corner', entrySpeed: 26, boost: false, reverse: false },
  { name: 'boost corner', entrySpeed: 26, boost: true, reverse: false },
  { name: 'boost S turn', entrySpeed: 26, boost: true, reverse: true },
]
function angleDelta(after: number, before: number) {
  const difference = after - before
  return (Math.atan2(Math.sin(difference), Math.cos(difference)) * 180) / Math.PI
}
const results = trials.map((trial) => {
  const world = createWorld()
  const car = new Car(world)
  try {
    for (let tick = 0; tick < 180; tick++) {
      car.step(idle())
      world.step()
    }
    car.body.setLinvel({ x: 0, y: 0, z: trial.entrySpeed }, true)
    car.energy = 100
    const trace = []
    for (let tick = 0; tick < 210; tick++) {
      const turn = tick < 24 || tick >= 168 ? 0 : trial.reverse && tick >= 96 ? -1 : 1
      car.step({ ...idle(), gas: 1, turn, boost: trial.boost && tick < 180 })
      world.step()
      const q = car.body.rotation()
      const { x, z } = car.body.translation()
      trace.push({
        tick,
        turn,
        x,
        z,
        speed: car.speed,
        yaw: Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x ** 2 + q.y ** 2)),
        yawRate: car.actualYaw,
        slip: car.slip,
        boost: car.boosting,
        contacts: car.contacts,
      })
    }
    const onset = trace.find((row) => row.tick >= 24 && row.yawRate >= 0.15)
    const reversal = trial.reverse && trace.find((row) => row.tick >= 96 && row.yawRate <= -0.15)
    return {
      ...trial,
      onsetMs: onset ? Math.round((onset.tick - 24) * dt * 1000) : null,
      reversalMs: reversal ? Math.round((reversal.tick - 96) * dt * 1000) : null,
      firstTurnDeg: angleDelta(trace[95].yaw, trace[23].yaw),
      secondTurnDeg: angleDelta(trace[167].yaw, trace[95].yaw),
      peakSlipDeg: (Math.max(...trace.map((row) => Math.abs(row.slip))) * 180) / Math.PI,
      speedAtTurn: trace[24].speed,
      speedOnExit: trace[167].speed,
      minContacts: Math.min(...trace.map((row) => row.contacts)),
      trace,
    }
  } finally {
    world.free()
  }
})
for (const result of results) {
  assert.equal(result.minContacts, 4, result.name)
  assert.ok(result.onsetMs !== null && result.onsetMs <= 67, result.name)
  assert.ok(result.peakSlipDeg < 16, result.name)
  if (result.reverse) {
    assert.ok(result.reversalMs !== null && result.reversalMs <= 140, result.name)
    assert.ok(result.firstTurnDeg > 20 && result.secondTurnDeg < -20, result.name)
  }
}
assert.ok(results[2].speedOnExit - results[1].speedOnExit > 4)
const report = { dt, rapier: R.version(), node: process.version, results }
console.table(results.map(({ trace, ...result }) => ({ ...result, ticks: trace.length })))
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + '\n')
