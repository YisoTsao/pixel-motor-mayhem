import { platform } from './platform'
import { fits } from './partsV2'
import { parts, performanceSlots, slots, stock, type Part } from './parts'
import { firstPodiumBonus, payout, podiumRaces } from './rewards'
import { isDifficulty, type Difficulty } from './difficulty'
import { awardById, awardIds, markKeys, newMarks, newStats, record, refresh, statKeys, type AwardId, type MarkKey, type RunStats, type StatKey } from './achievements'
import { trackIds } from './track'
import { playableVehicles, vehicle, vehicleIds, type VehicleId } from './vehicles'
export type Kit = ReturnType<typeof stock>
/**
 * Garage tokens to unlock each car. Four tiers (2026-12-18, about 3,600 in all,
 * two to two and a half hours of podiums): starter 0, club 150-250, pro
 * 450-550, elite 700-800. V2.0 cars carry their price in their blueprint.
 */
export const vehiclePrices = Object.fromEntries(
  vehicleIds.map((id) => [id, ({ V01: 0, V02: 150, V03: 200 } as Partial<Record<VehicleId, number>>)[id] ?? vehicle(id).price ?? 0]),
) as Record<VehicleId, number>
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
    : parts[part].slot === 'bodykit'
      ? 60 // car-specific body panels (VEHICLE_CUSTOMIZATION_SPEC §2)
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
  // V2.0 (CAR_ART_010 swatches); indices 0-9 never change (saves store them).
  'Arctic white',
  'Mint',
  'Rally blue',
  'Charcoal',
  'Neon magenta',
  'Bubblegum',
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
  '#ebe6e0',
  '#7dc689',
  '#27679d',
  '#343434',
  '#a32fa6',
  '#e2617a',
]
// Club awards live in src/achievements.ts; `challenges` keeps the old name.
export { awards as challenges, type AwardId, type RunStats } from './achievements'
export interface Profile {
  version: 1
  completed: AwardId[]
  claimed: AwardId[]
  driftSeconds: number
  crownBest: number
  lapBest: number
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
  /** Second paint per two-tone V2.0 car (index into paints; absent = factory). */
  paint2By: Partial<Record<VehicleId, number>>
  /** Performance parts bought in the garage (shared by every car). */
  parts: Part[]
  /** Fitted performance setup per car. */
  kits: Partial<Record<VehicleId, Kit>>
  /** Grand Prix bests on the touring courses by raceKey, s (three-lap races keep the plain course id). */
  bests: Record<string, number>
  /** Races (raceKey) whose first-podium bonus has been paid. */
  podiums: string[]
  /** Opponent level for every race; new players start on Easy. */
  difficulty: Difficulty
  /** Time trial leaderboard by raceKey: the five fastest runs, s. */
  trials: Record<string, number[]>
  /** Best time trial medal by raceKey (1 bronze … 3 gold); each paid once. */
  medals: Record<string, number>
  /** Lifetime counters for the club awards (src/achievements.ts). */
  stats: Record<StatKey, number>
  /** Race keys finished / won / won on Hard, and cars that won a Grand Prix. */
  marks: Record<MarkKey, string[]>
}
const circuitIds = ['pinewood', 'harbor', 'caldera', 'moonlit', 'fjord', 'pinewood-1', 'harbor-1', 'caldera-1']
export const newProfile = (): Profile => ({
  version: 1,
  completed: [],
  claimed: [],
  driftSeconds: 0,
  crownBest: 0,
  lapBest: 0,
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
  paint2By: {},
  parts: [],
  kits: {},
  bests: {},
  podiums: [],
  difficulty: 'easy',
  trials: {},
  medals: {},
  stats: newStats(),
  marks: newMarks(),
})
export const profileKey = 'motorville.profile.1'
const key = profileKey
export function readProfile(): Profile {
  const p = newProfile()
  try {
    const stored = JSON.parse(platform.storage.getItem(key) ?? 'null')
    if (!stored) {
      p.best = Math.max(0, Number(platform.storage.getItem('pmm.v1.best')) || 0)
      return p
    }
    if (stored.version !== 1) return p
    // Saves from before the levels raced the field that is now Normal.
    p.difficulty = isDifficulty(stored.difficulty) ? stored.difficulty : 'normal'
    for (const k of [
      'tokens',
      'wins',
      'races',
      'best',
      'driftSeconds',
      'crownBest',
      'lapBest',
    ] as const)
      if (Number.isFinite(stored[k]) && stored[k] >= 0) p[k] = stored[k]
    for (const key of ['completed', 'claimed'] as const)
      if (Array.isArray(stored[key])) p[key] = awardIds.filter((id) => stored[key].includes(id))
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
      const paint2 = stored.paint2By?.[id]
      if (vehicle(id).art && p.unlocked.includes(paint2)) p.paint2By[id] = paint2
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
        // A look that no longer fits this car goes back to stock (bought parts stay owned).
        for (const slot of slots) if (!fits(fitted[slot], id, fitted)) fitted[slot] = stock()[slot]
        p.kits[id] = fitted
      }
    }
    for (const id of circuitIds) {
      const value = stored.bests?.[id]
      if (Number.isFinite(value) && value > 0) p.bests[id] = value
    }
    for (const id of podiumRaces) {
      const runs = stored.trials?.[id]
      if (Array.isArray(runs)) {
        const clean = runs.filter((v: unknown) => typeof v === 'number' && v > 0 && Number.isFinite(v))
        if (clean.length) p.trials[id] = clean.sort((a: number, b: number) => a - b).slice(0, 5)
      }
      const medal = stored.medals?.[id]
      if (Number.isInteger(medal) && medal >= 1 && medal <= 3) p.medals[id] = medal
    }
    // Award counters (2026-12-19). Older saves start from what they kept.
    if (stored.stats && typeof stored.stats === 'object') {
      for (const k of statKeys) if (Number.isFinite(stored.stats[k]) && stored.stats[k] >= 0) p.stats[k] = stored.stats[k]
    } else {
      p.stats.finishes = p.races
      p.stats.podiums = p.wins
    }
    const races = new Set<string>(trackIds.flatMap((id) => [id, id + '-1']))
    for (const k of markKeys) {
      const list = stored.marks?.[k]
      if (Array.isArray(list))
        p.marks[k] = [...new Set<string>(list.filter((v: unknown) => typeof v === 'string' && (k === 'carWins' ? vehicleIds.includes(v as VehicleId) : races.has(v))))]
    }
    if (Array.isArray(stored.podiums)) p.podiums = podiumRaces.filter((id) => stored.podiums.includes(id))
    if (p.cars.includes(stored.vehicle)) p.vehicle = stored.vehicle
    p.paintBy[p.vehicle] ??= p.paint
    p.paint = p.paintBy[p.vehicle]!
  } catch {
    /* A blocked or damaged local store still allows a session. */
  }
  // Counting awards already reached (older saves, new awards) become claimable.
  refresh(p)
  return p
}
export function saveProfile(p: Profile) {
  // Garage awards (cars, paints, parts) complete on the save after a purchase.
  refresh(p)
  try {
    platform.storage.setItem(key, JSON.stringify(p))
    return platform.storage.level !== 'none'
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
/**
 * Pays an event once. `race` is its key in the reward table (src/rewards.ts);
 * without one it pays the M01 base and no first-podium bonus.
 */
export function award(
  p: Profile,
  event: string,
  rank: number,
  seconds: number,
  finished = true,
  stats?: RunStats,
  race?: string,
  /**
   * Time trials pay no place (rank 0) but their medal lines; an elimination
   * pays the finish line for the share of the race the car lasted.
   */
  extra: { lines?: AwardReport['lines']; share?: number; level?: Difficulty } = {},
) {
  if (p.lastEvent === event) {
    lastAward = { lines: [], unlocked: [], repeat: true }
    return 0
  }
  const lines: AwardReport['lines'] = []
  if (finished) {
    const pay = payout(race, extra.level ?? p.difficulty)
    const share = Math.max(0, Math.min(1, extra.share ?? 1))
    lines.push({ label: 'Finished the race', tokens: Math.max(5, Math.round((pay.finish * share) / 5) * 5) })
    const podium = pay.podium[rank - 1]
    if (podium) lines.push({ label: ['1st place', '2nd place', '3rd place'][rank - 1], tokens: podium })
    if (podium && race && podiumRaces.includes(race) && !p.podiums.includes(race)) {
      p.podiums.push(race)
      lines.push({ label: 'First podium in this race', tokens: firstPodiumBonus })
    }
    if (extra.lines) lines.push(...extra.lines)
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
    }
  }
  const level = extra.level ?? p.difficulty
  record(p, stats, rank, finished, level, tokens)
  refresh(
    p,
    { run: stats, rank, finished, level },
    finished && stats ? { comeback: stats.comeback, clean: stats.clean, crown: stats.crownSeconds >= 20 } : {},
  )
  p.lastEvent = event
  // Debut pays through the first-event bonus line; the rest are claimable.
  lastAward.unlocked = p.completed.filter((id) => !before.includes(id) && id !== 'debut')
  return tokens
}
/** Shop (V4.1): buys a finish without painting any car. False if short or invalid. */
export function unlockPaint(p: Profile, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= paints.length) return false
  if (p.unlocked.includes(index)) return true
  if (p.tokens < 30) return false
  p.tokens -= 30
  p.unlocked.push(index)
  return true
}
/** Garage: paints an owned car with an owned finish (no purchase). */
export function paintCar(p: Profile, id: VehicleId, index: number) {
  if (!p.cars.includes(id) || !p.unlocked.includes(index)) return false
  p.paintBy[id] = index
  if (p.vehicle === id) p.paint = index
  return true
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

/** Second paint of a two-tone car: any unlocked finish, no extra cost. */
export function equip2(p: Profile, index: number) {
  if (!vehicle(p.vehicle).art || !p.unlocked.includes(index)) return false
  if (index === 0) delete p.paint2By[p.vehicle]
  else p.paint2By[p.vehicle] = index
  return true
}

/** Buys (if needed) and selects a car. Returns false when tokens fall short. */
export function selectVehicle(p: Profile, id: VehicleId) {
  // Lab cars (status 'lab') cannot be bought or picked yet.
  if (!playableVehicles().includes(id)) return false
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

/** Shop (V4.1): buys a car without making it the race car. */
export function buyVehicle(p: Profile, id: VehicleId) {
  if (!playableVehicles().includes(id)) return false
  if (p.cars.includes(id)) return true
  if (p.tokens < vehiclePrices[id]) return false
  p.tokens -= vehiclePrices[id]
  p.cars.push(id)
  return true
}
/** Shop (V4.1): buys a part for the shared inventory without fitting it. */
export function buyPart(p: Profile, part: Part) {
  if (!(part in parts)) return false
  if (part.endsWith('01') || p.parts.includes(part)) return true
  if (p.tokens < partPrice(part)) return false
  p.tokens -= partPrice(part)
  p.parts.push(part)
  return true
}
/** Garage: fits an owned part on an owned car (never buys). */
export function installPart(p: Profile, id: VehicleId, part: Part) {
  if (!(part in parts) || !p.cars.includes(id)) return false
  if (!part.endsWith('01') && !p.parts.includes(part)) return false
  if (!fits(part, id, kitFor(p, id))) return false
  const kit = kitFor(p, id)
  kit[parts[part].slot] = part
  p.kits[id] = kit
  return true
}

/** Buys (if needed) and fits a part on the current car. */
export function fitPart(p: Profile, part: Part) {
  if (!(part in parts)) return false
  // Looks need a mount on this car (VEHICLE_COMPATIBILITY_SPEC §2).
  if (!fits(part, p.vehicle, kitFor(p, p.vehicle))) return false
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
  const challenge = awardById.get(id)
  if (!challenge || !p.completed.includes(id) || p.claimed.includes(id)) return false
  p.claimed.push(id)
  p.tokens += challenge.tokens
  p.stats.earned += challenge.tokens
  return true
}
