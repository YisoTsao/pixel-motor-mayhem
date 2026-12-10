import * as T from 'three'
import { groundGrain } from './surface'
import { loadStationModel } from './stationModel'
interface Chunk {
  start: number
  count: number
  texture?: string
  replaceable?: 'soda-station' | 'diner' | 'grandstand'
}
export async function loadFairgrounds() {
  const base = import.meta.env.BASE_URL + 'assets/'
  const [layout, packed, station] = await Promise.all([
    fetch(base + 'motorville.json'),
    fetch(base + 'motorville.mesh.gz'),
    new URLSearchParams(location.search).has('originalScenery')
      ? null
      : loadStationModel().catch((error) => {
          console.warn('Using baked Motorville station', error)
          return null
        }),
  ])
  if (!layout.ok || !packed.ok || !packed.body)
    throw new Error('Motorville track asset is unavailable')
  const meta: { vertices: number; groups: Chunk[] } = await layout.json()
  // Some static servers serve .gz with Content-Encoding; fetch then decodes it.
  const payload = await packed.arrayBuffer()
  const header = new Uint8Array(payload)
  const bytes =
    header[0] === 0x1f && header[1] === 0x8b
      ? await new Response(
          new Blob([payload]).stream().pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer()
      : payload
  if (bytes.byteLength !== meta.vertices * 16)
    throw new Error('Motorville track asset is incomplete')
  const group = new T.Group()
  const replacement = station && meta.groups.some((chunk) => chunk.replaceable === 'soda-station')
  const chunks = replacement ? meta.groups.filter((chunk) => chunk.replaceable !== 'soda-station') : meta.groups
  if (replacement && station) {
    station.position.set(-89, 0, 25)
    station.rotation.y = -0.92
    group.add(station)
  }
  const plain = groundGrain(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
  const materials: T.Material[] = [plain]
  const geometry = new T.BufferGeometry()
  function attribute(
    data: Int16Array | Int8Array | Uint8Array | Uint16Array,
    stride: number,
    size: number,
    offset: number,
    normalized: boolean,
  ) {
    return new T.InterleavedBufferAttribute(
      new T.InterleavedBuffer(data, stride),
      size,
      offset,
      normalized,
    )
  }
  geometry.setAttribute('position', attribute(new Int16Array(bytes), 8, 3, 0, false))
  geometry.setAttribute('normal', attribute(new Int8Array(bytes), 16, 3, 6, true))
  geometry.setAttribute('color', attribute(new Uint8Array(bytes), 16, 3, 9, true))
  geometry.setAttribute('uv', attribute(new Uint16Array(bytes), 8, 2, 6, true))
  const signs = await Promise.all(
    chunks.map(async (chunk) => {
      if (!chunk.texture) return 0
      const map = await new T.TextureLoader().loadAsync(base + chunk.texture)
      map.colorSpace = T.SRGBColorSpace
      map.magFilter = T.NearestFilter
      return materials.push(new T.MeshBasicMaterial({ map, side: T.DoubleSide })) - 1
    }),
  )
  // Draw groups merge across neighbouring chunks of one material, but not
  // across replaceable sets, so hideBakedSets() can drop a whole building.
  const tags: (string | undefined)[] = []
  for (const [index, chunk] of chunks.entries()) {
    const mat = signs[index]
    const last = geometry.groups.at(-1)
    if (last && last.materialIndex === mat && last.start + last.count === chunk.start && tags.at(-1) === chunk.replaceable)
      last.count += chunk.count
    else {
      geometry.addGroup(chunk.start, chunk.count, mat)
      tags.push(chunk.replaceable)
    }
  }
  const m = new T.Mesh(geometry, materials)
  // main.ts swaps materials[0] to the material library (world/libraryGround.ts)
  m.name = 'fairgrounds-baked'
  m.userData.groupTags = tags
  m.scale.setScalar(1 / 64)
  group.add(m)
  return group
}

/**
 * Drops the untextured draw groups of baked replaceable sets (`diner`,
 * `grandstand`) once their factory models are placed; textured sign
 * boards stay (the new models carry their posts).
 */
export function hideBakedSets(fairgrounds: T.Object3D, sets: string[]) {
  const m = fairgrounds.getObjectByName('fairgrounds-baked')
  if (!(m instanceof T.Mesh)) return
  const tags: (string | undefined)[] = m.userData.groupTags ?? []
  const g = m.geometry as T.BufferGeometry
  const kept = g.groups
    .map((grp, k) => ({ grp: { ...grp }, tag: tags[k] }))
    .filter(({ grp, tag }) => !(tag && sets.includes(tag) && grp.materialIndex === 0))
  g.clearGroups()
  for (const { grp } of kept) g.addGroup(grp.start, grp.count, grp.materialIndex)
  m.userData.groupTags = kept.map(({ tag }) => tag)
}
