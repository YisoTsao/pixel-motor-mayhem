import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { SkidMarkSystem, skidTuning } from '../src/vfx/skidmarks'
import { SmokeEmitter, tyreSlide } from '../src/vfx/smoke'
import { NitroFlameController } from '../src/vfx/nitro'
import { CollisionSparkEmitter, collectContacts, type SparkEvent } from '../src/vfx/sparks'
import { nitroProfileFor, nitroPartProfile, vfxQualityFor } from '../src/vfx/profiles'
import { fxCar, type FxCar } from '../src/vfx/types'
import { parts, partsIn } from '../src/parts'

/** A car sliding along a circle of radius r (rear tyres slipping sideways). */
function slidingCar(slip = 8, y = 0) {
  const car = fxCar(1)
  car.speed = 15
  car.wheelLoad = [1, 1, 1, 1]
  car.wheelSlip = [slip, slip, slip, slip]
  const place = (a: number, r = 20) => {
    car.position.set(Math.cos(a) * r, y + 0.5, Math.sin(a) * r)
    car.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), -a)
    for (const w of [2, 3]) {
      car.wheelPoint[w].set(
        Math.cos(a) * (r + (w === 2 ? -0.8 : 0.8)),
        y,
        Math.sin(a) * (r + (w === 2 ? -0.8 : 0.8)),
      )
      car.wheelNormal[w].set(0, 1, 0)
    }
  }
  return { car, place }
}

test('skid ribbons stay joined through a bend, on the real contact height', () => {
  const marks = new SkidMarkSystem(new T.Scene(), 256)
  const { car, place } = slidingCar(8, 5)
  for (let i = 0; i < 40; i++) {
    place(i * 0.02)
    marks.update(car, i / 60)
  }
  assert.ok(marks.written > 20, 'segments written')
  // Every segment but the last of each wheel's ribbon continues into the
  // next one through the very same edge vertices.
  const segs = Array.from({ length: marks.written }, (_, i) => marks.segment(i))
  let joined = 0
  for (const a of segs)
    if (segs.some((b) => a[2].distanceTo(b[0]) < 1e-6 && a[3].distanceTo(b[1]) < 1e-6)) joined++
  assert.equal(joined, marks.written - 2, 'two continuous ribbons')
  // Height follows the wheel contact (y = 5, a bridge deck), not a global ground.
  const y = marks.segment(0)[0].y
  assert.ok(Math.abs(y - (5 + skidTuning.lift)) < 1e-6, 'marks sit on the contact surface')
})

test('skid ring keeps its budget, breaks on jumps and stops when grip returns', () => {
  const marks = new SkidMarkSystem(new T.Scene(), 16)
  const { car, place } = slidingCar(8)
  for (let i = 0; i < 200; i++) {
    place(i * 0.02)
    marks.update(car, i / 60)
  }
  assert.ok(marks.written > 16)
  assert.ok(marks.live(200 / 60) <= 16, 'never more live segments than the ring')
  const before = marks.written,
    breaks = marks.breaks
  place(3.5) // 25 m away: a teleport
  marks.update(car, 5)
  assert.equal(marks.written, before, 'no streak across a teleport')
  assert.equal(marks.breaks, breaks + 2)
  car.wheelSlip = [0.5, 0.5, 0.5, 0.5]
  for (let i = 0; i < 20; i++) {
    place(3.5 + i * 0.02)
    marks.update(car, 5 + i / 60)
  }
  assert.equal(marks.written, before, 'grip: no marks')
})

test('drift smoke comes from sliding grounded rear tyres at the spec rate', () => {
  const smoke = new SmokeEmitter(new T.Scene(), 400)
  const { car, place } = slidingCar(10)
  place(0)
  assert.equal(tyreSlide(car, 2), 1)
  for (let i = 0; i < 60; i++) smoke.emitFor(car, 1 / 60, 1)
  // Full slide: 14 per wheel per second.
  assert.ok(smoke.emitted >= 26 && smoke.emitted <= 30, `emitted ${smoke.emitted}`)
  const cam = new T.PerspectiveCamera()
  smoke.step(0.3, cam, null, true)
  const live = smoke.live
  smoke.step(0, cam, null, true) // paused: nothing ages
  assert.equal(smoke.live, live)
  car.wheelLoad = [1, 1, 0, 0] // rear in the air
  const n = smoke.emitted
  for (let i = 0; i < 30; i++) smoke.emitFor(car, 1 / 60, 1)
  assert.equal(smoke.emitted, n, 'no smoke without ground contact')
  car.wheelLoad = [1, 1, 1, 1]
  car.surface = 'grass'
  for (let i = 0; i < 30; i++) smoke.emitFor(car, 1 / 60, 1)
  assert.equal(smoke.emitted, n, 'tyre smoke only on asphalt')
  smoke.step(5, cam, null, true)
  assert.equal(smoke.live, 0, 'puffs fade out')
})

test('nitro looks map the real nitro parts and never invent a level', () => {
  for (const id of partsIn('nitro')) assert.ok(nitroPartProfile[id], `${id} mapped`)
  assert.equal(nitroProfileFor('N01').id, 'standard')
  assert.equal(nitroProfileFor('N03').main, '#FFAB35')
  assert.equal(nitroProfileFor('E02').id, 'standard', 'unknown -> standard')
  assert.equal(partsIn('nitro').length, 4)
  // Visual mapping leaves the part's game effect untouched.
  assert.deepEqual(parts.N03.effect, { boost: 0.05, drain: 1.1 })
})

test('nitro flame ignites in ~80 ms, follows kit changes and burns out', () => {
  const nitro = new NitroFlameController(new T.Scene())
  const car: FxCar = fxCar(0)
  car.root = new T.Group()
  car.boosting = true
  car.nitroBlend = 1
  nitro.update([car], 0, 0.04, () => true)
  assert.ok(nitro.level(0) > 0.4 && nitro.level(0) < 0.6)
  nitro.update([car], 0.04, 0.05, () => true)
  assert.equal(nitro.level(0), 1)
  assert.equal(nitro.active, 4, 'V01 stock quad exhaust: four sockets')
  car.exhaustPart = 'X02'
  car.nitroPart = 'N04'
  nitro.update([car], 0.1, 1 / 60, () => true)
  assert.equal(nitro.profileOf(0)?.id, 'performance')
  assert.equal(nitro.active, 2, 'twin pipes')
  assert.ok(nitro.level(0) < 0.3, 'a kit change restarts the flame')
  for (let i = 0; i < 6; i++) nitro.update([car], 0.12 + i / 60, 1 / 60, () => true)
  assert.equal(nitro.level(0), 1)
  car.boosting = false
  for (let i = 0; i < 6; i++) nitro.update([car], 0.2 + i / 60, 1 / 60, () => true)
  assert.ok(nitro.level(0) > 0, 'still fading after 100 ms')
  for (let i = 0; i < 6; i++) nitro.update([car], 0.3 + i / 60, 1 / 60, () => true)
  assert.equal(nitro.level(0), 0, 'out within ~200 ms')
  assert.equal(nitro.active, 0)
})

const event = (kind: SparkEvent['kind'], pair = '0:1'): SparkEvent => ({
  kind,
  point: new T.Vector3(),
  normal: new T.Vector3(1, 0, 0),
  tangent: new T.Vector3(0, 0, 8),
  carry: new T.Vector3(),
  severity: kind === 'heavy' ? 6 : 2,
  pair,
})

test('collision sparks fire once per impact and throttle scrapes', () => {
  const sparks = new CollisionSparkEmitter(new T.Scene(), 256)
  assert.ok(sparks.offer(event('heavy'), 0))
  assert.ok(!sparks.offer(event('light'), 0.05), 'same pair inside the cooldown')
  assert.ok(sparks.offer(event('light', '0:2'), 0.05), 'another pair is independent')
  assert.ok(sparks.offer(event('light'), 0.2))
  // One second of scraping offered every physics step: at most ~10 bursts.
  let fired = 0
  for (let i = 0; i < 60; i++) if (sparks.offer(event('scrape', '3:wall'), 1 + i / 60)) fired++
  assert.ok(fired >= 9 && fired <= 11, `scrape bursts ${fired}`)
  sparks.step(1 / 60, true)
  const live = sparks.live
  assert.ok(live > 20 && live <= 256)
  sparks.step(1, true)
  assert.equal(sparks.live, 0, 'sparks die within their life')
})

test('contacts: walls and cars spark, the ground does not, pairs once', () => {
  const sparks = new CollisionSparkEmitter(new T.Scene(), 256)
  const body = (handle: number, x: number, fixed = false) => {
    const b = {
      handle,
      isFixed: () => fixed,
      mass: () => 1200,
      translation: () => ({ x, y: 0.5, z: 0 }),
      linvel: () => ({ x: 0, y: 0, z: 10 }),
      numColliders: () => 1,
      collider: () => col,
    }
    const col = { parent: () => b, shapeType: () => (handle === 11 ? 6 : 1) }
    return b
  }
  const a = body(1, 0),
    b = body(2, 2),
    wall = body(9, -1, true),
    ground = body(10, 0, true),
    // A steep terrain bank: horizontal normal, but a triangle mesh.
    bank = body(11, -1, true)
  const normals = new Map([
    [wall, { x: 1, y: 0, z: 0 }],
    [bank, { x: 1, y: 0, z: 0 }],
    [ground, { x: 0, y: 1, z: 0 }],
    [b, { x: 1, y: 0, z: 0 }],
  ])
  const world = {
    contactPairsWith(c: { parent(): unknown }, f: (o: { parent(): unknown }) => void) {
      const me = c.parent()
      if (me === a) for (const o of [b, wall, ground, bank]) f(o.collider())
      if (me === b) f(a.collider())
    },
    contactPair(
      c1: { parent(): unknown },
      c2: { parent(): unknown },
      f: (m: unknown, flip: boolean) => void,
    ) {
      const other = c2.parent() as typeof a
      const n = normals.get(other) ?? { x: -1, y: 0, z: 0 }
      f(
        {
          normal: () => n,
          numSolverContacts: () => 1,
          solverContactPoint: () => ({ x: 0.5, y: 0.4, z: 0 }),
          numContacts: () => 1,
          contactImpulse: () => (other === b ? 6000 : 2400),
        },
        false,
      )
    },
  }
  collectContacts(world as never, [a, b], sparks, 0, () => true)
  // a-b once (heavy: 5 m/s), a-wall (light: 2 m/s); the ground and the
  // terrain bank are skipped.
  assert.equal(sparks.bursts, 2)
})

test('quality tiers map to the spec budgets', () => {
  assert.deepEqual(
    [vfxQualityFor('low').smoke, vfxQualityFor('standard').smoke, vfxQualityFor('high').smoke],
    [48, 96, 192],
  )
  assert.deepEqual(
    [vfxQualityFor('minimal').sparks, vfxQualityFor('high').skidSegments],
    [64, 4096],
  )
})

test('smoke keeps an axle rate when the rear load swaps tyre every step', () => {
  // Measured in race on M01: in a slide the ray suspension carries the rear
  // axle on one tyre, alternating side on successive steps.
  const both = new SmokeEmitter(new T.Scene(), 192),
    swap = new SmokeEmitter(new T.Scene(), 192),
    lifted = new SmokeEmitter(new T.Scene(), 192)
  const a = slidingCar(12).car,
    b = slidingCar(12).car,
    c = slidingCar(12).car
  c.wheelLoad = [1, 1, 0, 1]
  for (let i = 0; i < 60; i++) {
    b.wheelLoad = i % 2 ? [1, 1, 1, 0] : [1, 1, 0, 1]
    b.wheelSlip = i % 2 ? [12, 12, 12, 0] : [12, 12, 0, 12]
    both.emitFor(a, 1 / 60, 1)
    swap.emitFor(b, 1 / 60, 1)
    lifted.emitFor(c, 1 / 60, 1)
  }
  assert.ok(Math.abs(swap.emitted - both.emitted) <= 2, `swap ${swap.emitted} vs ${both.emitted}`)
  assert.ok(
    Math.abs(lifted.emitted - both.emitted) <= 2,
    `lifted ${lifted.emitted} vs ${both.emitted}`,
  )
})
