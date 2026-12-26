import * as T from 'three'
import { loadGlb } from '../assetFile'
import { atlasMaterial } from './atlas'
// Blender kit of the loaded 3D course (public/assets/<site>-kit.glb, built by
// tools/blender_<site>.py on tools/pixel_kit.py). Each asset is one node; its TEXCOORD_0 is the
// tiling coordinate and TEXCOORD_1 the atlas cell, copied into the aTileUV
// and aTile attributes the atlas shader reads.
//
// Scatter props (trees, shrubs, rocks) are drawn as InstancedMesh chunks on
// a 160 m grid, so frustum culling works per chunk; past `farDistance` a
// chunk swaps to the flatter far LOD of the same asset.

const geometries = new Map<string, T.BufferGeometry>()
// One material per draw variant: three.js re-resolves the program whenever a
// shared material alternates between plain, instanced and instance-coloured
// meshes, which cost more than the drawing itself.
export const kitMaterial = atlasMaterial()
export const instancedMaterial = atlasMaterial()
export const tintedMaterial = atlasMaterial()
export const kitReady = () => geometries.size > 0

export async function loadKit(id: string) {
  const gltf = await loadGlb(id + '-kit.glb')
  gltf.scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const g = (o.geometry as T.BufferGeometry).clone()
    const uv = g.getAttribute('uv'),
      cell = g.getAttribute('uv1')
    if (!uv || !cell) throw new Error('Kit asset ' + o.name + ' is missing its UV maps')
    g.setAttribute('aTileUV', uv)
    g.setAttribute('aTile', cell)
    g.deleteAttribute('uv')
    g.deleteAttribute('uv1')
    // Loose stones and shrubs were modelled above their origin (up to 3 m), so
    // they hung in the air: seat each on the ground, its foot a little buried.
    g.computeBoundingBox()
    if (/^(rock|shrub|tetrapod)/.test(o.name)) {
      const { min, max } = g.boundingBox!
      if (min.y > 0) g.translate(0, -min.y - 0.18 * (max.y - min.y), 0)
    }
    g.computeBoundingSphere()
    geometries.set(o.name, g)
  })
}
export function kitGeometry(name: string) {
  const g = geometries.get(name)
  if (!g) throw new Error('Unknown kit asset ' + name)
  return g
}
export const kitNames = () => [...geometries.keys()]
export const hasKit = (name: string) => geometries.has(name)

/** One placed copy of a kit asset. */
export function kitMesh(name: string) {
  const m = new T.Mesh(kitGeometry(name), kitMaterial)
  m.name = name
  return m
}

/**
 * Far LOD: the Blender `<name>_lod` mesh when there is one (trees: fewer
 * facets, same closed outline), else the asset itself. Faces are never
 * dropped: every kit asset is a closed solid and removing its undersides
 * would open holes (crowns and fronds are seen from below on hills).
 */
function farGeometry(name: string) {
  return geometries.get(name + '_lod') ?? kitGeometry(name)
}

export interface Placement {
  name: string
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  tint?: T.Color
}

const CHUNK = 160
const white = new T.Color(1, 1, 1)
/** Instanced chunks with near and far LOD, updated from the camera. */
export class Scatter {
  readonly group = new T.Group()
  private chunks: { centre: T.Vector3; near: T.InstancedMesh[]; far: T.InstancedMesh[] }[] = []
  instances = 0
  constructor(
    placements: Placement[],
    // 70 m since Environment Art V7: factory trees (300-600 tris) swap to
    // their pixel-era low-poly far LOD sooner; a chunk is near while the
    // camera is within farDistance + 0.7 chunk (~182 m) of its centre.
    readonly farDistance = 70,
    /** Chunks past this distance are not drawn at all (long fogged courses). */
    readonly cullDistance = Infinity,
  ) {
    this.group.name = 'WorldScatter'
    const byChunk = new Map<string, Placement[]>()
    for (const p of placements) {
      const key = Math.floor(p.x / CHUNK) + ',' + Math.floor(p.z / CHUNK)
      if (!byChunk.has(key)) byChunk.set(key, [])
      byChunk.get(key)!.push(p)
    }
    const m = new T.Matrix4(),
      q = new T.Quaternion(),
      up = new T.Vector3(0, 1, 0)
    for (const list of byChunk.values()) {
      const centre = new T.Vector3()
      list.forEach((p) => centre.add(new T.Vector3(p.x, p.y, p.z)))
      centre.divideScalar(list.length)
      const names = [...new Set(list.map((p) => p.name))]
      const near: T.InstancedMesh[] = [],
        far: T.InstancedMesh[] = []
      for (const name of names) {
        const items = list.filter((p) => p.name === name)
        for (const lod of ['near', 'far'] as const) {
          const mesh = new T.InstancedMesh(lod === 'near' ? kitGeometry(name) : farGeometry(name), tintedMaterial, items.length)
          items.forEach((p, i) => {
            q.setFromAxisAngle(up, p.yaw)
            m.compose(new T.Vector3(p.x, p.y, p.z), q, new T.Vector3(p.scale, p.scale, p.scale))
            mesh.setMatrixAt(i, m)
            mesh.setColorAt(i, p.tint ?? white)
          })
          mesh.computeBoundingSphere()
          mesh.name = name + '-' + lod
          // Far chunks receive but never cast. They must keep receiveShadow
          // like the near chunks: a shared material that alternates between
          // receiving and not recompiles its program lookup every draw.
          if (lod === 'far') {
            mesh.visible = false
            mesh.userData.receiveOnly = true
            far.push(mesh)
          } else near.push(mesh)
          this.group.add(mesh)
        }
        this.instances += items.length
      }
      this.chunks.push({ centre, near, far })
    }
  }
  update(camera: T.Vector3) {
    for (const c of this.chunks) {
      const d = Math.hypot(c.centre.x - camera.x, c.centre.z - camera.z)
      const isFar = d > this.farDistance + CHUNK * 0.7,
        gone = d > this.cullDistance + CHUNK * 0.7
      for (const m of c.near) m.visible = !isFar && !gone
      for (const m of c.far) m.visible = isFar && !gone
    }
  }
}

/** One factory prop placed with a full transform (non-uniform scale). */
export interface ProximityItem {
  name: string
  matrix: T.Matrix4
  /** Always the far mesh (distant hills). */
  farOnly?: boolean
}

/**
 * Per-instance LOD for courses too small for Scatter's 160 m chunks (M01,
 * Environment Art V7): every asset is one near and one far InstancedMesh
 * over the whole course; instances move between them by distance to the
 * camera, re-partitioned whenever the camera has moved 3 m. Two draw calls
 * per asset; far instances receive shadows but do not cast.
 */
export class ProximityScatter {
  readonly group = new T.Group()
  private sets: { near: T.InstancedMesh; far: T.InstancedMesh; items: ProximityItem[]; at: T.Vector3[] }[] = []
  private last = new T.Vector3(Infinity, 0, 0)
  instances = 0
  constructor(
    items: ProximityItem[],
    geometry: (name: string, lod: 'near' | 'far') => T.BufferGeometry,
    private nearDistance: number,
  ) {
    this.group.name = 'ProximityScatter'
    const byName = new Map<string, ProximityItem[]>()
    for (const it of items) {
      if (!byName.has(it.name)) byName.set(it.name, [])
      byName.get(it.name)!.push(it)
    }
    for (const [name, list] of byName) {
      const make = (lod: 'near' | 'far') => {
        const m = new T.InstancedMesh(geometry(name, lod), instancedMaterial, list.length)
        list.forEach((it, i) => m.setMatrixAt(i, it.matrix))
        // Bounds of the full set, kept while `count` changes.
        m.computeBoundingSphere()
        m.instanceMatrix.setUsage(T.DynamicDrawUsage)
        m.name = name + '-' + lod
        this.group.add(m)
        return m
      }
      const near = make('near'),
        far = make('far')
      far.userData.receiveOnly = true
      this.sets.push({ near, far, items: list, at: list.map((it) => new T.Vector3().setFromMatrixPosition(it.matrix)) })
      this.instances += list.length
    }
  }
  update(camera: T.Vector3) {
    if (this.last.distanceToSquared(camera) < 9) return
    this.last.copy(camera)
    const r2 = this.nearDistance ** 2
    for (const s of this.sets) {
      let n = 0,
        f = 0
      s.items.forEach((it, i) => {
        const p = s.at[i]
        const dx = p.x - camera.x,
          dz = p.z - camera.z
        if (!it.farOnly && dx * dx + dz * dz < r2) s.near.setMatrixAt(n++, it.matrix)
        else s.far.setMatrixAt(f++, it.matrix)
      })
      s.near.count = n
      s.far.count = f
      s.near.visible = n > 0
      s.far.visible = f > 0
      s.near.instanceMatrix.needsUpdate = true
      s.far.instanceMatrix.needsUpdate = true
    }
  }
}
