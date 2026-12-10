// Garage parts. Every slot has a free stock part (xx01) and three upgrades.
// Performance slots feed `modifiers`, which physics.ts reads; look slots
// (rims, underglow, decals) only change the model. The original twelve parts
// keep their ids and numbers: pit lanes still draw from that first pool.
export const slots = [
  'engine',
  'intake',
  'exhaust',
  'gearbox',
  'tires',
  'suspension',
  'brakes',
  'rear',
  'nitro',
  'weight',
  'rims',
  'neon',
  'decal',
] as const
export type Slot = (typeof slots)[number]
/** Slots that change handling; the rest are cosmetic. */
export const performanceSlots: readonly Slot[] = slots.slice(0, 10)

export interface Modifiers {
  /** Top speed multiplier. */
  speed: number
  accel: number
  steer: number
  /** Asphalt top-speed multiplier (dirt tyres give a little up). */
  asphalt: number
  offroad: number
  grip: number
  /** Longitudinal share of the friction ellipse (drift tyres slide sooner). */
  ellipse: number
  /** Drift turbo charge multiplier. */
  energy: number
  /** Extra top speed while boosting. */
  boost: number
  /** Turbo drain multiplier. */
  drain: number
  yaw: number
  /** Brake force multiplier. */
  brake: number
}
type Effect = Partial<Modifiers>
interface PartDef {
  slot: Slot
  name: string
  /** One line for the shop card. */
  note: string
  effect: Effect
}
const part = (slot: Slot, name: string, note: string, effect: Effect = {}): PartDef => ({
  slot,
  name,
  note,
  effect,
})
export const parts = {
  E01: part('engine', 'Stock motor', 'Factory tune.'),
  E02: part('engine', 'Turbo motor', 'Higher top speed, heavier nose.', {
    speed: 1.12,
    steer: 0.95,
  }),
  E03: part('engine', 'Torque motor', 'Punchy launch, lower top end.', {
    speed: 0.95,
    accel: 1.14,
  }),
  E04: part('engine', 'Race V8', 'Big power everywhere, drinks turbo.', {
    speed: 1.08,
    accel: 1.08,
    drain: 1.1,
  }),
  I01: part('intake', 'Stock intake', 'Factory air box.'),
  I02: part('intake', 'Cold-air intake', 'A little more pull.', { accel: 1.04 }),
  I03: part('intake', 'Twin turbo', 'Top-end rush.', { speed: 1.05, accel: 1.03 }),
  I04: part('intake', 'Supercharger', 'Instant shove off corners.', { accel: 1.1, speed: 0.99 }),
  X01: part('exhaust', 'Stock muffler', 'Quiet and legal.'),
  X02: part('exhaust', 'Sport exhaust', 'Freer flow.', { speed: 1.02, accel: 1.02 }),
  X03: part('exhaust', 'Straight pipe', 'Loud. Charges turbo while sliding.', {
    accel: 1.04,
    energy: 1.1,
  }),
  X04: part('exhaust', 'Side pipes', 'Top speed and a bigger drift charge.', {
    speed: 1.03,
    energy: 1.15,
    steer: 0.98,
  }),
  G01: part('gearbox', 'Stock gearbox', 'Factory ratios.'),
  G02: part('gearbox', 'Close-ratio box', 'Quicker launch, shorter legs.', {
    accel: 1.08,
    speed: 0.98,
  }),
  G03: part('gearbox', 'Long-ratio box', 'Built for long straights.', { speed: 1.06, accel: 0.95 }),
  G04: part('gearbox', 'Sequential box', 'Fast shifts, no compromise.', {
    speed: 1.03,
    accel: 1.05,
  }),
  T01: part('tires', 'Street tires', 'All-round rubber.'),
  T02: part('tires', 'Drift tires', 'Slides early, charges turbo fast.', {
    ellipse: 0.92,
    energy: 1.25,
  }),
  T03: part('tires', 'Dirt tires', 'Off-road bite, slower on tarmac.', {
    asphalt: 0.95,
    offroad: 1.18,
  }),
  T04: part('tires', 'Racing slicks', 'Maximum tarmac grip, hopeless off it.', {
    grip: 1.08,
    offroad: 0.88,
  }),
  S01: part('suspension', 'Stock springs', 'Factory ride.'),
  S02: part('suspension', 'Low springs', 'Corner grip, scrapes on dirt.', {
    grip: 1.12,
    offroad: 0.9,
  }),
  S03: part('suspension', 'Rally springs', 'Soaks up dirt, softer launch.', {
    offroad: 1.1,
    accel: 0.95,
  }),
  S04: part('suspension', 'Coilovers', 'Adjustable: sharper turn-in.', { grip: 1.06, steer: 1.04 }),
  B01: part('brakes', 'Stock brakes', 'Factory pads.'),
  B02: part('brakes', 'Sport pads', 'Bite harder.', { brake: 1.12 }),
  B03: part('brakes', 'Big brake kit', 'Six-pot calipers.', { brake: 1.25 }),
  B04: part('brakes', 'Carbon-ceramic', 'Late braking, sharper corners.', {
    brake: 1.35,
    steer: 1.02,
  }),
  R01: part('rear', 'Stock tail', 'Factory tail.'),
  R02: part('rear', 'Booster', 'Stronger turbo, drains faster.', { boost: 0.06, drain: 1.15 }),
  R03: part('rear', 'Stabilizer', 'Snappier yaw, a little drag.', { speed: 0.96, yaw: 1.2 }),
  R04: part('rear', 'GT wing', 'Downforce for fast bends.', { grip: 1.05, speed: 0.98, yaw: 1.08 }),
  N01: part('nitro', 'Stock bottle', 'Factory turbo tank.'),
  N02: part('nitro', 'Big bottle', 'Turbo lasts longer.', { drain: 0.82 }),
  N03: part('nitro', 'Hot nitrous', 'Harder kick, burns quicker.', { boost: 0.05, drain: 1.1 }),
  N04: part('nitro', 'Twin bottles', 'More kick and more time.', { boost: 0.03, drain: 0.9 }),
  W01: part('weight', 'Stock body', 'Factory trim.'),
  W02: part('weight', 'Bucket seats', 'Lighter cabin.', { accel: 1.03 }),
  W03: part('weight', 'Carbon panels', 'Lighter hood and roof.', { accel: 1.05, steer: 1.03 }),
  W04: part('weight', 'Stripped shell', 'Race-only interior.', {
    accel: 1.07,
    steer: 1.05,
    brake: 1.04,
  }),
  M01: part('rims', 'Stock rims', 'Factory steel.'),
  M02: part('rims', 'Chrome rims', 'Mirror shine.'),
  M03: part('rims', 'Gold rims', 'Podium gold.'),
  M04: part('rims', 'Black spokes', 'Stealth look.'),
  L01: part('neon', 'No underglow', 'Clean underside.'),
  L02: part('neon', 'Cyan underglow', 'Cool blue glow.'),
  L03: part('neon', 'Magenta underglow', 'Arcade pink glow.'),
  L04: part('neon', 'Lime underglow', 'Toxic green glow.'),
  D01: part('decal', 'Plain paint', 'No decals.'),
  D02: part('decal', 'Racing stripes', 'Twin stripes nose to tail.'),
  D03: part('decal', 'Flames', 'Hot-rod flames on the flanks.'),
  D04: part('decal', 'Race number', 'Hood roundel with a number.'),
} as const satisfies Record<string, PartDef>
export type Part = keyof typeof parts
export const stock = (): Record<Slot, Part> => ({
  engine: 'E01',
  intake: 'I01',
  exhaust: 'X01',
  gearbox: 'G01',
  tires: 'T01',
  suspension: 'S01',
  brakes: 'B01',
  rear: 'R01',
  nitro: 'N01',
  weight: 'W01',
  rims: 'M01',
  neon: 'L01',
  decal: 'D01',
})
export const partsIn = (slot: Slot) =>
  (Object.keys(parts) as Part[]).filter((id) => parts[id].slot === slot)
const base: Modifiers = {
  speed: 1,
  accel: 1,
  steer: 1,
  asphalt: 1,
  offroad: 1,
  grip: 1,
  ellipse: 1,
  energy: 1,
  boost: 0.22,
  drain: 1,
  yaw: 1,
  brake: 1,
}
/** Combined handling factors of a kit: products, except boost which adds. */
export function modifiers(kit: Partial<Record<Slot, Part>>): Modifiers {
  const m = { ...base }
  for (const slot of slots) {
    const id = kit[slot]
    if (!id) continue
    const effect: Effect = parts[id].effect
    for (const [key, value] of Object.entries(effect) as [keyof Modifiers, number][])
      m[key] = key === 'boost' ? m[key] + value : m[key] * value
  }
  return m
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

/** Readable effect lines of a part from its real modifiers (pit cards, shop). */
const effectNames: Partial<Record<keyof Modifiers, string>> = {
  speed: 'Top speed',
  accel: 'Acceleration',
  asphalt: 'Tarmac speed',
  offroad: 'Off-road',
  grip: 'Grip',
  energy: 'Turbo charge',
  boost: 'Turbo power',
  drain: 'Turbo drain',
  yaw: 'Turn-in',
  brake: 'Braking',
}
export function effectLines(id: Part) {
  const effect = parts[id].effect as Partial<Record<keyof Modifiers, number>>
  const out: { label: string; percent: number; good: boolean }[] = []
  for (const [key, value] of Object.entries(effect) as [keyof Modifiers, number][]) {
    const label = effectNames[key]
    if (!label || value === undefined) continue
    // Boost adds to the base 0.22; the rest multiply.
    const percent = Math.round((key === 'boost' ? value / base.boost : value - 1) * 100)
    if (!percent) continue
    out.push({ label, percent, good: key === 'drain' ? percent < 0 : percent > 0 })
  }
  return out
}
