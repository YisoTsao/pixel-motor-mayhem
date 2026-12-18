import test from 'node:test'
import assert from 'node:assert/strict'
import { blocksChase, gridCameraBlend, GRID_CAMERA_SECONDS } from '../src/camera'
// Followed car at the origin heading +z, chase camera 6.9 m behind it.
const camera = { x: 0, z: -6.9 },
  car = { x: 0, z: 0 }
test('a car under the chase camera blocks the view; cars alongside and ahead do not', () => {
  for (const z of [-5.5, -4.6, -7.5, -9]) assert.ok(blocksChase(camera, car, { x: 0, z }), `tailing at ${z}`)
  assert.ok(blocksChase(camera, car, { x: 1.2, z: -5.5 }), 'half overlapping')
  assert.ok(!blocksChase(camera, car, { x: 4, z: -5.5 }), 'next grid column')
  assert.ok(!blocksChase(camera, car, { x: 0, z: 5 }), 'ahead')
  assert.ok(!blocksChase(camera, car, { x: 1.9, z: 0 }), 'side by side')
  assert.ok(!blocksChase(camera, car, { x: 0, z: -11 }), 'well behind the lens')
})
test('the answer holds a little longer than it starts, and turns with the camera', () => {
  const edge = { x: 1.9, z: -5 }
  assert.ok(!blocksChase(camera, car, edge))
  assert.ok(blocksChase(camera, car, edge, true))
  assert.ok(blocksChase({ x: -6.9, z: 0 }, car, { x: -5.5, z: 0 }))
  assert.ok(!blocksChase(car, car, { x: 0, z: 0 }), 'no direction yet')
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
