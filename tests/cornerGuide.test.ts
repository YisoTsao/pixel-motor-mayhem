import test from 'node:test'
import assert from 'node:assert/strict'
import { findCorners, nextCorner, lookaheadFor } from '../src/cornerGuide'

// A synthetic lap: 2 m spacing, straight, a 90° left bend of radius 20 m,
// straight, a gentle 30° right sweep of radius 120 m, then straights and a
// closing turn back to the start heading.
function lap() {
  const spacing = 2,
    h: number[] = []
  let a = 0
  const straight = (m: number) => {
    for (let s = 0; s < m; s += spacing) h.push(a)
  }
  const bend = (deg: number, radius: number) => {
    const arc = (Math.abs(deg) * Math.PI * radius) / 180
    for (let s = 0; s < arc; s += spacing) {
      h.push(a)
      a += (Math.sign(deg) * spacing) / radius
    }
  }
  straight(100)
  bend(90, 20)
  straight(100)
  bend(-30, 120)
  straight(100)
  bend(-60, 15)
  straight(100)
  return { h, spacing }
}

test('corner guide finds each bend with its side and sharpness', () => {
  const { h, spacing } = lap()
  const corners = findCorners(h, spacing)
  assert.equal(corners.length, 3)
  assert.deepEqual(
    corners.map((c) => [c.side, c.level]),
    [
      ['left', 3],
      ['right', 1],
      ['right', 3],
    ],
  )
  assert.ok(Math.abs((corners[0].turn * 180) / Math.PI - 90) < 6)
})

test('corner guide calls the next bend within the look-ahead, then inside it', () => {
  const { h, spacing } = lap()
  const corners = findCorners(h, spacing)
  const first = corners[0]
  // 60 m before the first bend: called at 60 m (±a few points).
  const before = (first.start - 30 + h.length) % h.length
  const call = nextCorner(corners, h.length, spacing, before, lookaheadFor(30))
  assert.ok(call && call.corner === first && Math.abs(call.distance - 60) < 1e-6)
  // At 2 m/s the look-ahead is 45 m: the bend is not called yet.
  assert.equal(nextCorner(corners, h.length, spacing, before, lookaheadFor(2)), null)
  // Inside the first half of the bend: distance 0.
  assert.equal(nextCorner(corners, h.length, spacing, first.start + 2, 45)?.distance, 0)
  // On a long straight with nothing in range: no call.
  assert.equal(nextCorner(corners, h.length, spacing, (first.end + 5) % h.length, 45), null)
})

test('skipped points (a sprint return) never produce a call', () => {
  const { h, spacing } = lap()
  assert.equal(findCorners(h, spacing, () => true).length, 0)
})
