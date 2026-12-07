// Mobile Analog Control V5.0: unified input, analog shaping and analog
// steering through the real physics (docs/MOBILE_CONTROL_QA.md).
import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Car, createWorld, dt, idle } from '../src/physics'
import { readInput, readKeyboard } from '../src/input'
import { analogTurn, combine, emptySource, still, shapeAxis, SteerFilter, steerShapeDefaults, toPhysics } from '../src/vehicleInput'
import { defaults, readControls } from '../src/preferences'
await R.init()

const shape = steerShapeDefaults
test('dead zone: inside 10% reads zero, just outside is small', () => {
  for (const x of [0, 0.05, -0.09, 0.1]) assert.equal(shapeAxis(x, shape), 0)
  const edge = shapeAxis(0.12, shape)
  assert.ok(edge > 0 && edge < 0.02)
})
test('response curve is monotonic, symmetric and reaches full lock', () => {
  let last = 0
  for (let i = 11; i <= 100; i++) {
    const v = shapeAxis(i / 100, shape)
    assert.ok(v >= last)
    assert.equal(shapeAxis(-i / 100, shape), -v)
    last = v
  }
  assert.equal(shapeAxis(1, shape), 1)
  // Curve > 1: half deflection gives less than half lock for fine control.
  assert.ok(shapeAxis(0.5, shape) < 0.4)
})
test('sensitivity scales and clamps; lower sensitivity never reaches lock', () => {
  assert.equal(shapeAxis(0.9, { ...shape, sensitivity: 1.6 }), 1)
  assert.ok(shapeAxis(1, { ...shape, sensitivity: 0.6 }) <= 0.6 + 1e-9)
})
test('filter: holding a deflection converges to a constant target, never accumulates', () => {
  const f = new SteerFilter()
  const values = []
  for (let i = 0; i < 600; i++) values.push(f.step(0.6, dt))
  const target = shapeAxis(0.6, shape)
  assert.ok(Math.abs(values.at(-1)! - target) < 1e-9)
  assert.ok(Math.max(...values) <= target + 1e-9)
})
test('filter is short: 90% of a full flick within 4 ticks, released stick is 0 within 8', () => {
  const f = new SteerFilter()
  let ticks = 0
  while (f.step(-1, dt) > -0.9) ticks++
  assert.ok(ticks <= 4, 'ticks to 90%: ' + ticks)
  for (let i = 0; i < 30; i++) f.step(-1, dt)
  let back = 0
  while (f.step(0, dt) !== 0) back++
  assert.ok(back <= 8, 'ticks to centre: ' + back)
})
test('filter is frame-rate independent', () => {
  const a = new SteerFilter(),
    b = new SteerFilter()
  for (let i = 0; i < 6; i++) a.step(0.8, dt)
  for (let i = 0; i < 3; i++) b.step(0.8, dt * 2)
  assert.ok(Math.abs(a.value - b.value) < 1e-9)
})
test('high-speed assist trims analog lock at top speed only', () => {
  const f = new SteerFilter({ ...shape, steerTau: 0, returnTau: 0 })
  assert.equal(f.step(1, dt, 0.3), 1)
  const top = f.step(1, dt, 1)
  assert.ok(Math.abs(top - (1 - shape.highSpeedAssist)) < 1e-9)
  const off = new SteerFilter({ ...shape, steerTau: 0, highSpeedAssist: 0 })
  assert.equal(off.step(1, dt, 1), 1)
})
test('combine: digital key beats the stick; pedals max; auto throttle', () => {
  const f = new SteerFilter()
  const stick = { ...emptySource(), analogSteer: -1, brake: 1 }
  const key = { ...emptySource(), digitalSteer: 1, drift: true }
  const v = combine([key, stick], f, dt, still, false)
  assert.equal(v.steering, 1)
  assert.equal(v.brake, 1)
  assert.equal(v.drift, true)
  assert.equal(v.throttle, 0)
  assert.equal(combine([emptySource()], f, dt, still, true).throttle, 1)
  assert.deepEqual(toPhysics({ steering: 3, throttle: 2, brake: -1, drift: false, nitro: true }), {
    turn: 1,
    gas: 1,
    brake: 0,
    drift: false,
    boost: true,
  })
})
test('keyboard path unchanged: digital ±1, newest key wins', () => {
  assert.equal(readKeyboard(new Set(['KeyA', 'KeyD'])).digitalSteer, -1)
  assert.equal(readInput(new Set(['KeyD', 'KeyA']), false).turn, 1)
  assert.equal(readInput(new Set(), true).gas, 1)
})
test('control settings are clamped when read back from storage', () => {
  const p = { ...defaults }
  readControls({ steerSensitivity: 9, touchScale: 0.1, touchOpacity: 'x', touchSteer: 'buttons', stickType: 'fixed', steerAssist: false }, p)
  assert.equal(p.steerSensitivity, 1.6)
  assert.equal(p.touchScale, 0.8)
  assert.equal(p.touchOpacity, defaults.touchOpacity)
  assert.equal(p.touchSteer, 'buttons')
  assert.equal(p.stickType, 'fixed')
  assert.equal(p.steerAssist, false)
})

// Physics with analog steering: drive to a speed, then hold a turn value.
/** stick: raw analog stick value fed through the same mapping the game uses. */
function corner(speed: number, stick: number, seconds: number) {
  const w = createWorld(),
    c = new Car(w, 0, 0, 0, () => 'road')
  const step = (input = idle()) => {
    c.step(input)
    w.step()
  }
  for (let i = 0; i < 300; i++) step()
  for (let i = 0; i < 1200 && c.speed < speed; i++) step({ ...idle(), gas: 1 })
  let yaw = 0,
    maxSlip = 0,
    steerMax = 0
  const p0 = c.body.translation()
  let pts: { x: number; z: number }[] = []
  for (let i = 0; i < seconds * 60; i++) {
    // Hold speed roughly constant (cruise) so the test isolates steering.
    const turn = analogTurn(stick, c.analogRange(steerShapeDefaults.rangeMargin))
    step({ ...idle(), turn, gas: c.speed < speed ? 1 : 0 })
    yaw += c.actualYaw * dt
    maxSlip = Math.max(maxSlip, Math.abs(c.slip))
    steerMax = Math.max(steerMax, Math.abs(c.steer))
    const p = c.body.translation()
    pts.push({ x: p.x, z: p.z })
  }
  pts = pts.slice(-60)
  const rate = (yaw / seconds) * (180 / Math.PI)
  w.free()
  return { rate, maxSlip: (maxSlip * 180) / Math.PI, steerMax, p0, speed: c.speed }
}
test('analog steering is proportional: half stick turns less than full, more than a nudge', () => {
  const full = corner(15, 1, 2),
    half = corner(15, 0.5, 2),
    nudge = corner(15, 0.15, 2)
  assert.ok(half.rate > 0.3 * full.rate && half.rate < 0.85 * full.rate, JSON.stringify({ full: full.rate, half: half.rate }))
  assert.ok(nudge.rate > 0 && nudge.rate < 0.45 * half.rate, JSON.stringify({ half: half.rate, nudge: nudge.rate }))
  // Held input: wheel target never exceeds the input (no accumulation).
  assert.ok(half.steerMax <= 0.5 + 1e-6)
})
test('analog range: full lock at walking pace, a fraction of lock at speed, digital keys untouched', () => {
  const w = createWorld(),
    c = new Car(w, 0, 0, 0, () => 'road')
  for (let i = 0; i < 300; i++) {
    c.step(idle())
    w.step()
  }
  assert.equal(c.analogRange(), 1)
  const ranges: number[] = []
  for (let i = 0; i < 900; i++) {
    c.step({ ...idle(), gas: 1 })
    w.step()
    if (i % 60 === 59) ranges.push(c.analogRange())
  }
  for (let i = 1; i < ranges.length; i++) assert.ok(ranges[i] <= ranges[i - 1] + 1e-6)
  assert.ok(ranges.at(-1)! < 0.35, 'range at speed ' + ranges.at(-1))
  // Keyboard path: readInput never consults analogRange (digital ±1).
  assert.equal(readInput(new Set(['KeyA']), false).turn, 1)
  w.free()
})
test('high-speed micro-correction is stable; low-speed full lock is tight', () => {
  const fast = corner(45, 0.12, 3)
  assert.ok(fast.maxSlip < 6, 'slip at 45 m/s with a 12% input: ' + fast.maxSlip.toFixed(2))
  assert.ok(fast.rate > 0 && fast.rate < 20, 'yaw rate ' + fast.rate.toFixed(1))
  const slow = corner(8, 1, 3)
  // Hairpin: radius = v / yaw rate.
  const radius = slow.speed / ((slow.rate * Math.PI) / 180)
  assert.ok(radius < 10, 'low speed full-lock radius ' + radius.toFixed(1) + ' m')
})
