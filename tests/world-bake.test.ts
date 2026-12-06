// The baked world (public/assets/<site>-world.bin) must match what the code
// computes today: heights, weights, cell flags, the far field and the
// scatter. Run per 3D course (npm run test:worlds); other courses skip.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { trackId, world3d } from '../src/track'
import { buildTerrain, computeFar, computeTerrain } from '../src/world/terrain'
import { dress } from '../src/world/scenery'
import { BAKE_VERSION, decodeBake } from '../src/world/bake'

const path = `public/assets/${trackId}-world.bin`
test(`${trackId}: baked world matches the live build`, { skip: !world3d && 'flat course' }, () => {
  assert.ok(existsSync(path), `${path} is missing: run npm run bake:worlds`)
  const b = decodeBake(new Uint8Array(gunzipSync(readFileSync(path))))
  assert.equal(b.version, BAKE_VERSION)
  assert.equal(b.site, trackId)
  const live = computeTerrain()
  assert.equal(b.terrain.nx, live.nx)
  assert.equal(b.terrain.nz, live.nz)
  let worst = 0
  for (let k = 0; k < live.heights.length; k++) worst = Math.max(worst, Math.abs(live.heights[k] - b.terrain.heights[k]))
  assert.ok(worst < 1e-4, `terrain heights differ by ${worst} m: rebake`)
  assert.deepEqual(Buffer.from(b.terrain.weights), Buffer.from(live.weights), 'material weights differ: rebake')
  assert.deepEqual(Buffer.from(b.terrain.cells), Buffer.from(live.cells), 'cell flags differ: rebake')
  const far = computeFar()
  let farWorst = 0
  for (let k = 0; k < far.heights.length; k++) farWorst = Math.max(farWorst, Math.abs(far.heights[k] - b.far.heights[k]))
  assert.ok(farWorst < 1e-4, `far field differs by ${farWorst} m: rebake`)
  const t = buildTerrain(undefined, live)
  const scatter = dress.scatter({ terrain: t, ground: (x, z) => t.height(x, z) })
  assert.equal(b.scatter.length, scatter.length, 'scatter count differs: rebake')
  let off = 0
  scatter.forEach((p, k) => {
    const q = b.scatter[k]
    assert.equal(q.name, p.name)
    off = Math.max(off, Math.abs(q.x - p.x), Math.abs(q.y - p.y), Math.abs(q.z - p.z))
  })
  assert.ok(off < 1e-3, `scatter positions differ by ${off} m: rebake`)
})
