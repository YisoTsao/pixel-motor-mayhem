import R from '@dimforge/rapier3d-compat'
import { Car, createWorld, idle } from '../src/physics'
import assert from 'node:assert/strict'
await R.init()
for (const direction of [-1, 1])
  for (const turbo of [false, true]) {
    const world = createWorld()
    const car = new Car(world)
    car.energy = 100
    let arcLength = 0,
      sweptAngle = 0
    let peakSlip = 0,
      minContact = 4,
      reversal = 0,
      cornerSpeed = 0
    for (let tick = 0; tick < 1320; tick++) {
      const turning = tick >= 300
      car.step({
        ...idle(),
        gas: 1,
        turn: turning ? (tick < 900 ? direction : -direction) : 0,
        boost: turbo && ((tick >= 300 && tick < 360) || (tick >= 860 && tick < 960)),
      })
      world.step()
      if (tick >= 780 && tick < 900) {
        const v = car.body.linvel()
        arcLength += Math.hypot(v.x, v.z) / 60
        sweptAngle += Math.abs(car.actualYaw) / 60
      }
      if (tick === 900) assert.ok(car.steer * -direction > 0.95)
      if (turbo && tick === 900) assert.ok(car.boosting)
      if (tick === 899) cornerSpeed = car.speed
      if (turning) {
        peakSlip = Math.max(peakSlip, (Math.abs(car.slip) * 180) / Math.PI)
        minContact = Math.min(minContact, car.contacts)
      }
      if (tick >= 900 && !reversal && car.actualYaw * -direction > 0.15)
        reversal = (tick - 899) / 60
    }
    console.log(
      JSON.stringify({
        direction,
        turbo,
        peakSlip,
        minContact,
        cornerSpeed,
        reversal,
        radius: arcLength / sweptAngle,
      }),
    )
    assert.ok(arcLength / sweptAngle < 35, 'held full-lock turn runs wide')
    assert.ok(minContact >= 2 && reversal > 0 && reversal <= 0.084 && peakSlip < 25)
    world.free()
  }
