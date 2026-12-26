import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { Car, createWorld, dt } from '../src/physics'
import { line, heading, nearby } from '../src/track'
import { Entry, gateIndices, racePlace } from '../src/race'
await R.init()

test('running wide past a checkpoint retains sector progress without awarding the gate', () => {
  const world = createWorld()
  try {
    const player = new Entry(new Car(world), 'Player', 0)
    const bot = new Entry(new Car(world), 'Bot', 1)
    const gate = gateIndices[1]
    function sample(signed: number, across: number) {
      const { x, z } = line[gate]
      const yaw = heading(gate)
      player.car.body.setTranslation({
        x: x + Math.sin(yaw) * signed + Math.cos(yaw) * across,
        y: 1,
        z: z + Math.cos(yaw) * signed - Math.sin(yaw) * across,
      }, true)
      player.update(1)
    }
    bot.index = gate - 4
    sample(-2, 11)
    assert.equal(racePlace([player, bot], player), 1)
    sample(8, 11)
    assert.equal(player.next, 1)
    assert.ok(player.progress < gate)
    assert.equal(racePlace([player, bot], player), 1)
    // The car can back up and cross legally. Use a diagonal where the next
    // endpoint is already over the outside edge but the plane crossing is in bounds.
    sample(-0.8, 7.45)
    sample(0.4, 8.1)
    assert.equal(player.next, 2)
    bot.finish = 10
    assert.equal(racePlace([player, bot], player), 2)
    player.finish = 9
    assert.equal(racePlace([player, bot], player), 1)
  } finally {
    world.free()
  }
})
test('V01 bot drives three ordered laps under wheel physics', () => {
  const w = createWorld(),
    p = line[0],
    car = new Car(w, p.x, p.z, heading(0), (x, z) => (nearby(x, z).distance < 7 ? 'road' : 'grass'))
  const e = new Entry(car, 'Penny', 1.2),
    splits: number[] = []
  for (let i = 0; i < 60 * 240 && !e.finish; i++) {
    const last = e.next
    car.step(e.drive())
    w.step()
    e.update((i + 1) * dt)
    if (last !== e.next) splits.push((i + 1) * dt)
  }
  writeFileSync(
    'reports/bot-gp.json',
    JSON.stringify(
      { finish: e.finish, lap: e.lap, splits, position: car.body.translation() },
      null,
      2,
    ),
  )
  assert.equal(splits.length, 27)
  assert.ok(e.finish > 0)
  w.free()
})

test('P13 recovery counts consecutive ticks and preserves the earned branch and pit award', () => {
  const world = createWorld()
  try {
    const entry = new Entry(new Car(world), 'Player', 0)
    const car = entry.car
    world.step()
    for (let i = 0; i < 300; i++) assert.equal(entry.needsRecovery(false, false), false)
    for (let i = 1; i < 240; i++) assert.equal(entry.needsRecovery(true, false), false)
    assert.equal(entry.needsRecovery(true, false), true)
    car.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true)
    for (let i = 1; i < 72; i++) assert.equal(entry.needsRecovery(false, false), false)
    assert.equal(entry.needsRecovery(false, false), true)
    entry.savedBranch = 0
    entry.next = 4
    entry.pitLap = 1
    assert.ok(entry.reset())
    const anchor = car.body.translation()
    const other = new Entry(new Car(world, anchor.x, anchor.z), 'Bot', 1)
    assert.ok(entry.reset([other]))
    const spot = car.body.translation()
    assert.ok(Math.hypot(spot.x - anchor.x, spot.z - anchor.z) >= 2.39)
    assert.equal(entry.next, 4)
    assert.equal(entry.savedBranch, 0)
    assert.equal(entry.pitLap, 1)
    assert.equal(entry.needsRecovery(true, false), false)
    assert.equal(entry.needsRecovery(false, true), true)
  } finally {
    world.free()
  }
})

test('a gate driven past without scoring is reported as missed, then cleared once scored', () => {
  const world = createWorld()
  try {
    const player = new Entry(new Car(world), 'Player', 0)
    const gate = gateIndices[player.next]
    player.index = gate + 20
    assert.equal(player.missedGate(), true)
    player.index = gate + 5
    assert.equal(player.missedGate(), false)
    // Crossing the gate plane 9 m off the centreline (inside the rails) scores it.
    const { x, z } = line[gate],
      yaw = heading(gate)
    for (const signed of [-1, 1]) {
      player.car.body.setTranslation({ x: x + Math.sin(yaw) * signed + Math.cos(yaw) * 9, y: 1, z: z + Math.cos(yaw) * signed - Math.sin(yaw) * 9 }, true)
      player.update(1)
    }
    assert.equal(player.lastGate, gate)
    player.index = gate + 20
    assert.equal(player.missedGate(), false)
  } finally {
    world.free()
  }
})

test('after the finish the bot driver takes the car round without resets (spectating)', async () => {
  const { Car, createWorld, dt } = await import('../src/physics')
  const { Entry } = await import('../src/race')
  const { heading, line, nearby } = await import('../src/track')
  const w = createWorld(),
    p = line[0]
  const car = new Car(w, p.x, p.z, heading(0), (x, z) => (nearby(x, z).distance < 7 ? 'road' : 'grass'), 'V05')
  const e = new Entry(car, 'You', 0)
  let i = 0
  for (; i < 60 * 300 && !e.finish; i++) {
    car.step(e.drive())
    w.step()
    e.update((i + 1) * dt)
  }
  assert.ok(e.finish > 0, 'finished')
  const resets = e.resets,
    from = e.index
  let moved = 0
  for (let k = 0; k < 60 * 30; k++, i++) {
    car.step(e.drive())
    w.step()
    const before = e.index
    e.update((i + 1) * dt)
    moved += (e.index - before + line.length) % line.length < line.length / 2 ? (e.index - before + line.length) % line.length : 0
    if (e.needsRecovery(true, false, true)) e.reset([e])
  }
  assert.equal(e.resets, resets, 'no recovery on the cool-down lap')
  assert.ok(moved > line.length * 0.5, `drove on ${moved} points from ${from}`)
  w.free()
})

test('places are always 1 to 8 without repeats: on the grid, level on a sample, over the line together', () => {
  const world = createWorld()
  try {
    const field = Array.from({ length: 8 }, (_, i) => {
      const e = new Entry(new Car(world), 'C' + i, 0)
      e.grid = i
      return e
    })
    const put = (e: Entry, index: number, ahead: number, across = 0) => {
      const n = line.length,
        i = (index + n) % n,
        a = heading(i)
      e.car.body.setTranslation({
        x: line[i].x + Math.sin(a) * ahead + Math.cos(a) * across,
        y: 1,
        z: line[i].z + Math.cos(a) * ahead - Math.sin(a) * across,
      }, true)
      e.index = nearby(line[i].x, line[i].z).index
    }
    const places = () => field.map((e) => racePlace(field, e))
    // Countdown: everyone is behind the line with the same (zero) progress.
    field.forEach((e, i) => put(e, -2 - 2 * Math.floor(i / 2), 0, i % 2 ? 2 : -2))
    assert.ok(field.every((e) => e.progress === field[0].progress))
    assert.deepEqual(places(), [1, 2, 3, 4, 5, 6, 7, 8])
    // A pack on one centreline sample: the car further along leads.
    field.forEach((e, i) => put(e, 12, (i - 4) * 0.2))
    assert.deepEqual(places(), [8, 7, 6, 5, 4, 3, 2, 1])
    // Exactly level: the grid slot decides, and nobody shares a place.
    field.forEach((e) => put(e, 12, 0))
    assert.deepEqual(places(), [1, 2, 3, 4, 5, 6, 7, 8])
    // Two cars finishing in the same step keep separate places.
    field[5].finish = field[2].finish = 90
    assert.deepEqual([...places()].sort(), [1, 2, 3, 4, 5, 6, 7, 8])
    assert.deepEqual([racePlace(field, field[2]), racePlace(field, field[5])], [1, 2])
  } finally {
    world.free()
  }
})
