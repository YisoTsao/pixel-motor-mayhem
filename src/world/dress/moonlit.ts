import * as T from 'three'
import { heading, line, nearby, trackPoint } from '../../track'
import { hasKit, instancedMaterial, kitGeometry, type Placement } from '../kit'
import { bridgeSpan, buildings, inSpan, riverAt, roadSurface, sectionAt, tunnelSpan, waterLake } from '../layout'
import { fbm, seeded } from '../noise'
import { crater, dome, shrineAt, torii, town, westPeak } from '../sites/moonlit'
import { facing } from '../sites/facing'
import {
  gantry,
  grandstand,
  hairpinBoards,
  lightPools,
  massif,
  place,
  placeBridge,
  placeMany,
  tunnel,
} from '../setpieces'
import { clearOfPads, tinter } from './pinewood'
import type { Dress, ScatterContext } from './types'
import type { DressContext } from '../setpieces'
// M14 Moonlit Pass dressing: the lake torii and the shrine, the road torii
// at the Shrine Gate, sodium street lamps along the summit, the hairpins and
// the climb, lantern posts down the onsen street, vending machines, curve
// mirrors on the hairpins, utility poles, steam over the baths, the
// vermilion bridge, the concrete tunnel portal, far peaks. Scatter is a
// dense sugi cedar forest with red pines on the ridges, red maples by the
// shrine and the town, bamboo groves by the river.

/** Whether line index i bends hard (hairpin), and to which side. */
function bendAt(i: number) {
  const n = line.length
  let bend = heading((i + 2) % n) - heading((i - 2 + n) % n)
  bend = Math.atan2(Math.sin(bend), Math.cos(bend))
  return bend
}

/** Lit stretches: summit, Shrine Gate, hairpins, town, climb ends. */
const litSections = new Set([1, 2, 3, 6, 8])

export const moonlitDress: Dress = {
  railKind: (i) => {
    if (inSpan(i, [tunnelSpan[0] - 3, tunnelSpan[1] + 3]) || inSpan(i, [bridgeSpan[0] - 2, bridgeSpan[1] + 2])) return 'concrete'
    return sectionAt(i).id === 6 ? 'wood' : 'steel'
  },
  landmarks(ctx) {
    placeMany(ctx, buildings.map(([name, x, z, yaw]) => [name, x, z, yaw]))
    const n = line.length
    // Lake torii standing in the water off the shrine, facing the road.
    const gate = place(ctx, 'torii_lake', torii.x, torii.z, facing(torii.x, torii.z), 0)
    gate.position.y = crater.level
    // Shrine approach: stone lanterns in pairs.
    for (let k = 0; k < 3; k++)
      for (const s of [-1, 1]) place(ctx, 'stone_lantern', shrineAt[0] + s * 5, shrineAt[1] + 16 + k * 7, 0)
    // Road torii over the Shrine Gate.
    const gi = nearby(-200, -200).index,
      gp = trackPoint(gi, 0)
    const road = place(ctx, 'torii_road', gp.x, gp.z, heading(gi), 0)
    road.position.y = roadSurface(gi, 0) - 0.1
    // Street lamps every 4 points (about 45 m) on lit stretches, on the
    // outside of bends, arm over the road; a light pool under each head.
    const pools: { x: number; z: number; r: number; warm: number }[] = []
    const lamps: [string, number, number, number][] = []
    for (let i = 2; i < n; i += 4) {
      if (!litSections.has(sectionAt(i).id) || inSpan(i, [tunnelSpan[0] - 2, tunnelSpan[1] + 2])) continue
      if (inSpan(i, [bridgeSpan[0] - 1, bridgeSpan[1] + 1])) continue
      const bend = bendAt(i),
        side = Math.abs(bend) > 0.08 ? (bend > 0 ? -1 : 1) : i % 8 < 4 ? 1 : -1
      // The pit lane takes the left side of the summit straight.
      const s = i > 255 || i < 4 ? 1 : side
      const foot = trackPoint(i, s * 13.6),
        head = trackPoint(i, s * 10.2)
      lamps.push(['lamp_post', foot.x, foot.z, Math.atan2(head.x - foot.x, head.z - foot.z) + Math.PI])
      pools.push({ x: head.x, z: head.z, r: 10, warm: 1 })
    }
    // Onsen street: lantern posts both sides, vending machines.
    for (let x = town.x0; x <= town.x1; x += 18) {
      const { index } = nearby(x, town.z)
      for (const s of [-1, 1]) {
        const p = trackPoint(index, s * 12.4)
        lamps.push(['lantern_post', p.x, p.z, heading(index)])
        pools.push({ x: p.x, z: p.z, r: 5.5, warm: 2 })
      }
    }
    placeMany(ctx, lamps)
    lightPools(ctx, pools)
    placeMany(ctx, [
      ['vending_pair', -32, -160, facing(-32, -160)],
      ['vending_pair', 232, 246, facing(232, 246)],
      ['vending_pair', -392, -14, facing(-392, -14)],
      ['jizo', -330, -96, facing(-330, -96)],
      ['jizo', -120, 182, facing(-120, 182)],
      ['jizo', 470, 210, facing(470, 210)],
    ])
    // Curve mirrors on the outside of the hairpins, poles on the climb and
    // through the forest.
    const mirrors: [string, number, number, number][] = [],
      poles: [string, number, number, number][] = []
    for (let i = 0; i < n; i += 2) {
      const bend = bendAt(i)
      if (Math.abs(bend) > 0.5 && i % 6 === 0) {
        const side = bend > 0 ? -1 : 1,
          p = trackPoint(i, side * 13.8)
        mirrors.push(['curve_mirror', p.x, p.z, facing(p.x, p.z)])
      }
      const id = sectionAt(i).id
      if ((id === 4 || id === 7 || id === 6) && i % 4 === 0 && !inSpan(i, [tunnelSpan[0] - 3, tunnelSpan[1] + 3]) &&
        !inSpan(i, [bridgeSpan[0] - 2, bridgeSpan[1] + 2])) {
        const p = trackPoint(i, (bendAt(i) > 0 ? 1 : -1) * 15)
        poles.push(['utility_pole', p.x, p.z, heading(i)])
      }
    }
    placeMany(ctx, mirrors)
    placeMany(ctx, poles)
    // Steam over the baths and the hot spring by the river.
    for (const [x, z] of [
      [284, 312],
      [222, 312],
      [150, 322],
      [262, 330],
    ])
      place(ctx, 'steam', x, z, x * 0.1, 0.3).userData.receiveOnly = true
    placeBridge(ctx.art, 'bridge_red', 70)
    tunnel(ctx.art, 'tunnel_portal_jp', ['lining', 'concrete'])
    // Far ranges round the mountain (the lava dome and the west peak are
    // terrain).
    massif(ctx, 'mountain_peak', -1050, -700, 0.4, 1.4, 30)
    massif(ctx, 'mountain_ridge', 200, -1250, 1.6, 1.6, 30)
    massif(ctx, 'mountain_ridge', -1250, 150, 0.9, 1.3, 20)
    massif(ctx, 'mountain_peak', 1250, -600, 2.2, 1.2, 20)
    gantry(ctx.art, 'vermilion')
    grandstand(ctx.art, ctx.ground, 'slate')
    // Japanese road furniture from the asset factory (ENV_ART_012) when the
    // kit has it, else the runtime chevron boxes.
    if (hasKit('sign_chevron_l')) roadFurniture(ctx)
    else hairpinBoards(ctx.art)
  },
  scatter({ terrain, ground }: ScatterContext) {
    const rand = seeded(1401),
      tint = tinter(rand)
    const out: Placement[] = []
    const pick = (names: string[]) => names[Math.floor(rand() * names.length)]
    for (let x = -690; x <= 770; x += 9)
      for (let z = -710; z <= 550; z += 9) {
        const px = x + (rand() - 0.5) * 6,
          pz = z + (rand() - 0.5) * 6
        const d = terrain.roadDistance(px, pz)
        if (d < 16) continue
        if (waterLake(px, pz) < 1.12) continue
        const rv = riverAt(px, pz)
        if (rv.distance < (rv.below ? 13 : 9)) continue
        if (terrain.slope(px, pz) > 0.5 || !clearOfPads(px, pz, 6)) continue
        const y = ground(px, pz)
        // Peaks above the tree line stay bare grass and rock.
        const peak = Math.min(Math.hypot(px - dome.x, pz - dome.z) / dome.r, Math.hypot(px - westPeak.x, pz - westPeak.z) / westPeak.r)
        if (peak < 0.45) continue
        const grove = fbm(px / 80, pz / 80, 61)
        // A dense cedar forest everywhere off the meadows.
        let density = 0.42 + Math.max(0, grove + 0.2) * 1.2
        if (d > 300) density *= 0.6
        // Open ground: the summit lawn by the lake, the town, the shrine.
        if (pz < -150 && pz > -260 && px > -260 && px < 460) density *= 0.12
        if (pz > 225 && pz < 330 && px > 120 && px < 380) density *= 0.08
        if (Math.hypot(px - shrineAt[0], pz - shrineAt[1]) < 30) density *= 0.2
        if (rand() > density) continue
        const roll = rand()
        const nearTown = Math.hypot(px - 250, pz - 280) < 190
        const nearShrine = Math.hypot(px - shrineAt[0], pz - shrineAt[1]) < 110
        const ridge = terrain.slope(px, pz) < 0.18 && y > 95
        const name =
          rv.distance < 40 && roll < 0.5
            ? 'tree_bamboo'
            : (nearTown || nearShrine) && roll < 0.35
              ? 'tree_maple'
              : ridge && roll < 0.4
                ? 'pine_red'
                : roll < 0.08
                  ? 'tree_maple'
                  : roll < 0.14
                    ? 'pine_red'
                    : roll < 0.5
                      ? 'cedar_tall'
                      : roll < 0.85
                        ? 'cedar_mid'
                        : 'cedar_young'
        out.push({ name, x: px, y: y - 0.2, z: pz, yaw: rand() * 6.28, scale: 0.85 + rand() * 0.4, tint: tint() })
      }
    // Bamboo grass and azaleas along the verges.
    for (let k = 0; k < 900; k++) {
      const i = Math.floor(rand() * line.length),
        side = rand() < 0.5 ? -1 : 1,
        p = trackPoint(i, side * (14 + rand() * 24))
      if (terrain.roadDistance(p.x, p.z) < 13.5 || terrain.slope(p.x, p.z) > 0.3 || waterLake(p.x, p.z) < 1.1) continue
      if (!clearOfPads(p.x, p.z, 2) || riverAt(p.x, p.z).distance < 10) continue
      out.push({
        name: pick(['shrub_sasa', 'shrub_sasa', 'shrub_azalea', 'fern_big']),
        x: p.x,
        y: ground(p.x, p.z) - 0.1,
        z: p.z,
        yaw: rand() * 6.28,
        scale: 0.8 + rand() * 0.6,
        tint: tint(),
      })
    }
    // Mossy rocks on steep ground, the river banks and the peaks.
    let rocks = 0
    for (let k = 0; k < 6000 && rocks < 520; k++) {
      const x = -680 + rand() * 1440,
        z = -700 + rand() * 1240
      const s = terrain.slope(x, z),
        rv = riverAt(x, z),
        d = terrain.roadDistance(x, z)
      if (d < 14 || waterLake(x, z) < 1.04 || !clearOfPads(x, z, 4)) continue
      const bank = rv.distance > 6 && rv.distance < 22
      if (!(s > 0.35 || bank || (d < 40 && rand() < 0.08))) continue
      const name = bank ? pick(['rock_moss', 'rock_boulder']) : pick(['rock_moss', 'rock_boulder', 'rock_slab'])
      out.push({ name, x, y: ground(x, z) - 0.5, z, yaw: rand() * 6.28, scale: 0.7 + rand() * 1.0 })
      rocks++
    }
    return out
  },
}

/** Yaw that turns a kit asset's front (local +Z) toward the road at index i. */
function toRoad(i: number, x: number, z: number) {
  const c = trackPoint(i, 0)
  return Math.atan2(c.x - x, c.z - z)
}

/**
 * M14 road furniture (Environment Art V7.1): chevron boards round every
 * bend tighter than 0.42 rad (same spots as hairpinBoards), a yellow curve
 * warning sign on the approach to each hairpin, and dry-stone retaining
 * walls at the foot of the cut banks on the Shrine Gate, Cedar Esses and
 * Gorge stretches. Visual only: everything stands behind the 11 m rails.
 */
function roadFurniture(ctx: DressContext) {
  const n = line.length
  const chevrons: [string, number, number, number][] = [],
    warnings: [string, number, number, number][] = []
  let lastWarn = -99
  for (let i = 0; i < n; i += 2) {
    const bend = bendAt(i)
    if (Math.abs(bend) >= 0.42) {
      const side = bend > 0 ? -1 : 1,
        p = trackPoint(i, side * 12.6)
      // Arrows point into the turn: a positive bend turns to the driver's left.
      chevrons.push([bend > 0 ? 'sign_chevron_l' : 'sign_chevron_r', p.x, p.z, toRoad(i, p.x, p.z)])
      // One warning per hairpin, 5 points (about 55 m) before it, on the
      // driver's side of the approach.
      if (i - lastWarn > 10) {
        const k = (i - 5 + n) % n,
          w = trackPoint(k, -side * 12.2)
        warnings.push(['sign_curve', w.x, w.z, toRoad(k, w.x, w.z)])
      }
      lastWarn = i
    }
  }
  placeMany(ctx, chevrons)
  placeMany(ctx, warnings)
  if (!hasKit('wall_stone_jp')) return
  // Walls: one module per line point where the bank rises 3 m above the
  // road within 3 m of the rail, stretched to the point spacing.
  const g = kitGeometry('wall_stone_jp')
  g.computeBoundingBox()
  const len = g.boundingBox!.max.x - g.boundingBox!.min.x
  const mats: T.Matrix4[] = []
  const q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0)
  for (let i = 0; i < n; i++) {
    const id = sectionAt(i).id
    if (id !== 2 && id !== 4 && id !== 5) continue
    if (inSpan(i, [tunnelSpan[0] - 3, tunnelSpan[1] + 3]) || inSpan(i, [bridgeSpan[0] - 2, bridgeSpan[1] + 2])) continue
    for (const side of [-1, 1]) {
      const a = trackPoint(i, side * 12),
        b = trackPoint((i + 1) % n, side * 12)
      const road = roadSurface(i, side * 10)
      const bank = Math.min(ctx.ground(a.x, a.z), ctx.ground(b.x, b.z), ctx.ground((a.x + b.x) / 2, (a.z + b.z) / 2))
      if (bank - road < 3) continue
      const mid = a.clone().add(b).multiplyScalar(0.5)
      q.setFromAxisAngle(up, toRoad(i, mid.x, mid.z))
      mats.push(new T.Matrix4().compose(new T.Vector3(mid.x, road - 0.3, mid.z), q, new T.Vector3((a.distanceTo(b) * 1.04) / len, 1, 1)))
    }
  }
  if (!mats.length) return
  const mesh = new T.InstancedMesh(g, instancedMaterial, mats.length)
  mats.forEach((m, k) => mesh.setMatrixAt(k, m))
  mesh.computeBoundingSphere()
  mesh.name = 'wall_stone_jp-many'
  ctx.art.add(mesh)
}
