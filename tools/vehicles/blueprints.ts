// Vehicle Expansion V2.0, Phase 1: validates the blueprints in
// tools/vehicles/blueprints/ and turns their 1-99 UI scores into chassis
// values, then scores those chassis back with the garage formulas
// (src/main.ts rawStats) so the round trip shows the mapping is honest.
// Existing cars V01-V03 are scored with the same scale; their chassis are
// not changed. Writes tools/vehicles/chassis.generated.json.
// Usage: npx tsx tools/vehicles/blueprints.ts
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parts } from '../../src/parts'
import { catalog } from '../../src/vehicleCatalog'
import { vehicleIds, vehicles } from '../../src/vehicles'

const dir = join(import.meta.dirname, 'blueprints')
interface Wheel { radius: number; width: number }
interface Blueprint {
  schema: string
  id: string
  name: string
  dimensions: { length: number; width: number; roof: number; wheelbase: number; track: number; trackFront?: number; nose: number; tail: number; sill: number }
  wheels: { front: Wheel; rear: Wheel }
  sockets: Record<string, { pos: [number, number, number]; dir?: number[] }>
  kitFrame: Record<string, number | boolean>
  scores: Record<Stat, number>
  physics: { mass: number; com: number; grip: number; frequency: number; travel: number; drift: { rearRelease: number; carve: number } }
  price: number
  budget: Record<'lod0' | 'lod1' | 'lod2', [number, number]>
}
type Stat = 'speed' | 'accel' | 'handling' | 'braking' | 'offroad' | 'nitro'
const stats: Stat[] = ['speed', 'accel', 'handling', 'braking', 'offroad', 'nitro']

/**
 * Score -> raw garage value, linear. Anchors: V01 top speed 151 km/h = 80,
 * V03 launch 9.25 m/s2 = 85, V03 handling 1.27 = 88, today's shared 16 m/s2
 * brake = 60, V02 off-road 1.22 = 92, today's stock turbo (x1.22 for 3 s) = 50.
 * Keeps the new cars' top speeds inside 39-44 m/s, the range the tracks, AI
 * lines and pit timings were tuned for (V01-V03: 37-42 m/s).
 */
export const scale: Record<Stat, { base: number; per: number; unit: string }> = {
  speed: { base: 119.2, per: 0.4, unit: 'km/h' },
  accel: { base: 5.5, per: 0.044, unit: 'm/s2' },
  handling: { base: 0.55, per: 0.0082, unit: 'steering x grip' },
  braking: { base: 10, per: 0.1, unit: 'm/s2' },
  offroad: { base: 0.62, per: 0.0065, unit: 'x' },
  nitro: { base: 0.97, per: 0.005, unit: '(1+boost) x seconds / 3' },
}
const raw = (s: Stat, score: number) => scale[s].base + scale[s].per * score
/**
 * Nitro stays shared (user 2026-12-11): +0.22 for at most 3 s at 30 energy/s.
 * scores.nitro is kept as the spec's target but not turned into physics.
 */
const stockNitro = { nitroBoost: 0.22, nitroSeconds: 3, nitroDrain: 1 }
const score = (s: Stat, value: number) => (value - scale[s].base) / scale[s].per

/** Energy drain per second at drain 1 (src/physics.ts) and the old 3 s cap. */
const drainPerSecond = 30
const nitroIndex = (boost: number, seconds: number, drain: number) =>
  ((1 + boost) * Math.min(seconds, 100 / (drainPerSecond * drain))) / 3

interface Derived {
  target: number
  accel: number
  steering: number
  grip: number
  brake: number
  offroad: number
  nitroBoost: number
  nitroSeconds: number
  nitroDrain: number
}
function derive(b: Blueprint): Derived {
  const s = b.scores
  return {
    target: raw('speed', s.speed) / 3.6,
    accel: raw('accel', s.accel),
    grip: b.physics.grip,
    steering: raw('handling', s.handling) / b.physics.grip,
    brake: raw('braking', s.braking),
    offroad: raw('offroad', s.offroad),
    ...stockNitro,
  }
}
/** Garage stat values from chassis, stock kit (src/main.ts rawStats + nitro index). */
function measure(c: Derived): Record<Stat, number> {
  return {
    speed: c.target * 3.6,
    accel: c.accel,
    handling: c.steering * c.grip,
    braking: c.brake,
    offroad: c.offroad,
    nitro: nitroIndex(c.nitroBoost, c.nitroSeconds, c.nitroDrain),
  }
}

const errors: string[] = []
const fail = (id: string, msg: string) => errors.push(`${id}: ${msg}`)
const blueprints = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Blueprint)

for (const b of blueprints) {
  const d = b.dimensions,
    { front, rear } = b.wheels
  if (b.schema !== 'pmm.vehicle-blueprint/1') fail(b.id, 'schema')
  // The catalog cars come from these blueprints; any other car with the id is a clash.
  if ((vehicleIds as string[]).includes(b.id) && !(b.id in catalog)) fail(b.id, 'id already used in src/vehicles.ts')
  if (blueprints.filter((o) => o.id === b.id).length > 1) fail(b.id, 'duplicate blueprint id')
  for (const s of stats)
    if (!(b.scores[s] >= 1 && b.scores[s] <= 99)) fail(b.id, `score ${s} outside 1-99`)
  if (Math.abs(d.nose - d.tail - d.length) > 0.06) fail(b.id, `nose-tail ${(d.nose - d.tail).toFixed(2)} != length ${d.length}`)
  // Wheels inside the body length, with the arch clearance in front of/behind the tyre.
  if (d.wheelbase / 2 + front.radius > d.nose) fail(b.id, 'front tyre sticks out past the nose')
  if (d.wheelbase / 2 + rear.radius > -d.tail) fail(b.id, 'rear tyre sticks out past the tail')
  // Tyre outer face vs body width (flares may cover up to 2 cm proud).
  for (const [axle, w, track] of [['front', front, d.trackFront ?? d.track], ['rear', rear, d.track]] as const) {
    const outer = track / 2 + w.width / 2
    if (outer > d.width / 2 + 0.02) fail(b.id, `${axle} tyre outer ${outer.toFixed(2)} beyond half width ${d.width / 2}`)
  }
  if (d.sill < 0.2) fail(b.id, 'sill below 0.2 m scrapes on kerbs')
  for (const [name, socket] of Object.entries(b.sockets)) {
    const [x, y, z] = socket.pos
    if (Math.abs(x) > d.width / 2 + 0.05 || y < 0 || y > 3.2 || z > d.nose + 0.1 || z < d.tail - 0.1)
      fail(b.id, `socket ${name} outside the body box`)
    if (socket.dir && Math.abs(Math.hypot(...socket.dir) - 1) > 0.02) fail(b.id, `socket ${name} dir not unit`)
  }
  const { lod0, lod1, lod2 } = b.budget
  if (!(lod0[0] >= 8000 && lod0[1] <= 20000 && lod1[1] <= 10000 && lod2[1] <= 4000 && lod2[1] < lod1[0] * 1.01 + 1 && lod1[1] < lod0[0] * 1.3))
    fail(b.id, 'triangle budget outside the V2.0 ranges or LODs overlap')
}

// New part ids must not collide with src/parts.ts.
const v2 = JSON.parse(readFileSync(join(import.meta.dirname, 'parts_v2.json'), 'utf8'))
const newIds = [...Object.keys(v2.parts), ...Object.keys(v2.liveryAppend).filter((k) => /^[A-Z]\d\d$/.test(k))]
for (const id of newIds) if (id in parts) fail('parts_v2', `${id} already exists in src/parts.ts`)
for (const id of newIds) if (newIds.filter((o) => o === id).length > 1) fail('parts_v2', `${id} listed twice`)
for (const [id, p] of Object.entries(v2.parts) as [string, { compatibleVehicleIds?: string[] }][])
  for (const car of p.compatibleVehicleIds ?? [])
    if (!blueprints.some((b) => b.id === car) && !(vehicleIds as string[]).includes(car)) fail('parts_v2', `${id} names unknown car ${car}`)

// Score table: new cars (target -> derived -> measured) and existing cars (measured only).
const rows: { id: string; name: string; price: number; scores: Record<Stat, number>; measured: Record<Stat, number> }[] = []
const generated: Record<string, Derived & Blueprint['physics'] & { track: number; base: number; radius: number }> = {}
for (const b of blueprints.sort((a, c) => a.id.localeCompare(c.id))) {
  const c = derive(b),
    m = measure(c)
  for (const s of stats) {
    if (s === 'nitro') continue
    const back = score(s, m[s])
    if (Math.abs(back - b.scores[s]) > 0.5) fail(b.id, `${s} round trip ${back.toFixed(1)} != ${b.scores[s]}`)
  }
  // The table shows what the car really does: nitro is the shared stock value.
  rows.push({ id: b.id, name: b.name, price: b.price, scores: { ...b.scores, nitro: Math.round(score('nitro', m.nitro)) }, measured: m })
  generated[b.id] = { ...b.physics, ...c, track: b.dimensions.track, base: b.dimensions.wheelbase, radius: b.wheels.rear.radius }
}
const existingPrice: Record<string, number> = { V01: 0, V02: 80, V03: 120 }
for (const id of vehicleIds.filter((v) => !(v in catalog))) {
  const c = vehicles[id].chassis
  const m = measure({ ...c, ...stockNitro })
  rows.push({
    id,
    name: vehicles[id].name,
    price: existingPrice[id],
    scores: Object.fromEntries(stats.map((s) => [s, Math.round(score(s, m[s]))])) as Record<Stat, number>,
    measured: m,
  })
}
rows.sort((a, b) => a.id.localeCompare(b.id))

/** Race weight: speed and launch decide most tarmac races; off-road is a minority of surface. */
const weight: Record<Stat, number> = { speed: 0.3, accel: 0.25, handling: 0.2, braking: 0.1, offroad: 0.05, nitro: 0.1 }
const fmt = (n: number, d = 1) => n.toFixed(d)
console.log('| ID | Car | Speed | Accel | Handling | Brake | Off-road | Nitro | Sum | Race index | Price | Races @20/35/50 |')
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
for (const r of rows) {
  const sum = stats.reduce((t, s) => t + r.scores[s], 0),
    index = stats.reduce((t, s) => t + weight[s] * r.scores[s], 0),
    races = [20, 35, 50].map((t) => Math.ceil(r.price / t)).join(' / ')
  const cell = (s: Stat) => `${r.scores[s]} (${fmt(r.measured[s], s === 'speed' ? 0 : 2)})`
  console.log(`| ${r.id} | ${r.name} | ${stats.map(cell).join(' | ')} | ${sum} | ${fmt(index)} | ${r.price} | ${races} |`)
}
console.log('\nDerived chassis (new cars):')
for (const [id, c] of Object.entries(generated))
  console.log(
    `${id}: target ${fmt(c.target, 2)} m/s, accel ${fmt(c.accel, 2)}, steering ${fmt(c.steering, 3)}, grip ${c.grip}, brake ${fmt(c.brake, 1)}, offroad ${fmt(c.offroad, 3)}, mass ${c.mass}, com ${c.com}, drift ${c.drift.rearRelease}/${c.drift.carve}`,
  )
writeFileSync(join(import.meta.dirname, 'chassis.generated.json'), JSON.stringify({ note: 'Generated by tools/vehicles/blueprints.ts; Phase 4 copies these into src/vehicles.ts.', scale, chassis: generated }, null, 1) + '\n')
if (errors.length) {
  console.error('\nFAIL\n' + errors.join('\n'))
  process.exit(1)
}
console.log(`\nPASS: ${blueprints.length} blueprints, ${newIds.length} new part ids, round trip within 0.5 score (nitro shared, not derived)`)
