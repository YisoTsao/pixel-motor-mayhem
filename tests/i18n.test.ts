import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { t, setLang, detectLang, translated } from '../src/i18n'
import { challenges, finishes, newProfile, award, lastAward } from '../src/profile'
import { parts } from '../src/parts'
import { vehicles } from '../src/vehicles'
import { tracks } from '../src/track'
import { awardCategories } from '../src/achievements'

test('every literal passed to t() in the UI has a Traditional Chinese entry', () => {
  const zh = new Set(translated('zh-TW'))
  const missing: string[] = []
  for (const file of readdirSync('src').filter((f) => /\.(ts|tsx)$/.test(f))) {
    const source = readFileSync('src/' + file, 'utf8')
    for (const m of source.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) if (!zh.has(m[1])) missing.push(file + ': ' + m[1])
  }
  assert.deepEqual(missing, [])
})

test('data shown through t() (challenges, paints, parts, car roles) is translated', () => {
  const zh = new Set(translated('zh-TW'))
  const keys = [
    ...challenges.flatMap((c) => [c.title, c.text]),
    ...awardCategories.map((c) => c.title),
    ...finishes,
    ...Object.values(parts).flatMap((p) => [p.name, p.slot, p.note]),
    ...Object.values(vehicles).flatMap((v) => [v.role, v.blurb]),
    ...Object.values(tracks).flatMap((c) => [c.name, c.event]),
    'Finished the race',
    '1st place',
    '2nd place',
    '3rd place',
    'First event bonus',
    'First podium in this race',
    'Accelerate',
    'Steer',
    'Hold W or ↑',
    'Hold the gas pedal',
    'A D or ← →',
    'Steer with the left control',
    'Drift to charge nitro',
    'Steer and hold Drift',
    'Steer and hold SPACE',
    'Nitro ready',
    'Tap ⚡',
    'Press SHIFT',
    'Restart from the grid?',
    'Leave this race?',
    'Leave',
  ]
  assert.deepEqual(
    keys.filter((k) => !zh.has(k)),
    [],
  )
})

test('placeholders fill in both languages and English is the fallback', () => {
  setLang('en')
  assert.equal(t('Place {rank} / 8 · {time} s', { rank: 2, time: '61.20' }), 'Place 2 / 8 · 61.20 s')
  setLang('zh-TW')
  assert.equal(t('Place {rank} / 8 · {time} s', { rank: 2, time: '61.20' }), '第 2 名 / 8 · 61.20 秒')
  assert.equal(t('Untranslated sentence'), 'Untranslated sentence')
  setLang('en')
})

test('automatic language follows the browser, then the CrazyGames country', () => {
  assert.equal(detectLang(['zh-TW', 'en']), 'zh-TW')
  assert.equal(detectLang(['zh-Hant']), 'zh-TW')
  assert.equal(detectLang(['en-US'], 'TW'), 'zh-TW')
  assert.equal(detectLang(['en-US'], 'US'), 'en')
  assert.equal(detectLang([]), 'en')
})

test('award reports each token line and newly completed challenges', () => {
  const p = newProfile()
  p.difficulty = 'normal'
  const tokens = award(p, 'e1', 2, 120, true, {
    driftSeconds: 6,
    comeback: false,
    shortcut: true,
    clean: true,
    crownSeconds: 0,
    bestLap: 40,
  })
  assert.equal(tokens, 20 + 20 + 15)
  assert.deepEqual(
    lastAward.lines.map((l) => [l.label, l.tokens]),
    [
      ['Finished the race', 20],
      ['2nd place', 20],
      ['First event bonus', 15],
    ],
  )
  assert.deepEqual([...lastAward.unlocked].sort(), ['clean', 'drift'])
  assert.equal(award(p, 'e1', 2, 120), 0)
  assert.equal(lastAward.repeat, true)
})
