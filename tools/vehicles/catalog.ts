// Writes src/vehicleCatalog.ts from the V2.0 blueprints and the derived
// chassis (tools/vehicles/chassis.generated.json), so the game reads the same
// numbers the Blender factory built the cars from. Run after blueprints.ts:
//   npx tsx tools/vehicles/blueprints.ts && npx tsx tools/vehicles/catalog.ts
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '../..')
const dir = join(import.meta.dirname, 'blueprints')
const derived = JSON.parse(readFileSync(join(import.meta.dirname, 'chassis.generated.json'), 'utf8')).chassis
const slugs: Record<string, string> = {
  V04: 'thunder-bull',
  V05: 'midnight-tofu',
  V06: 'alpine-fox',
  V07: 'neon-phantom',
  V11: 'hot-devil',
  V12: 'sugar-rush',
}
const r3 = (n: number) => Math.round(n * 1000) / 1000
const interp = (pts: [number, number][], z: number) => {
  const s = [...pts].sort((a, b) => a[0] - b[0])
  if (z <= s[0][0]) return s[0][1]
  for (let i = 1; i < s.length; i++)
    if (z <= s[i][0]) return s[i - 1][1] + ((s[i][1] - s[i - 1][1]) * (z - s[i - 1][0])) / (s[i][0] - s[i - 1][0])
  return s.at(-1)![1]
}
/** Exhaust tips as src/kitModel ExhaustSocket entries (one per tip), same
 * spread rule as tools/vehicles/factory/parts.py exhaust_tips. */
function tips(socket: { pos: number[]; dir?: number[]; r?: number; tips?: number; tipSpacing?: number }) {
  const [x, y, z] = socket.pos
  const d = socket.dir ?? [0, 0, -1]
  const flat = Math.hypot(d[0], d[2]) || 1
  const count = socket.tips ?? 1,
    gap = socket.tipSpacing ?? 0.15
  const side = Math.abs(d[2]) > 0.8 && Math.abs(x) > 0.6 && z > -1.6
  return Array.from({ length: count }, (_, i) => {
    const o = (i - (count - 1) / 2) * gap
    return { x: r3(side ? x : x + o), y: r3(y), z: r3(side ? z + o : z), dx: r3(d[0] / flat), dz: r3(d[2] / flat), r: socket.r ?? 0.05 }
  })
}

const compat = JSON.parse(readFileSync(join(import.meta.dirname, 'parts_v2.json'), 'utf8')).compatibility
/** Shop mount points of a V2.0 car (VEHICLE_COMPATIBILITY_SPEC §3). */
function mounts(b: { id: string; sockets: Record<string, { pos: number[]; accepts?: string[]; occupied?: string }>; dimensions: { width: number } }) {
  const limit = (compat.maxHeight[b.id] ?? {}) as Record<string, number>
  const s = b.sockets
  const spoiler = s.SpoilerSocket?.accepts?.includes('spoiler')
    ? { pos: s.SpoilerSocket.pos, span: r3(b.dimensions.width * 0.86), maxHeight: b.id === 'V11' ? 0.1 : 0.5 }
    : null
  const hood = s.HoodAccessorySocket
    ? { pos: s.HoodAccessorySocket.pos, maxHeight: limit.hood ?? 0.22, ...(s.HoodAccessorySocket.occupied ? { requires: 'K02' } : {}) }
    : null
  const roof = s.RoofAccessorySocket?.accepts?.includes('roof') ? { pos: s.RoofAccessorySocket.pos, maxHeight: limit.roof ?? 0.42 } : null
  return { spoiler, hood, roof }
}

const out: Record<string, unknown> = {}
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const b = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  const id: string = b.id
  const c = derived[id],
    d = b.dimensions,
    k = b.kitFrame,
    cp = b.cockpit,
    gh = b.profile.greenhouse
  const meta = join(root, 'public/assets/vehicles', `${slugs[id]}.json`)
  const art = existsSync(meta) ? JSON.parse(readFileSync(meta, 'utf8')).status : 'missing'
  const colour = (zone: string, fallback: string) => {
    const v = b.materials[zone]
    return typeof v === 'string' ? v : (v?.game ?? v?.sampled ?? fallback)
  }
  const cowl = gh ? gh.pillarA[0] : k.hoodBack
  const wheelY = r3(cp.eyeHeight - 0.47),
    wheelZ = r3(cp.eyeForward + 0.62)
  out[id] = {
    id,
    name: b.name,
    role: b.role,
    // Selectable once the car's art passed visual QA (Phase 5); blockouts stay in the lab.
    status: art === 'art-final' ? 'ready' : 'lab',
    chassis: {
      mass: b.physics.mass,
      target: r3(c.target),
      accel: r3(c.accel),
      brake: r3(c.brake),
      track: d.track,
      base: d.wheelbase,
      radius: b.wheels.rear.radius,
      com: b.physics.com,
      frequency: b.physics.frequency,
      damping: 0.85,
      rest: 0.32,
      travel: b.physics.travel,
      steering: r3(c.steering),
      stiffnessScale: 4,
      grip: b.physics.grip,
      offroad: r3(c.offroad),
      driftRearRelease: b.physics.drift.rearRelease,
      driftCarve: b.physics.drift.carve,
      ...(b.wheels.front.radius !== b.wheels.rear.radius ? { radiusFront: b.wheels.front.radius } : {}),
      ...(d.trackFront && d.trackFront !== d.track ? { trackFront: d.trackFront } : {}),
    },
    asset: `vehicles/${slugs[id]}.glb`,
    paintMaterials: [colour('paint', '#C63832'), colour('paint', '#C63832'), colour('paint', '#C63832')],
    tireWidth: b.wheels.rear.width,
    blurb: b.blurb ?? b.concept,
    cockpit: {
      eyeForward: cp.eyeForward,
      eyeHeight: cp.eyeHeight,
      aimDrop: 2.8,
      wheel: { y: wheelY, z: wheelZ, rake: -0.45, scale: 0.72 },
      // The car's own dash (GLB Interior node) shows in first person: the
      // cutaway starts 30 cm behind the windscreen foot and the V01 dash
      // boards stay off.
      hood: { minZ: r3(cowl - 0.3), maxY: r3(interp(b.profile.top, cowl) + 0.12) },
      dash: false,
    },
    sockets: ['engine', 'tires', 'suspension', 'rear'],
    art: {
      contract: 3,
      slug: slugs[id],
      status: art,
      master: b.master.sheet,
      paint: colour('paint', '#C63832'),
      paint2: colour('paint2', '#404044'),
      decal: colour('decal', '#F5E6C8'),
    },
    exhaust: Object.entries(b.sockets)
      .filter(([name]) => name.startsWith('ExhaustSocket'))
      .flatMap(([, s]) => tips(s as never)),
    kit: {
      engine: [r3(k.hood - 1.0), r3((k.hoodFront + k.hoodBack) / 2 - 1.3)],
      rear: [r3(k.deck - 1.02), r3(k.tail + 2.12)],
      fin: [0.46, 0.66, 0.85],
      body: { half: k.half, hood: k.hood, hoodFront: k.hoodFront, hoodBack: k.hoodBack, deck: k.deck, deckZ: k.deckZ, roof: k.roof, nose: k.nose, tail: k.tail, sill: k.sill },
      flags: { exposedEngine: !!k.exposedEngine || id === 'V04', engineDeck: !!k.engineDeck },
    },
    seat: { x: cp.seatX, hip: cp.hip, head: cp.head, hands: [r3(wheelY - 0.03), r3(wheelZ - 0.06)] },
    mounts: mounts(b),
    price: b.price,
  }
}
const body = JSON.stringify(out, null, 2)
const file = `// Generated by tools/vehicles/catalog.ts from tools/vehicles/blueprints/*.json
// and tools/vehicles/chassis.generated.json. Do not edit by hand.
export const catalog = ${body} as const
`
writeFileSync(join(root, 'src/vehicleCatalog.ts'), file)
console.log('wrote src/vehicleCatalog.ts:', Object.keys(out).join(' '))
