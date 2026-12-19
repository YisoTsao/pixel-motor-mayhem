import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, readPrefs, storePrefs } from '../src/preferences'

// In-memory localStorage for the plain-browser storage path.
const store = new Map<string, string>()
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
})

test('picture quality defaults to the highest setting', () => {
  store.clear()
  assert.equal(defaults.quality, 'high')
  assert.equal(readPrefs().quality, 'high')
})
test('an old save that only carried the old auto default reads as high', () => {
  store.set('pmm.settings', JSON.stringify({ quality: 'auto', langV: 2 }))
  assert.equal(readPrefs().quality, 'high')
})
test('device default picked in Settings is kept', () => {
  store.clear()
  storePrefs({ ...defaults, quality: 'auto' })
  assert.equal(readPrefs().quality, 'auto')
  storePrefs({ ...defaults, quality: 'low' })
  assert.equal(readPrefs().quality, 'low')
})
