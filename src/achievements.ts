// Club awards (achievements), 2026-12-19, user: "做大做多這個系統".
// The five original challenges keep their ids, so saved progress and claims
// carry over. Every award pays once, claimed by hand in Club › Challenges.
// Awards read the profile (counters, sets) or one finished event (RunStats);
// docs/ACHIEVEMENTS.md lists them all with the exact conditions.
import type { Difficulty } from './difficulty'
import { parts, performanceSlots } from './parts'
import { podiumRaces } from './rewards'
import { visibleTrackIds } from './track'
import { playableVehicles } from './vehicles'
import { paints, type Profile } from './profile'

/** One finished (or abandoned) event, as main.ts measured it. */
export interface RunStats {
  driftSeconds: number
  comeback: boolean
  shortcut: boolean
  clean: boolean
  crownSeconds: number
  bestLap: number
  /** Event kind: Grand Prix, time trial, elimination, checkpoint, crown. */
  mode?: 'GP' | 'TT' | 'EL' | 'CP' | 'CC'
  /** Race key (src/track.ts raceKey): course id, `-1` for one-lap sprints. */
  key?: string
  perfectStart?: boolean
  /** Times the nitro was fired. */
  nitro?: number
  /** Places gained on the road. */
  passes?: number
  pits?: number
  /** Distance driven, m. */
  meters?: number
  /** Never behind first place after the opening 10 s. */
  led?: boolean
  /** Ran last (8th) at some point after the start. */
  wasLast?: boolean
  /** Time trial: beat an earlier best run. */
  improved?: boolean
  /** Elimination: seconds before going out (or the full race). */
  survived?: number
}

/** Lifetime counters kept for the awards. */
export const statKeys = [
  'finishes',
  'podiums',
  'nitro',
  'perfect',
  'passes',
  'pits',
  'meters',
  'earned',
  'trials',
  'elWins',
] as const
export type StatKey = (typeof statKeys)[number]
/** Race keys finished, won (Grand Prix) and won on Hard; cars that won. */
export const markKeys = ['finished', 'won', 'hardWon', 'carWins'] as const
export type MarkKey = (typeof markKeys)[number]

export type AwardCategory = 'career' | 'skill' | 'courses' | 'trial' | 'elimination' | 'garage'
export const awardCategories: readonly { id: AwardCategory; title: string }[] = [
  { id: 'career', title: 'Career' },
  { id: 'skill', title: 'Driving skill' },
  { id: 'courses', title: 'Courses' },
  { id: 'trial', title: 'Time Trial' },
  { id: 'elimination', title: 'Elimination' },
  { id: 'garage', title: 'Garage' },
]

interface Context {
  p: Profile
  run?: RunStats
  rank: number
  finished: boolean
  level: Difficulty
}
export interface Award {
  id: string
  category: AwardCategory
  title: string
  text: string
  tokens: number
  /** Shown as "???" until earned. */
  secret?: boolean
  /** Not listed until earned (its mode is hidden from the menus). */
  hidden?: boolean
  /** [have, need] for awards that count toward a target. */
  progress?: (p: Profile) => readonly [number, number]
  /** Earned by one event. */
  event?: (c: Context) => boolean
}

const course = (key: string) => key.replace(/-1$/, '')
const courses = (keys: readonly string[]) => new Set(keys.map(course))
const count = (keys: readonly string[], of: readonly string[]) => of.filter((k) => keys.includes(k)).length
const stat = (key: StatKey) => (p: Profile) => p.stats[key]
const tier = (read: (p: Profile) => number, need: number) => (p: Profile) => [Math.min(read(p), need), need] as const
/** Three-lap races on the long circuits (pit stops). */
export const enduranceRaces = podiumRaces.filter((k) => !k.endsWith('-1') && k !== 'motorville' && k !== 'fjord')
const ownedParts = (p: Profile) => p.parts.length
const allParts = () => Object.keys(parts).filter((id) => !id.endsWith('01')).length
const gp = (c: Context) => c.finished && c.run?.mode === 'GP'
const gpWin = (c: Context) => gp(c) && c.rank === 1
const winAt = (id: string, title: string, name: string): Award => ({
  id: 'win-' + id,
  category: 'courses',
  title,
  text: `Win a Grand Prix at ${name}.`,
  tokens: 20,
  progress: (p) => [p.marks.won.some((k) => course(k) === id) ? 1 : 0, 1],
})

export const awards: readonly Award[] = [
  // Career
  { id: 'debut', category: 'career', title: 'Club debut', text: 'Finish your first event.', tokens: 15 },
  { id: 'finish-10', category: 'career', title: 'Regular', text: 'Finish 10 events.', tokens: 20, progress: tier(stat('finishes'), 10) },
  { id: 'finish-50', category: 'career', title: 'Season pass', text: 'Finish 50 events.', tokens: 50, progress: tier(stat('finishes'), 50) },
  { id: 'finish-150', category: 'career', title: 'Fairground fixture', text: 'Finish 150 events.', tokens: 100, progress: tier(stat('finishes'), 150) },
  { id: 'win-1', category: 'career', title: 'First trophy', text: 'Win a race.', tokens: 20, progress: tier((p) => p.wins, 1) },
  { id: 'win-10', category: 'career', title: 'Trophy shelf', text: 'Win 10 races.', tokens: 50, progress: tier((p) => p.wins, 10) },
  { id: 'win-50', category: 'career', title: 'Trophy room', text: 'Win 50 races.', tokens: 120, progress: tier((p) => p.wins, 50) },
  { id: 'podium-25', category: 'career', title: 'Champagne regular', text: 'Finish in the top three 25 times.', tokens: 50, progress: tier(stat('podiums'), 25) },
  { id: 'km-25', category: 'career', title: 'Sunday driver', text: 'Drive 25 km in races.', tokens: 20, progress: tier((p) => Math.floor(p.stats.meters / 1000), 25) },
  { id: 'km-100', category: 'career', title: 'Road tripper', text: 'Drive 100 km in races.', tokens: 50, progress: tier((p) => Math.floor(p.stats.meters / 1000), 100) },
  { id: 'km-400', category: 'career', title: 'Million-mile smile', text: 'Drive 400 km in races.', tokens: 120, progress: tier((p) => Math.floor(p.stats.meters / 1000), 400) },
  { id: 'earn-1000', category: 'career', title: 'Piggy bank', text: 'Earn 1,000 tokens.', tokens: 30, progress: tier(stat('earned'), 1000) },
  { id: 'earn-5000', category: 'career', title: 'Token tycoon', text: 'Earn 5,000 tokens.', tokens: 100, progress: tier(stat('earned'), 5000) },

  // Driving skill
  { id: 'drift', category: 'skill', title: 'Sideways club', text: 'Score five seconds of drifting across finished events.', tokens: 20, progress: tier((p) => Math.floor(p.driftSeconds), 5) },
  { id: 'drift-300', category: 'skill', title: 'Tyre smoke artist', text: 'Score five minutes of drifting across finished events.', tokens: 50, progress: tier((p) => Math.floor(p.driftSeconds), 300) },
  { id: 'drift-race', category: 'skill', title: 'Smoke show', text: 'Drift for 15 seconds in one finished event.', tokens: 30, event: (c) => c.finished && (c.run?.driftSeconds ?? 0) >= 15 },
  { id: 'nitro-10', category: 'skill', title: 'Fizz pop', text: 'Fire the nitro 10 times.', tokens: 15, progress: tier(stat('nitro'), 10) },
  { id: 'nitro-100', category: 'skill', title: 'Soda fountain', text: 'Fire the nitro 100 times.', tokens: 50, progress: tier(stat('nitro'), 100) },
  { id: 'perfect', category: 'skill', title: 'Green light', text: 'Get a perfect start.', tokens: 20, progress: tier(stat('perfect'), 1) },
  { id: 'perfect-10', category: 'skill', title: 'Reflex king', text: 'Get 10 perfect starts.', tokens: 40, progress: tier(stat('perfect'), 10) },
  { id: 'pass-50', category: 'skill', title: 'Coming through', text: 'Gain 50 places on the road.', tokens: 30, progress: tier(stat('passes'), 50) },
  { id: 'pass-250', category: 'skill', title: 'Overtake express', text: 'Gain 250 places on the road.', tokens: 60, progress: tier(stat('passes'), 250) },
  { id: 'comeback', category: 'skill', title: 'Back in contention', text: 'Climb from seventh or eighth into the top three.', tokens: 30 },
  { id: 'last-to-first', category: 'skill', title: 'Last to first', text: 'Win a Grand Prix after running last.', tokens: 60, secret: true, event: (c) => gpWin(c) && !!c.run?.wasLast },
  { id: 'wire', category: 'skill', title: 'Lights to flag', text: 'Win a Grand Prix without leaving first place after the opening 10 seconds.', tokens: 40, secret: true, event: (c) => gpWin(c) && !!c.run?.led },
  { id: 'no-nitro', category: 'skill', title: 'Flat soda', text: 'Win a Grand Prix without firing the nitro.', tokens: 40, secret: true, event: (c) => gpWin(c) && c.run?.nitro === 0 },
  { id: 'clean', category: 'skill', title: 'Clean run', text: 'Finish a Grand Prix without resetting.', tokens: 25 },
  { id: 'clean-win-hard', category: 'skill', title: 'Spotless', text: 'Win a Grand Prix on Hard without resetting.', tokens: 50, event: (c) => gpWin(c) && c.level === 'hard' && !!c.run?.clean },
  { id: 'pit', category: 'skill', title: 'Pit crew pal', text: 'Make a pit stop.', tokens: 15, progress: tier(stat('pits'), 1) },
  { id: 'crown', category: 'skill', title: 'Fairground royalty', text: 'Hold the crown for twenty seconds in one event.', tokens: 25, hidden: true },

  // Courses
  { id: 'tour', category: 'courses', title: 'Grand tour', text: 'Finish a Grand Prix on every course.', tokens: 40, progress: (p) => [courses(p.marks.finished).size, visibleTrackIds.length] },
  { id: 'endurance', category: 'courses', title: 'Long haul', text: 'Finish a three-lap endurance race.', tokens: 30, progress: (p) => [Math.min(1, count(p.marks.finished, enduranceRaces)), 1] },
  { id: 'endurance-all', category: 'courses', title: 'Iron driver', text: 'Finish all three endurance races.', tokens: 60, progress: (p) => [count(p.marks.finished, enduranceRaces), enduranceRaces.length] },
  winAt('motorville', 'King of Motorville', 'Motorville Fairgrounds'),
  winAt('pinewood', 'Pine cone crown', 'Pinewood Summit'),
  winAt('harbor', 'Harbor master', 'Saltwater Harbor'),
  winAt('caldera', 'Lava lord', 'Emberfall Caldera'),
  winAt('fjord', 'Aurora ace', 'Aurora Fjord'),
  { id: 'podium-all', category: 'courses', title: 'Podium collector', text: 'Finish in the top three in every race (each course and length).', tokens: 80, progress: (p) => [count(p.podiums, podiumRaces), podiumRaces.length] },
  { id: 'win-all', category: 'courses', title: 'Grand slam', text: 'Win every race (each course and length).', tokens: 150, progress: (p) => [count(p.marks.won, podiumRaces), podiumRaces.length] },
  { id: 'win-normal', category: 'courses', title: 'Step up', text: 'Win a Grand Prix on Normal or Hard.', tokens: 20, event: (c) => gpWin(c) && c.level !== 'easy' },
  { id: 'win-hard', category: 'courses', title: 'Hard as nails', text: 'Win a Grand Prix on Hard.', tokens: 40, progress: (p) => [Math.min(1, p.marks.hardWon.length), 1] },
  { id: 'hard-all', category: 'courses', title: 'Fairground legend', text: 'Win a Grand Prix on Hard on every course.', tokens: 150, progress: (p) => [courses(p.marks.hardWon).size, visibleTrackIds.length] },

  // Time trial
  { id: 'tt-first', category: 'trial', title: 'On the clock', text: 'Finish a time trial.', tokens: 10, progress: tier(stat('trials'), 1) },
  { id: 'tt-improve', category: 'trial', title: 'Beat the ghost', text: 'Beat your best time trial run on a course.', tokens: 20, event: (c) => c.finished && c.run?.mode === 'TT' && !!c.run.improved },
  { id: 'tt-gold', category: 'trial', title: 'Gold standard', text: 'Win a gold medal.', tokens: 30, progress: (p) => [Math.min(1, Object.values(p.medals).filter((m) => m >= 3).length), 1] },
  { id: 'tt-medals', category: 'trial', title: 'Medal rack', text: 'Win a medal on every course.', tokens: 40, progress: (p) => [Object.values(p.medals).filter((m) => m >= 1).length, visibleTrackIds.length] },
  { id: 'tt-gold-all', category: 'trial', title: 'Stopwatch master', text: 'Win a gold medal on every course.', tokens: 120, progress: (p) => [Object.values(p.medals).filter((m) => m >= 3).length, visibleTrackIds.length] },

  // Elimination
  { id: 'el-survive', category: 'elimination', title: 'Still standing', text: 'Last 60 seconds in an elimination.', tokens: 15, event: (c) => c.run?.mode === 'EL' && (c.run.survived ?? 0) >= 60 },
  { id: 'el-win', category: 'elimination', title: 'Last car out', text: 'Win an elimination.', tokens: 30, progress: tier(stat('elWins'), 1) },
  { id: 'el-win-5', category: 'elimination', title: 'Untouchable', text: 'Win 5 eliminations.', tokens: 60, progress: tier(stat('elWins'), 5) },

  // Garage
  { id: 'car-2', category: 'garage', title: 'Two-car garage', text: 'Own a second car.', tokens: 20, progress: tier((p) => p.cars.length, 2) },
  { id: 'car-all', category: 'garage', title: 'Full garage', text: 'Own every car.', tokens: 60, progress: (p) => [playableVehicles().filter((id) => p.cars.includes(id)).length, playableVehicles().length] },
  { id: 'car-wins', category: 'garage', title: 'Any car will do', text: 'Win a Grand Prix with every car.', tokens: 60, progress: (p) => [playableVehicles().filter((id) => p.marks.carWins.includes(id)).length, playableVehicles().length] },
  { id: 'paint-1', category: 'garage', title: 'Fresh coat', text: 'Buy a paint.', tokens: 10, progress: tier((p) => p.unlocked.length - 1, 1) },
  { id: 'paint-all', category: 'garage', title: 'Rainbow road', text: 'Collect every paint.', tokens: 80, progress: (p) => [p.unlocked.length, paints.length] },
  { id: 'part-1', category: 'garage', title: 'Wrench time', text: 'Buy a part.', tokens: 10, progress: tier(ownedParts, 1) },
  { id: 'part-10', category: 'garage', title: 'Parts bin', text: 'Own 10 parts.', tokens: 30, progress: tier(ownedParts, 10) },
  { id: 'part-all', category: 'garage', title: 'Catalogue complete', text: 'Own every part.', tokens: 150, progress: (p) => [ownedParts(p), allParts()] },
  { id: 'race-part', category: 'garage', title: 'Race spec', text: 'Fit a race-grade (level 4) performance part.', tokens: 20, progress: (p) => [Object.values(p.kits).some((kit) => kit && performanceSlots.some((s) => kit[s].endsWith('04'))) ? 1 : 0, 1] },
]
export type AwardId = string
export const awardById = new Map(awards.map((a) => [a.id, a]))
export const awardIds = awards.map((a) => a.id)

export const newStats = (): Record<StatKey, number> => Object.fromEntries(statKeys.map((k) => [k, 0])) as Record<StatKey, number>
export const newMarks = (): Record<MarkKey, string[]> => ({ finished: [], won: [], hardWon: [], carWins: [] })

/** Adds one event to the lifetime counters and sets. */
export function record(p: Profile, run: RunStats | undefined, rank: number, finished: boolean, level: Difficulty, tokens: number) {
  const s = p.stats,
    m = p.marks
  s.earned += tokens
  if (!run) {
    if (finished) s.finishes++
    return
  }
  s.nitro += run.nitro ?? 0
  s.passes += run.passes ?? 0
  s.pits += run.pits ?? 0
  s.meters += Math.max(0, run.meters ?? 0)
  if (run.perfectStart) s.perfect++
  if (!finished) return
  s.finishes++
  if (rank >= 1 && rank <= 3) s.podiums++
  const add = (list: string[], v?: string) => v && !list.includes(v) && list.push(v)
  if (run.mode === 'TT') s.trials++
  if (run.mode === 'EL' && rank === 1) s.elWins++
  if (run.mode === 'GP') {
    add(m.finished, run.key)
    if (rank === 1) {
      add(m.won, run.key)
      if (level === 'hard') add(m.hardWon, run.key)
      add(m.carWins, p.vehicle)
    }
  }
}

/**
 * Marks every award whose condition now holds. Old one-event flags (comeback,
 * clean, crown) are passed in `flags`. Returns the ids completed by this call.
 */
export function refresh(p: Profile, c?: Omit<Context, 'p'>, flags: Partial<Record<string, boolean>> = {}) {
  const fresh: string[] = []
  for (const a of awards) {
    if (p.completed.includes(a.id)) continue
    let done = !!flags[a.id]
    if (!done && a.progress) {
      const [have, need] = a.progress(p)
      done = need > 0 && have >= need
    }
    if (!done && a.event && c) done = a.event({ p, ...c })
    if (done) {
      p.completed.push(a.id)
      fresh.push(a.id)
    }
  }
  return fresh
}
