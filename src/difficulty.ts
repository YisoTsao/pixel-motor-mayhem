// Three opponent levels (2026-12-17). A level only changes what the bots
// bring to the start: their pace on the shared plan and how many garage
// upgrades they roll. Nothing changes during a race: no rubber band, no
// catch-up boost, no slowdown when the player falls behind.
export const difficulties = ['easy', 'normal', 'hard'] as const
export type Difficulty = (typeof difficulties)[number]
export const levels: Record<Difficulty, {
  label: string
  /** Bot pace, slowest to fastest share of the pace plan (src/race.ts). */
  skill: readonly [number, number]
  /** Chance that a bot fits an upgrade in each performance slot. */
  upgrades: number
  /** Multiplies the finish and place tokens (src/rewards.ts). */
  pay: number
}> = {
  easy: { label: 'Easy', skill: [0.84, 0.91], upgrades: 0.25, pay: 0.8 },
  // The pre-2026-12-17 grid: 92–100 %, an upgrade in 55 % of the slots.
  normal: { label: 'Normal', skill: [0.92, 1], upgrades: 0.55, pay: 1 },
  // Bots never run past 100 % of the plan: faster cars come from their parts.
  hard: { label: 'Hard', skill: [0.97, 1], upgrades: 0.85, pay: 1.25 },
}
/** Pace of bot `i` (1–7); the grid order mixes fast and slow cars. */
export function botSkill(level: Difficulty, i: number) {
  const [low, high] = levels[level].skill
  return low + ((high - low) * ((i * 5) % 8)) / 7
}
export const harder = (level: Difficulty): Difficulty | undefined => difficulties[difficulties.indexOf(level) + 1]
export const isDifficulty = (value: unknown): value is Difficulty => difficulties.includes(value as Difficulty)
