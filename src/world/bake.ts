import type { FarData, TerrainData } from './terrain'
import type { Placement } from './kit'
import { Color } from 'three'
// Baked 3D course world (public/assets/<site>-world.bin, written by
// tools/bake-world.ts): terrain heights, road distance, material weights and
// cell flags, the far field and every scatter placement. Loading it replaces
// the ≈80k height samples against the road and the scatter search at boot.
//
// Binary layout (little endian, gzip on disk):
//   "PMW1"  u32 header bytes  header JSON (padded to 4)  arrays, 4-aligned
// The header lists each array as [name, type, byte offset, length].

export const BAKE_VERSION = 1
export interface Baked {
  version: number
  site: string
  terrain: TerrainData
  far: FarData
  scatter: Placement[]
}
type ArrayKind = 'f32' | 'u16' | 'u8'
const ctor = { f32: Float32Array, u16: Uint16Array, u8: Uint8Array }

export function encodeBake(b: Baked) {
  const names = [...new Set(b.scatter.map((p) => p.name))]
  const index = new Uint8Array(b.scatter.map((p) => names.indexOf(p.name)))
  const place = new Float32Array(b.scatter.length * 5),
    tint = new Uint8Array(b.scatter.length * 3)
  b.scatter.forEach((p, k) => {
    place.set([p.x, p.y, p.z, p.yaw, p.scale], k * 5)
    const c = p.tint ?? new Color(1, 1, 1)
    tint.set([c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, Math.round(v * 200)))), k * 3)
  })
  const arrays: [string, ArrayKind, ArrayLike<number> & { byteLength: number; buffer: ArrayBufferLike }][] = [
    ['heights', 'f32', b.terrain.heights],
    ['road', 'u16', b.terrain.road],
    ['weights', 'u8', b.terrain.weights],
    ['cells', 'u8', b.terrain.cells],
    ['farHeights', 'f32', b.far.heights],
    ['farWeights', 'u8', b.far.weights],
    ['scatterIndex', 'u8', index],
    ['scatterPlace', 'f32', place],
    ['scatterTint', 'u8', tint],
  ]
  let offset = 0
  const table: [string, ArrayKind, number, number][] = []
  for (const [name, kind, data] of arrays) {
    table.push([name, kind, offset, data.length])
    offset += Math.ceil(data.byteLength / 4) * 4
  }
  const header = new TextEncoder().encode(
    JSON.stringify({
      version: b.version,
      site: b.site,
      nx: b.terrain.nx,
      nz: b.terrain.nz,
      farN: b.far.n,
      names,
      arrays: table,
    }),
  )
  const headerBytes = Math.ceil(header.length / 4) * 4
  const out = new Uint8Array(8 + headerBytes + offset)
  out.set([0x50, 0x4d, 0x57, 0x31])
  new DataView(out.buffer).setUint32(4, headerBytes, true)
  out.set(header, 8)
  out.fill(0x20, 8 + header.length, 8 + headerBytes)
  table.forEach(([, , at], k) => {
    const data = arrays[k][2]
    out.set(new Uint8Array(data.buffer, (data as Uint8Array).byteOffset, data.byteLength), 8 + headerBytes + at)
  })
  return out
}

export function decodeBake(bytes: Uint8Array): Baked {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4d || bytes[2] !== 0x57 || bytes[3] !== 0x31)
    throw new Error('Not a baked world file')
  const headerBytes = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true)
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + headerBytes)))
  const base = bytes.byteOffset + 8 + headerBytes
  // Copy into an aligned buffer so typed views work for any input offset.
  const body = bytes.buffer.slice(base, bytes.byteOffset + bytes.byteLength)
  const get = <K extends ArrayKind>(name: string) => {
    const [, kind, at, length] = (header.arrays as [string, K, number, number][]).find((a) => a[0] === name)!
    return new ctor[kind](body as ArrayBuffer, at, length) as InstanceType<(typeof ctor)[K]>
  }
  const index = get<'u8'>('scatterIndex'),
    place = get<'f32'>('scatterPlace'),
    tint = get<'u8'>('scatterTint')
  const scatter: Placement[] = []
  for (let k = 0; k < index.length; k++)
    scatter.push({
      name: header.names[index[k]],
      x: place[k * 5],
      y: place[k * 5 + 1],
      z: place[k * 5 + 2],
      yaw: place[k * 5 + 3],
      scale: place[k * 5 + 4],
      tint: new Color(tint[k * 3] / 200, tint[k * 3 + 1] / 200, tint[k * 3 + 2] / 200),
    })
  return {
    version: header.version,
    site: header.site,
    terrain: {
      nx: header.nx,
      nz: header.nz,
      heights: get<'f32'>('heights'),
      road: get<'u16'>('road'),
      weights: get<'u8'>('weights'),
      cells: get<'u8'>('cells'),
    },
    far: { n: header.farN, heights: get<'f32'>('farHeights'), weights: get<'u8'>('farWeights') },
    scatter,
  }
}

let loaded: Baked | undefined
/** The bake fetched by loadBake(), if any. */
export const bake = () => loaded
/** Fetches the site's baked world; resolves undefined when there is none. */
export async function loadBake(site: string, base = import.meta.env.BASE_URL) {
  try {
    const res = await fetch(base + 'assets/' + site + '-world.bin')
    if (!res.ok) return undefined
    const payload = new Uint8Array(await res.arrayBuffer())
    // Static servers may already have decoded the gzip (Content-Encoding).
    const bytes =
      payload[0] === 0x1f && payload[1] === 0x8b
        ? new Uint8Array(
            await new Response(new Blob([payload]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
          )
        : payload
    const b = decodeBake(bytes)
    if (b.version !== BAKE_VERSION || b.site !== site) return undefined
    loaded = b
    return b
  } catch (error) {
    console.warn('Baked world unavailable, building live', error)
    return undefined
  }
}
