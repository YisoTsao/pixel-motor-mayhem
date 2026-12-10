import { Scene, Mesh, Color } from 'three'
import { createCanvas } from '@napi-rs/canvas'
import { gzipSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { readFileSync } from 'node:fs'
import { scenery } from '../src/scenery'
import { setNatureKit } from '../src/natureKit'
Object.assign(globalThis, { document: { createElement: () => createCanvas(512, 128) } })
setNatureKit(JSON.parse(readFileSync('public/assets/nature-kit.json', 'utf8')))
const scene = new Scene()
scenery(scene)
interface Chunk {
  start: number
  count: number
  texture?: string
  replaceable?: 'soda-station' | 'diner' | 'grandstand'
}
const groups: Chunk[] = []
const records: Buffer[] = [],
  directory = 'public/assets/'
let total = 0,
  labels = 0
scene.traverse((object) => {
  if (!(object instanceof Mesh)) return
  const geo = object.geometry,
    pos = geo.getAttribute('position'),
    normal = geo.getAttribute('normal'),
    uv = geo.getAttribute('uv'),
    tints = geo.getAttribute('color')
  const color: Color = object.material.color,
    group: Chunk = { start: total, count: pos.count }
  const owner = object.parent?.name
  if (owner === 'soda-station' || owner === 'diner' || owner === 'grandstand') group.replaceable = owner
  total += pos.count
  if (object.material.map) {
    group.texture = 'motorville-sign-' + labels++ + '.png'
    writeFileSync(directory + group.texture, object.material.map.image.toBuffer('image/png'))
  }
  const data = Buffer.alloc(pos.count * 16)
  for (let i = 0; i < pos.count; i++) {
    const k = i * 16
    for (const [j, value] of [pos.getX(i), pos.getY(i), pos.getZ(i)].entries())
      data.writeInt16LE(Math.round(value * 64), k + 2 * j)
    for (const [j, value] of [normal.getX(i), normal.getY(i), normal.getZ(i)].entries())
      data.writeInt8(Math.round(value * 127), k + 6 + j)
    // Voxel kit meshes carry per-vertex colour; the rest use one material colour.
    data[k + 9] = Math.round((tints ? tints.getX(i) : color.r) * 255)
    data[k + 10] = Math.round((tints ? tints.getY(i) : color.g) * 255)
    data[k + 11] = Math.round((tints ? tints.getZ(i) : color.b) * 255)
    if (uv) {
      data.writeUInt16LE(Math.round(uv.getX(i) * 65535), k + 12)
      data.writeUInt16LE(Math.round(uv.getY(i) * 65535), k + 14)
    }
  }
  records.push(data)
  groups.push(group)
})
writeFileSync(directory + 'motorville.mesh.gz', gzipSync(Buffer.concat(records), { level: 9 }))
writeFileSync(directory + 'motorville.json', JSON.stringify({ vertices: total, groups }))
console.log(total + ' baked vertices, ' + labels + ' signs')
