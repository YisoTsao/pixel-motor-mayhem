// V2.0 shared parts and body kits (VEHICLE_COMPATIBILITY_SPEC, VEHICLE_CUSTOMIZATION_SPEC).
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { partModel } from '../src/kitModel'
import { parts, partsIn, slots, stock, type Part } from '../src/parts'
import { fits } from '../src/partsV2'
import { vehicle, vehicleIds, type VehicleId } from '../src/vehicles'

const v2 = ['V04', 'V05', 'V06', 'V07', 'V11', 'V12'] as const

test('compatibility follows the mounts, height limits and owning car', () => {
  // Every car takes every performance part and every rim, decal and stock look.
  for (const id of vehicleIds) {
    for (const part of Object.keys(parts) as Part[]) {
      const slot = parts[part].slot
      if (slots.indexOf(slot) < 10 || slot === 'rims' || slot === 'decal' || part.endsWith('01')) assert.ok(fits(part, id), `${part} on ${id}`)
    }
  }
  // Tyre looks replace template tyres: V2.0 cars only.
  assert.ok(fits('Y05', 'V06') && !fits('Y05', 'V01'))
  // Hot Devil: open engine, no hood mount; deck lip only; small roof items.
  assert.ok(!fits('H02', 'V11') && fits('P02', 'V11') && !fits('P03', 'V11'))
  assert.ok(fits('U06', 'V11') && !fits('U04', 'V11'))
  // Thunder Bull's hood mount opens once the cowl hood replaces the blower.
  assert.ok(!fits('H03', 'V04') && fits('H03', 'V04', { bodykit: 'K02' }))
  // Neon Phantom: low scoop only; Sugar Rush: the cone owns the roof.
  assert.ok(fits('H02', 'V07') && !fits('H03', 'V07'))
  assert.ok(!fits('U06', 'V12'))
  // Clean roof only where there is stock roof gear; body kits on their own car.
  assert.ok(fits('U11', 'V06') && !fits('U11', 'V05'))
  for (const part of partsIn('bodykit').filter((p) => p !== 'K01')) assert.equal(vehicleIds.filter((id) => fits(part, id)).length, 1, part)
  // Kart and buggy: no spoiler mount; kart: no hood or roof either.
  assert.ok(!fits('P03', 'V02') && !fits('H02', 'V03') && !fits('U06', 'V03') && fits('U06', 'V02'))
})

test('every shared look builds real geometry on every car it fits', () => {
  for (const id of vehicleIds)
    for (const slot of ['rims', 'decal', 'tireLook', 'spoiler', 'tips', 'hood', 'roof'] as const)
      for (const part of partsIn(slot)) {
        if (part.endsWith('01') || !/^(M0[5-9]|M10|D0[5-8]|[YPZHU]\d\d)$/.test(part) || part === 'U11') continue
        const kit = id === 'V04' ? { bodykit: 'K02' as Part } : undefined
        if (!fits(part, id, kit)) continue
        let triangles = 0
        partModel(part, id).traverse((o) => {
          if (o instanceof T.Mesh) triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3
        })
        assert.ok(triangles > 12, `${part} on ${id}: ${triangles} triangles`)
      }
})

test('every catalogue thumbnail exists, and only for parts that fit', () => {
  const catalogue = JSON.parse(readFileSync('public/assets/parts/catalogue.json', 'utf8')) as Record<VehicleId, Part[]>
  for (const id of vehicleIds) {
    assert.ok(catalogue[id]?.length, id)
    for (const part of catalogue[id]) {
      assert.ok(existsSync(`public/assets/parts/${id}-${part}.webp`), `${id}-${part}`)
      if (vehicle(id).art) assert.ok(fits(part, id, id === 'V04' ? { bodykit: 'K02' } : undefined), `${id}-${part} listed but does not fit`)
    }
  }
  for (const id of v2) for (const kit of partsIn('bodykit').filter((p) => p !== 'K01' && fits(p, id))) assert.ok(catalogue[id].includes(kit), `${id} ${kit}`)
})

test('body kits ship in the car GLBs with the stock nodes they replace', async () => {
  const hides: Partial<Record<Part, string[]>> = { K02: ['Engine'], K03: ['Bumper', 'Splitter'], K04: ['Hood'], K07: ['RearBumper'], K08: ['Spoiler'], K10: ['Blower'], K12: ['ServiceWindow'], K13: ['Cone'] }
  for (const id of v2) {
    const data = readFileSync(`public/assets/${vehicle(id).asset}`)
    const scene = await new Promise<T.Group>((resolve, reject) =>
      new GLTFLoader().parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '', (g) => resolve(g.scene), reject),
    )
    const swappable = scene.getObjectByName('VehicleRoot')!.userData.swappable as string[]
    for (const kit of partsIn('bodykit').filter((p) => p !== 'K01' && fits(p, id))) {
      const nodes: T.Object3D[] = []
      scene.traverse((o) => o.userData.kit === kit && o.parent?.name === 'LOD0' && nodes.push(o))
      assert.ok(nodes.length, `${id} ${kit} in LOD0`)
      for (const h of hides[kit] ?? []) {
        assert.ok((nodes[0].userData.hides as string[]).includes(h), `${kit} hides ${h}`)
        assert.ok(swappable.includes(h), `${id} keeps ${h} separate`)
      }
    }
  }
})

test('old saves load with the new slots at stock, and a look that does not fit drops to stock', async () => {
  const { readProfile, kitFor, fitPart, newProfile, saveProfile } = await import('../src/profile')
  const { platform } = await import('../src/platform')
  const store = new Map<string, string>()
  Object.defineProperty(platform, 'storage', {
    configurable: true,
    get: () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }),
  })
  // A pre-V2.0 save: thirteen slots, no paint2By.
  const old = { ...newProfile(), cars: ['V01', 'V02'], parts: ['E02'], kits: { V01: { ...Object.fromEntries(slots.slice(0, 13).map((s) => [s, stock()[s]])), engine: 'E02' } } }
  store.set('motorville.profile.1', JSON.stringify(old))
  const loaded = readProfile()
  assert.equal(kitFor(loaded, 'V01').engine, 'E02')
  for (const slot of ['tireLook', 'spoiler', 'tips', 'hood', 'roof', 'bodykit'] as const) assert.equal(kitFor(loaded, 'V01')[slot], stock()[slot])
  // The garage refuses a look with no mount on the car, and a tampered save cannot keep one.
  loaded.tokens = 500
  loaded.vehicle = 'V03'
  loaded.cars.push('V03')
  assert.equal(fitPart(loaded, 'U06'), false, 'the kart has no roof mount')
  loaded.vehicle = 'V02'
  assert.ok(fitPart(loaded, 'U06'))
  assert.ok(saveProfile(loaded))
  store.set('motorville.profile.1', JSON.stringify({ ...loaded, kits: { ...loaded.kits, V03: { ...stock(), roof: 'U06' } } }))
  assert.equal(kitFor(readProfile(), 'V03').roof, 'U01')
})

test('second paint: two-tone V2.0 cars only, owned finishes only, survives a reload', async () => {
  const { readProfile, newProfile, saveProfile, equip2, selectVehicle } = await import('../src/profile')
  const { platform } = await import('../src/platform')
  const store = new Map<string, string>()
  Object.defineProperty(platform, 'storage', {
    configurable: true,
    get: () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }),
  })
  const p = newProfile()
  assert.equal(equip2(p, 0), false, 'V01 has no second paint')
  p.tokens = 1000
  assert.ok(selectVehicle(p, 'V05'))
  assert.equal(equip2(p, 3), false, 'finish 3 not owned')
  p.unlocked.push(3)
  assert.ok(equip2(p, 3))
  assert.ok(saveProfile(p))
  assert.equal(readProfile().paint2By.V05, 3)
  // A tampered save cannot give a second paint to a car without one, or an unowned finish.
  store.set('motorville.profile.1', JSON.stringify({ ...p, paint2By: { V01: 3, V05: 9 } }))
  assert.deepEqual(readProfile().paint2By, {})
})
