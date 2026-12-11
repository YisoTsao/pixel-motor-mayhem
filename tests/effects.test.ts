import test from 'node:test'
import assert from 'node:assert/strict'
import { tireScrub } from '../src/effects'
import type { Car } from '../src/physics'

function fakeCar(slip: number) {
  return {
    config: { track: 1.6, base: 2.6, com: 0.5 },
    contacts: 4,
    speed: 20,
    slip,
    braking: 0,
    drift: 0,
    wheelLoad: [1, 1, 1, 1],
  } as unknown as Car
}

// Tyre marks moved to src/vfx/skidmarks.ts (tests/vfx.test.ts); the
// secondary particles still use tireScrub for drift-charge sparks.
test('tire scrub follows body slip', () => {
  assert.equal(tireScrub(fakeCar(0.02)), 0)
  assert.ok(tireScrub(fakeCar(0.5)) > 0.5)
})
