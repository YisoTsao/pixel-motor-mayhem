import test from 'node:test'
import assert from 'node:assert/strict'
import { addRun, decodeGhost, Elimination, eliminationSeconds, GhostTape, ghostPose, ghostRate, ghostTimeAt, medalFor, medalTimes, trialGold } from '../src/modes'
import { podiumRaces } from '../src/rewards'
import { lapOptions, raceKey, visibleTrackIds } from '../src/track'

test('every course has medal times, gold the fastest, and medals count up', () => {
  for (const id of visibleTrackIds) {
    const key = raceKey(id, lapOptions(id)[0])
    assert.ok(trialGold[key] > 0, key)
    const [bronze, silver, gold] = medalTimes(key)
    assert.ok(gold < silver && silver < bronze, key)
    assert.equal(medalFor(key, gold), 3)
    assert.equal(medalFor(key, (gold + silver) / 2), 2)
    assert.equal(medalFor(key, bronze), 1)
    assert.equal(medalFor(key, bronze + 0.1), 0)
    assert.equal(medalFor(key, 0), 0)
    assert.ok(podiumRaces.includes(key))
  }
})
test('the personal board keeps the five fastest runs, fastest first', () => {
  let board: number[] = []
  for (const s of [80, 75, 90, 70, 85, 88, 72]) board = addRun(board, s)
  assert.deepEqual(board, [70, 72, 75, 80, 85])
})
test('a ghost survives encoding within 2 cm and plays back in time', () => {
  const tape = new GhostTape()
  const poses: [number, number, number, number][] = []
  for (let i = 0; i < 300; i++) {
    // 30 s at up to 40 m/s on a curve, climbing.
    const x = 1200 + Math.sin(i / 40) * 300,
      z = -800 + i * 3.7,
      y = 12 + i * 0.05,
      yaw = i / 40
    poses.push([x, y, z, i * 2.5])
    tape.push({ x, y, z }, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, i * 2.5)
  }
  const data = tape.encode()
  assert.ok(data.length < 7000, `${data.length} characters for 30 s`)
  const decoded = decodeGhost(data)!
  assert.ok(decoded)
  for (const i of [0, 1, 150, 299]) {
    const p = ghostPose(decoded, i / ghostRate)!
    assert.ok(Math.abs(p.x - poses[i][0]) < 0.02 && Math.abs(p.y - poses[i][1]) < 0.02 && Math.abs(p.z - poses[i][2]) < 0.02, `sample ${i}`)
    assert.ok(Math.abs(Math.hypot(p.qx, p.qy, p.qz, p.qw) - 1) < 1e-3)
  }
  assert.equal(ghostPose(decoded, 31), null, 'the tape has ended')
  assert.ok(Math.abs(ghostTimeAt(decoded, 250)! - 10) < 1e-6, 'progress 250 was reached at 10 s')
  assert.equal(ghostTimeAt(decoded, 9999), null)
  assert.equal(decodeGhost('broken'), null)
  assert.equal(decodeGhost('1,2,3;%%%'), null)
})
test('elimination knocks out the last running car on schedule until one is left', () => {
  const el = new Elimination(8)
  assert.equal(eliminationSeconds(), 92)
  let running = [0, 1, 2, 3, 4, 5, 6, 7]
  assert.equal(el.tick(19.9, running), -1, 'nobody out before 20 s')
  const times: number[] = []
  for (let t = 20; !el.done; t += 1 / 60) {
    const out = el.tick(t, running)
    if (out >= 0) {
      times.push(Math.round(t))
      assert.equal(out, running[running.length - 1])
      running = running.filter((i) => i !== out)
    }
  }
  assert.deepEqual(times, [20, 32, 44, 56, 68, 80, 92])
  assert.equal(el.running, 1)
  assert.equal(el.place(0, running), 1, 'the survivor wins')
  assert.equal(el.place(7, running), 8, 'the first out is last')
  assert.equal(el.place(1, running), 2, 'the last out is second')
})
