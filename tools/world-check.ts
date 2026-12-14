// 3D course geometry check (M11–M13, VISUAL_VALIDATION.md, items G1-G6).
// Builds the world headlessly (terrain, road, colliders; no kit art) and
// measures: lap length and climb, grades and grade changes (no stair steps),
// bank, terrain poking through the road, road-ray continuity along the
// racing line (the wheel ray hits the road at the expected height everywhere)
// and build time (live, then from the bake). Writes reports/<site>-geometry.json.
// Usage: node --import ./tools/<site>-test-location.mjs --import tsx tools/world-check.ts
import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { bank, finishIndex, sprint, elevation, line, roadHeight, route, spacing, trackId, hidden, widthScale } from '../src/track'
import { bridgeSpan, inSpan, sections, spanInfo, tunnelSpan } from '../src/world/layout'
import { worldScenery } from '../src/world/scenery'
import { computeTerrain } from '../src/world/terrain'
import { decodeBake } from '../src/world/bake'

await R.init()
const world = new R.World({ x: 0, y: -9.81, z: 0 })
const t0 = performance.now()
const built = worldScenery(new T.Scene(), world)
const buildMs = performance.now() - t0
// The expensive pass alone, and the bake on disk (size and decode time).
const t1 = performance.now()
computeTerrain()
const terrainMs = performance.now() - t1
const bakePath = `public/assets/${trackId}-world.bin`
let bakeInfo: Record<string, number> | undefined
if (existsSync(bakePath)) {
  const raw = readFileSync(bakePath)
  const t2 = performance.now()
  const b = decodeBake(new Uint8Array(gunzipSync(raw)))
  bakeInfo = { bytes: raw.length, decodeMs: +(performance.now() - t2).toFixed(1), placements: b.scatter.length }
}
world.step()

const n = line.length
let maxGrade = 0,
  maxGradeChange = 0
for (let i = 0; i < n; i++) {
  // A sprint's hidden return (M14) is not checked anywhere below.
  if (hidden(i) || hidden(i - 1) || hidden(i + 1)) continue
  const g0 = (elevation[i] - elevation[(i - 1 + n) % n]) / spacing,
    g1 = (elevation[(i + 1) % n] - elevation[i]) / spacing
  maxGrade = Math.max(maxGrade, Math.abs(g1))
  maxGradeChange = Math.max(maxGradeChange, Math.abs(g1 - g0))
}
// Ray down onto the road every metre along the centre and at ±5 m.
let rayMiss = 0,
  rayWorst = 0,
  rays = 0,
  stepWorst = 0
const length = route.getLength()
for (const offset of [-5, 0, 5]) {
  let prev = NaN
  for (let m = 0; m < length; m += 1) {
    const u = m / length,
      p = route.getPointAt(u),
      t = route.getTangentAt(u),
      x = p.x + t.z * offset * widthScale(u * n),
      z = p.z - t.x * offset * widthScale(u * n)
    if (hidden(Math.floor(u * n))) {
      prev = NaN
      continue
    }
    const expected = roadHeight(z, x)
    const hit = world.castRay(new R.Ray({ x, y: expected + 3, z }, { x: 0, y: -1, z: 0 }), 10, true)
    rays++
    if (!hit) {
      rayMiss++
      continue
    }
    const y = expected + 3 - hit.timeOfImpact
    rayWorst = Math.max(rayWorst, Math.abs(y - expected))
    if (!Number.isNaN(prev)) stepWorst = Math.max(stepWorst, Math.abs(y - prev))
    prev = y
  }
}
// Terrain above the road surface (the tunnel lid is meant to be above it).
let poke = 0,
  pokeAt = -1
line.forEach((p, i) => {
  const d = built.terrain.height(p.x, p.z) - roadHeight(p.z, p.x)
  if (!hidden(i) && !inSpan(i, [tunnelSpan[0] - 1, tunnelSpan[1] + 1]) && d > poke) {
    poke = d
    pokeAt = i
  }
})
// A sprint closes far outside the playable area for lap-based helpers only.
const heights = sprint ? elevation.slice(0, finishIndex + 1) : elevation
const report = {
  date: new Date().toISOString(),
  lapMetres: +(sprint ? finishIndex * spacing : length).toFixed(0),
  climbMetres: +(Math.max(...heights) - Math.min(...heights)).toFixed(1),
  elevation: [+Math.min(...heights).toFixed(1), +Math.max(...heights).toFixed(1)],
  maxGradePercent: +(maxGrade * 100).toFixed(1),
  maxGradeChangePercentPerPoint: +(maxGradeChange * 100).toFixed(2),
  maxBankDegrees: +((Math.atan(Math.max(...bank.map(Math.abs))) * 180) / Math.PI).toFixed(1),
  bridge: { span: bridgeSpan, metres: +spanInfo(bridgeSpan).length.toFixed(0) },
  tunnel: { span: tunnelSpan, metres: +spanInfo(tunnelSpan).length.toFixed(0) },
  sections: sections.map((s) => ({ ...s, metres: +(s.start * spacing).toFixed(0) })),
  rays,
  rayMisses: rayMiss,
  rayWorstErrorM: +rayWorst.toFixed(3),
  rayWorstStepPerMetre: +stepWorst.toFixed(3),
  terrainAboveRoadCentreM: +poke.toFixed(2),
  terrainAboveRoadAt: pokeAt,
  terrainVertices: built.terrain.mesh.geometry.getAttribute('position').count,
  roadTriangles: built.stats.roadTris,
  colliders: world.colliders.len(),
  buildMs: +buildMs.toFixed(0),
  terrainComputeMs: +terrainMs.toFixed(0),
  bake: bakeInfo,
}
console.log(JSON.stringify(report, null, 1))
writeFileSync(`reports/${trackId}-geometry.json`, JSON.stringify(report, null, 1))
