import { render } from './thumb-render.mjs'
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import {
  buildCherryBody,
  heroExhaust,
  heroRim,
  heroWheel,
  heroWing,
} from '../src/vehicleFactory.ts'
import { partModel } from '../src/kitModel.ts'
import { parts } from '../src/parts.ts'
import { vehicleIds, vehicle } from '../src/vehicles.ts'

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((result) => {
      this.result = result
      this.onloadend?.()
    })
  }
}

const assetDir = 'art/vehicles/cherry-v3'
const thumbDir = 'public/assets/parts'
mkdirSync(assetDir, { recursive: true })
mkdirSync(thumbDir, { recursive: true })
function assemble(lod) {
  const car = buildCherryBody(undefined, lod)
  const { track, base, radius } = vehicle('V01').chassis
  for (const [z, row] of [
    [base / 2, 'F'],
    [-base / 2, 'R'],
  ])
    for (const [sign, side] of [
      [1, 'L'],
      [-1, 'R'],
    ]) {
      const wheel = heroWheel(lod)
      wheel.name = 'Wheel_' + row + side
      wheel.position.set((sign * track) / 2, radius, z)
      wheel.scale.x = sign
      wheel.add(heroRim('M01', lod ? 14 : 20))
      car.add(wheel)
    }
  car.add(heroWing(), heroExhaust())
  return car
}

function audit(root) {
  const totals = { meshes: 0, triangles: 0, degenerate: 0, openEdges: 0, nonManifoldEdges: 0 }
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const p = mesh.geometry.attributes.position,
      index = mesh.geometry.index
    const count = index ? index.count : p.count
    const edges = new Map()
    const vertices = Array.from({ length: p.count }, (_, i) =>
      [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 100000)).join(','),
    )
    totals.meshes++
    totals.triangles += count / 3
    for (let i = 0; i < count; i += 3) {
      const triangle = [i, i + 1, i + 2].map((j) => vertices[index ? index.getX(j) : j])
      if (new Set(triangle).size < 3) {
        totals.degenerate++
        continue
      }
      for (let j = 0; j < 3; j++) {
        const edge = [triangle[j], triangle[(j + 1) % 3]].sort().join('|')
        edges.set(edge, (edges.get(edge) || 0) + 1)
      }
    }
    for (const n of edges.values()) {
      if (n === 1) totals.openEdges++
      if (n > 2) totals.nonManifoldEdges++
    }
  })
  return totals
}

const metadata = { chassis: vehicle('V01').chassis, stock: [], variants: {} }
for (const lod of [0, 1]) {
  const model = assemble(lod),
    file = assetDir + '/cherry-lod' + lod + '.glb'
  const quality = audit(model)
  if (quality.openEdges || quality.nonManifoldEdges || quality.degenerate)
    throw new Error(JSON.stringify(quality))
  model.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const m = mesh.material
    mesh.material = new T.MeshStandardMaterial({
      color: m.color,
      transparent: m.transparent,
      opacity: m.opacity,
      roughness: mesh.name.match(/Rim|Bumper|Spoke/) ? 0.38 : 0.77,
      emissive: m.emissive,
      emissiveIntensity: m.emissiveIntensity,
    })
  })
  writeFileSync(file, Buffer.from(await new GLTFExporter().parseAsync(model, { binary: true })))
  metadata.stock.push({ lod, ...quality, bytes: statSync(file).size })
  if (lod === 0)
    for (const [name, eye] of Object.entries({
      front: [0, 0.14, 1],
      side: [1, 0.12, 0],
      rear: [0, 0.14, -1],
      threeQuarter: [1, 0.59, 1.6],
    }))
      render(model, eye, 768, 432, assetDir + '/' + name + '.png')
}
for (const id of vehicleIds) {
  metadata.variants[id] = []
  for (const part of Object.keys(parts)) {
    const mesh = partModel(part, id)
    if (
      render(
        mesh,
        [1, 0.6, part.startsWith('X') || part.startsWith('R') ? -1 : 1],
        160,
        96,
        thumbDir + '/' + id + '-' + part + '.webp',
      )
    )
      metadata.variants[id].push(part)
  }
}
writeFileSync(thumbDir + '/catalogue.json', JSON.stringify(metadata.variants))
writeFileSync('reports/vehicle-v3-factory.json', JSON.stringify(metadata, null, 2) + '\n')
console.log(JSON.stringify(metadata.stock))
