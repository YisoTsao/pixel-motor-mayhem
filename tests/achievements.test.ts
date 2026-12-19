import test from 'node:test'
import assert from 'node:assert/strict'
import { awards, awardCategories, enduranceRaces, type RunStats } from '../src/achievements'
import { award, claim, newProfile, readProfile, saveProfile } from '../src/profile'
import { platform } from '../src/platform'

const gp = (over: Partial<RunStats> = {}): RunStats => ({
  driftSeconds: 0,
  comeback: false,
  shortcut: false,
  clean: false,
  crownSeconds: 0,
  bestLap: 0,
  mode: 'GP',
  key: 'motorville',
  nitro: 2,
  passes: 1,
  pits: 0,
  meters: 2500,
  led: false,
  wasLast: false,
  ...over,
})

test('awards have unique ids, a known category, a title, a text and a positive price', () => {
  const ids = new Set(awards.map((a) => a.id))
  assert.equal(ids.size, awards.length)
  assert.ok(awards.length >= 50, 'the system holds at least 50 awards')
  for (const a of awards) {
    assert.ok(awardCategories.some((c) => c.id === a.category), a.id)
    assert.ok(a.title && a.text && a.tokens > 0, a.id)
  }
  // The five original challenges keep their ids (saved claims carry over).
  for (const id of ['debut', 'drift', 'comeback', 'clean', 'crown']) assert.ok(ids.has(id), id)
  assert.deepEqual(enduranceRaces, ['pinewood', 'harbor', 'caldera'])
})

test('a Grand Prix win counts toward career, course and skill awards', () => {
  const p = newProfile()
  award(p, 'r1', 1, 80, true, gp({ led: true, wasLast: false, nitro: 0, perfectStart: true, clean: true }), 'motorville')
  for (const id of ['debut', 'win-1', 'win-motorville', 'wire', 'no-nitro', 'perfect', 'clean'])
    assert.ok(p.completed.includes(id), id)
  assert.ok(!p.completed.includes('last-to-first'))
  assert.ok(!p.completed.includes('win-normal'), 'won on Easy')
  assert.equal(p.stats.finishes, 1)
  assert.equal(p.stats.podiums, 1)
  assert.equal(p.stats.meters, 2500)
  assert.deepEqual(p.marks.won, ['motorville'])
  assert.deepEqual(p.marks.carWins, ['V01'])
  // A DNF still counts the nitro and the road driven, never a finish.
  award(p, 'r2', 8, 0, false, gp({ nitro: 3, meters: 400 }), 'motorville')
  assert.equal(p.stats.finishes, 1)
  assert.equal(p.stats.nitro, 3)
  assert.equal(p.stats.meters, 2900)
})

test('hard wins, last-to-first and lifetime tokens', () => {
  const p = newProfile()
  p.difficulty = 'hard'
  award(p, 'r1', 1, 100, true, gp({ key: 'pinewood-1', wasLast: true, clean: true }), 'pinewood-1')
  for (const id of ['win-hard', 'win-normal', 'last-to-first', 'clean-win-hard', 'win-pinewood']) assert.ok(p.completed.includes(id), id)
  assert.ok(!p.completed.includes('endurance'), 'a one-lap sprint is not the endurance race')
  const before = p.stats.earned
  assert.ok(claim(p, 'win-hard'))
  assert.equal(p.stats.earned, before + 40)
})

test('time trial and elimination awards', () => {
  const p = newProfile()
  p.medals.motorville = 3
  award(p, 't1', 0, 0, true, gp({ mode: 'TT', improved: true }), 'motorville', { level: 'normal' })
  for (const id of ['tt-first', 'tt-improve', 'tt-gold']) assert.ok(p.completed.includes(id), id)
  assert.ok(!p.completed.includes('tt-gold-all'))
  award(p, 'e1', 1, 0, true, gp({ mode: 'EL', survived: 92 }), 'elimination')
  assert.ok(p.completed.includes('el-win') && p.completed.includes('el-survive'))
  assert.deepEqual(p.marks.won, [], 'an elimination is not a Grand Prix win')
})

test('garage awards complete on save; old saves keep claims and seed counters', () => {
  const store = new Map<string, string>()
  Object.defineProperty(platform, 'storage', {
    configurable: true,
    get: () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }),
  })
  const old = { ...newProfile(), races: 12, wins: 3, completed: ['debut', 'drift'], claimed: ['debut', 'drift'] } as Record<string, unknown>
  delete old.stats
  delete old.marks
  store.set('motorville.profile.1', JSON.stringify(old))
  const p = readProfile()
  assert.deepEqual(p.claimed, ['debut', 'drift'])
  assert.equal(p.stats.finishes, 12)
  assert.equal(p.stats.podiums, 3)
  p.parts.push('E02')
  p.unlocked.push(3)
  saveProfile(p)
  for (const id of ['part-1', 'paint-1', 'finish-10', 'win-1']) assert.ok(p.completed.includes(id), id)
  const again = readProfile()
  assert.ok(again.completed.includes('part-1'))
  assert.equal(again.stats.finishes, 12)
})
