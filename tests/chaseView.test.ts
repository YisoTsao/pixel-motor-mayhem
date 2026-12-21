import test from 'node:test'
import assert from 'node:assert/strict'
import { rearApproach, gridCameraBlend, GRID_CAMERA_SECONDS } from '../src/camera'
test('chase framing opens progressively before the rival reaches the lens', () => {
  const p = { x: 0, y: 0, z: 0 },
    f = { ...p, z: 1 }
  const rear = (z: number, x = 0, y = 0) => rearApproach(p, f, { x, y, z })
  assert.equal(rear(-14), 0)
  assert.ok(rear(-12) < rear(-9) && rear(-9) < rear(-6))
  assert.equal(rear(-5), 1)
  assert.ok(rear(-5, 2) > rear(-5, 3))
  assert.equal(rear(-5, 0, 6), 0)
  assert.equal(rear(2), 0)
  assert.equal(rearApproach(p, { ...p, x: 1 }, { ...p, x: -5 }), 1)
})
test('grid framing holds through the countdown and eases out after GO', () => {
  assert.equal(gridCameraBlend(true, 0), 1)
  assert.equal(gridCameraBlend(true, 99), 1)
  assert.equal(gridCameraBlend(false, 0), 1)
  assert.ok(gridCameraBlend(false, GRID_CAMERA_SECONDS / 2) > 0.4)
  assert.ok(gridCameraBlend(false, GRID_CAMERA_SECONDS / 2) < 0.6)
  assert.equal(gridCameraBlend(false, GRID_CAMERA_SECONDS), 0)
  assert.equal(gridCameraBlend(false, GRID_CAMERA_SECONDS + 5), 0)
})
