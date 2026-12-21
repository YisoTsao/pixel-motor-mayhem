import * as T from 'three'
import { finishIndex, heading, hidden, line, spacing, trackPoint, widthScale } from '../../track'
import { hasKit, instancedMaterial, kitGeometry, type Placement } from '../kit'
import { buildings, roadSurface, waterLake } from '../layout'
import { forRoadNear } from '../terrain'
import { fbm, seeded } from '../noise'
import { features, lake, shrineAt, summitMetres, torii, zones } from '../sites/moonlit'
import { facing } from '../sites/facing'
import { gantry, hairpinBoards, lightPools, place, placeMany } from '../setpieces'
import type { DressContext } from '../setpieces'
import { clearOfPads, tinter } from './pinewood'
import type { Dress, ScatterContext } from './types'
// M14 Moonlit Pass / 月見峠 dressing on the real Mt. Haruna road, by zone
// (route data zones, world/sites/moonlitRoute.json):
//   summit  lakeside straight and the pass: road torii, shrine with stone
//           lanterns, lake torii, tea house, a few lamps at the start grid
//   mid     cherry slopes: sakura and cedar, dry-stone walls at the cuts
//   ladder  hairpins: chevrons on every tight bend, a warning sign before
//           each hairpin, curve mirrors and a lamp on the outside
//   foot    Ikaho: street lamps with light pools, vending machines, poles
// Guardrails run the whole course (guardrail.ts). Mobile budget: about 7k
// trees, 1.5k shrubs and 400 rocks as instanced chunks with far LODs,
// lamps and signs as one InstancedMesh per asset.

const n = line.length
/** Metres along the course at line index i (the run-up behind the start is negative). */
const metresAt = (i: number) => (i <= finishIndex + 40 ? i * spacing : -(n - i) * spacing)
const zoneAt = (i: number) => {
  const m = metresAt(i)
  for (const z of zones) if (m >= z.from && m < z.to) return z.id
  return m < 0 ? 'summit' : 'foot'
}
const indexAt = (metres: number) => Math.max(0, Math.min(finishIndex, Math.round(metres / spacing)))
/** Hairpin apexes (line index) from the route data. */
const hairpins = features.hairpins.map(indexAt)
// The nearest 10 m terrain vertex can be on the opposite side of a bend.
function clearRoad(x: number, z: number, radius: number) {
  let clear = true
  forRoadNear(x, z, 22, (distance, _, __, k) => {
    if (distance < 7 * widthScale(k / 2) + 1.3 + radius) clear = false
  })
  return clear
}
/** Distance (m) from the centreline to roadside furniture behind the rail. */
const furniture = (i: number) => 7 * widthScale(i) + 4.4

/** Whether line index i bends hard, and to which side. */
function bendAt(i: number) {
  let bend = heading((i + 3) % n) - heading((i - 3 + n) % n)
  bend = Math.atan2(Math.sin(bend), Math.cos(bend))
  return bend
}
/** Yaw that turns a kit asset's front (local +Z) toward the road at index i. */
function toRoad(i: number, x: number, z: number) {
  const c = trackPoint(i, 0)
  return Math.atan2(c.x - x, c.z - z)
}
const beside = (i: number, side: number, extra = 0) => {
  const p = trackPoint(i, side * (furniture(i) + extra))
  return { x: p.x, z: p.z, yaw: toRoad(i, p.x, p.z) }
}

export const moonlitDress: Dress = {
  railKind: () => 'steel',
  landmarks(ctx) {
    placeMany(ctx, buildings.map(([name, x, z, yaw]) => [name, x, z, yaw]))
    // ---- summit: the shrine at the pass, its lanterns, a road torii, the lake torii.
    const top = indexAt(summitMetres)
    const gate = place(ctx, 'torii_road', trackPoint(top - 6, 0).x, trackPoint(top - 6, 0).z, heading(top - 6), 0)
    gate.position.y = roadSurface(top - 6, 0) - 0.1
    for (let k = 0; k < 3; k++)
      for (const s of [-1, 1]) {
        const x = shrineAt[0] + Math.cos(shrineAt[2]) * s * 5 + Math.sin(shrineAt[2]) * (14 + k * 7),
          z = shrineAt[1] - Math.sin(shrineAt[2]) * s * 5 + Math.cos(shrineAt[2]) * (14 + k * 7)
        if (clearRoad(x, z, 1)) place(ctx, 'stone_lantern', x, z, shrineAt[2])
      }
    const lt = place(ctx, 'torii_lake', torii.x, torii.z, facing(torii.x, torii.z), 0)
    lt.position.y = lake.level
    gantry(ctx.art, 'vermilion')
    // ---- lamps: the start grid, every hairpin (outside) and the foot street.
    const lamps: [string, number, number, number][] = []
    const pools: { x: number; z: number; r: number; warm: number }[] = []
    const lamp = (i: number, side: number) => {
      const foot = beside(i, side, 0.6),
        head = trackPoint(i, side * (furniture(i) - 3.2))
      lamps.push(['lamp_post', foot.x, foot.z, Math.atan2(head.x - foot.x, head.z - foot.z) + Math.PI])
      pools.push({ x: head.x, z: head.z, r: 9, warm: 1 })
    }
    for (const i of [n - 20, n - 8, 6, 18]) lamp(i, i % 2 ? 1 : -1)
    for (const h of hairpins) lamp(h, bendAt(h) > 0 ? -1 : 1)
    const footStart = indexAt(zones[3].from)
    for (let i = footStart; i <= finishIndex; i += 6) lamp(i, (i - footStart) % 12 ? 1 : -1)
    placeMany(ctx, lamps)
    lightPools(ctx, pools)
    // ---- foot: vending machines and utility poles; a pair at the tea house.
    const vend: [string, number, number, number][] = [],
      poles: [string, number, number, number][] = []
    for (let i = footStart + 20; i < finishIndex; i += 70) {
      const v = beside(i, (i / 70) % 2 ? -1 : 1, 1.5)
      vend.push(['vending_pair', v.x, v.z, v.yaw])
    }
    const tv = beside(top + 22, 1, 2.5)
    vend.push(['vending_pair', tv.x, tv.z, tv.yaw])
    for (let i = footStart; i < finishIndex; i += 8) {
      const p = beside(i, bendAt(i) > 0 ? 1 : -1, 2.5)
      poles.push(['utility_pole', p.x, p.z, heading(i)])
    }
    placeMany(ctx, vend)
    placeMany(ctx, poles)
    // ---- curves: chevrons, hairpin warnings, curve mirrors, stone walls.
    if (hasKit('sign_chevron_l')) roadFurniture(ctx)
    else hairpinBoards(ctx.art)
  },
  scatter({ terrain, ground }: ScatterContext) {
    const rand = seeded(1401),
      tint = tinter(rand)
    const out: Placement[] = []
    const pick = (names: string[]) => names[Math.floor(rand() * names.length)]
    const forest: Record<string, string[]> = {
      summit: ['cedar_tall', 'cedar_mid', 'pine_red', 'tree_maple', 'cedar_young'],
      mid: ['tree_cherry', 'tree_cherry', 'cedar_mid', 'cedar_tall', 'tree_cherry', 'cedar_young'],
      ladder: ['cedar_tall', 'cedar_mid', 'cedar_mid', 'tree_maple', 'cedar_young', 'pine_red'],
      foot: ['cedar_mid', 'tree_maple', 'tree_bamboo', 'cedar_young', 'tree_cherry'],
    }
    // Trees in bands beside the road (denser near it, thinning out to 220 m),
    // capped for mobile.
    const TREES = 7000
    for (let i = 0; i < n && out.length < TREES; i += 2) {
      if (hidden(i) || metresAt(i) < -40) continue
      const zone = zoneAt(i)
      const kinds = forest[zone] ?? forest.ladder
      for (const side of [-1, 1])
        for (let k = 0; k < 3; k++) {
          const d = furniture(i) + 6 + Math.pow(rand(), 1.6) * 210
          const p = trackPoint(i, side * d)
          const px = p.x + (rand() - 0.5) * 8,
            pz = p.z + (rand() - 0.5) * 8
          if (terrain.roadDistance(px, pz) < furniture(i) + 4) continue
          if (waterLake(px, pz) < 1.12 || terrain.slope(px, pz) > 0.55 || !clearOfPads(px, pz, 7)) continue
          const grove = fbm(px / 90, pz / 90, 61)
          let density = 0.5 + Math.max(0, grove) * 1.1
          if (zone === 'summit' && waterLake(px, pz) < 1.6) density *= 0.15
          if (Math.hypot(px - shrineAt[0], pz - shrineAt[1]) < 32) density *= 0.1
          if (rand() > density) continue
          out.push({ name: pick(kinds), x: px, y: ground(px, pz) - 0.2, z: pz, yaw: rand() * 6.28, scale: 0.8 + rand() * 0.45, tint: tint() })
        }
    }
    // Bamboo grass, azaleas and ferns along the verges.
    let shrubs = 0
    for (let k = 0; k < 4000 && shrubs < 1500; k++) {
      const i = Math.floor(rand() * finishIndex),
        side = rand() < 0.5 ? -1 : 1,
        p = trackPoint(i, side * (furniture(i) + 1 + rand() * 22))
      if (terrain.roadDistance(p.x, p.z) < furniture(i) || terrain.slope(p.x, p.z) > 0.35 || waterLake(p.x, p.z) < 1.1) continue
      if (!clearOfPads(p.x, p.z, 2)) continue
      out.push({
        name: pick(['shrub_sasa', 'shrub_sasa', 'shrub_azalea', 'fern_big']),
        x: p.x,
        y: ground(p.x, p.z) - 0.1,
        z: p.z,
        yaw: rand() * 6.28,
        scale: 0.8 + rand() * 0.6,
        tint: tint(),
      })
      shrubs++
    }
    // Mossy rocks on the steep ground near the road.
    let rocks = 0
    for (let k = 0; k < 5000 && rocks < 400; k++) {
      const i = Math.floor(rand() * finishIndex),
        p = trackPoint(i, (rand() < 0.5 ? -1 : 1) * (furniture(i) + 2 + rand() * 60))
      if (terrain.roadDistance(p.x, p.z) < furniture(i) + 1 || waterLake(p.x, p.z) < 1.04 || !clearOfPads(p.x, p.z, 4)) continue
      if (terrain.slope(p.x, p.z) < 0.3 && rand() > 0.1) continue
      out.push({ name: pick(['rock_moss', 'rock_boulder', 'rock_slab']), x: p.x, y: ground(p.x, p.z) - 0.5, z: p.z, yaw: rand() * 6.28, scale: 0.7 + rand() })
      rocks++
    }
    return out.filter(p => clearRoad(p.x, p.z, (p.name.startsWith('rock_') ? 4 : 2) * p.scale))
  },
}

/**
 * Curve furniture (ENV_ART_012): chevron boards round every bend tighter
 * than 0.42 rad over ±3 points, a yellow warning sign about 60 m before
 * each hairpin, a curve mirror on the outside of each hairpin, and
 * dry-stone retaining walls at the foot of the cut banks (summit, mid and
 * ladder zones). Visual only: everything stands behind the rails.
 */
function roadFurniture(ctx: DressContext) {
  const chevrons: [string, number, number, number][] = [],
    warnings: [string, number, number, number][] = [],
    mirrors: [string, number, number, number][] = []
  for (let i = 0; i < finishIndex; i += 2) {
    const bend = bendAt(i)
    if (Math.abs(bend) < 0.42) continue
    const p = beside(i, bend > 0 ? -1 : 1)
    // Arrows point into the turn: a positive bend turns to the driver's left.
    chevrons.push([bend > 0 ? 'sign_chevron_l' : 'sign_chevron_r', p.x, p.z, p.yaw])
  }
  for (const h of hairpins) {
    const side = bendAt(h) > 0 ? -1 : 1
    const k = Math.max(0, h - Math.round(60 / spacing)),
      w = beside(k, -side)
    warnings.push(['sign_curve', w.x, w.z, w.yaw])
    const m = beside(h + 2, side, 1.2)
    if (hasKit('curve_mirror')) mirrors.push(['curve_mirror', m.x, m.z, m.yaw])
  }
  placeMany(ctx, chevrons)
  placeMany(ctx, warnings)
  placeMany(ctx, mirrors)
  if (!hasKit('wall_stone_jp')) return
  // Walls: one module per line point where the bank rises 3 m above the
  // road just behind the rail, stretched to the point spacing.
  const g = kitGeometry('wall_stone_jp')
  g.computeBoundingBox()
  const len = g.boundingBox!.max.x - g.boundingBox!.min.x
  const mats: T.Matrix4[] = []
  const q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0)
  for (let i = 0; i < finishIndex; i++) {
    if (zoneAt(i) === 'foot') continue
    for (const side of [-1, 1]) {
      const off = furniture(i) - 0.6
      const a = trackPoint(i, side * off),
        b = trackPoint(i + 1, side * off)
      const road = roadSurface(i, side * 6)
      const bank = Math.min(ctx.ground(a.x, a.z), ctx.ground(b.x, b.z))
      if (bank - road < 3) continue
      const mid = a.clone().add(b).multiplyScalar(0.5)
      q.setFromAxisAngle(up, toRoad(i, mid.x, mid.z))
      mats.push(new T.Matrix4().compose(new T.Vector3(mid.x, road - 0.3, mid.z), q, new T.Vector3((a.distanceTo(b) * 1.06) / len, 1, 1)))
    }
  }
  if (!mats.length) return
  const mesh = new T.InstancedMesh(g, instancedMaterial, mats.length)
  mats.forEach((m, k) => mesh.setMatrixAt(k, m))
  mesh.computeBoundingSphere()
  mesh.name = 'wall_stone_jp-many'
  ctx.art.add(mesh)
}
