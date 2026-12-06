import { platform } from './platform'
import { parts, performanceSlots, slots, stock, type Part } from './parts'
import { vehicleIds, type VehicleId } from './vehicles'
export type Kit = ReturnType<typeof stock>
/** Garage tokens to unlock each car (VEHICLE_DESIGN: 80-180). */
export const vehiclePrices: Record<VehicleId, number> = { V01: 0, V02: 80, V03: 120 }
/** Tokens for each non-stock performance part; stock (xx01) parts are free. */
const firstPool: readonly string[] = ['E02', 'E03', 'T02', 'T03', 'S02', 'S03', 'R02', 'R03']
/**
 * Tokens for each part; stock (xx01) parts are free. The first twelve parts
 * keep their 40-token price, race-grade xx04 parts cost the most and looks
 * (rims, underglow, decals) are cheap.
 */
export const partPrice = (part: Part) =>
  part.endsWith('01')
    ? 0
    : !performanceSlots.includes(parts[part].slot)
      ? 30
      : firstPool.includes(part)
        ? 40
        : part.endsWith('04')
          ? 90
          : 55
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
    title: 'Shortcut scout',
    text: 'Take a marked shortcut and finish a Grand Prix.',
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
  seabreezeBest: number
  tokens: number
  wins: number
  races: number
  best: number
  unlocked: number[]
  paint: number
  lastEvent: string
  /** Car driven in races. */
  vehicle: VehicleId
  /** Cars the player owns. */
  cars: VehicleId[]
  /** Paint chosen per car; `paint` mirrors the current car. */
  paintBy: Partial<Record<VehicleId, number>>
  /** Performance parts bought in the garage (shared by every car). */
  parts: Part[]
  /** Fitted performance setup per car. */
  kits: Partial<Record<VehicleId, Kit>>
  /** Grand Prix bests on the M04–M07 circuits, s. */
  bests: Record<string, number>
}
const circuitIds = ['metro', 'alpine', 'jungle', 'airfield', 'pier', 'maple', 'works']
export const newProfile = (): Profile => ({
  version: 1,
  completed: [],
  claimed: [],
  driftSeconds: 0,
  crownBest: 0,
  lapBest: 0,
  mountainBest: 0,
  seabreezeBest: 0,
  tokens: 0,
  wins: 0,
  races: 0,
  best: 0,
  unlocked: [0],
  paint: 0,
  lastEvent: '',
  vehicle: 'V01',
  cars: ['V01'],
  paintBy: {},
  parts: [],
  kits: {},
  bests: {},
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
      'seabreezeBest',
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
    // Garage fields added 2026-12-04; older saves fall back to a stock V01.
    if (Array.isArray(stored.cars))
      p.cars = vehicleIds.filter((id) => id === 'V01' || stored.cars.includes(id))
    if (Array.isArray(stored.parts))
      p.parts = (Object.keys(parts) as Part[]).filter(
        (id) => !id.endsWith('01') && stored.parts.includes(id),
      )
    for (const id of p.cars) {
      const paint = stored.paintBy?.[id]
      if (p.unlocked.includes(paint)) p.paintBy[id] = paint
      const kit = stored.kits?.[id]
      if (kit && typeof kit === 'object') {
        const fitted = stock()
        for (const slot of slots) {
          const part = kit[slot] as Part
          if (
            part in parts &&
            parts[part].slot === slot &&
            (part.endsWith('01') || p.parts.includes(part))
          )
            fitted[slot] = part
        }
        p.kits[id] = fitted
      }
    }
    for (const id of circuitIds) {
      const value = stored.bests?.[id]
      if (Number.isFinite(value) && value > 0) p.bests[id] = value
    }
    if (p.cars.includes(stored.vehicle)) p.vehicle = stored.vehicle
    p.paintBy[p.vehicle] ??= p.paint
    p.paint = p.paintBy[p.vehicle]!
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
/** What the last `award` call paid and unlocked, for the results screen. */
export interface AwardReport {
  lines: { label: string; tokens: number }[]
  /** Challenges completed by this event (claimable in Challenges). */
  unlocked: AwardId[]
  /** True when this event had already been rewarded. */
  repeat: boolean
}
export let lastAward: AwardReport = { lines: [], unlocked: [], repeat: false }
export function award(
  p: Profile,
  event: string,
  rank: number,
  seconds: number,
  finished = true,
  stats?: RunStats,
) {
  if (p.lastEvent === event) {
    lastAward = { lines: [], unlocked: [], repeat: true }
    return 0
  }
  const lines: AwardReport['lines'] = []
  if (finished) {
    lines.push({ label: 'Finished the race', tokens: 20 })
    const podium = [30, 20, 10][rank - 1]
    if (podium) lines.push({ label: ['1st place', '2nd place', '3rd place'][rank - 1], tokens: podium })
    if (!p.completed.includes('debut')) lines.push({ label: 'First event bonus', tokens: 15 })
  }
  const before = [...p.completed]
  lastAward = { lines, unlocked: [], repeat: false }
  const tokens = lines.reduce((sum, line) => sum + line.tokens, 0)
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
  // Debut pays through the first-event bonus line; the rest are claimable.
  lastAward.unlocked = p.completed.filter((id) => !before.includes(id) && id !== 'debut')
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
  p.paintBy[p.vehicle] = index
  return true
}

/** Buys (if needed) and selects a car. Returns false when tokens fall short. */
export function selectVehicle(p: Profile, id: VehicleId) {
  if (!vehicleIds.includes(id)) return false
  if (!p.cars.includes(id)) {
    if (p.tokens < vehiclePrices[id]) return false
    p.tokens -= vehiclePrices[id]
    p.cars.push(id)
  }
  p.vehicle = id
  p.paint = p.paintBy[id] ?? 0
  return true
}

export const kitFor = (p: Profile, id: VehicleId): Kit => ({ ...(p.kits[id] ?? stock()) })

/** Buys (if needed) and fits a part on the current car. */
export function fitPart(p: Profile, part: Part) {
  if (!(part in parts)) return false
  if (!part.endsWith('01') && !p.parts.includes(part)) {
    if (p.tokens < partPrice(part)) return false
    p.tokens -= partPrice(part)
    p.parts.push(part)
  }
  const kit = kitFor(p, p.vehicle)
  kit[parts[part].slot] = part
  p.kits[p.vehicle] = kit
  return true
}

export function claim(p: Profile, id: AwardId) {
  const challenge = challenges.find((c) => c.id === id)
  if (!challenge || !p.completed.includes(id) || p.claimed.includes(id)) return false
  p.claimed.push(id)
  p.tokens += challenge.tokens
  return true
}
