// Bakes a 3D course world (M11–M13): terrain heights, road distance,
// material weights and cell flags, the far field and all scatter
// placements, into public/assets/<site>-world.bin (gzip). The game loads it
// instead of recomputing ≈80k height samples and the scatter search at boot;
// tests/world-bake.test.ts fails when the bake no longer matches the code.
// Usage: node --import ./tools/<site>-test-location.mjs --import tsx tools/bake-world.ts
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { trackId, world3d } from '../src/track'
import { buildTerrain, computeFar, computeTerrain } from '../src/world/terrain'
import { dress } from '../src/world/scenery'
import { BAKE_VERSION, encodeBake } from '../src/world/bake'

if (!world3d) throw new Error('bake-world needs a 3D course (?track=pinewood|harbor|caldera)')
const t0 = performance.now()
const terrain = computeTerrain()
const far = computeFar()
const live = buildTerrain(undefined, terrain)
const scatter = dress.scatter({ terrain: live, ground: (x, z) => live.height(x, z) })
const ms = performance.now() - t0
const bytes = gzipSync(encodeBake({ version: BAKE_VERSION, site: trackId, terrain, far, scatter }), { level: 9 })
const out = `public/assets/${trackId}-world.bin`
writeFileSync(out, bytes)
console.log(`${out}: ${(bytes.length / 1024).toFixed(0)} KB, ${scatter.length} placements, computed in ${ms.toFixed(0)} ms`)
