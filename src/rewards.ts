import { levels, type Difficulty } from './difficulty'

// Race rewards (2026-12-17). Every race used to pay the same 20 tokens plus
// 30 / 20 / 10 for the podium, so a 75 s race at M01 earned about three times
// as much per minute as a five-minute race on the long circuits. Pay now
// follows the time a race takes, and each race pays a one-time bonus for its
// first podium, so trying another course is worth more than repeating one.

/**
 * Seconds the winner needs, from the eight-bot simulations (tests/pack.test.ts,
 * reports/*-pack.json), by raceKey. Retime a course when its road changes.
 */
export const parSeconds: Record<string, number> = {
  motorville: 75,
  'pinewood-1': 100,
  'harbor-1': 105,
  'caldera-1': 110,
  fjord: 131,
  pinewood: 290,
  harbor: 306,
  caldera: 317,
  // Fixed-length modes (hidden from the menus for now).
  crown: 150,
  checkpoint: 180,
  // Last car out: 20 s, then one knockout every 12 s (src/modes.ts).
  elimination: 92,
}
/** Countdown, cool-down and results around every race, s. */
export const overheadSeconds = 30
const finishPay = 20,
  podiumPay = [30, 20, 10]
/** One-time bonus for the first top-three finish of each race. */
export const firstPodiumBonus = 40
/** Races with a first-podium bonus. */
export const podiumRaces = Object.keys(parSeconds).filter((key) => !['crown', 'checkpoint', 'elimination'].includes(key))

const round5 = (n: number) => Math.round(n / 5) * 5
/**
 * Tokens for finishing and for 1st / 2nd / 3rd; M01 on Normal is the
 * 20 + 30 / 20 / 10 base. Harder opponents pay more (src/difficulty.ts).
 */
export function payout(key = 'motorville', level: Difficulty = 'normal') {
  const base = parSeconds.motorville + overheadSeconds,
    scale = (((parSeconds[key] ?? parSeconds.motorville) + overheadSeconds) / base) * levels[level].pay
  return { finish: round5(finishPay * scale), podium: podiumPay.map((n) => round5(n * scale)) }
}
