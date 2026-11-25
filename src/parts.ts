export const slots = ['engine', 'tires', 'suspension', 'rear'] as const
export type Slot = (typeof slots)[number]
export const parts = {
  E01: { slot: 'engine', name: 'Stock motor' },
  E02: { slot: 'engine', name: 'Turbo motor' },
  E03: { slot: 'engine', name: 'Torque motor' },
  T01: { slot: 'tires', name: 'Street tires' },
  T02: { slot: 'tires', name: 'Drift tires' },
  T03: { slot: 'tires', name: 'Dirt tires' },
  S01: { slot: 'suspension', name: 'Stock springs' },
  S02: { slot: 'suspension', name: 'Low springs' },
  S03: { slot: 'suspension', name: 'Rally springs' },
  R01: { slot: 'rear', name: 'Stock tail' },
  R02: { slot: 'rear', name: 'Booster' },
  R03: { slot: 'rear', name: 'Stabilizer' },
} as const
export type Part = keyof typeof parts
export const stock = (): Record<Slot, Part> => ({
  engine: 'E01',
  tires: 'T01',
  suspension: 'S01',
  rear: 'R01',
})
export function modifiers(kit: ReturnType<typeof stock>) {
  return {
    speed:
      (kit.engine === 'E02' ? 1.12 : kit.engine === 'E03' ? 0.95 : 1) *
      (kit.rear === 'R03' ? 0.96 : 1),
    accel: (kit.engine === 'E03' ? 1.14 : 1) * (kit.suspension === 'S03' ? 0.95 : 1),
    steer: kit.engine === 'E02' ? 0.95 : 1,
    asphalt: kit.tires === 'T03' ? 0.95 : 1,
    offroad:
      (kit.tires === 'T03' ? 1.18 : 1) *
      (kit.suspension === 'S02' ? 0.9 : kit.suspension === 'S03' ? 1.1 : 1),
    grip: kit.suspension === 'S02' ? 1.12 : 1,
    ellipse: kit.tires === 'T02' ? 0.92 : 1,
    energy: kit.tires === 'T02' ? 1.25 : 1,
    boost: kit.rear === 'R02' ? 0.28 : 0.22,
    drain: kit.rear === 'R02' ? 1.15 : 1,
    yaw: kit.rear === 'R03' ? 1.2 : 1,
  }
}
const pool: Part[] = ['E02', 'E03', 'T02', 'T03', 'S02', 'S03', 'R02', 'R03']
export function drawParts(seed: number, lap: number) {
  const cards = pool.slice()
  let state = (seed + lap * 2654435761) >>> 0
  for (let i = cards.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const j = state % (i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards.slice(0, 3)
}
