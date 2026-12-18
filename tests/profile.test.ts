import test from 'node:test'
import assert from 'node:assert/strict'
import { newProfile, award, equip } from '../src/profile'
test('a new player on Easy still affords a paint after any finished first race', () => {
  const p = newProfile()
  assert.equal(p.difficulty, 'easy')
  assert.equal(award(p, 'race1', 8, 145), 30)
  assert.ok(equip(p, 2))
})
test('first finish unlocks an affordable paint and remounting results pays once', () => {
  const p = newProfile()
  p.difficulty = 'normal'
  assert.equal(equip(p, 2), false)
  assert.equal(award(p, 'race1', 6, 145), 35)
  assert.equal(award(p, 'race1', 6, 145), 0)
  assert.ok(equip(p, 2))
  assert.equal(p.tokens, 5)
  assert.ok(equip(p, 2))
  assert.equal(p.tokens, 5)
  assert.equal(award(p, 'race2', 1, 137), 50)
  assert.equal(p.best, 137)
  assert.equal(p.wins, 1)
})
test('DNF preserves the debut award; completed challenges only pay once', async () => {
  const { claim } = await import('../src/profile')
  const p = newProfile()
  p.difficulty = 'normal'
  assert.equal(award(p, 'dnf', 8, 0, false), 0)
  assert.equal(
    award(p, 'cc', 2, 0, true, {
      driftSeconds: 5,
      crownSeconds: 23,
      bestLap: 0,
      comeback: false,
      shortcut: false,
      clean: false,
    }),
    55,
  )
  assert.equal(p.best, 0)
  assert.equal(p.crownBest, 23)
  assert.equal(claim(p, 'drift'), true)
  assert.equal(claim(p, 'drift'), false)
  assert.equal(claim(p, 'clean'), false)
})
test('garage: buy a car, keep paint per car, buy and fit parts, survive a reload', async () => {
  const { selectVehicle, fitPart, kitFor, readProfile, saveProfile } = await import('../src/profile')
  const { platform } = await import('../src/platform')
  const store = new Map<string, string>()
  Object.defineProperty(platform, 'storage', {
    configurable: true,
    get: () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }),
  })
  const p = newProfile()
  p.tokens = 170
  assert.equal(selectVehicle(p, 'V03'), false, 'Pocket Rocket costs 200')
  assert.ok(selectVehicle(p, 'V02'))
  assert.equal(p.tokens, 20)
  assert.ok(equip(p, 0))
  assert.equal(fitPart(p, 'E02'), false, 'not enough for a 40 token part')
  p.tokens = 45
  assert.ok(fitPart(p, 'E02'))
  assert.equal(p.tokens, 5)
  assert.equal(kitFor(p, 'V02').engine, 'E02')
  assert.equal(kitFor(p, 'V01').engine, 'E01')
  assert.ok(selectVehicle(p, 'V01'))
  assert.ok(fitPart(p, 'E02'), 'owned parts fit any car for free')
  assert.equal(p.tokens, 5)
  p.tokens = 60
  assert.ok(equip(p, 1))
  assert.ok(selectVehicle(p, 'V02'))
  assert.equal(p.paint, 0)
  assert.ok(saveProfile(p))
  const loaded = readProfile()
  assert.equal(loaded.vehicle, 'V02')
  assert.deepEqual(loaded.cars, ['V01', 'V02'])
  assert.equal(loaded.paintBy.V01, 1)
  assert.equal(kitFor(loaded, 'V01').engine, 'E02')
  // A tampered save cannot fit unowned parts or select unowned cars.
  store.set('motorville.profile.1', JSON.stringify({ ...loaded, vehicle: 'V03', kits: { V01: { engine: 'E03' } } }))
  const tampered = readProfile()
  assert.equal(tampered.vehicle, 'V01')
  assert.equal(kitFor(tampered, 'V01').engine, 'E01')
})
test('V4.1 shop: buying charges once and never equips; the garage installs owned items only', async () => {
  const { buyVehicle, buyPart, unlockPaint, installPart, paintCar, vehiclePrices, partPrice } = await import('../src/profile')
  const p = newProfile()
  p.tokens = 500
  // Car: bought into the inventory, race car unchanged; a second buy is free.
  assert.ok(buyVehicle(p, 'V02'))
  assert.equal(p.tokens, 500 - vehiclePrices.V02)
  assert.deepEqual(p.cars, ['V01', 'V02'])
  assert.equal(p.vehicle, 'V01')
  assert.ok(buyVehicle(p, 'V02'))
  assert.equal(p.tokens, 500 - vehiclePrices.V02)
  // Part: inventory only, no kit change, no double charge.
  const before = p.tokens
  assert.equal(installPart(p, 'V01', 'E02'), false, 'cannot install an unowned part')
  assert.ok(buyPart(p, 'E02'))
  assert.equal(p.tokens, before - partPrice('E02'))
  assert.ok(!('V01' in p.kits))
  assert.ok(buyPart(p, 'E02'))
  assert.equal(p.tokens, before - partPrice('E02'))
  // Shared inventory: the bought part fits on both owned cars.
  assert.ok(installPart(p, 'V01', 'E02'))
  assert.ok(installPart(p, 'V02', 'E02'))
  assert.equal(p.kits.V01?.engine, 'E02')
  assert.equal(p.kits.V02?.engine, 'E02')
  assert.equal(installPart(p, 'V03', 'E02'), false, 'cannot install on an unowned car')
  // Paint: unlock only, then the garage applies it per car.
  const t0 = p.tokens
  assert.equal(paintCar(p, 'V02', 3), false)
  assert.ok(unlockPaint(p, 3))
  assert.ok(unlockPaint(p, 3))
  assert.equal(p.tokens, t0 - 30)
  assert.equal(p.paint, 0)
  assert.ok(paintCar(p, 'V02', 3))
  assert.equal(p.paintBy.V02, 3)
  assert.equal(p.paint, 0, 'painting another car leaves the race car alone')
  // Short on tokens: nothing changes.
  const poor = newProfile()
  assert.equal(buyVehicle(poor, 'V02'), false)
  assert.equal(buyPart(poor, 'E04'), false)
  assert.equal(unlockPaint(poor, 5), false)
  assert.deepEqual(poor, newProfile())
})
