import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { Car, Clock, createWorld, idle, dt, gripScale, tuning } from '../src/physics'
await R.init()
const reportDir = 'reports/physics/v01-r1'
mkdirSync(reportDir, { recursive: true })
function report(id: string, metrics: object) {
  writeFileSync(
    reportDir + '/' + id + '.json',
    JSON.stringify(
      { id, dt, rapier: R.version(), node: process.version, arch: process.arch, ...metrics },
      null,
      2,
    ),
  )
}
function fixture(surface: 'road' | 'grass' = 'road') {
  const w = createWorld(),
    c = new Car(w, 0, 0, 0, () => surface)
  const run = (ticks: number, input = idle()) => {
    for (let i = 0; i < ticks; i++) {
      c.step(input)
      w.step()
    }
  }
  run(300)
  return { w, c, run }
}
test('P01 combined tire demand stays inside friction circle', () => {
  for (const limit of [0, 0.25, 1, 150, 2452.5])
    for (let i = -50; i <= 50; i++)
      for (const j of [-67, 0, 13, 71])
        assert.ok(Math.hypot(i, j) * gripScale(i, j, limit) <= limit + 1e-6)
})
test('P05 settled suspension supports chassis weight', () => {
  const { w, c } = fixture()
  report('P05', {
    force: c.load,
    v: c.body.linvel(),
    contacts: c.contacts,
    pose: c.body.translation(),
  })
  assert.equal(c.contacts, 4)
  assert.ok(Math.abs(c.load / 9810 - 1) < 0.1)
  assert.ok(Math.abs(c.body.linvel().y) < 0.1)
  w.free()
})
test('P02 straight-line acceleration, coast and stopping distance', () => {
  const { w, c, run } = fixture()
  const gas = { ...idle(), gas: 1 }
  let ticks = 0
  // Run the same 0–100 km/h benchmark as the prior tuning.
  while (c.speed < 100 / 3.6 && ticks < 600) {
    run(1, gas)
    ticks++
  }
  const before = c.body.translation().z
  let brakeTicks = 0
  while (c.speed > 0.1 && brakeTicks < 360) {
    run(1, { ...idle(), brake: 1 })
    brakeTicks++
  }
  const distance = c.body.translation().z - before
  run(1800, gas)
  const steady = c.speed
  run(60)
  report('P02', { to100kmh: ticks * dt, brakeTime: brakeTicks * dt, distance, steady, coast: c.speed })
  assert.ok(ticks * dt >= 2.4 && ticks * dt <= 4.5)
  assert.ok(brakeTicks * dt >= 1.5 && brakeTicks * dt <= 3.5)
  assert.ok(distance >= 20 && distance <= 45)
  assert.ok(Math.abs(steady / tuning.target - 1) < 0.05)
  assert.ok(c.speed < steady)
  w.free()
})
test('P02 stock chassis accelerate smoothly through five automatic gears', () => {
  for (const id of ['V01', 'V02', 'V03'] as const) {
    const w = createWorld(),
      c = new Car(w, 0, 0, 0, () => 'road', id)
    const gears = new Set<number>()
    let previousSpeed = 0
    for (let tick = -300; tick < 1800; tick++) {
      c.step({ ...idle(), gas: Number(tick >= 0) })
      w.step()
      if (tick < 0) continue
      gears.add(c.gear)
      assert.ok(c.speed - previousSpeed < 0.2, id + ' jumped in speed')
      if (tick === 59) assert.equal(c.gear, 1)
      if (c.speed >= c.config.target * 0.9) assert.equal(c.gear, 5)
      previousSpeed = c.speed
    }
    assert.deepEqual([...gears], [1, 2, 3, 4, 5])
    assert.ok(c.speed / c.config.target > 0.95)
    c.reset(0, 0, 0)
    assert.equal(c.gear, 1)
    assert.equal(c.rpm, 900)
    w.free()
  }
})
test('P03 reverse limited, P07 boost latch and consumption', () => {
  const { w, c, run } = fixture()
  run(450, { ...idle(), brake: 1 })
  assert.ok(c.speed < -5 && c.speed >= -6.3)
  c.energy = 100
  run(200, { ...idle(), boost: true, gas: 1 })
  assert.ok(Math.abs(c.energy - 10) < 0.6)
  assert.equal(c.boosting, false)
  run(80, { ...idle(), boost: true })
  assert.ok(Math.abs(c.energy - 10) < 0.6)
  w.free()
})
test('P08 grass reduces sustained speed', () => {
  const { w, c, run } = fixture('grass')
  run(900, { ...idle(), gas: 1 })
  assert.ok(Math.abs(c.speed - tuning.target * 0.63) < 1)
  w.free()
})
test('P15 replay under different render schedules', () => {
  const ends = [30, 60, 120].map((rate) => {
    const { w, c, run } = fixture()
    const clock = new Clock()
    for (let i = 0; i < rate * 10; i++)
      clock.advance(1 / rate, () => run(1, { ...idle(), gas: 1, turn: 0.15 }))
    const p = c.body.translation()
    w.free()
    return p
  })
  for (const p of ends) assert.ok(Math.hypot(p.x - ends[0].x, p.z - ends[0].z) < 0.05)
})
test('P09 unpowered free flight follows gravity', () => {
  const w = createWorld(),
    c = new Car(w)
  c.body.setTranslation({ x: 0, y: 15, z: 0 }, true)
  c.body.setLinvel({ x: 0, y: 4, z: 12 }, true)
  for (let i = 0; i < 60; i++) {
    c.step({ ...idle(), gas: 1 })
    assert.equal(c.contacts, 0)
    w.step()
  }
  const p = c.body.translation(),
    ideal = 15 + 4 - 9.81 / 2
  report('P09', { position: p, ideal, error: Math.abs(p.y - ideal) })
  assert.ok(Math.abs(p.y - ideal) < 0.12)
  assert.ok(Math.abs(p.z - 12) < 0.01)
  w.free()
})
test('P11 maximum speed impacts against a 20 cm barrier', () => {
  let furthest = 0
  for (let i = 0; i < 100; i++) {
    const { w, c, run } = fixture()
    w.createCollider(R.ColliderDesc.cuboid(8, 2, 0.1).setTranslation(0, 2, 7))
    c.body.setLinvel({ x: 0, y: 0, z: tuning.target * 1.3 * 1.28 }, true)
    run(60, { ...idle(), gas: 1 })
    furthest = Math.max(furthest, c.body.translation().z)
    assert.ok(c.body.translation().z < 6)
    w.free()
  }
  report('P11', { runs: 100, wallThickness: 0.2, speed: tuning.target * 1.3 * 1.28, furthest })
})
test('P19 single car 3 × 5 minute endurance', () => {
  const ends = []
  for (let i = 0; i < 3; i++) {
    const { w, c, run } = fixture()
    run(18000, { ...idle(), gas: 0.6, turn: 0.45 })
    const p = c.body.translation()
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && p.y > 0 && Math.abs(p.z) < 1200)
    ends.push(p)
    w.free()
  }
  report('P19-single', { ticks: 54000, ends })
})
test('P10 suspension recovers after 8 and 15 degree ramps', () => {
  const records = []
  for (const angle of [8, 15])
    for (let trial = 0; trial < 10; trial++) {
      const { w, c } = fixture()
      const a = (angle * Math.PI) / 180
      w.createCollider(
        R.ColliderDesc.cuboid(4, 0.12, 6)
          .setTranslation(0, Math.sin(a) * 6 - 0.12, 42)
          .setRotation({ x: -Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }),
      )
      let airborne = 0,
        recovered = 0,
        landing = 0
      for (let i = 0; i < 420; i++) {
        c.step({ ...idle(), gas: 1 })
        w.step()
        if (c.body.translation().z > 43) {
          if (!c.contacts) airborne++
          if (airborne && c.didLand && !landing) landing = i
          if (landing && c.contacts === 4 && c.speed > 12 && !recovered) recovered = i
        }
      }
      records.push({ angle, trial, airborne, landing, recovered })
      assert.ok(
        airborne > 3 && landing > 0 && recovered >= landing && recovered - landing <= 60,
        JSON.stringify(records.at(-1)),
      )
      assert.ok(c.body.translation().y > 0)
      w.free()
    }
  report('P10', { records })
})
test('P17 fitting a part leaves the rigid body continuous', () => {
  const { w, c, run } = fixture()
  run(600, { ...idle(), gas: 1 })
  const before = c.body.linvel(),
    afterFit = c.body.translation()
  c.install('E02')
  assert.deepEqual(c.body.linvel(), before)
  assert.deepEqual(c.body.translation(), afterFit)
  assert.equal(c.kit.engine, 'E02')
  run(900, { ...idle(), gas: 1 })
  assert.ok(c.speed > 30)
  c.install('E03')
  c.install('R03')
  assert.equal(c.kit.engine, 'E03')
  assert.ok(Math.abs(c.installed.speed - 0.95 * 0.96) < 1e-8)
  w.free()
})
test('P04/P06 steering and drift on sustained asphalt input', () => {
  const { c, w, run } = fixture()
  run(300, { ...idle(), gas: 1 })
  const startEnergy = c.energy
  let maxSlip = 0,
    validTicks = 0
  for (let i = 0; i < 180; i++) {
    const previousEnergy = c.energy
    run(1, { ...idle(), gas: 1, turn: 0.75, drift: true })
    maxSlip = Math.max(maxSlip, Math.abs(c.slip))
    if (c.energy > previousEnergy) validTicks++
  }
  const stage = c.sparkStage
  // Arcade grip reaches the scoring band sooner; 3 s of input may reach stage 3 (2.5 s valid).
  assert.ok(stage >= 2, `spark stage ${stage}`)
  const blend = c.drift,
    energy = c.energy
  run(12, { ...idle(), gas: 0.5 })
  assert.equal(c.sparkStage, stage)
  run(78, { ...idle(), gas: 0.5 })
  assert.equal(c.sparkStage, 0)
  report('P06', {
    startEnergy,
    energy,
    validTicks,
    stage,
    maxSlipDeg: (maxSlip * 180) / Math.PI,
    blend,
    recoveredBlend: c.drift,
  })
  assert.ok(maxSlip > Math.PI / 15 && energy > startEnergy && energy <= startEnergy + 36)
  assert.ok(maxSlip <= Math.PI / 4, 'sustained drift exceeds the controllable scoring band')
  assert.ok(c.drift < 0.01)
  w.free()
})
test('P13 reset restores a stationary legal pose and clears protection after 60 ticks', () => {
  const { w, c, run } = fixture()
  run(240, { ...idle(), gas: 1 })
  c.reset(4, 13, 1)
  assert.equal(c.body.linvel().z, 0)
  assert.equal(c.body.translation().x, 4)
  assert.equal(c.freeze, 60)
  assert.equal(c.body.collider(0).collisionGroups(), 0x0002fffd)
  run(60, { ...idle(), gas: 1 })
  assert.equal(c.freeze, 0)
  assert.equal(c.body.collider(0).collisionGroups(), 0x0002ffff)
  assert.ok(Math.abs(c.speed) < 0.01)
  w.free()
})
test('P07 a charged turbo increases speed without changing position at activation', () => {
  const { c, w, run } = fixture()
  run(900, { ...idle(), gas: 1 })
  const baseline = c.speed
  c.energy = 0
  run(5, { ...idle(), gas: 1, boost: true })
  assert.equal(c.boosting, false)
  run(1)
  c.energy = 100
  const pre = c.body.translation()
  c.step({ ...idle(), gas: 1, boost: true })
  assert.deepEqual(c.body.translation(), pre)
  w.step()
  run(179, { ...idle(), gas: 1, boost: true })
  assert.ok(c.speed > baseline * 1.1)
  assert.ok(Math.abs(c.energy - 10) < 0.6)
  w.free()
})
test('P04 low-speed, high-speed, and reversing share a speed-limited steering model', () => {
  const { c, w, run } = fixture()
  run(300, { ...idle(), brake: 1 })
  run(20, { ...idle(), turn: 0.6, brake: 1 })
  const reverseYaw = c.actualYaw
  c.reset(0, 0, 0)
  run(60)
  run(60, { ...idle(), gas: 1 })
  run(20, { ...idle(), gas: 1, turn: 0.6 })
  const lowAngle = c.angle,
    forwardYaw = c.actualYaw
  c.reset(0, 0, 0)
  run(60)
  run(900, { ...idle(), gas: 1 })
  run(20, { ...idle(), gas: 1, turn: 0.6 })
  report('P04', { reverseYaw, forwardYaw, lowAngle, highAngle: c.angle })
  assert.ok(reverseYaw < 0 && forwardYaw > 0 && c.angle < lowAngle)
  w.free()
})
test('P12 deterministic car contact transfers momentum', () => {
  function collide(passengerMass: number) {
    const w = createWorld(),
      rear = new Car(w, 0, 0),
      front = new Car(w, 0, 12)
    front.body.collider(0).setMass(passengerMass)
    for (let i = 0; i < 180; i++) {
      rear.step(idle())
      front.step(idle())
      w.step()
    }
    rear.body.setLinvel({ x: 0, y: 0, z: 16 }, true)
    let peak = 0
    for (let i = 0; i < 150; i++) {
      rear.step(idle())
      front.step(idle())
      w.step()
      peak = Math.max(peak, front.speed)
    }
    const response = { peak, end: front.body.translation(), rear: rear.body.translation() }
    w.free()
    return response
  }
  const a = collide(1000),
    b = collide(1000),
    heavy = collide(1600)
  assert.deepEqual(a, b)
  assert.ok(heavy.peak < a.peak && a.peak > 3)
  report('P12', { equalMass: a, repeat: b, heavyTarget: heavy })
})
test('moving ground contributes contact velocity instead of artificial traction', () => {
  const w = createWorld(),
    c = new Car(w)
  const deck = w.createRigidBody(
    R.RigidBodyDesc.kinematicVelocityBased().setTranslation(0, 0.85, 0),
  )
  w.createCollider(R.ColliderDesc.cuboid(20, 0.15, 20), deck)
  c.body.setTranslation({ x: 0, y: 1.6, z: 0 }, true)
  for (let i = 0; i < 240; i++) {
    c.step(idle())
    w.step()
  }
  deck.setLinvel({ x: 1.4, y: 0, z: 0 }, true)
  for (let i = 0; i < 240; i++) {
    c.step(idle())
    w.step()
  }
  assert.ok(Math.abs(c.body.linvel().x - 1.4) < 0.15)
  w.free()
})

test('P17 every part runs stock-comparable asphalt and dirt corner trials', async () => {
  const { parts } = await import('../src/parts')
  const rows = {} as Record<
    keyof typeof parts,
    { road: number; dirt: number; turn: number; boost: number; energy: number }
  >
  for (const id of Object.keys(parts) as (keyof typeof parts)[]) {
    const world = createWorld()
    let surface: 'road' | 'dirt' = 'road'
    const car = new Car(world, 0, 0, 0, () => surface)
    const drive = (ticks: number, input = { ...idle(), gas: 1 }) => {
      for (let tick = 0; tick < ticks; tick++) {
        car.step(input)
        world.step()
      }
      assert.ok(Number.isFinite(car.speed) && car.contacts >= 2)
    }
    try {
      drive(180)
      const velocity = car.body.linvel()
      car.install(id)
      assert.deepEqual(car.body.linvel(), velocity)
      drive(900)
      const road = car.speed
      car.energy = 100
      drive(120, { ...idle(), gas: 1, boost: true })
      const boost = car.speed,
        energy = car.energy
      surface = 'dirt'
      drive(900)
      const dirt = car.speed
      drive(180, { ...idle(), gas: 0.65, turn: 0.35 })
      rows[id] = { road, dirt, turn: car.actualYaw, boost, energy }
    } finally {
      world.free()
    }
  }
  const stock = rows.E01
  for (const id of ['T01', 'S01', 'R01'] as const) assert.deepEqual(rows[id], stock)
  assert.ok(rows.E02.road > stock.road && rows.E03.road < stock.road)
  assert.ok(rows.T03.dirt > stock.dirt && rows.T03.road < stock.road)
  assert.ok(rows.S02.dirt < stock.dirt && rows.S03.dirt > stock.dirt)
  assert.ok(rows.R02.boost > stock.boost && rows.R02.energy < stock.energy)
  assert.ok(rows.R03.road < stock.road)
  // Looks never change handling; race parts move the numbers they promise.
  for (const id of ['M02', 'M03', 'M04', 'L02', 'L03', 'L04', 'D02', 'D03', 'D04'] as const)
    assert.deepEqual(rows[id], stock)
  assert.ok(rows.E04.road > stock.road && rows.G03.road > stock.road && rows.T04.dirt < stock.dirt)
  assert.ok(rows.N03.boost > stock.boost && rows.N02.energy > stock.energy)
  report('P17', { chassis: 'V01', rows })
})

test('P04 V01 holds 25 m and 45 m circles within the road grip budget', () => {
  const rows = []
  for (const radius of [25, 45]) {
    const { w, c, run } = fixture()
    const targetSpeed = 10
    let totalRadius = 0,
      peakRadialError = 0,
      peakLateralAccel = 0
    try {
      for (let i = 0; i < 3000; i++) {
        const p = c.body.translation()
        const dx = p.x - radius
        const distance = Math.hypot(dx, p.z)
        const tangent = Math.atan2(p.z, -dx)
        const correction = Math.atan((distance - radius) / 7)
        const q = c.body.rotation()
        const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y))
        const error = tangent + correction - yaw
        const turn = Math.max(
          -1,
          Math.min(1, (0.2 * 25) / radius + 2 * Math.atan2(Math.sin(error), Math.cos(error))),
        )
        const gas = Math.max(0, Math.min(1, (targetSpeed - c.speed) * 0.6))
        const before = c.body.linvel()
        run(1, { ...idle(), turn, gas })
        if (i >= 1200) {
          const after = c.body.linvel()
          const radialAccel =
            ((after.x - before.x) * dx + (after.z - before.z) * p.z) / (distance * dt)
          totalRadius += distance
          peakRadialError = Math.max(peakRadialError, Math.abs(distance - radius))
          peakLateralAccel = Math.max(peakLateralAccel, Math.abs(radialAccel))
        }
      }
      rows.push({
        radius,
        meanRadius: totalRadius / 1800,
        peakRadialError,
        peakLateralAccel,
        speed: c.speed,
      })
      assert.ok(peakRadialError < 2 && Math.abs(c.speed - targetSpeed) < 1, JSON.stringify(rows))
      assert.ok(peakLateralAccel < 9.81 && peakLateralAccel > 1)
    } finally {
      w.free()
    }
  }
  report('P04-circles', { rows })
})

test('Perfect start launch: a free boost that spends no turbo energy', () => {
  const plain = fixture(),
    launched = fixture()
  launched.c.launch = 1.2
  const gas = { ...idle(), gas: 1 }
  const energy = launched.c.energy
  plain.run(90, gas)
  launched.run(90, gas)
  assert.equal(launched.c.energy, energy)
  assert.ok(launched.c.speed > plain.c.speed + 0.5, `${launched.c.speed} vs ${plain.c.speed}`)
  launched.run(60, gas)
  assert.equal(launched.c.launch, 0)
  launched.c.reset(0, 0, 0)
  assert.equal(launched.c.launch, 0)
})
