import test from 'node:test'
import assert from 'node:assert/strict'
import { adoptFallback, nameStorage, ownStorage, SaveStore, type StorageApi } from '../src/saveStore'

const map = (data: Record<string, string> = {}): StorageApi & { data: Record<string, string> } => ({
  data,
  getItem: (k) => data[k] ?? null,
  setItem: (k, v) => void (data[k] = v),
  removeItem: (k) => void delete data[k],
  clear: () => { for (const k of Object.keys(data)) delete data[k] },
})
const blocked = (): never => {
  throw new Error('SecurityError')
}
const P = 'motorville.profile.1'

test('a save goes to the first durable store only', () => {
  const a = map(), b = map()
  const store = new SaveStore([{ api: () => a, level: () => 'kept' }, { api: () => b, level: () => 'kept' }])
  store.setItem(P, 'x')
  assert.equal(store.level, 'kept')
  assert.deepEqual([a.data, b.data], [{ [P]: 'x' }, {}])
})

test('blocked storage keeps progress across a reload through window.name and says so', () => {
  const frame = { name: 'host-frame' }
  const make = () => new SaveStore([{ api: blocked, level: () => 'kept' }, { api: () => nameStorage(frame), level: () => 'tab' }])
  const first = make(), levels: string[] = []
  first.subscribe((l) => levels.push(l))
  first.setItem(P, '{"tokens":30}')
  assert.deepEqual(levels, ['tab'])
  assert.equal(make().getItem(P), '{"tokens":30}')
  assert.ok(frame.name.startsWith('host-frame'))
  make().clear()
  assert.equal(frame.name, 'host-frame')
})

test('an SDK that only keeps saves in memory does not count as saved', () => {
  const sdk = map(), tab = map()
  const store = new SaveStore([{ api: () => sdk, level: () => 'none' }, { api: () => tab, level: () => 'tab' }])
  store.setItem(P, 'x')
  assert.equal(store.level, 'tab')
  assert.equal(tab.data[P], 'x')
})

test('nothing accepts the save: play goes on, retry succeeds once storage returns', () => {
  let open = false
  const a = map()
  const store = new SaveStore([{ api: () => (open ? a : blocked()), level: () => 'kept' }])
  store.setItem(P, 'x')
  assert.equal(store.level, 'none')
  assert.equal(store.getItem(P), 'x')
  open = true
  assert.equal(store.retry(), 'kept')
  assert.equal(a.data[P], 'x')
})

test('a full store (quota) falls back and warns instead of losing the save', () => {
  const tab = map()
  const full = { ...map(), setItem: blocked }
  const store = new SaveStore([{ api: () => full, level: () => 'kept' }, { api: () => tab, level: () => 'tab' }])
  store.setItem(P, 'x')
  assert.equal(store.level, 'tab')
})

test('fallback progress moves into the platform save; the further one wins', () => {
  const keys = [P, 'pmm.settings']
  const empty = map(), browser = map({ [P]: '{"races":2}', 'pmm.settings': '{}' })
  assert.equal(adoptFallback(empty, browser, keys), true)
  assert.equal(empty.data[P], '{"races":2}')
  assert.deepEqual(browser.data, {})
  const account = map({ [P]: '{"races":9}' })
  adoptFallback(account, map({ [P]: '{"races":2}' }), keys)
  assert.equal(account.data[P], '{"races":9}')
  adoptFallback(account, map({ [P]: '{"races":12}' }), keys)
  assert.equal(account.data[P], '{"races":12}')
  const off = map({ [P]: '{"races":1}' })
  adoptFallback({ ...map(), getItem: blocked, setItem: blocked }, off, keys)
  assert.equal(off.data[P], '{"races":1}')
})

test('clearing browser storage only touches this game', () => {
  const s = Object.assign(Object.create({
    getItem(this: Record<string, string>, k: string) { return this[k] ?? null },
    removeItem(this: Record<string, string>, k: string) { delete this[k] },
  }) as Record<string, string>, { other: '1', 'pmm.settings': '{}', [P]: 'x' }) as unknown as Storage
  ownStorage(() => s).clear()
  assert.deepEqual(Object.keys(s), ['other'])
})
