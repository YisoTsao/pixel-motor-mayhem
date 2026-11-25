import { platform } from './platform'
export const finishes = [
  'Club red',
  'Seafoam',
  'Custard',
  'Plum',
  'Powder blue',
  'Tangerine',
  'Ivory',
  'Midnight',
  'Sage',
  'Raspberry',
] as const
export const paints = [
  undefined,
  '#419e9b',
  '#e8b84d',
  '#735a87',
  '#89b9d1',
  '#d07d45',
  '#e7ddbe',
  '#354661',
  '#78996b',
  '#a64d67',
]
export const challenges = [
  { id: 'debut', title: 'Club debut', text: 'Finish your first event.', tokens: 15 },
  {
    id: 'drift',
    title: 'Sideways club',
    text: 'Score five seconds of drifting across finished events.',
    tokens: 20,
  },
  {
    id: 'comeback',
    title: 'Back in contention',
    text: 'Climb from seventh or eighth into the top three.',
    tokens: 30,
  },
  {
    id: 'shortcut',
    title: 'Dirt scout',
    text: 'Take the marked dirt cut and finish the Grand Prix.',
    tokens: 20,
  },
  { id: 'clean', title: 'Clean run', text: 'Finish a Grand Prix without resetting.', tokens: 25 },
  {
    id: 'crown',
    title: 'Fairground royalty',
    text: 'Hold the crown for twenty seconds in one event.',
    tokens: 25,
  },
] as const
export type AwardId = (typeof challenges)[number]['id']
export interface RunStats {
  driftSeconds: number
  comeback: boolean
  shortcut: boolean
  clean: boolean
  crownSeconds: number
  bestLap: number
}
export interface Profile {
  version: 1
  completed: AwardId[]
  claimed: AwardId[]
  driftSeconds: number
  crownBest: number
  lapBest: number
  mountainBest: number
  tokens: number
  wins: number
  races: number
  best: number
  unlocked: number[]
  paint: number
  lastEvent: string
}
export const newProfile = (): Profile => ({
  version: 1,
  completed: [],
  claimed: [],
  driftSeconds: 0,
  crownBest: 0,
  lapBest: 0,
  mountainBest: 0,
  tokens: 0,
  wins: 0,
  races: 0,
  best: 0,
  unlocked: [0],
  paint: 0,
  lastEvent: '',
})
const key = 'motorville.profile.1'
export function readProfile(): Profile {
  const p = newProfile()
  try {
    const stored = JSON.parse(platform.storage.getItem(key) ?? 'null')
    if (!stored) {
      p.best = Math.max(0, Number(platform.storage.getItem('pmm.v1.best')) || 0)
      return p
    }
    if (stored.version !== 1) return p
    for (const k of [
      'tokens',
      'wins',
      'races',
      'best',
      'driftSeconds',
      'crownBest',
      'lapBest',
      'mountainBest',
    ] as const)
      if (Number.isFinite(stored[k]) && stored[k] >= 0) p[k] = stored[k]
    for (const key of ['completed', 'claimed'] as const)
      if (Array.isArray(stored[key]))
        p[key] = challenges.map((c) => c.id).filter((id) => stored[key].includes(id))
    if (!Array.isArray(stored.completed) && (p.best > 0 || p.wins > 0)) {
      p.completed = ['debut']
      p.claimed = ['debut']
    }
    if (Array.isArray(stored.unlocked))
      p.unlocked = [
        ...new Set<number>([
          0,
          ...stored.unlocked.filter(
            (n: number) => Number.isInteger(n) && n >= 0 && n < paints.length,
          ),
        ]),
      ]
    if (p.unlocked.includes(stored.paint)) p.paint = stored.paint
    if (typeof stored.lastEvent === 'string') p.lastEvent = stored.lastEvent
  } catch {
    /* A blocked or damaged local store still allows a session. */
  }
  return p
}
export function saveProfile(p: Profile) {
  try {
    platform.storage.setItem(key, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}
export function award(
  p: Profile,
  event: string,
  rank: number,
  seconds: number,
  finished = true,
  stats?: RunStats,
) {
  if (p.lastEvent === event) return 0
  const tokens = finished
    ? 20 + ([30, 20, 10][rank - 1] ?? 0) + (!p.completed.includes('debut') ? 15 : 0)
    : 0
  p.tokens += tokens
  p.races++
  if (rank === 1 && finished) p.wins++
  if (finished && seconds > 0 && (!p.best || seconds < p.best)) p.best = seconds
  if (finished) {
    if (!p.completed.includes('debut')) {
      p.completed.push('debut')
      p.claimed.push('debut')
    }
    if (stats) {
      p.driftSeconds += stats.driftSeconds
      p.crownBest = Math.max(p.crownBest, stats.crownSeconds)
      if (stats.bestLap > 0 && (!p.lapBest || stats.bestLap < p.lapBest)) p.lapBest = stats.bestLap
      const flags = {
        debut: true,
        drift: p.driftSeconds >= 5,
        comeback: stats.comeback,
        shortcut: stats.shortcut,
        clean: stats.clean,
        crown: stats.crownSeconds >= 20,
      }
      for (const { id } of challenges)
        if (flags[id] && !p.completed.includes(id)) p.completed.push(id)
    }
  }
  p.lastEvent = event
  return tokens
}
export function equip(p: Profile, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= paints.length) return false
  if (!p.unlocked.includes(index)) {
    if (p.tokens < 30) return false
    p.tokens -= 30
    p.unlocked.push(index)
  }
  p.paint = index
  return true
}

export function claim(p: Profile, id: AwardId) {
  const challenge = challenges.find((c) => c.id === id)
  if (!challenge || !p.completed.includes(id) || p.claimed.includes(id)) return false
  p.claimed.push(id)
  p.tokens += challenge.tokens
  return true
}
