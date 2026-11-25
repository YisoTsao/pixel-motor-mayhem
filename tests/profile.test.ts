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
