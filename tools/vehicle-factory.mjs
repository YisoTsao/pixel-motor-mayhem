import { createCanvas } from '@napi-rs/canvas'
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

function render(root, direction, width, height, file) {
  const canvas = createCanvas(width, height),
    ctx = canvas.getContext('2d')
  const box = new T.Box3().setFromObject(root),
    center = box.getCenter(new T.Vector3())
  const eye = new T.Vector3(...direction).normalize(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
  const light = new T.Vector3(-0.52, 0.87, 0.53).normalize()
  camera.position.copy(center).addScaledVector(eye, 14)
  camera.lookAt(center)
  camera.updateMatrixWorld()
  root.updateWorldMatrix(true, true)
  const rows = []
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const geo = mesh.geometry,
      pos = geo.attributes.position,
      color = geo.attributes.color
    const normals = new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
    const index = geo.index,
      count = index ? index.count : pos.count
    for (let i = 0; i < count; i += 3) {
      const ids = [i, i + 1, i + 2].map((j) => (index ? index.getX(j) : j))
      const points = ids.map((j) =>
        new T.Vector3().fromBufferAttribute(pos, j).applyMatrix4(mesh.matrixWorld),
      )
      const normal = new T.Vector3()
        .fromBufferAttribute(geo.attributes.normal, ids[0])
        .applyNormalMatrix(normals)
      if (normal.dot(eye) < -0.015) continue
      const projected = points.map((p) => p.applyMatrix4(camera.matrixWorldInverse))
      const z = projected.reduce((sum, p) => sum + p.z, 0) / 3
      const rgb = color
        ? new T.Color().fromBufferAttribute(color, ids[0])
        : mesh.material.color.clone()
      const illumination = mesh.material.isMeshBasicMaterial
        ? 1
        : 0.58 + Math.round(Math.max(0, light.dot(normal)) * 4) * 0.14
      rows.push({ projected, z, color: '#' + rgb.multiplyScalar(illumination).getHexString() })
    }
  })
  if (!rows.length) return false
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (const { projected } of rows)
    for (const p of projected) {
      x0 = Math.min(x0, p.x)
      x1 = Math.max(x1, p.x)
      y0 = Math.min(y0, p.y)
      y1 = Math.max(y1, p.y)
    }
  const scale = Math.min(
    (width - 20) / Math.max(0.02, x1 - x0),
    (height - 14) / Math.max(0.02, y1 - y0),
  )
  ctx.fillStyle = '#293544'
  ctx.fillRect(0, 0, width, height)
  for (const row of rows.sort((a, b) => a.z - b.z)) {
    ctx.beginPath()
    row.projected.forEach((p, i) =>
      ctx[i ? 'lineTo' : 'moveTo'](
        width / 2 + (p.x - (x0 + x1) / 2) * scale,
        height / 2 - (p.y - (y0 + y1) / 2) * scale,
      ),
    )
    ctx.closePath()
    ctx.fillStyle = row.color
    ctx.strokeStyle = row.color
    ctx.lineWidth = 0.6
    ctx.fill()
    ctx.stroke()
  }
  writeFileSync(file, canvas.toBuffer(file.endsWith('.webp') ? 'image/webp' : 'image/png'))
  return true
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
