// Shop thumbnails for the V2.0 car and part catalogue, rendered from the real
// 3D models with the same software renderer as tools/vehicle-factory.mjs:
// every part on the V2.0 cars, the V2.0 shared looks on V01-V03, and the
// body kits straight from each car's GLB (Kit_Kxx, LOD0). Only parts that fit
// the car (src/partsV2.ts fits) get a picture; existing V01-V03 thumbnails are
// kept. Merges public/assets/parts/catalogue.json.
//   npx tsx tools/vehicles/part-thumbnails.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { render } from '../thumb-render.mjs'
import { partModel } from '../../src/kitModel.ts'
import { fits, mountsOf } from '../../src/partsV2.ts'
import { parts } from '../../src/parts.ts'
import { vehicle, vehicleIds } from '../../src/vehicles.ts'

const dir = 'public/assets/parts'
const catalogue = JSON.parse(readFileSync(`${dir}/catalogue.json`, 'utf8'))
const legacyParts = new Set(Object.keys(parts).filter((p) => !/^(M0[5-9]|M10|D0[5-8]|[YPZHUK]\d\d)$/.test(p)))

async function kitNode(id, part) {
  const data = readFileSync(`public/assets/${vehicle(id).asset}`)
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  const scene = await new Promise((resolve, reject) => new GLTFLoader().parse(buffer, '', (g) => resolve(g.scene), reject))
  const art = vehicle(id).art
  const group = new T.Group()
  for (const name of [`Kit_${part}`, `Kit_${part}_L`, `Kit_${part}_R`]) {
    const node = scene.getObjectByName(name)
    if (!node) continue
    node.updateWorldMatrix(true, true)
    node.traverse((m) => {
      if (!(m instanceof T.Mesh)) return
      // Bake the material colour into the vertex colours (paint, paint2, decal).
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld)
      const base = new T.Color(m.material.name === 'paint2' ? art.paint2 : m.material.name === 'decal' ? art.decal : m.material.name.startsWith('#') ? art.paint : '#ffffff')
      const col = g.getAttribute('color')
      if (col) for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * base.r, col.getY(i) * base.g, col.getZ(i) * base.b)
      group.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })))
    })
  }
  return group
}

let made = 0
for (const id of vehicleIds) {
  const list = new Set(catalogue[id] ?? [])
  const v2car = !!vehicle(id).art
  for (const part of Object.keys(parts)) {
    if (!v2car && legacyParts.has(part)) continue // V01-V03 legacy thumbnails stay as they are
    const opened = mountsOf(id).hood?.requires ? { bodykit: mountsOf(id).hood.requires } : undefined
    if (!fits(part, id, opened)) {
      list.delete(part)
      continue
    }
    const model = parts[part].slot === 'bodykit' ? (part === 'K01' ? new T.Group() : await kitNode(id, part)) : partModel(part, id)
    const file = `${dir}/${id}-${part}.webp`
    if (render(model, [1, 0.6, part.startsWith('X') || part.startsWith('R') || part.startsWith('P') || part.startsWith('Z') ? -1 : 1], 160, 96, file)) {
      list.add(part)
      made++
    } else list.delete(part)
  }
  catalogue[id] = [...list].sort()
}
writeFileSync(`${dir}/catalogue.json`, JSON.stringify(catalogue))
console.log('thumbnails rendered:', made, Object.fromEntries(Object.entries(catalogue).map(([k, v]) => [k, v.length])))
for (const id of vehicleIds) if (!existsSync(`${dir}/${id}-M05.webp`)) console.log('missing rim thumbnail for', id)
