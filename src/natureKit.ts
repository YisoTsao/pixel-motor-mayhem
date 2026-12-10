import * as T from 'three'
// Shared voxel nature kit (trees, bushes, rocks) sculpted by
// tools/voxel_props.py and reviewed in art/environments/nature-kit.blend.
// Every course places the same props, so one load dresses all seven maps.
// Quads arrive as integers in cell units; geometry is rebuilt once per prop,
// LOD and tint and shared by every placement. Props are visual only: the
// callers keep their own colliders.

interface Lod {
  cell: number
  size: [number, number, number]
  /** [colour, axis, sign, layer, a, b, w, h] */
  quads: number[][]
}
export interface NatureKit {
  palette: string[]
  recolourable: { rock: number[] }
  items: Record<string, { near: Lod; far: Lod }>
}
export type KitLod = 'near' | 'far'

let kit: NatureKit | undefined
const cache = new Map<string, T.BufferGeometry>()
/** One vertex-coloured material for the whole kit, so batching merges it. */
export const kitMaterial = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })

export function setNatureKit(data: NatureKit) {
  kit = data
  cache.clear()
}
export async function loadNatureKit() {
  const res = await fetch(import.meta.env.BASE_URL + 'assets/nature-kit.json')
  if (!res.ok) throw new Error('Nature kit is unavailable')
  setNatureKit(await res.json())
}
export const natureKitReady = () => kit !== undefined
export function kitNames(prefix: string) {
  return kit ? Object.keys(kit.items).filter((name) => name.startsWith(prefix)) : []
}

/** Rock shades (dark, mid, light) from one course stone colour. */
export function stoneShades(color: string): string[] {
  const c = new T.Color(color)
  return [c.clone().multiplyScalar(0.72), c, c.clone().lerp(new T.Color('#ffffff'), 0.28)].map(
    (v) => '#' + v.getHexString(),
  )
}

/** Non-indexed geometry for `name`, built once per LOD and tint. */
export function kitGeometry(name: string, lod: KitLod = 'near', tint?: string[]) {
  if (!kit) throw new Error('Nature kit not loaded')
  const key = name + '|' + lod + '|' + (tint?.join() ?? '')
  const hit = cache.get(key)
  if (hit) return hit
  const item = kit.items[name]
  if (!item) throw new Error('Unknown nature kit prop ' + name)
  const { cell, size, quads } = item[lod]
  const colors = kit.palette.map((hex) => new T.Color(hex))
  if (tint) kit.recolourable.rock.forEach((slot, i) => tint[i] && colors[slot].set(tint[i]))
  const pos = new Float32Array(quads.length * 18),
    nrm = new Float32Array(quads.length * 18),
    col = new Float32Array(quads.length * 18)
  const ox = -size[0] / 2,
    oz = -size[2] / 2
  let o = 0
  for (const [c, axis, sign, layer, a, b, w, h] of quads) {
    const u = (axis + 1) % 3,
      v = (axis + 2) % 3
    const corners = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ].map(([du, dv]) => {
      const p = [0, 0, 0]
      p[axis] = layer
      p[u] = a + du
      p[v] = b + dv
      return [(p[0] + ox) * cell, p[1] * cell, (p[2] + oz) * cell]
    })
    const order = sign ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
    const n = [0, 0, 0]
    n[axis] = sign ? 1 : -1
    const { r, g, b: bl } = colors[c]
    for (const k of order) {
      pos.set(corners[k], o)
      nrm.set(n, o)
      col.set([r, g, bl], o)
      o += 3
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.BufferAttribute(nrm, 3))
  geo.setAttribute('color', new T.BufferAttribute(col, 3))
  geo.computeBoundingSphere()
  cache.set(key, geo)
  return geo
}

/**
 * Places a kit prop under `parent`. The mesh shares cached geometry; batch()
 * in scenery.ts clones it into the course's merged mesh. Without a loaded kit
 * (node tests that only need colliders) nothing is added.
 */
export function kitProp(
  parent: T.Object3D,
  name: string,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  scale: number | [number, number, number] = 1,
  lod: KitLod = 'near',
  tint?: string[],
) {
  if (!kit) return undefined
  const m = new T.Mesh(kitGeometry(name, lod, tint), kitMaterial)
  // Sink a little so stepped bases never float on gentle slopes.
  m.position.set(x, y - 0.06, z)
  m.rotation.y = yaw
  if (typeof scale === 'number') m.scale.setScalar(scale)
  else m.scale.set(...scale)
  parent.add(m)
  return m
}

/**
 * Environment Art V7 factory assets (public/assets/env-factory-kit.glb) for
 * M01. main.ts registers them once the env atlas and kit are loaded (not in
 * the pixel picture); without them the voxel kit above dresses the course.
 * Placements are collected and drawn as one proximity scatter (main.ts).
 */
export interface FactoryKit {
  geometry(name: string, lod: KitLod): T.BufferGeometry | undefined
  /**
   * Collects a placement for the proximity scatter: the parent and local
   * transform; the world matrix is taken when the scatter is built, after
   * the dressing has moved its groups (hills lift far props).
   */
  place(name: string, parent: T.Object3D, local: T.Matrix4, farOnly: boolean): void
  /** Camera distance (m) inside which factory props use their near mesh. */
  nearDistance: number
}
let factory: FactoryKit | undefined
export function setFactoryKit(kit: FactoryKit | undefined) {
  factory = kit
}
export const factoryReady = () => factory !== undefined
export const factoryNear = () => factory?.nearDistance ?? 32
const turn = new T.Quaternion(),
  upAxis = new T.Vector3(0, 1, 0)
/**
 * Places a factory asset like kitProp: the world transform goes to the
 * factory's proximity scatter (instanced, LOD by camera distance, see
 * world/kit.ts ProximityScatter) instead of a mesh in `parent`. `lod`
 * 'far' pins it to the far mesh. False when the asset is not available.
 */
export function factoryProp(
  parent: T.Object3D,
  name: string,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  scale: number | [number, number, number] = 1,
  lod: KitLod = 'near',
) {
  if (!factory || !factory.geometry(name, 'near')) return false
  const s = typeof scale === 'number' ? new T.Vector3(scale, scale, scale) : new T.Vector3(...scale)
  const local = new T.Matrix4().compose(new T.Vector3(x, y - 0.05, z), turn.setFromAxisAngle(upAxis, yaw), s)
  factory.place(name, parent, local, lod === 'far')
  return true
}
