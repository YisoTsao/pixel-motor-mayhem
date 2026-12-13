// V2.0 factory GLBs (tools/vehicles/factory) parsed by the same GLTFLoader
// the game uses: node contract, axes and wheel placement as Three.js sees them.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const cars = {
  V04: 'thunder-bull',
  V05: 'midnight-tofu',
  V06: 'alpine-fox',
  V07: 'neon-phantom',
  V11: 'hot-devil',
  V12: 'sugar-rush',
} as const

async function load(slug: string) {
  const data = readFileSync(`public/assets/vehicles/${slug}.glb`)
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  return new Promise<T.Group>((resolve, reject) => new GLTFLoader().parse(buffer, '', (g) => resolve(g.scene), reject))
}

for (const [id, slug] of Object.entries(cars)) {
  const blueprint = JSON.parse(readFileSync(`tools/vehicles/blueprints/${id}.json`, 'utf8'))
  test(`${id} ${slug}: factory GLB matches its blueprint in Three.js`, { skip: !existsSync(`public/assets/vehicles/${slug}.glb`) }, async () => {
    const scene = await load(slug)
    const root = scene.getObjectByName('VehicleRoot')!
    assert.ok(root, 'VehicleRoot')
    assert.equal(root.userData.contract, 3)
    for (const lod of ['LOD0', 'LOD1', 'LOD2']) assert.ok(scene.getObjectByName(lod), lod)
    scene.updateMatrixWorld(true)
    const d = blueprint.dimensions
    const frontTrack = d.trackFront ?? d.track
    for (const [name, x, axle] of [
      ['Wheel_FL', frontTrack / 2, 'front'],
      ['Wheel_FR', -frontTrack / 2, 'front'],
      ['Wheel_RL', d.track / 2, 'rear'],
      ['Wheel_RR', -d.track / 2, 'rear'],
    ] as const) {
      const w = scene.getObjectByName(name)!
      const p = w.getWorldPosition(new T.Vector3())
      const z = (axle === 'front' ? 1 : -1) * d.wheelbase / 2
      // +X left, +Y up, +Z forward, metres: same frame as src/model.ts.
      assert.ok(p.distanceTo(new T.Vector3(x, blueprint.wheels[axle].radius, z)) < 0.005, `${name} at ${p.toArray()}`)
      assert.equal(w.userData.steer, axle === 'front')
    }
    for (const [name, socket] of Object.entries(blueprint.sockets) as [string, { pos: number[] }][]) {
      const s = scene.getObjectByName(name)!
      assert.ok(s, name)
      assert.ok(s.getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3(...socket.pos)) < 0.005, name)
    }
    // LOD0 plus the tyres: nose towards +Z, on the ground, length within 8 %
    // (V11's front tyres are its front-most point; the body tub starts at the cowl).
    // Body kits (Kit_*) are optional alternatives: measure the stock car.
    const box = new T.Box3()
    for (const child of scene.getObjectByName('LOD0')!.children) if (!child.name.startsWith('Kit_')) box.expandByObject(child)
    for (const [axle, sign] of [['front', 1], ['rear', -1]] as const) {
      const r = blueprint.wheels[axle].radius
      box.expandByPoint(new T.Vector3(0, 0, sign * (d.wheelbase / 2 + r)))
    }
    assert.ok(box.min.y > -0.01, `body below ground ${box.min.y}`)
    assert.ok(Math.abs(box.max.z - d.nose) < 0.15, `nose ${box.max.z} vs ${d.nose}`)
    assert.ok(Math.abs(box.max.z - box.min.z - d.length) / d.length < 0.08)
    // Runtime material contract: vertex colours on every mesh, only known names.
    const allowed = new Set(['paint2', 'decal', 'trim', 'chrome', 'glow', 'tail', 'glass', blueprint.materials.paint.game ?? blueprint.materials.paint.sampled])
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      assert.ok(o.geometry.getAttribute('color'), `${o.name} has vertex colours`)
      for (const m of [o.material].flat()) assert.ok(allowed.has(m.name), `${o.name}: material ${m.name}`)
    })
    // Wheel templates exist for every LOD and axle.
    for (const t of ['Tire_Front', 'Rim_Front', 'Tire_Rear', 'Rim_Rear'])
      for (const s of ['', '_LOD1', '_LOD2']) assert.ok(scene.getObjectByName(t + s), t + s)
  })
}

test('distance LOD bands (0-15 / 15-45 / 45+ m) with 2 m hysteresis', async () => {
  const { lodFor } = await import('../src/model')
  assert.equal(lodFor(5, 1), 0)
  assert.equal(lodFor(14, 1), 1, 'inside the 2 m hysteresis')
  assert.equal(lodFor(12, 1), 0)
  assert.equal(lodFor(30, 0), 1)
  assert.equal(lodFor(46, 1), 1)
  assert.equal(lodFor(48, 1), 2)
  assert.equal(lodFor(200, 0), 2)
  assert.equal(lodFor(44, 2), 2)
  assert.equal(lodFor(42, 2), 1)
})
