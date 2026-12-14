import test from 'node:test'
import assert from 'node:assert/strict'
import {
  nearby,
  line,
  trackSurface,
  pitPick,
  pitOffset,
  trackPoint,
  nearestGateIndices,
} from '../src/track'
import { drawParts } from '../src/parts'
test('pit surfaces follow the visuals and each race offers one shared set of cards', () => {
  for (let i = 0; i < 3; i++) {
    const p = trackPoint(pitPick, pitOffset(pitPick, i))
    assert.equal(trackSurface(p.x, p.z), 'road')
  }
  assert.ok(nearestGateIndices().at(-1)! < pitPick)
  for (let s = 0; s < 20; s++) {
    const cards = drawParts(s, 1)
    assert.equal(new Set(cards).size, 3)
    assert.deepEqual(cards, drawParts(s, 1))
  }
})
test('spatial index agrees with a full search through each bend and verge', () => {
  for (let x = -135; x <= 135; x += 7)
    for (let z = -110; z <= 110; z += 9) {
      const slow = Math.min(...line.map((p) => Math.hypot(x - p.x, z - p.z)))
      assert.ok(Math.abs(nearby(x, z).distance - slow) < 1e-8)
    }
})
test('reverse gate, skipped pit award and repeated pit crossing', async () => {
  const R = (await import('@dimforge/rapier3d-compat')).default
  await R.init()
  const { Car, createWorld } = await import('../src/physics'),
    { Entry, gateIndices } = await import('../src/race')
  const w = createWorld(),
    e = new Entry(new Car(w), 'Penny', 0)
  function placeAt(i: number, side = 0) {
    const p = trackPoint(i, side)
    e.car.body.setTranslation({ x: p.x, y: 0.55, z: p.z }, true)
    e.update(1)
  }
  placeAt(gateIndices[1] + 1)
  placeAt(gateIndices[1] - 1)
  assert.equal(e.next, 1)
  placeAt(pitPick - 1, pitOffset(pitPick - 1, 1))
  placeAt(pitPick + 1, pitOffset(pitPick + 1, 1))
  assert.equal(e.pitLap, 0)
  e.next = 0
  placeAt(pitPick - 1, pitOffset(pitPick - 1, 1))
  placeAt(pitPick + 1, pitOffset(pitPick + 1, 1))
  const choice = e.pitChoice
  assert.equal(e.pitLap, 1)
  placeAt(pitPick - 1, pitOffset(pitPick - 1, 0))
  placeAt(pitPick + 1, pitOffset(pitPick + 1, 0))
  assert.equal(e.pitChoice, choice)
  w.free()
})

test('Aurora Fjord is a downhill event while Moonlit Pass stays hidden', async () => {
  const { coursePreview, visibleTrackIds } = await import('../src/track')
  assert.ok(visibleTrackIds.includes('fjord'))
  assert.ok(!new Set<string>(visibleTrackIds).has('moonlit'))
  const { length, points, open, relief } = coursePreview('fjord')
  assert.equal(open, true)
  assert.ok(length > 4000 && length < 4100)
  assert.ok(Math.abs(relief - 230) < 1)
  assert.ok(points.slice(1).every((p, i) => p.y < points[i].y))
})
