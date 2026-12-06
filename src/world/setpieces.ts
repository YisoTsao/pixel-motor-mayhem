import * as T from 'three'
import { elevation, heading, line, pitOffset, profileAt, route, trackPoint } from '../track'
import type { RailSegment } from '../guardrail'
import { AtlasBuilder, shared, sharedVertexColour } from './atlas'
import { instancedMaterial, kitGeometry, kitMesh } from './kit'
import { bridgeSpan, roadSurface, spanInfo, tunnelSpan } from './layout'
// Set pieces shared by the 3D courses: instanced guardrail art, the tunnel
// bore and portals, the bridge structure under the deck, the start gantry,
// grandstands, hairpin chevrons and far massifs. Site dressing
// (src/world/dress/) places them.

export interface DressContext {
  art: T.Group
  /** Terrain height at (x, z). */
  ground: (x: number, z: number) => number
}

/** Bridge structure under the deck: kit asset spanning `base` m along +X. */
export function placeBridge(art: T.Object3D, name: string, base: number) {
  const info = spanInfo(bridgeSpan),
    a = heading(Math.round(info.mid)),
    grade = (profileAt(elevation, bridgeSpan[1]) - profileAt(elevation, bridgeSpan[0])) / info.length
  const b = kitMesh(name)
  b.position.copy(info.centre)
  b.rotation.set(0, a - Math.PI / 2, Math.atan(grade), 'YZX')
  b.scale.set((info.length + 14) / base, 1, 1)
  art.add(b)
  return b
}

/** A large receive-only kit mesh (mountains, islands) sunk into the ground. */
export function massif(
  ctx: DressContext,
  name: string,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  sink = 8,
) {
  const m = kitMesh(name)
  m.position.set(x, ctx.ground(x, z) - sink, z)
  m.rotation.y = yaw
  m.scale.setScalar(scale)
  m.userData.receiveOnly = true
  ctx.art.add(m)
  return m
}

/** A kit mesh on the ground. */
export function place(ctx: DressContext, name: string, x: number, z: number, yaw = 0, sink = 0.05, scale = 1) {
  const m = kitMesh(name)
  m.position.set(x, ctx.ground(x, z) - sink, z)
  m.rotation.y = yaw
  m.scale.setScalar(scale)
  ctx.art.add(m)
  return m
}

/**
 * Many kit meshes on the ground as one InstancedMesh per asset (a town of
 * houses is a handful of draw calls instead of one per house).
 */
export function placeMany(ctx: DressContext, items: [string, number, number, number][], sink = 0.05) {
  const byName = new Map<string, T.Matrix4[]>()
  const q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    one = new T.Vector3(1, 1, 1)
  for (const [name, x, z, yaw] of items) {
    if (!byName.has(name)) byName.set(name, [])
    q.setFromAxisAngle(up, yaw)
    byName.get(name)!.push(new T.Matrix4().compose(new T.Vector3(x, ctx.ground(x, z) - sink, z), q, one))
  }
  for (const [name, list] of byName) {
    const mesh = new T.InstancedMesh(kitGeometry(name), instancedMaterial, list.length)
    list.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.computeBoundingSphere()
    mesh.name = name + '-many'
    ctx.art.add(mesh)
  }
}

// ---------------------------------------------------------------- rails
export function railArt(art: T.Object3D, rails: { kind: string; segment: RailSegment }[]) {
  const byKind = new Map<string, T.Matrix4[]>()
  const add = (name: string, m: T.Matrix4) => {
    if (!byKind.has(name)) byKind.set(name, [])
    byKind.get(name)!.push(m)
  }
  const toZ = new T.Matrix4().makeRotationY(-Math.PI / 2)
  for (const { kind, segment } of rails) {
    const { from, to, rotation } = segment
    const length = Math.hypot(to.x - from.x, to.z - from.z) + 0.1
    // Beam: local +X (0..1) along the segment from `from`.
    const m = new T.Matrix4()
      .makeTranslation(from.x, from.y, from.z)
      .multiply(new T.Matrix4().makeRotationFromEuler(rotation))
      .multiply(toZ)
      .multiply(new T.Matrix4().makeScale(length, 1, 1))
    add('rail_' + kind + '_beam', m)
    if (kind !== 'concrete')
      add('rail_' + kind + '_post', new T.Matrix4().makeTranslation(from.x, from.y, from.z))
  }
  for (const [name, list] of byKind) {
    const mesh = new T.InstancedMesh(kitGeometry(name), instancedMaterial, list.length)
    list.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.computeBoundingSphere()
    mesh.name = name
    art.add(mesh)
  }
}

// ---------------------------------------------------------------- tunnel
export function tunnel(art: T.Object3D, portal = 'tunnel_portal', lining: [string, string] = ['lining', 'concrete']) {
  const [a, b] = tunnelSpan
  const half = 12.4,
    wall = 6.2,
    crown = 10.2
  // Arch profile across the bore (offset, height), left wall to right wall.
  const profile: [number, number][] = [[-half, -0.4], [-half, wall]]
  for (let k = 1; k < 10; k++) {
    const t = Math.PI - (Math.PI * k) / 10
    profile.push([Math.cos(t) * half, wall + Math.sin(t) * (crown - wall)])
  }
  profile.push([half, wall], [half, -0.4])
  const bore = new AtlasBuilder(),
    lamps: T.Vector3[] = []
  const step = 0.5
  for (let s = a; s < b; s += step) {
    const ring = (sv: number) => {
      const u = sv / line.length,
        p = route.getPointAt(u),
        t = route.getTangentAt(u),
        right = new T.Vector3(t.z, 0, -t.x).normalize()
      return profile.map(([o, h]) => new T.Vector3(p.x + right.x * o, roadSurface(sv, 0) + h, p.z + right.z * o))
    }
    const r0 = ring(s),
      r1 = ring(Math.min(b, s + step))
    for (let k = 0; k < profile.length - 1; k++)
      bore.face([r0[k + 1], r1[k + 1], r1[k], r0[k]], k === 0 || k === profile.length - 2 ? lining[0] : lining[1], {
        shade: 0.55,
      })
    if (Math.round(s * 2) % 4 === 0) lamps.push(r0[Math.floor(profile.length / 2)].clone().setY(r0[0].y + crown - 0.25))
  }
  const mesh = bore.mesh(sharedVertexColour())
  mesh.name = 'WorldTunnel'
  art.add(mesh)
  const lampGeo = new T.BoxGeometry(0.7, 0.18, 1.6),
    lampMat = new T.MeshBasicMaterial({ color: '#ffd98a' })
  const lampMesh = new T.InstancedMesh(lampGeo, lampMat, lamps.length)
  lamps.forEach((p, i) => lampMesh.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, p.y, p.z)))
  lampMesh.userData.noShadow = true
  art.add(lampMesh)
  for (const [s, yaw] of [
    [a, heading(a) + Math.PI],
    [b, heading(b % line.length)],
  ] as const) {
    const p = route.getPointAt(s / line.length)
    const facade = kitMesh(portal)
    facade.position.set(p.x, roadSurface(s, 0) - 0.05, p.z)
    facade.rotation.y = yaw
    art.add(facade)
  }
}

// ---------------------------------------------------------------- set pieces
export function gantry(art: T.Object3D, pillar = 'stone') {
  const g = new AtlasBuilder()
  const a = heading(0),
    p = line[0],
    y = profileAt(elevation, 0)
  const c = Math.cos(a),
    s = Math.sin(a)
  for (const side of [-1, 1]) {
    const o = side * 12.6
    g.box(p.x + c * o, y - 0.4, p.z - s * o, 1.6, 8.6, 1.6, pillar, a)
  }
  g.box(p.x, y + 7.2, p.z, 27, 1.8, 1.4, 'band', a)
  g.box(p.x, y + 9.0, p.z, 26, 0.4, 1.0, 'steel', a)
  const mesh = g.mesh(shared())
  mesh.name = 'WorldGantry'
  art.add(mesh)
  // "START" banner: blocky letters drawn at 4 px per cell, nearest filtered.
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 32
  const ctx = canvas.getContext('2d')!
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? '#1a1d26' : '#f5f1e6'
    ctx.fillRect(i * 8, 0, 8, 4)
    ctx.fillStyle = i % 2 ? '#f5f1e6' : '#1a1d26'
    ctx.fillRect(i * 8, 28, 8, 4)
  }
  ctx.fillStyle = '#f5f1e6'
  ctx.fillRect(0, 4, 128, 24)
  const glyphs: Record<string, string[]> = {
    S: ['111', '100', '111', '001', '111'],
    T: ['111', '010', '010', '010', '010'],
    A: ['111', '101', '111', '101', '101'],
    R: ['110', '101', '110', '101', '101'],
  }
  ctx.fillStyle = '#1a1d26'
  'START'.split('').forEach((ch, k) => {
    glyphs[ch].forEach((row, r) =>
      row.split('').forEach((bit, col) => bit === '1' && ctx.fillRect(22 + k * 18 + col * 4, 6 + r * 4, 4, 4)),
    )
  })
  const tex = new T.CanvasTexture(canvas)
  tex.magFilter = T.NearestFilter
  tex.minFilter = T.NearestFilter
  tex.colorSpace = T.SRGBColorSpace
  const banner = new T.Mesh(new T.PlaneGeometry(14, 3.5), new T.MeshLambertMaterial({ map: tex }))
  for (const side of [1, -1]) {
    const b = banner.clone()
    b.position.set(p.x - s * 0.72 * side, y + 8.1, p.z - c * 0.72 * side)
    b.rotation.y = a + (side > 0 ? Math.PI : 0)
    art.add(b)
  }
}

export function grandstand(art: T.Object3D, ground: (x: number, z: number) => number, roof = 'roof_red') {
  const g = new AtlasBuilder()
  for (const i of [272, 284]) {
    const p = trackPoint(i, pitOffset(i, 2) - 12),
      a = heading(i)
    const y = ground(p.x, p.z)
    for (let r = 0; r < 4; r++) {
      const off = r * 1.2
      const q = trackPoint(i, pitOffset(i, 2) - 10 - off)
      g.box(q.x, y - 0.3, q.z, 22, 0.9 + r * 0.9, 1.2, r % 2 ? 'white_wood' : 'planks', a)
    }
    g.box(p.x, y + 4.6, p.z, 23, 0.3, 6, roof, a)
    for (const side of [-1, 1]) {
      const q = trackPoint(i + side, pitOffset(i, 2) - 14)
      g.box(q.x, y - 0.3, q.z, 0.3, 5, 0.3, 'steel', a)
    }
  }
  const mesh = g.mesh(shared())
  mesh.name = 'WorldGrandstand'
  art.add(mesh)
}

/** Hazard chevron boards on the outside of the tightest bends. */
export function hairpinBoards(art: T.Object3D) {
  const b = new AtlasBuilder()
  const n = line.length
  for (let i = 0; i < n; i += 2) {
    let bend = heading((i + 2) % n) - heading((i - 2 + n) % n)
    bend = Math.atan2(Math.sin(bend), Math.cos(bend))
    if (Math.abs(bend) < 0.42) continue
    const side = bend > 0 ? -1 : 1
    const p = trackPoint(i, side * 12.6),
      y = roadSurface(i, side * 11)
    const a = heading(i)
    b.box(p.x, y, p.z, 0.2, 1.2, 0.2, 'steel', a)
    b.box(p.x, y + 1.2, p.z, 0.15, 0.9, 1.8, 'hazard', a + Math.PI / 2)
  }
  if (b.empty) return
  const mesh = b.mesh(shared())
  mesh.name = 'WorldChevrons'
  art.add(mesh)
}

