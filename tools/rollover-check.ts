// Rollover check: each car at speed, full lock (with and without turbo, and a
// left-right flick), reporting the worst roll and pitch, the lowest body
// height and whether any wheel left the ground. Output: reports/rollover.json.
import R from '@dimforge/rapier3d-compat'
import { writeFileSync } from 'node:fs'
import { Quaternion, Vector3 } from 'three'
import { Car, createWorld, idle, type ChassisId } from '../src/physics'

await R.init()
const rows = []
// Usage: npx tsx tools/rollover-check.ts [V01 V02 ...] [out.json]
const cars = process.argv.slice(2).filter((a) => /^V\d\d$/.test(a))
const out = process.argv.slice(2).find((a) => !/^V\d\d$/.test(a))
for (const id of (cars.length ? cars : ['V01', 'V02', 'V03']) as ChassisId[])
  for (const plan of ['hold', 'boost', 'flick', 'drift'] as const) {
    const world = createWorld()
    const car = new Car(world, 0, 0, 0, () => 'road', id)
    car.freeze = 0
    car.body.collider(0).setCollisionGroups(0x0002ffff)
    let maxTilt = 0,
      minY = Infinity,
      airborneTicks = 0,
      flipped = false,
      maxYaw = 0
    for (let tick = 0; tick < 60 * 14; tick++) {
      const input = idle()
      input.gas = 1
      if (tick > 60 * 6) {
        const t = tick - 60 * 6
        input.turn = plan === 'flick' ? (Math.floor(t / 40) % 2 ? -1 : 1) : 1
        input.boost = plan === 'boost'
        input.drift = plan === 'drift'
      }
      car.energy = 100
      car.step(input)
      world.step()
      if (tick > 60 * 6) {
        const q = new Quaternion().copy(car.body.rotation())
        const up = new Vector3(0, 1, 0).applyQuaternion(q)
        const tilt = (Math.acos(Math.min(1, up.y)) * 180) / Math.PI
        maxTilt = Math.max(maxTilt, tilt)
        minY = Math.min(minY, car.body.translation().y)
        if (car.contacts < 4) airborneTicks++
        if (up.y < 0.2) flipped = true
        maxYaw = Math.max(maxYaw, Math.abs(car.actualYaw))
      }
    }
    const row = {
      id,
      plan,
      maxTiltDeg: +maxTilt.toFixed(1),
      minBodyY: +minY.toFixed(3),
      ticksWithoutFourWheels: airborneTicks,
      flipped,
      maxYawDegS: +((maxYaw * 180) / Math.PI).toFixed(0),
    }
    rows.push(row)
    console.log(JSON.stringify(row))
  }
writeFileSync(out ?? 'reports/rollover.json', JSON.stringify(rows, null, 2))
