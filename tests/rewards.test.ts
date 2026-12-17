import test from 'node:test'
import assert from 'node:assert/strict'
import { award, newProfile, readProfile, saveProfile, lastAward } from '../src/profile'
import { firstPodiumBonus, overheadSeconds, parSeconds, payout, podiumRaces } from '../src/rewards'
import { lapOptions, raceKey, visibleTrackIds } from '../src/track'
import { botSkill, difficulties, levels } from '../src/difficulty'
import { nextGoal, raceOrder } from '../src/goals'

const races = visibleTrackIds.flatMap((id) => lapOptions(id).map((laps) => raceKey(id, laps)))

test('every race in the menu has a measured time and a first-podium bonus', () => {
  assert.equal(new Set(races).size, races.length)
  assert.deepEqual([...races].sort(), [...podiumRaces].sort())
})
test('a win pays about the same per minute on every course and length', () => {
  const rate = (key: string) => {
    const pay = payout(key)
    return (pay.finish + pay.podium[0]) / ((parSeconds[key] + overheadSeconds) / 60)
  }
  for (const key of races)
    assert.ok(Math.abs(rate(key) / rate('motorville') - 1) < 0.08, `${key}: ${rate(key).toFixed(1)} a minute`)
})
test('a better place always pays more, and M01 keeps its old pay', () => {
  for (const key of Object.keys(parSeconds)) {
    const [first, second, third] = payout(key).podium
    assert.ok(first > second && second > third && third > 0, key)
  }
  assert.deepEqual(payout('motorville'), { finish: 20, podium: [30, 20, 10] })
  assert.deepEqual(payout(), payout('motorville'))
})
test('the first-podium bonus pays once per race, only on a podium, and survives a reload', async () => {
  const { platform } = await import('../src/platform')
  const store = new Map<string, string>()
  Object.defineProperty(platform, 'storage', {
    configurable: true,
    get: () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }),
  })
  const p = newProfile()
  p.difficulty = 'normal'
  p.completed = p.claimed = ['debut']
  const win = (key: string) => payout(key).finish + payout(key).podium[0]
  assert.equal(award(p, 'a', 5, 0, true, undefined, 'harbor-1'), payout('harbor-1').finish)
  assert.deepEqual(p.podiums, [])
  assert.equal(award(p, 'b', 1, 0, true, undefined, 'harbor-1'), win('harbor-1') + firstPodiumBonus)
  assert.ok(lastAward.lines.some((line) => line.label === 'First podium in this race'))
  assert.equal(award(p, 'b', 1, 0, true, undefined, 'harbor-1'), 0, 'the same event never pays twice')
  assert.equal(award(p, 'c', 1, 0, true, undefined, 'harbor-1'), win('harbor-1'))
  assert.equal(award(p, 'd', 1, 0, false, undefined, 'harbor'), 0, 'an unfinished race pays nothing')
  p.bests['harbor-1'] = 104.5
  p.bests.harbor = 310
  assert.ok(saveProfile(p))
  const loaded = readProfile()
  assert.deepEqual(loaded.podiums, ['harbor-1'])
  assert.deepEqual(loaded.bests, { harbor: 310, 'harbor-1': 104.5 }, 'sprint and endurance bests stay apart')
  assert.equal(award(loaded, 'e', 1, 0, true, undefined, 'harbor-1'), win('harbor-1'))
  // Saves from before this change have no list, and unknown races are dropped.
  store.set('motorville.profile.1', JSON.stringify({ ...p, podiums: undefined, difficulty: undefined }))
  assert.deepEqual(readProfile().podiums, [])
  assert.equal(readProfile().difficulty, 'normal', 'saves from before the levels keep the old field')
  store.set('motorville.profile.1', JSON.stringify({ ...p, podiums: ['harbor', 'nope'] }))
  assert.deepEqual(readProfile().podiums, ['harbor'])
})

test('harder opponents pay more on every race, and per minute stays even within a level', () => {
  for (const key of races) {
    const win = (level: (typeof difficulties)[number]) => payout(key, level).finish + payout(key, level).podium[0]
    assert.ok(win('easy') < win('normal') && win('normal') < win('hard'), key)
  }
  for (const level of difficulties) {
    const rate = (key: string) => {
      const pay = payout(key, level)
      return (pay.finish + pay.podium[0]) / (parSeconds[key] + overheadSeconds)
    }
    for (const key of races) assert.ok(Math.abs(rate(key) / rate('motorville') - 1) < 0.12, `${level} ${key}`)
  }
  assert.equal(newProfile().difficulty, 'easy', 'a new player starts on Easy')
})
test('bot pace stays inside each level, never past the pace plan, and the levels do not swap order', () => {
  for (const level of difficulties) {
    const pace = [1, 2, 3, 4, 5, 6, 7].map((i) => botSkill(level, i))
    assert.ok(Math.min(...pace) >= levels[level].skill[0] - 1e-9 && Math.max(...pace) <= Math.min(1, levels[level].skill[1]) + 1e-9, level)
  }
  for (let i = 1; i < 8; i++) assert.ok(Math.abs(botSkill('normal', i) - (0.92 + (0.08 * ((i * 5) % 8)) / 7)) < 1e-12, 'Normal is the old grid')
  const mean = (level: (typeof difficulties)[number]) => [1, 2, 3, 4, 5, 6, 7].reduce((s, i) => s + botSkill(level, i), 0) / 7
  assert.ok(mean('easy') < mean('normal') && mean('normal') < mean('hard'))
  assert.ok(levels.easy.upgrades < levels.normal.upgrades && levels.normal.upgrades < levels.hard.upgrades)
})
test('the results screen offers one next step, most useful first', () => {
  const p = newProfile()
  p.completed = ['debut', 'clean']
  p.claimed = ['debut']
  assert.deepEqual(nextGoal(p, 'motorville', 1, true), { kind: 'claim', tokens: 25 })
  p.claimed.push('clean')
  p.tokens = 500
  assert.equal(nextGoal(p, 'motorville', 1, true).kind, 'buy')
  p.tokens = 0
  assert.deepEqual(nextGoal(p, 'motorville', 5, true), { kind: 'podium', bonus: firstPodiumBonus })
  p.podiums = ['motorville']
  assert.deepEqual(nextGoal(p, 'motorville', 1, true), { kind: 'harder', level: 'normal' })
  p.difficulty = 'hard'
  assert.deepEqual(nextGoal(p, 'motorville', 1, true), { kind: 'event', track: 'pinewood', laps: 1, bonus: firstPodiumBonus })
  assert.deepEqual(raceOrder.slice(0, 5).map(([id, laps]) => raceKey(id, laps)), ['motorville', 'pinewood-1', 'harbor-1', 'caldera-1', 'fjord'])
  p.podiums = [...podiumRaces]
  assert.deepEqual(nextGoal(p, 'motorville', 1, true), { kind: 'rematch' })
  assert.deepEqual(nextGoal(p, 'crown', 4, true), { kind: 'rematch' }, 'modes without a podium bonus')
})
test('time trial records and medals load back clean', async () => {
  const { platform } = await import('../src/platform')
  const store = new Map<string, string>()
  Object.defineProperty(platform, 'storage', {
    configurable: true,
    get: () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }),
  })
  const p = newProfile()
  store.set('motorville.profile.1', JSON.stringify({
    ...p,
    trials: { motorville: [80, 'x', -1, 72, 75, 90, 91, 99], nope: [1] },
    medals: { motorville: 2, 'harbor-1': 9, nope: 1 },
  }))
  const loaded = readProfile()
  assert.deepEqual(loaded.trials, { motorville: [72, 75, 80, 90, 91] })
  assert.deepEqual(loaded.medals, { motorville: 2 })
})
test('an elimination pays the finish line for the share of the race the car lasted', () => {
  const p = newProfile()
  p.difficulty = 'normal'
  p.completed = p.claimed = ['debut']
  const full = payout('elimination').finish
  assert.equal(award(p, 'a', 1, 0, true, undefined, 'elimination', { share: 1 }), full + payout('elimination').podium[0])
  const early = award(p, 'b', 8, 0, true, undefined, 'elimination', { share: 20 / 92 })
  assert.ok(early >= 5 && early < full, `${early} for going out first`)
  assert.ok(!p.podiums.includes('elimination'), 'no first-podium bonus line for eliminations')
})
