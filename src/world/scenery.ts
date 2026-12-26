import * as T from 'three'
import { lampHeads, nightProfile, railReflectors } from './nightProfile'
import R from '@dimforge/rapier3d-compat'
import { guardrails, type RailSegment } from '../guardrail'
import { atlasReady, atlasUniforms, setGlowTiles, setTerrainTiles } from './atlas'
import { kitGeometry, kitReady, Scatter, type Placement } from './kit'
import { buildFarTerrain, buildTerrain, computeTerrain, grid, shapedHeight, type Terrain } from './terrain'
import { buildRoad } from './road'
import { buildWater, waterMaterial } from './water'
import { setWorldFrame } from './frame'
import { bake } from './bake'
import { sections, site, siteId } from './layout'
import { railArt } from './setpieces'
import type { Dress } from './dress/types'
import { pinewoodDress } from './dress/pinewood'
import { harborDress } from './dress/harbor'
import { calderaDress } from './dress/caldera'
import { fjordDress } from './dress/fjord'
import { moonlitDress } from './dress/moonlit'
// 3D course scene (M11 Pinewood Summit, M12 Saltwater Harbor, M13 Emberfall
// Caldera, M14 Moonlit Pass). One continuous world: terrain, road, water, the site's Blender
// kit (vegetation, rocks, buildings, bridge, tunnel portals, massifs, rails)
// and the start gantry. Physics colliders come from the terrain, the road
// and the guardrails only. The terrain, far field and scatter come from the
// baked world when it was loaded (bake.ts) and still matches the code.

export const dresses: Record<typeof siteId, Dress> = {
  pinewood: pinewoodDress,
  harbor: harborDress,
  caldera: calderaDress,
  fjord: fjordDress,
  moonlit: moonlitDress,
}
export const dress = dresses[siteId]
export const worldLook = site.look

export interface WorldScene {
  art: T.Group
  terrain: Terrain
  scatter?: Scatter
  /** Whether terrain and scatter came from the bake. */
  baked: boolean
  stats: {
    trees: number
    shrubs: number
    rocks: number
    roadTris: number
    /** Build time per stage, ms. */
    ms: Record<string, number>
  }
  /** Per frame: LOD swaps and the water clock. */
  update(camera: T.Camera, seconds: number): void
}

/**
 * Spot-checks a bake against the live height function: a bake left behind
 * by a code change is ignored (with a warning) instead of misplacing the
 * ground under the road.
 */
function bakeMatches() {
  const b = bake()
  if (!b) return false
  const { x0, z0, step } = grid
  const { nx, nz, heights } = b.terrain
  for (let k = 0; k < 24; k++) {
    const i = Math.floor(((k * 7919) % 997) / 997 * nx),
      j = Math.floor(((k * 104729) % 991) / 991 * nz)
    const live = shapedHeight(x0 + i * step, z0 + j * step).h
    if (Math.abs(live - heights[j * nx + i]) > 0.01) {
      console.warn('Baked world is stale; building live', { i, j, live, baked: heights[j * nx + i] })
      return false
    }
  }
  return true
}

/** Counts scatter placements by family. */
export function scatterStats(list: Placement[]) {
  const count = (test: (n: string) => boolean) => list.filter((p) => test(p.name)).length
  return {
    trees: count((n) => /^(pine|tree|palm|cypress)/.test(n)),
    shrubs: count((n) => n.startsWith('shrub') || n.startsWith('fern')),
    rocks: count((n) => n.startsWith('rock') || n.startsWith('basalt')),
  }
}

export function worldScenery(scene: T.Scene, world?: R.World): WorldScene {
  lampHeads.length = 0
  const art = new T.Group()
  art.name = 'World-' + siteId
  scene.add(art)
  scene.background = new T.Color(worldLook.sky)
  scene.fog = new T.FogExp2(worldLook.fog, worldLook.fogDensity * (site.night ? nightProfile().fog : 1))
  if (atlasReady()) {
    setTerrainTiles(site.tiles)
    setGlowTiles(site.night?.glow ?? [])
  }
  // Night water: dark, only the moon on it.
  if (site.night) {
    waterMaterial.color.set('#4a5f8c')
    waterMaterial.emissive.set('#050c1a')
  }
  const stats = { trees: 0, shrubs: 0, rocks: 0, roadTris: 0, ms: {} as Record<string, number> }
  let mark = performance.now()
  const lap = (name: string) => {
    const now = performance.now()
    stats.ms[name] = Math.round(now - mark)
    mark = now
  }
  const baked = bakeMatches() ? bake() : undefined
  lap('bakeCheck')
  const terrain = buildTerrain(world, baked?.terrain ?? computeTerrain())
  // The terrain receives shadows but does not cast them: a 150k-triangle
  // shadow pass costs more than the cliff shade it would add.
  terrain.mesh.userData.receiveOnly = true
  art.add(terrain.mesh, buildFarTerrain(baked?.far))
  lap('terrain')
  const road = buildRoad(art, world)
  stats.roadTris = road.triangles
  buildWater(art)
  lap('roadWater')
  const ground = (x: number, z: number) => terrain.height(x, z)
  const rails: { kind: string; segment: RailSegment }[] = []
  guardrails(art, world, (segment) => rails.push({ kind: dress.railKind(segment.i), segment }))
  lap('rails')
  let scatter: Scatter | undefined
  let animate: ((seconds: number) => void) | undefined
  if (kitReady()) {
    railArt(art, rails)
    if (site.night) railReflectors(art, rails.map((r) => r.segment), nightProfile().reflect)
    animate = dress.landmarks({ art, ground }) || undefined
    lap('landmarks')
    const placements = baked?.scatter ?? dress.scatter({ terrain, ground })
    // Big stones reached over the guardrail and, on a steep bank, their downhill
    // side hung in the air: keep each behind the rail and rest it on the
    // lowest ground under it.
    for (const p of placements)
      if (/^(rock|basalt)/.test(p.name)) {
        const { min, max } = kitGeometry(p.name).boundingBox!
        const reach = Math.max(-min.x, max.x, -min.z, max.z)
        p.scale = Math.min(p.scale, Math.max(0.3, (terrain.roadDistance(p.x, p.z) - 12.5) / reach))
        const r = 0.8 * reach * p.scale
        for (let k = 0; k < 8; k++) p.y = Math.min(p.y, ground(p.x + r * Math.cos(k * Math.PI / 4), p.z + r * Math.sin(k * Math.PI / 4)))
      }
    Object.assign(stats, scatterStats(placements))
    lap('scatter')
    // M14's 10 km road sees across the mountain: drop chunks in the fog.
    scatter = new Scatter(placements, 70, site.corridor ? 900 : Infinity)
    art.add(scatter.group)
    lap('instancing')
  }
  const result: WorldScene = {
    art,
    terrain,
    scatter,
    baked: !!baked,
    stats,
    update(camera, seconds) {
      atlasUniforms.pwTime.value += seconds
      animate?.(seconds)
      scatter?.update(camera.position)
    },
  }
  setWorldFrame((camera, seconds) => result.update(camera, seconds))
  return result
}

export { sections }
