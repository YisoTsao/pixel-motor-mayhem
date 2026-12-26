// P0-4, physics only (no picture, so whole races take seconds): eight cars race
// a course on the bot driver, then every barrier is rammed at full speed.
//   node --import ./tools/<track>-test-location.mjs --import tsx tools/qa/pack-sim.ts [seeds] [ram step]
// M01 needs no location import. LAPS=3 for the long race on the touring courses.
import R from '@dimforge/rapier3d-compat'
import { Euler, Quaternion, Scene } from 'three'
import { Car, createWorld, dt, idle } from '../../src/physics'
import { gridVehicle, type VehicleId } from '../../src/vehicles'
import { bounds, hidden, heading, line, nearby, offsetAt, roadHeight, route, trackId, trackPoint, trackSurface, world3d } from '../../src/track'
import { setupFixtures, setupLab } from '../../src/fixtures'
import { dressTrack } from '../../src/props'
import { worldScenery } from '../../src/world/scenery'
import { railOffsetAt } from '../../src/guardrail'
import { Entry } from '../../src/race'
import { botSkill } from '../../src/difficulty'
await R.init()
const seeds = Number(process.argv[2] ?? 1),
  ramStep = Number(process.argv[3] ?? 3)
function build() {
  const world = createWorld()
  if (world3d) worldScenery(new Scene(), world)
  else {
    setupFixtures(world)
    setupLab(new Scene(), world)
    dressTrack(new Scene(), world)
  }
  return world
}
/** Metres past the rail line on the car's side (negative: inside). */
function past(x: number, z: number) {
  const { index } = nearby(x, z),
    side = offsetAt(x, z, index)
  return { index, side, over: Math.abs(side) - Math.abs(railOffsetAt(index, Math.sign(side) || 1)) }
}
/** The two bodies really touch (not merely side by side). */
function leaning(a: Car, b: Car) {
  let hit = false
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) a.world.contactPair(a.body.collider(i), b.body.collider(j), (m) => {
        for (let k = 0; k < m.numContacts(); k++) hit ||= m.contactDist(k) < 0.01
      })
  return hit
}
function race(seed: number) {
  const world = build()
  const pack = Array.from({ length: 8 }, (_, i) => {
    const t = 1 - (4 + Math.floor(i / 2) * 5.5) / route.getLength(),
      p = route.getPointAt(t), v = route.getTangentAt(t), a = Math.atan2(v.x, v.z), off = i % 2 ? 2 : -2,
      x = p.x + off * Math.cos(a), z = p.z - off * Math.sin(a)
    const car = new Car(world, x, z, a, trackSurface, gridVehicle(i, 'V01'))
    car.reset(x, z, a, roadHeight(z, x))
    const e = new Entry(car, String(i), (i % 2 ? 1 : -1) * (1.4 + i * 0.12))
    e.grid = i
    e.seed = seed
    e.skill = i ? botSkill('easy', (i + seed) % 7 + 1) : 0.97
    return e
  })
  const out = { seed, finished: 0, time: 0, resets: [] as string[], outside: {} as Record<string, string>, maxStill: 0, touching: 0, packed: 0, longestPush: 0 }
  const still = Array(8).fill(0),
    push = new Map<string, number>()
  const limit = Math.max(260, Math.ceil((route.getLength() * 3) / 20)) * 60
  for (let i = 0; i < limit; i++) {
    for (const e of pack) e.car.step(i < 180 ? idle() : e.drive(process.env.SOLO === '1' ? [] : pack))
    world.step()
    let near = 0
    pack.forEach((e, k) => {
      if (i > 180) e.update((i - 180) * dt)
      const p = e.car.body.translation()
      if (i > 180 && e.needsRecovery(true, p.y < -3 || Math.abs(p.x) > bounds.x || Math.abs(p.z) > bounds.z, true)) {
        out.resets.push(`${((i - 180) * dt).toFixed(1)}s ${e.car.vehicleId}#${k}@${e.index}`)
        e.reset(pack)
      }
      const w = past(p.x, p.z)
      if (w.over > 0.8) out.outside[k] ??= `${((i - 180) * dt).toFixed(1)}s @${w.index} side ${w.side.toFixed(1)}`
      still[k] = i > 360 && !e.finish && Math.abs(e.car.speed) < 1 ? still[k] + dt : 0
      out.maxStill = Math.max(out.maxStill, still[k])
      for (let j = k + 1; j < 8; j++) {
        const q = pack[j].car.body.translation(),
          key = k + '-' + j
        if (i > 180 && !e.finish && !pack[j].finish && Math.hypot(p.x - q.x, p.z - q.z) < 5.5 && leaning(e.car, pack[j].car)) {
          near++
          push.set(key, (push.get(key) ?? 0) + dt)
          out.longestPush = Math.max(out.longestPush, push.get(key)!)
        } else push.set(key, 0)
      }
    })
    if (near) out.touching += dt
    if (near >= 3) out.packed += dt
    out.time = (i - 180) * dt
    if (pack.every((e) => e.finish)) break
  }
  out.finished = pack.filter((e) => e.finish).length
  world.free()
  for (const k of ['maxStill', 'touching', 'packed', 'longestPush', 'time'] as const) out[k] = +out[k].toFixed(1)
  return out
}
/** Full speed into the barrier along the whole course, both sides, four angles.
 *  `kept`: slowest speed after the hit as a share of the speed before it, per angle. */
function ram(id: VehicleId) {
  const world = build(),
    through: string[] = [],
    kept: Record<number, number[]> = {}
  let hits = 0,
    worst = -Infinity
  const car = new Car(world, 0, 0, 0, trackSurface, id)
  const trace = process.env.TRACE?.split(',').map(Number)
  for (let i = 0; i < line.length; i += ramStep) {
    if (hidden(i)) continue
    for (const side of [-1, 1])
      for (const degrees of [12, 25, 55, 90]) {
        const from = trackPoint(i, 0),
          yaw = heading(i) + (side * degrees * Math.PI) / 180
        car.reset(from.x, from.z, yaw, roadHeight(from.z, from.x))
        car.freeze = 0
        for (let c = 0; c < car.body.numColliders(); c++) car.body.collider(c).setCollisionGroups(0x0002ffff)
        const v = car.config.target * 1.3
        // Start along the slope, as a car that drove here would be.
        const rise = (roadHeight(from.z + Math.cos(yaw) * 2, from.x + Math.sin(yaw) * 2) - roadHeight(from.z - Math.cos(yaw) * 2, from.x - Math.sin(yaw) * 2)) / 4,
          pitch = Math.atan(rise),
          turn = new Quaternion().setFromEuler(new Euler(-pitch, yaw, 0, 'YXZ'))
        car.body.setRotation(turn, true)
        car.body.setLinvel({ x: Math.sin(yaw) * v * Math.cos(pitch), y: v * Math.sin(pitch), z: Math.cos(yaw) * v * Math.cos(pitch) }, true)
        let over = -Infinity,
          slowest = v
        for (let k = 0; k < 90; k++) {
          car.step({ ...idle(), gas: 1, boost: true })
          world.step()
          const p = car.body.translation(),
            w = past(p.x, p.z)
          over = Math.max(over, w.over)
          slowest = Math.min(slowest, Math.hypot(car.body.linvel().x, car.body.linvel().z))
          // TRACE=index,side,degrees prints one run.
          if (trace?.[0] === i && trace[1] === side && trace[2] === degrees)
            console.log(k, 'over', w.over.toFixed(2), 'at', w.index, 'height', (p.y - roadHeight(p.z, p.x)).toFixed(2), 'speed', car.speed.toFixed(1))
          if (over > 2.5) break
        }
        hits++
        ;(kept[degrees] ??= []).push(slowest / v)
        worst = Math.max(worst, over)
        if (over > 0.8) through.push(`${i}:${side > 0 ? 'R' : 'L'}${degrees} +${over.toFixed(1)}m`)
      }
  }
  world.free()
  return { car: id, hits, worst: +worst.toFixed(2), through, kept: Object.fromEntries(Object.entries(kept).map(([a, k]) => [a, +(k.reduce((x, y) => x + y) / k.length).toFixed(2)])) }
}
const only = process.env.ONLY
if (only !== 'ram') for (let s = 0; s < seeds; s++) console.log(trackId, 'race', JSON.stringify(race(s)))
if (only !== 'race') for (const id of ['V01', 'V03'] as const) console.log(trackId, 'ram', JSON.stringify(ram(id)))
