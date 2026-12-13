// Scripted physics runs shared by tools/vehicles/physics-report.ts and
// tests/vehicleV2.test.ts: launch, braking, drift and grip corner on the flat
// test world through the real controller (src/physics.ts). Call R.init() first.
import { createHash } from 'node:crypto'
import { Car, createWorld, idle } from '../../src/physics'
import type { vehicleIds } from '../../src/vehicles'

const dt = 1 / 60
const yawOf = (q: { x: number; y: number; z: number; w: number }) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))

type Input = ReturnType<typeof idle>
function run(id: (typeof vehicleIds)[number], ticks: number, input: (i: number, car: Car) => Input, each?: (i: number, car: Car) => void) {
  const world = createWorld(),
    car = new Car(world, 0, 0, 0, () => 'road', id)
  const hash = createHash('sha1')
  for (let i = 0; i < ticks; i++) {
    car.step(input(i, car))
    world.step()
    const p = car.body.translation(),
      q = car.body.rotation()
    hash.update(new Float64Array([p.x, p.y, p.z, q.x, q.y, q.z, q.w, car.speed]))
    each?.(i, car)
  }
  world.free()
  return hash.digest('hex').slice(0, 12)
}

export function report(id: (typeof vehicleIds)[number]) {
  // Launch: full throttle from rest for 30 s.
  let to100 = NaN,
    top = 0
  const launch = run(id, 1800, () => ({ ...idle(), gas: 1 }), (i, c) => {
    const kmh = c.speed * 3.6
    if (Number.isNaN(to100) && kmh >= 100) to100 = (i + 1) * dt
    top = Math.max(top, kmh)
  })
  // Braking: reach 100 km/h, then full brake; distance to a stop.
  let braking = false,
    from = 0,
    stop = NaN
  const brake = run(id, 1500, (i, c) => {
    if (!braking && c.speed * 3.6 >= 100) {
      braking = true
      from = c.body.translation().z
    }
    return braking ? { ...idle(), brake: 1 } : { ...idle(), gas: 1 }
  }, (_, c) => {
    if (braking && Number.isNaN(stop) && c.speed < 0.3) stop = c.body.translation().z - from
  })
  // Drift: 6 s at full throttle, then 5 s drifting left at 75 % lock.
  let slipSum = 0,
    slipTicks = 0,
    peakYaw = 0,
    endSpeed = 0,
    heading0 = 0,
    heading1 = 0,
    start = NaN
  const drift = run(id, 660, (i) => (i < 360 ? { ...idle(), gas: 1 } : { ...idle(), gas: 1, drift: true, turn: 0.75 }), (i, c) => {
    if (i === 360) heading0 = yawOf(c.body.rotation())
    if (i >= 360) {
      const deg = Math.abs((c.slip * 180) / Math.PI)
      if (deg > 12) slipTicks++
      if (deg > 12 && Number.isNaN(start)) start = (i - 360) * dt
      slipSum += deg
      peakYaw = Math.max(peakYaw, Math.abs(c.actualYaw))
    }
    if (i === 659) {
      endSpeed = c.speed * 3.6
      heading1 = yawOf(c.body.rotation())
    }
  })
  // Grip corner: 6 s straight, then 5 s held full lock without drift.
  let gripYaw = 0
  const corner = run(id, 660, (i) => (i < 360 ? { ...idle(), gas: 1 } : { ...idle(), gas: 1, turn: 1 }), (i, c) => {
    if (i >= 420) gripYaw = Math.max(gripYaw, Math.abs(c.actualYaw))
  })
  const turned = Math.abs(Math.atan2(Math.sin(heading1 - heading0), Math.cos(heading1 - heading0)))
  return {
    id,
    to100: +to100.toFixed(2),
    top: +top.toFixed(1),
    brake100: +stop.toFixed(1),
    driftSlipAvg: +(slipSum / 300).toFixed(1),
    driftHeldS: +(slipTicks * dt).toFixed(2),
    driftStartS: +start.toFixed(2),
    driftPeakYaw: +peakYaw.toFixed(2),
    driftTurnedDeg: Math.round((turned * 180) / Math.PI),
    driftExitKmh: +endSpeed.toFixed(1),
    gripYaw: +gripYaw.toFixed(2),
    fingerprint: [launch, brake, drift, corner].join(' '),
  }
}
