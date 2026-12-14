import * as T from 'three'
import { line, trackPoint } from '../../track'
import { AtlasBuilder, shared } from '../atlas'
import { roadsideLights, tunnelLights } from '../lamps'
import { kitMesh, type Placement } from '../kit'
import { bridgeSpan, buildings, inSpan, pads, riverAt, sectionAt, tunnelSpan, waterLake } from '../layout'
import { fbm, seeded } from '../noise'
import { gantry, grandstand, hairpinBoards, massif, place, placeBridge, tunnel, type DressContext } from '../setpieces'
import type { Dress, ScatterContext } from './types'
// M11 Pinewood Summit dressing: village, lookout tower, canyon bridge,
// tunnel, mountains, lake dock and the pine forest.

export const clearOfPads = (x: number, z: number, r: number) => pads.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + r)
/** Gentle per-instance brightness and warmth so stands do not look cloned. */
export const tinter = (rand: () => number) => () => {
  const k = 0.86 + rand() * 0.22,
    warm = (rand() - 0.5) * 0.08
  return new T.Color(k + warm, k, k - warm)
}

export const pinewoodDress: Dress = {
  railKind: (i) =>
    inSpan(i, [bridgeSpan[0] - 2, bridgeSpan[1] + 2]) || inSpan(i, [tunnelSpan[0] - 3, tunnelSpan[1] + 3])
      ? 'concrete'
      : sectionAt(i).id <= 2 || sectionAt(i).id === 8
        ? 'wood'
        : 'steel',
  landmarks(ctx) {
    for (const [name, x, z, yaw] of buildings) place(ctx, name, x, z, yaw)
    place(ctx, 'lookout_tower', 168, -352, 0.5, 0.1)
    placeBridge(ctx.art, 'bridge_arch', 130)
    tunnelLights(ctx, tunnel(ctx.art))
    roadsideLights(ctx, false)
    // Mountains beyond the course and crags framing the waterfall.
    massif(ctx, 'mountain_peak', -140, -980, 0.3, 1.7, 30)
    massif(ctx, 'mountain_peak', 420, -1040, 1.9, 1.35, 30)
    massif(ctx, 'mountain_ridge', -900, -420, 1.25, 1.35, 20)
    massif(ctx, 'mountain_ridge', 920, -380, -1.1, 1.25, 20)
    // Both mountains straddle the 90 m drop into the southern valley.
    // Extend their bases below the valley floor without lowering the skyline.
    massif(ctx, 'mountain_peak', -1000, 260, 2.6, 1, 158).scale.y = 1.6
    massif(ctx, 'mountain_ridge', 1000, 320, 0.4, 1, 165).scale.y = 1.95
    massif(ctx, 'mountain_spur', -126, -340, 0.6, 0.6, 6)
    massif(ctx, 'mountain_spur', 44, -338, 2.2, 0.55, 6)
    gantry(ctx.art)
    dock(ctx)
    grandstand(ctx.art, ctx.ground)
    hairpinBoards(ctx.art)
    const mill = place(ctx, 'summit_mill', -177, 253, 2.02)
    const blades = kitMesh('mill_sails')
    blades.position.set(0,13,6)
    mill.add(blades)
    // Baskets stay above the tree canopy, clear of the lookout and bridge.
    const balloons = [
      [-286,45,187,1.1],[-365,59,375,.83],[-390,59,95,1.32],
      [-19,97,-182,1.18],[100,122,-385,.91],[242,121,-210,.87],
      [390,94,132,1.14],[90,56,99,1.25],
    ].map(([x,y,z,scale],k)=>{
      const balloon = kitMesh(k%2 ? 'dawn_blue' : 'dawn_red')
      balloon.scale.setScalar(scale)
      balloon.rotation.y=k*.93
      balloon.userData.receiveOnly=true
      ctx.art.add(balloon)
      return {balloon,x,y,z}
    })
    let time = 0
    return (dt) => {
      time += dt
      blades.rotation.z -= dt*.49
      balloons.forEach(({balloon,x,y,z},k)=>{
        balloon.position.set(x+12*Math.sin(.085*time+k), y+3*Math.sin(.25*time+k*2), z+6*Math.sin(.09*time+k))
      })
    }
  },
  scatter({ terrain, ground }: ScatterContext) {
    const rand = seeded(1101),
      tint = tinter(rand)
    const out: Placement[] = []
    for (let x = -700; x <= 700; x += 8.5)
      for (let z = -740; z <= 540; z += 8.5) {
        const px = x + (rand() - 0.5) * 7,
          pz = z + (rand() - 0.5) * 7
        const d = terrain.roadDistance(px, pz)
        if (d < 17) continue
        if (waterLake(px, pz) < 1.25) continue
        const rv = riverAt(px, pz)
        if (rv.distance < (rv.below ? 16 : 11)) continue
        if (terrain.slope(px, pz) > 0.42) continue
        if (!clearOfPads(px, pz, 5)) continue
        const y = ground(px, pz)
        if (y < -10 || y > 235) continue
        const forest = fbm(px / 95, pz / 95, 51)
        // Dense forest patches, clearings, thinner far from the road.
        let density = 0.2 + Math.max(0, forest + 0.15) * 1.6
        if (d > 260) density *= 0.45
        // Village meadows stay open.
        if (pz > 170 && pz < 310 && px > -230 && px < 330) density *= 0.18
        if (rand() > density) continue
        const high = y > 140 + 20 * fbm(px / 50, pz / 50, 7)
        const low = y < 45 + 15 * fbm(px / 60, pz / 60, 8)
        const roll = rand()
        // Pines and spruces in the forest; birch, oak and maple groves on the
        // low ground round the village and the lake.
        const name = high
          ? roll < 0.75
            ? 'pine_snow'
            : 'tree_spruce'
          : low && roll < 0.45
            ? roll < 0.18
              ? 'tree_birch'
              : roll < 0.32
                ? 'tree_oak'
                : 'tree_maple'
            : roll < 0.3
              ? 'pine_tall'
              : roll < 0.55
                ? 'pine_mid'
                : roll < 0.72
                  ? 'pine_wide'
                  : roll < 0.86
                    ? 'tree_spruce'
                    : 'pine_young'
        out.push({ name, x: px, y: y - 0.2, z: pz, yaw: rand() * 6.28, scale: 0.8 + rand() * 0.5, tint: tint() })
      }
    // Shrubs along the road edges and under the forest.
    for (let k = 0; k < 600; k++) {
      const i = Math.floor(rand() * line.length),
        side = rand() < 0.5 ? -1 : 1,
        off = side * (14 + rand() * 28)
      const p = trackPoint(i, off)
      if (terrain.roadDistance(p.x, p.z) < 13.5 || waterLake(p.x, p.z) < 1.15) continue
      // Shrubs sit on walkable ground, never stuck to a cut face.
      if (terrain.slope(p.x, p.z) > 0.25) continue
      if (riverAt(p.x, p.z).distance < 12 || !clearOfPads(p.x, p.z, 2)) continue
      const names = ['shrub_round', 'shrub_wide', 'shrub_fern', 'shrub_berry']
      out.push({
        name: names[Math.floor(rand() * 4)],
        x: p.x,
        y: ground(p.x, p.z) - 0.1,
        z: p.z,
        yaw: rand() * 6.28,
        scale: 0.8 + rand() * 0.7,
        tint: tint(),
      })
    }
    // Rocks: on canyon rims, cliff feet, river banks and the summit.
    let rocks = 0
    for (let k = 0; k < 2600 && rocks < 420; k++) {
      const x = -600 + rand() * 1200,
        z = -650 + rand() * 1100
      const s = terrain.slope(x, z),
        rv = riverAt(x, z),
        d = terrain.roadDistance(x, z)
      if (d < 14 || waterLake(x, z) < 1.05 || !clearOfPads(x, z, 4)) continue
      const bank = rv.distance > 9 && rv.distance < 26
      if (!(s > 0.3 || bank || (d < 40 && rand() < 0.15))) continue
      const names = ['rock_small', 'rock_round', 'rock_boulder', 'rock_slab', 'rock_spire', 'rock_moss']
      const name = bank ? names[Math.floor(rand() * 3)] : names[Math.floor(rand() * 6)]
      out.push({ name, x, y: ground(x, z) - 0.5, z, yaw: rand() * 6.28, scale: 0.7 + rand() * 1.1 })
      rocks++
    }
    return out.filter(p=>Math.hypot(p.x+177,p.z-253)>14)
  },
}

function dock({ art, ground }: DressContext) {
  const d = new AtlasBuilder()
  const x = 52,
    z = 176
  d.box(x, 4.3, z - 9, 4, 0.35, 20, 'planks')
  for (let k = 0; k < 5; k++)
    for (const side of [-1, 1]) d.box(x + side * 1.8, 1.0, z - 18 + k * 4.4, 0.35, 3.4, 0.35, 'logs')
  d.box(x + 4, ground(x + 4, z + 4) - 0.2, z + 4, 6, 3.2, 4, 'barn')
  const mesh = d.mesh(shared())
  mesh.name = 'WorldDock'
  art.add(mesh)
}

