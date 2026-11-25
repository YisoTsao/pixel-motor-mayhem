import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { batch, box, mesh } from './scenery'
import {
  line,
  heading,
  nearby,
  pitEntry,
  pitExit,
  pitPick,
  pitOffset,
  roadHeight,
  trackPoint,
} from './track'

export function mountainScenery(scene: T.Scene, world: R.World) {
  const art = new T.Group()
  scene.add(art)
  scene.background = new T.Color('#ffe0b2')
  scene.fog = new T.FogExp2('#e7b58d', 0.0036)
  const angle = -Math.atan(0.085)
  const terrain = box(art, '#ce985e', 0, 14, 0, 750, 2, 750)
  terrain.rotation.x = angle
  terrain.position.y = 15 - 1 / Math.cos(angle)
  world.createCollider(
    R.ColliderDesc.cuboid(375, 1, 375)
      .setTranslation(0, terrain.position.y, 0)
      .setRotation(terrain.quaternion),
  )

  function strip(
    first: number,
    last: number,
    edges: (i: number) => number[],
    color: string,
    height: number,
  ) {
    const vertices: number[] = []
    for (let i = first; i < last; i++) {
      for (const [step, edge] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [0, 1],
        [1, 0],
        [1, 1],
      ]) {
        const j = (i + step) % line.length
        const p = trackPoint(j, edges(j)[edge])
        vertices.push(p.x, roadHeight(p.z) + height, p.z)
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.computeVertexNormals()
    mesh(art, geometry, color, 0, 0, 0)
  }
  strip(0, line.length, () => [-8, 8], '#edcf9e', 0.04)
  strip(0, line.length, () => [-7, 7], '#534c51', 0.07)
  for (let i = 0; i < line.length; i += 4) strip(i, i + 2, () => [-0.09, 0.09], '#e9b956', 0.09)
  for (let lane = 0; lane < 3; lane++) {
    strip(
      pitEntry,
      pitExit,
      (i) => [pitOffset(i, lane) - 1.6, pitOffset(i, lane) + 1.6],
      '#67656a',
      0.085,
    )
    const p = trackPoint(pitPick, pitOffset(pitPick, lane))
    const gate = new T.Group()
    gate.position.set(p.x, roadHeight(p.z), p.z)
    gate.rotation.y = heading(pitPick)
    art.add(gate)
    for (const x of [-1.6, 1.6]) box(gate, '#f9dfb0', x, 1.8, 0, 0.18, 3.6, 0.18)
    box(gate, ['#b84f38', '#d99840', '#497f78'][lane], 0, 3.6, 0, 3.4, 0.5, 0.3)
  }
  for (let i = 0; i < 20; i++) {
    const p = trackPoint(0, (i - 9.5) * 0.7)
    box(
      art,
      i % 2 ? '#382f37' : '#fff1cd',
      p.x,
      roadHeight(p.z) + 0.13,
      p.z,
      0.7,
      0.04,
      1,
    ).rotation.y = heading(0)
  }
  for (let i = 0; i < line.length; i += 6) {
    const p = trackPoint(i, 9.2)
    box(art, '#efe1bd', p.x, roadHeight(p.z) + 0.62, p.z, 0.3, 1.24, 0.3)
    box(art, '#b65139', p.x, roadHeight(p.z) + 1.03, p.z, 0.33, 0.33, 0.33)
  }
  // Three sandstone strata share the same faceted outline and taper toward the cap.
  for (let j = 0; j < 54; j++) {
    const a = j * 2.39996,
      distance = j < 26 ? 174 + (j % 5) * 11 : 28 + (j % 9) * 12
    const x = Math.cos(a) * distance,
      z = Math.sin(a) * distance
    if (nearby(x, z).distance < 29) continue
    const size = 7 + (j % 5) * 2,
      h = 10 + (j % 7) * 2.3
    let base = roadHeight(z) - 3
    for (const [bottom, top, fraction, color] of [
      [1.2, 0.84, 0.64, '#a9573d'],
      [0.84, 0.78, 0.13, '#e9aa6a'],
      [0.78, 0.61, 0.23, '#c97748'],
    ] as const) {
      const layer = mesh(
        art,
        new T.CylinderGeometry(size * top, size * bottom, h * fraction, 7),
        color,
        x,
        base + (h * fraction) / 2,
        z,
      )
      layer.scale.x = 1.24
      base += h * fraction
    }
  }
  for (let i = 3; i < line.length; i += 9) {
    const p = trackPoint(i, i % 2 ? 14 : 20)
    const y = roadHeight(p.z),
      h = 2.8 + (i % 4)
    for (const [dx, bottom, top, r] of [
      [0, 0, h, 0.48],
      [-0.8, h * 0.4, h * 0.78, 0.28],
      [0.85, h * 0.29, h * 0.64, 0.3],
    ]) {
      mesh(
        art,
        new T.CylinderGeometry(r, r * 1.08, top - bottom, 8),
        '#377d67',
        p.x + dx,
        y + (top + bottom) / 2,
        p.z,
      )
      mesh(art, new T.SphereGeometry(r, 8, 4), '#528c69', p.x + dx, y + top, p.z)
      if (dx) box(art, '#377d67', p.x + dx / 2, y + bottom, p.z, Math.abs(dx), 0.48, 0.5)
    }
  }
  // A carved sandstone arch spans the summit road. The pylons leave the shoulders clear.
  const arch = new T.Group()
  const summit = line[246]
  arch.position.set(summit.x, roadHeight(summit.z), summit.z)
  arch.rotation.y = heading(246)
  art.add(arch)
  for (const side of [-1, 1]) {
    for (const [y, h, base, top, tint] of [
      [2.1, 5.4, 3.8, 2.9, '#a55943'],
      [5.8, 2.1, 2.9, 2.4, '#df955c'],
      [7.8, 2.1, 2.4, 2.6, '#ba734d'],
    ] as const) {
      mesh(arch, new T.CylinderGeometry(top, base, h, 7), tint, side * (11 - y * 0.15), y, 0)
    }
  }
  const lintel = mesh(arch, new T.IcosahedronGeometry(1, 0), '#bd7049', 0, 9.1, 0)
  lintel.scale.set(14, 2.35, 4.2)
  const cap = mesh(arch, new T.IcosahedronGeometry(1, 0), '#e39b63', -2, 10.55, 0.2)
  cap.scale.set(10.6, 1.35, 3.8)
  for (let i = 0; i < 31; i++) {
    const angle = (i * 2 * Math.PI) / 31
    const ridge = mesh(
      art,
      new T.IcosahedronGeometry(1, 0),
      i % 2 ? '#aa7c76' : '#ac887d',
      252 * Math.cos(angle),
      -7,
      239 * Math.sin(angle),
    )
    ridge.scale.set(68, 38 + ((i * 13) % 27), 58)
  }
  const p = trackPoint(0, 17)
  const shop = new T.Group()
  shop.position.set(p.x, roadHeight(p.z), p.z)
  shop.rotation.y = heading(0) + Math.PI
  art.add(shop)
  box(shop, '#ead3a0', 0, 1.8, 0, 12, 3.6, 6)
  box(shop, '#518b85', 0, 2.1, 3.05, 10, 1.2, 0.12)
  box(shop, '#b34e42', 0, 3.8, 0, 13, 0.45, 7)
  box(shop, '#f7dda5', 0, 4.1, 0, 13, 0.16, 7)
  mesh(shop, new T.TorusGeometry(2.4, 0.82, 10, 24), '#cf8850', 0, 7.15, 0)
  mesh(shop, new T.TorusGeometry(2.4, 0.69, 10, 24), '#d87d81', 0, 7.15, 0.36)
  for (let i = 0; i < 14; i++) {
    const a = (i * 2 * Math.PI) / 14
    box(
      shop,
      i % 2 ? '#fff0bd' : '#8fc6b4',
      2.4 * Math.cos(a),
      7.15 + 2.4 * Math.sin(a),
      1,
      0.35,
      0.13,
      0.1,
    ).rotation.z = a
  }
  batch(art)
  world.createCollider(
    R.ColliderDesc.cuboid(6, 1.8, 3)
      .setTranslation(p.x, shop.position.y + 1.8, p.z)
      .setRotation(shop.quaternion),
  )
}
