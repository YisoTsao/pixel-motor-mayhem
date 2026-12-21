import * as T from 'three'
import { line, nearby, trackPoint } from '../../track'
import { AtlasBuilder, shared } from '../atlas'
import type { Placement } from '../kit'
import { bridgeSpan, buildings, inSpan, sectionAt } from '../layout'
import { fbm, seeded } from '../noise'
import { basin, channel, lighthouseAt, seaMask, seawall } from '../sites/harbor'
import { gantry, grandstand, hairpinBoards, massif, place, placeBridge, placeMany, type DressContext } from '../setpieces'
import { clearOfPads, tinter } from './pinewood'
import type { Dress, ScatterContext } from './types'
// M12 Saltwater Harbor dressing (reference poster): the town and fish
// restaurant on the start quay, yellow gantry cranes and the cargo ship on
// the docks, the HARBOR warehouse, water tower, factory and ferris wheel in
// the industrial zone, the red truss bridge over the harbour mouth, the
// lighthouse, fishing piers, boats and sailboats in the basin, and the
// breakwater with its tetrapods. Ten tree species (ENVIRONMENT_ASSET_SPEC §9).

/** Docks container yard between the dock road and the west quay wall. */
const yard = { x0: -44, x1: -8, z0: 0, z1: 104 }

export const harborDress: Dress = {
  railKind: (i) => {
    if (inSpan(i, [bridgeSpan[0] - 2, bridgeSpan[1] + 2])) return 'concrete'
    const id = sectionAt(i).id
    return id === 2 || id === 3 || id === 7 ? 'concrete' : id === 5 || id === 6 ? 'wood' : 'steel'
  },
  landmarks(ctx) {
    placeMany(ctx, buildings.map(([name, x, z, yaw]) => [name, x, z, yaw]))
    place(ctx, 'lighthouse', lighthouseAt[0], lighthouseAt[1], -0.5, 0.2)
    placeBridge(ctx.art, 'bridge_truss_red', 240)
    quays(ctx)
    // Yellow gantry cranes on the west quay, booms out over the basin (+X).
    for (const z of [-160, -100, -40]) Object.assign(place(ctx, 'crane', -22, z, 0, 0).position, { y: 2.8 })
    // The coaster at the docks and one leaving through the harbour mouth.
    Object.assign(place(ctx, 'ship_cargo', 24, -100, Math.PI / 2, 0).position, { y: 0 })
    Object.assign(place(ctx, 'ship_cargo', (channel[0] + channel[1]) / 2, -420, Math.PI / 2 + 0.15, 0).position, { y: 0 })
    // Fishing piers off the start quay with boats alongside.
    for (const [k, x] of [70, 130, 190, 250, 310].entries()) {
      const p = place(ctx, 'pier', x, basin[3], Math.PI / 2, 0)
      p.position.y = 2.4
      Object.assign(place(ctx, k % 2 ? 'sailboat' : 'boat_fishing', x + 6, basin[3] - 14 - (k % 3) * 4, 1.5 + k * 0.1, 0).position, {
        y: 0,
      })
    }
    // Sailboats on the basin and outside, buoys marking the channel.
    for (const [x, z, yaw] of [
      [220, -60, 0.4],
      [300, -150, 2.1],
      [150, -180, 1.2],
      [340, 30, 2.8],
      [600, 260, 0.9],
      [-120, -470, 2.4],
      [700, -200, 1.7],
    ])
      Object.assign(place(ctx, 'sailboat', x, z, yaw, 0).position, { y: 0 })
    for (const [x, z] of [
      [channel[0] + 12, -330],
      [channel[1] - 12, -330],
      [channel[0] + 20, -420],
      [channel[1] - 20, -420],
      [200, -120],
      [260, 40],
    ])
      Object.assign(place(ctx, 'buoy', x, z, 0, 0).position, { y: 0 })
    // Distant island on the northern horizon, headlands east and west.
    massif(ctx, 'island_far', 120, -1350, 0.9, 1.6, 6)
    massif(ctx, 'island_far', -900, -1500, 2.4, 1.0, 6)
    massif(ctx, 'mountain_headland', 1400, -300, 2.1, 1.1, 20)
    massif(ctx, 'mountain_headland', -1300, 500, 0.4, 1.4, 20)
    gantry(ctx.art, 'checker')
    grandstand(ctx.art, ctx.ground, 'awning')
    hairpinBoards(ctx.art)
  },
  scatter({ terrain, ground }: ScatterContext) {
    const rand = seeded(1201),
      tint = tinter(rand)
    const out: Placement[] = []
    const pick = (names: string[]) => names[Math.floor(rand() * names.length)]
    // Trees: town parks, the western hills and the headland; never on the
    // quays, the breakwater or in the sea.
    for (let x = -700; x <= 740; x += 9)
      for (let z = -700; z <= 500; z += 9) {
        const px = x + (rand() - 0.5) * 7,
          pz = z + (rand() - 0.5) * 7
        const d = terrain.roadDistance(px, pz)
        if (d < 17 || seaMask(px, pz) > 0.02) continue
        const y = ground(px, pz)
        if (y < 3.5 || terrain.slope(px, pz) > 0.42 || !clearOfPads(px, pz, 6)) continue
        if (px > seawall[0] - 10 && pz > -40) continue
        // Quays and the docks stay open.
        if (px > -170 && px < 445 && pz > -260 && pz < 200 && y < 9) continue
        const grove = fbm(px / 80, pz / 80, 57)
        let density = 0.12 + Math.max(0, grove + 0.05) * 1.3
        if (d > 240) density *= 0.55
        if (rand() > density) continue
        const headland = px > channel[1] - 10 && pz < -30
        const hills = px < -380
        const name = headland
          ? pick(['tree_stonepine', 'tree_stonepine', 'tree_olive', 'tree_pine', 'tree_cypress', 'palm_fan'])
          : hills
            ? pick(['tree_oak', 'tree_pine', 'tree_pine', 'tree_birch', 'tree_maple', 'tree_cypress'])
            : pick(['tree_oak', 'tree_maple', 'tree_cherry', 'tree_birch', 'tree_cypress', 'tree_olive', 'palm_coconut'])
        out.push({ name, x: px, y: y - 0.2, z: pz, yaw: rand() * 6.28, scale: 0.8 + rand() * 0.45, tint: tint() })
      }
    // Palms along the start quay promenade (both sides) and the beach.
    for (let x = -150; x < 420; x += 24) {
      for (const z of [136, 188]) {
        const px = x + (rand() - 0.5) * 6
        if (terrain.roadDistance(px, z) < 15 || !clearOfPads(px, z, 3) || seaMask(px, z) > 0.02) continue
        out.push({ name: rand() < 0.7 ? 'palm_coconut' : 'palm_fan', x: px, y: ground(px, z) - 0.2, z, yaw: rand() * 6.28, scale: 0.9 + rand() * 0.25, tint: tint() })
      }
    }
    // Shrubs and grass tufts along the road edges.
    for (let k = 0; k < 800; k++) {
      const i = Math.floor(rand() * line.length),
        side = rand() < 0.5 ? -1 : 1,
        p = trackPoint(i, side * (14 + rand() * 24))
      if (terrain.roadDistance(p.x, p.z) < 13.5 || seaMask(p.x, p.z) > 0.02) continue
      if (terrain.slope(p.x, p.z) > 0.25 || !clearOfPads(p.x, p.z, 2)) continue
      out.push({
        name: pick(['shrub_hedge', 'shrub_flower', 'shrub_round', 'shrub_grass']),
        x: p.x,
        y: ground(p.x, p.z) - 0.1,
        z: p.z,
        yaw: rand() * 6.28,
        scale: 0.8 + rand() * 0.7,
        tint: tint(),
      })
    }
    // Rocks on the sea cliffs and the shore, sea stacks off the headland.
    let rocks = 0
    for (let k = 0; k < 5000 && rocks < 480; k++) {
      const x = -650 + rand() * 1350,
        z = -600 + rand() * 1050
      const d = terrain.roadDistance(x, z),
        y = ground(x, z),
        s = terrain.slope(x, z),
        m = seaMask(x, z)
      if (d < 14 || !clearOfPads(x, z, 4)) continue
      const inBasin = x > basin[0] - 6 && x < basin[1] + 6 && z > basin[2] - 6 && z < basin[3] + 6
      const shore = y > -3 && y < 3 && m > 0.15 && m < 0.95 && !inBasin
      if (!(s > 0.32 || shore) || (inBasin && x < 370)) continue
      out.push({ name: pick(['rock_coast', 'rock_round', 'rock_boulder', 'rock_slab']), x, y: y - 0.5, z, yaw: rand() * 6.28, scale: 0.7 + rand() * 1.2 })
      rocks++
    }
    for (const [x, z, s] of [
      [600, -420, 1.6],
      [612, -330, 1.1],
      [575, -520, 1.3],
      [620, -150, 1.0],
      [250, 300, 1.2],
    ])
      out.push({ name: 'rock_stack', x, y: ground(x, z) - 1, z, yaw: x * 0.1, scale: s })
    // Tetrapods heaped along the sea side of the breakwater and its head.
    for (let z = seawall[2] - 6; z < seawall[3] + 44; z += 3.6)
      for (let row = 0; row < 2; row++) {
        const x = seawall[1] + 3.5 + row * 4.4 + (rand() - 0.5) * 1.6,
          zz = z + (rand() - 0.5) * 1.6
        out.push({ name: 'tetrapod', x, y: -1.2 - row * 0.8 + rand() * 0.4, z: zz, yaw: rand() * 6.28, scale: 1.6 + rand() * 0.4 })
      }
    // Container stacks on the docks, one to three high.
    const colours = ['container_red', 'container_blue', 'container_yellow', 'container_green']
    for (const x of [yard.x0 + 8, yard.x1 - 8])
      for (let z = yard.z0; z < yard.z1; z += 3.2) {
        if (terrain.roadDistance(x, z) < 19 || fbm(x / 40, z / 40, 81) < -0.2) continue
        const tiers = 1 + Math.floor(rand() * 3),
          base = ground(x, z)
        for (let t = 0; t < tiers; t++) out.push({ name: colours[Math.floor(rand() * 4)], x, y: base + t * 2.6, z, yaw: 0, scale: 1 })
      }
    return out
  },
}

/** Concrete quay walls and bollards round the basin, the breakwater walls. */
function quays({ art, ground }: DressContext) {
  const q = new AtlasBuilder()
  const [x0, , z0, z1] = basin
  const top = 2.8,
    foot = -8,
    t = 1.6
  // West (docks), south (start quay) and the industrial quay north-west.
  q.box(x0 - t / 2, foot, (z0 + z1) / 2, t, top - foot, z1 - z0 + t, 'concrete')
  q.box((x0 + 380) / 2, foot, z1 + t / 2, 380 - x0 + t, top - foot, t, 'concrete')
  q.box((x0 + channel[0]) / 2, foot, z0 - t / 2, channel[0] - x0 + t, top - foot, t, 'concrete')
  for (const [cx, cz, sx, sz] of [
    [x0 - 0.3, (z0 + z1) / 2, 0.6, z1 - z0],
    [(x0 + 380) / 2, z1 + 0.3, 380 - x0, 0.6],
  ])
    q.box(cx, top, cz, sx, 0.08, sz, 'hazard')
  // Breakwater: a vertical sea wall each side, stepped to follow the road.
  for (let z = seawall[2]; z < seawall[3] + 30; z += 6) {
    for (const x of [seawall[0], seawall[1]]) {
      const yTop = ground(x + (x === seawall[0] ? 6 : -6), z + 3) + 0.5
      // The road crosses the breakwater at both ends. Keep the full 6 m wall section outside it.
      if (yTop < 1 || nearby(x, z + 3).distance < 16) continue
      q.box(x, foot, z + 3, t, yTop - foot, 6.1, 'concrete')
    }
  }
  const mesh = q.mesh(shared())
  mesh.name = 'HarborQuays'
  art.add(mesh)
  const bollards: T.Vector3[] = []
  for (let z = z0 + 6; z < z1; z += 14) bollards.push(new T.Vector3(x0 - 1, top, z))
  for (let x = x0 + 8; x < 370; x += 14) bollards.push(new T.Vector3(x, top, z1 + 1))
  const b = new AtlasBuilder()
  for (const p of bollards) b.box(p.x, p.y, p.z, 0.6, 0.8, 0.6, 'steel')
  const bm = b.mesh(shared())
  bm.name = 'HarborBollards'
  art.add(bm)
}
