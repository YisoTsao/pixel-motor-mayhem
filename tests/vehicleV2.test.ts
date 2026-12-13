// Vehicle Expansion V2.0, Phase 4: the generated catalog matches the
// blueprints, V01-V03 physics is untouched, and the new cars rank the way
// their spec scores say (docs/vehicles/VEHICLE_PHYSICS_SPEC.md §4).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { report } from '../tools/vehicles/physicsRuns'
import { exhaustSockets } from '../src/kitModel'
import { vehiclePrices } from '../src/profile'
import { vehicle, vehicleIds } from '../src/vehicles'
await R.init()

const v2 = ['V04', 'V05', 'V06', 'V07', 'V11', 'V12'] as const

test('catalog cars carry the blueprint chassis, art and price', () => {
  const derived = JSON.parse(readFileSync('tools/vehicles/chassis.generated.json', 'utf8')).chassis
  for (const id of v2) {
    const bp = JSON.parse(readFileSync(`tools/vehicles/blueprints/${id}.json`, 'utf8'))
    const v = vehicle(id)
    assert.equal(v.status, 'ready')
    assert.equal(v.chassis.base, bp.dimensions.wheelbase)
    assert.equal(v.chassis.track, bp.dimensions.track)
    assert.equal(v.chassis.mass, bp.physics.mass)
    assert.ok(Math.abs(v.chassis.target - derived[id].target) < 0.001)
    assert.ok(Math.abs(v.chassis.steering * v.chassis.grip - derived[id].steering * derived[id].grip) < 0.002)
    assert.equal(v.art?.contract, 3)
    assert.equal(vehiclePrices[id], bp.price)
    // Stock exhaust tips from the blueprint, whatever exhaust part is fitted.
    const tips = exhaustSockets(id, 'X04')
    assert.ok(tips.length >= 1)
    assert.deepEqual(tips, exhaustSockets(id))
  }
  assert.deepEqual(vehicleIds.slice(0, 3), ['V01', 'V02', 'V03'])
})

test('V01-V03 physics is bit-identical to before the V2.0 cars', () => {
  // Fingerprints recorded on HEAD 9653f25 (before the per-car drift fields).
  const before = {
    V01: 'feb437e8023c 1c9734cf3bb5 56a3810980b2 c53243f120ee',
    V02: '43879e9490c5 60b65c9642c9 cdd5f8730a13 4c8546cb7f00',
    V03: '87aebff2d0a0 82da332baef7 9aed0c75e873 cdf50268b550',
  }
  for (const [id, fingerprint] of Object.entries(before)) assert.equal(report(id as 'V01').fingerprint, fingerprint, id)
})

test('new cars rank by their spec scores on the flat test world', () => {
  const r = Object.fromEntries(v2.map((id) => [id, report(id)]))
  const order = (key: 'to100' | 'top' | 'brake100', ids: readonly string[], dir: 1 | -1) => {
    for (let i = 1; i < ids.length; i++)
      assert.ok(dir * (r[ids[i]][key] - r[ids[i - 1]][key]) >= -0.06, `${key}: ${ids[i - 1]} ${r[ids[i - 1]][key]} then ${ids[i]} ${r[ids[i]][key]}`)
  }
  // Acceleration 95 > 82 > 78 > 74 > 72 > 64: quicker 0-100.
  order('to100', ['V11', 'V06', 'V04', 'V05', 'V07', 'V12'], 1)
  // Top speed 96 > 88 > 86 > 72 > 65 > 58.
  order('top', ['V07', 'V04', 'V11', 'V06', 'V05', 'V12'], -1)
  // Braking 82 > 76 > 70 > 65 > 56 > 48: shorter stops (0.06 m ties allowed).
  order('brake100', ['V05', 'V06', 'V07', 'V12', 'V04', 'V11'], 1)
  // Drift character: Midnight Tofu breaks into a slide first, Sugar Rush last.
  const start = v2.map((id) => r[id].driftStartS)
  assert.equal(Math.min(...start), r.V05.driftStartS)
  assert.equal(Math.max(...start), r.V12.driftStartS)
})

test('AI grids show eight different cars and never the player car twice', async () => {
  const { gridVehicle, playableVehicles } = await import('../src/vehicles')
  for (const player of playableVehicles()) {
    const grid = Array.from({ length: 8 }, (_, i) => gridVehicle(i, player))
    assert.equal(new Set(grid).size, 8, `${player}: ${grid.join(' ')}`)
  }
})
