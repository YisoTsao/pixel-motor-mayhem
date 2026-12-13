import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Car, createWorld } from '../src/physics'
import { chassisOf, playableVehicles, vehicleIds, vehicles } from '../src/vehicles'
import { readInput } from '../src/input'
import { existsSync } from 'node:fs'
await R.init()

test('vehicle definitions are complete and match VEHICLE_TUNING geometry', () => {
  // V2.0 cars join as lab cars (out of car select until the garage integration).
  assert.deepEqual(vehicleIds, ['V01', 'V02', 'V03', 'V04', 'V05', 'V06', 'V07', 'V11', 'V12'])
  assert.deepEqual(playableVehicles(), ['V01', 'V02', 'V03', 'V04', 'V05', 'V06', 'V07', 'V11', 'V12'])
  for (const id of vehicleIds) {
    const v = vehicles[id]
    assert.equal(v.id, id)
    for (const value of Object.values(v.chassis)) assert.ok(Number.isFinite(value) && value > 0)
    assert.ok(v.cockpit.eyeHeight > v.chassis.com)
    assert.ok(v.sockets.length > 0)
    assert.ok(existsSync('public/assets/' + v.asset), v.asset)
  }
  assert.equal(vehicles.V02.chassis.radius, 0.43)
  assert.equal(vehicles.V03.chassis.mass, 650)
})

test('each car gets its own chassis copy and keeps its vehicle id', () => {
  const world = createWorld()
  const a = new Car(world, 0, 0, 0, undefined, 'V03'),
    b = new Car(world, 6, 0, 0, undefined, 'V03')
  a.config.accel = 99
  assert.equal(b.config.accel, vehicles.V03.chassis.accel)
  assert.equal(chassisOf('V03').accel, vehicles.V03.chassis.accel)
  assert.equal(a.vehicleId, 'V03')
  assert.ok(Math.abs(a.body.mass() - 650) < 0.01)
  world.free()
})

test('input: newest held direction wins, release hands back, auto gas', () => {
  assert.equal(readInput(new Set(['KeyA', 'KeyD']), false).turn, -1)
  assert.equal(readInput(new Set(['KeyD', 'KeyA']), false).turn, 1)
  assert.equal(readInput(new Set(['KeyD']), false).turn, -1)
  const frame = readInput(new Set(['ArrowDown', 'Space', 'ShiftRight']), true)
  assert.deepEqual(frame, { gas: 1, brake: 1, turn: 0, drift: true, boost: true })
  assert.equal(readInput(new Set(), false).gas, 0)
})
