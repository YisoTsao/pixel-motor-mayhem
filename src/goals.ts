// The one next step the results screen offers (2026-12-17, plan item B4).
// Ordered by what helps the player most right now: tokens waiting to be
// collected, a car they can already afford, the podium bonus of this race,
// a harder field after a win, then the next race they have not yet podiumed.
import { challenges, vehiclePrices, type Profile } from './profile'
import { playableVehicles, type VehicleId } from './vehicles'
import { firstPodiumBonus, podiumRaces } from './rewards'
import { harder, type Difficulty } from './difficulty'
import { lapOptions, raceKey, visibleTrackIds, type TrackId } from './track'

export type Goal =
  | { kind: 'claim'; tokens: number }
  | { kind: 'buy'; car: VehicleId; price: number }
  | { kind: 'podium'; bonus: number }
  | { kind: 'harder'; level: Difficulty }
  | { kind: 'event'; track: TrackId; laps: number; bonus: number }
  | { kind: 'rematch' }

/** Races in the order a new player meets them: the short ones first. */
export const raceOrder = [
  ...visibleTrackIds.map((id) => [id, lapOptions(id)[0]] as const),
  ...visibleTrackIds.flatMap((id) => lapOptions(id).slice(1).map((laps) => [id, laps] as const)),
]

export function nextGoal(p: Profile, race: string | undefined, rank: number, finished: boolean): Goal {
  const waiting = challenges
    .filter((c) => p.completed.includes(c.id) && !p.claimed.includes(c.id))
    .reduce((sum, c) => sum + c.tokens, 0)
  if (waiting) return { kind: 'claim', tokens: waiting }
  const affordable = playableVehicles()
    .filter((id) => !p.cars.includes(id) && vehiclePrices[id] <= p.tokens)
    .sort((a, b) => vehiclePrices[a] - vehiclePrices[b])
  if (affordable.length) return { kind: 'buy', car: affordable[0], price: vehiclePrices[affordable[0]] }
  if (race && podiumRaces.includes(race) && !p.podiums.includes(race)) return { kind: 'podium', bonus: firstPodiumBonus }
  const level = harder(p.difficulty)
  if (finished && rank === 1 && level) return { kind: 'harder', level }
  const open = raceOrder.find(([id, laps]) => raceKey(id, laps) !== race && !p.podiums.includes(raceKey(id, laps)))
  if (open) return { kind: 'event', track: open[0], laps: open[1], bonus: firstPodiumBonus }
  return { kind: 'rematch' }
}
