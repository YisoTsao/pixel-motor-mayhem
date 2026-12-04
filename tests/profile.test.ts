import test from 'node:test'
import assert from 'node:assert/strict'
import { newProfile, award, equip } from '../src/profile'
test('first finish unlocks an affordable paint and remounting results pays once', () => {
  const p = newProfile()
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
  p.tokens = 100
  assert.equal(selectVehicle(p, 'V03'), false, 'Pocket Rocket costs 120')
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
