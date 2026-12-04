// Fixed-step steering response probe for the arcade handling target.
// Usage: node --import tsx tools/arcade-response.ts [out.json]
import R from '@dimforge/rapier3d-compat'
import { writeFileSync } from 'node:fs'
import { Car, createWorld, idle } from '../src/physics'
await R.init()
const rows = []
for (const turbo of [false, true])
  for (const direction of [-1, 1]) {
    const world = createWorld()
    const car = new Car(world)
    car.energy = 100
    // 6 s straight at full gas, then a 4 s held turn, a release, a held countersteer.
    let firstYaw = 0, settle = 0, release = 0, reverse = 0, peakSlip = 0, minContact = 4
    let arc = 0, swept = 0, entrySpeed = 0, cornerSpeed = 0, peakYaw = 0
    for (let tick = 0; tick < 960; tick++) {
      const turn = tick >= 360 && tick < 600 ? direction : tick >= 660 && tick < 900 ? -direction : 0
      car.step({ ...idle(), gas: 1, turn, boost: turbo && tick >= 300 && tick < 480 })
      world.step()
      const yaw = car.actualYaw * direction
      if (tick === 359) entrySpeed = car.speed
      if (tick >= 360 && tick < 600) {
        peakYaw = Math.max(peakYaw, yaw)
        if (!firstYaw && yaw > 0.15) firstYaw = (tick - 359) / 60
        peakSlip = Math.max(peakSlip, (Math.abs(car.slip) * 180) / Math.PI)
        minContact = Math.min(minContact, car.contacts)
      }
      if (tick >= 480 && tick < 600) {
        const v = car.body.linvel()
        arc += Math.hypot(v.x, v.z) / 60
        swept += Math.abs(car.actualYaw) / 60
      }
      if (tick === 599) cornerSpeed = car.speed
      if (tick >= 600 && !release && Math.abs(car.actualYaw) < 0.05) release = (tick - 599) / 60
      if (tick >= 660 && !reverse && -yaw > 0.15) reverse = (tick - 659) / 60
      if (tick >= 660 && tick < 900) {
        peakSlip = Math.max(peakSlip, (Math.abs(car.slip) * 180) / Math.PI)
        minContact = Math.min(minContact, car.contacts)
      }
    }
    for (let tick = 360; tick < 600 && !settle; tick++) settle = 0
    rows.push({
      turbo, direction,
      entryKmh: +(entrySpeed * 3.6).toFixed(1),
      cornerKmh: +(cornerSpeed * 3.6).toFixed(1),
      turnInSec: firstYaw,
      releaseSec: release,
      countersteerSec: reverse,
      peakYawDegPerSec: +((peakYaw * 180) / Math.PI).toFixed(1),
      radiusM: +(arc / swept).toFixed(1),
      peakSlipDeg: +peakSlip.toFixed(1),
      minContact,
    })
    world.free()
  }
console.table(rows)
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(rows, null, 2) + '\n')
