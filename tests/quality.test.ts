import test from 'node:test'
import assert from 'node:assert/strict'
import { AutoQuality, tiers } from '../src/quality'

const feed = (q: AutoQuality, ms: number, seconds: number, driving = true) => {
  let changed = 0
  for (let t = 0; t < seconds * 1000; t += ms) if (q.sample(ms, driving)) changed++
  return changed
}

test('tiers go from richest to cheapest', () => {
  assert.deepEqual(
    tiers.map((t) => t.name),
    ['high', 'standard', 'low', 'minimal'],
  )
  for (let i = 1; i < tiers.length; i++) assert.ok(tiers[i].height < tiers[i - 1].height)
  assert.equal(tiers.find((t) => t.name === 'low')!.shadow, 0)
})

test('steady frames inside budget keep the tier', () => {
  const q = new AutoQuality('low', 33.3)
  assert.equal(feed(q, 30, 20), 0)
  assert.equal(q.current.name, 'low')
})

test('one slow window or menu frames do not downgrade', () => {
  const q = new AutoQuality('standard', 16.7)
  feed(q, 40, 2.2)
  feed(q, 16, 2.2)
  feed(q, 60, 10, false)
  assert.equal(q.current.name, 'standard')
})

test('sustained slow frames step down one tier at a time and stop at minimal', () => {
  const q = new AutoQuality('standard', 33.3)
  assert.equal(feed(q, 50, 5.5), 1)
  assert.equal(q.current.name, 'low')
  feed(q, 50, 30)
  assert.equal(q.current.name, 'minimal')
  assert.deepEqual(
    q.log.map((l) => l.to),
    ['low', 'minimal'],
  )
  // Never upgrades again in the same session.
  feed(q, 10, 30)
  assert.equal(q.current.name, 'minimal')
})
