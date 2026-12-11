// Drift carry check (2026-12-11): the same full-throttle left turn held for
// 9 s with and without the drift button. Prints speed, slip, yaw rate and how
// far the heading and the velocity direction have turned, so a drift that
// slides out sideways (velocity barely turning) shows at a glance.
// Usage: npx tsx tools/drift-forward.ts
import R from '@dimforge/rapier3d-compat'
import { Car, createWorld, idle } from '../src/physics'
await R.init()
const yawOf = (q: { x: number; y: number; z: number; w: number }) =>
  Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))
const deg = (a: number) => Math.round((Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI)
for (const drift of [false, true]) {
  const world = createWorld(),
    car = new Car(world)
  let h0 = 0
  for (let i = 0; i < 900; i++) {
    car.step(i < 360 ? { ...idle(), gas: 1 } : { ...idle(), gas: 1, drift, turn: 0.75 })
    world.step()
    if (i === 360) h0 = yawOf(car.body.rotation())
    if (i >= 360 && i % 30 === 0) {
      const v = car.body.linvel()
      console.log(
        drift ? 'drift' : 'grip ',
        ((i - 360) / 60).toFixed(1),
        'speed', car.speed.toFixed(1),
        'slip', deg(car.slip),
        'yawRate', car.actualYaw.toFixed(2),
        'heading', deg(yawOf(car.body.rotation()) - h0),
        'velocity', deg(Math.atan2(v.x, v.z) - h0),
      )
    }
  }
  world.free()
}
