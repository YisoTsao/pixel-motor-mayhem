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
  // V2.0 shared looks (tools/vehicles/parts_v2.json), appended so saved kits
  // and performanceSlots keep their meaning; old saves read them as stock.
  'tireLook',
  'spoiler',
  'tips',
  'hood',
  'roof',
  'bodykit',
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
  // V2.0 shared parts (CAR_ART_009 / 010). Looks only: no effect on handling.
  M05: part('rims', 'Classic rims', 'Ten thin spokes.'),
  M06: part('rims', 'Five-spoke rims', 'Five broad silver spokes.'),
  M07: part('rims', 'Mesh rims', 'Cross-laced mesh.'),
  M08: part('rims', 'Rally rims', 'Dish with six holes.'),
  M09: part('rims', 'Turbine rims', 'Curved fan blades.'),
  M10: part('rims', 'Racing rims', 'Three yellow spokes.'),
  D05: part('decal', 'Diagonal rally', 'Slanted twin bars.'),
  D06: part('decal', 'Checker band', 'Checkers along the doors.'),
  D07: part('decal', 'Centre stripe', 'One wide stripe nose to tail.'),
  D08: part('decal', 'Triple accent', 'Three slanted flashes.'),
  Y01: part('tireLook', 'Stock tyres', "The car's own tyres."),
  Y02: part('tireLook', 'Slick look', 'Smooth tread.'),
  Y03: part('tireLook', 'Street look', 'Grooved road tread.'),
  Y04: part('tireLook', 'Rally look', 'Gravel blocks.'),
  Y05: part('tireLook', 'Off-road look', 'Tall mud blocks.'),
  Y06: part('tireLook', 'Whitewall look', 'Cream sidewall band.'),
  P01: part('spoiler', 'Stock spoiler', "The car's own wing."),
  P02: part('spoiler', 'Lip spoiler', 'Low lip on the tail.'),
  P03: part('spoiler', 'Sport wing', 'Mid wing on two posts.'),
  P04: part('spoiler', 'GT wing look', 'Tall swan-neck wing.'),
  P05: part('spoiler', 'Race wing', 'Big wing with end plates.'),
  Z01: part('tips', 'Stock tips', "The car's own tips."),
  Z02: part('tips', 'Single round', 'One big round tip.'),
  Z03: part('tips', 'Dual round', 'Two round tips.'),
  Z04: part('tips', 'Dual square', 'Two square tips.'),
  Z05: part('tips', 'Burnt titanium', 'Heat-blued tip.'),
  H01: part('hood', 'No scoop', 'Clean hood.'),
  H02: part('hood', 'Low scoop', 'Flat intake.'),
  H03: part('hood', 'High scoop', 'Tall red intake.'),
  H04: part('hood', 'Triple scoop', 'Three-mouth intake.'),
  U01: part('roof', 'Stock roof', "The car's own roof gear."),
  U02: part('roof', 'Rally lights', 'Four lamps on a bar.'),
  U03: part('roof', 'Roof rack', 'Tubular rack.'),
  U04: part('roof', 'Luggage', 'Rack with a strapped case.'),
  U05: part('roof', 'Surfboard', 'Board on two bars.'),
  U06: part('roof', 'Rubber duck', 'A very big duck.'),
  U07: part('roof', 'Lucky cat', 'Waving for luck.'),
  U08: part('roof', 'Shark fin', 'Grey dorsal fin.'),
  U09: part('roof', 'Party crown', 'Paper crown, not the race crown.'),
  U10: part('roof', 'Pixel alien', 'Voxel visitor.'),
  U11: part('roof', 'Clean roof', 'Takes the stock roof gear off.'),
  K01: part('bodykit', 'Stock body', 'Factory panels.'),
  K02: part('bodykit', 'Bull cowl hood', 'Cowl induction instead of the blower.'),
  K03: part('bodykit', 'Bull drag nose', 'Chrome drag bumper.'),
  K04: part('bodykit', 'Midnight carbon hood', 'Vented carbon hood.'),
  K05: part('bodykit', 'Midnight touge aero', 'Lip, skirts and diffuser.'),
  K06: part('bodykit', 'Fox bull bar', 'Tubular bar round the lamps.'),
  K07: part('bodykit', 'Fox mud kit', 'Mud flaps and a steel bumper.'),
  K08: part('bodykit', 'Phantom louvre deck', 'Full louvres, low lip.'),
  K09: part('bodykit', 'Phantom wide skirts', 'Skirts and canards.'),
  K10: part('bodykit', 'Devil velocity stacks', 'Eight chrome stacks.'),
  K11: part('bodykit', 'Devil cycle fenders', 'Fenders that steer.'),
  K12: part('bodykit', 'Sugar closed shop', 'Shutters down.'),
  K13: part('bodykit', 'Sugar sundae topper', 'Sundae with two cherries.'),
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
  tireLook: 'Y01',
  spoiler: 'P01',
  tips: 'Z01',
  hood: 'H01',
  roof: 'U01',
  bodykit: 'K01',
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
