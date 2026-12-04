import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { batch, box, mesh, pathLength, pointAlong, ribbon } from './scenery'
import { Crossing, railTiming, setActiveCrossing } from './crossing'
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
  crossing,
  polyProjection,
  railX,
} from './track'

export function mountainScenery(scene: T.Scene, world: R.World): Crossing {
  const layout = crossing!
  const clearOfCut = (x: number, z: number, m: number) =>
    polyProjection(layout.bypass, x, z).distance > m && !(Math.abs(x - railX) < m && z < 30 && z > -70)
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
    if (nearby(x, z).distance < 29 || !clearOfCut(x, z, 20)) continue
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
    if (!clearOfCut(p.x, p.z, 8)) continue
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
  const moving = new T.Group()
  scene.add(moving)
  const rail = levelCrossing(art, moving, world, layout)
  batch(art)
  world.createCollider(
    R.ColliderDesc.cuboid(6, 1.8, 3)
      .setTranslation(p.x, shop.position.y + 1.8, p.z)
      .setRotation(shop.quaternion),
  )
  setActiveCrossing(rail)
  return rail
}

const H = roadHeight
/** Sand canyon cut, the freight spur, the old station and the train. */
function levelCrossing(art: T.Group, moving: T.Group, world: R.World, layout: NonNullable<typeof crossing>) {
  // Canyon floor and low sandstone walls (solid) along the cut.
  ribbon(art, layout.bypass, 8, '#e3b47a', 0.03, H)
  const total = pathLength(layout.bypass)
  for (let m = 16; m < total - 16; m += 4) {
    const p = pointAlong(layout.bypass, m),
      q = pointAlong(layout.bypass, m + 1),
      a = Math.atan2(q.x - p.x, q.z - p.z)
    for (const side of [-1, 1]) {
      const off = side * (7.2 + ((m * 7) % 5) * 0.25),
        x = p.x + Math.cos(a) * off,
        z = p.z - Math.sin(a) * off,
        h = 2.2 + ((m * 13) % 7) * 0.35
      const rock = mesh(art, new T.DodecahedronGeometry(1, 0), m % 8 < 4 ? '#b8683f' : '#cf8a52', x, H(z) + h * 0.4, z)
      rock.scale.set(2.2, h, 2.4)
      world.createCollider(
        R.ColliderDesc.cuboid(1.7, h * 0.6, 1.7)
          .setTranslation(x, H(z) + h * 0.3, z)
          .setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }),
      )
    }
  }
  // Wooden arrow signs at the fork.
  const sign = trackPoint(layout.fork - 5, -9.4)
  box(art, '#7d5236', sign.x, H(sign.z) + 1.2, sign.z, 0.18, 2.4, 0.18)
  box(art, '#efe1bd', sign.x, H(sign.z) + 2.4, sign.z, 2.8, 0.8, 0.14).rotation.y = heading(layout.fork - 5)

  // Rail spur: from the old station inside the loop, over the road, to the
  // quarry buffers in the canyon pocket.
  const [first, last] = layout.span
  const north = -66,
    south = 42
  for (let z = north; z <= south; z += 1.6)
    box(art, '#6b4a36', railX, H(z) + 0.1, z, 3.2, 0.18, 0.5)
  for (const x of [railX - 0.75, railX + 0.75]) {
    const len = south - north
    const steel = box(art, '#8a8f96', x, H((north + south) / 2) + 0.27, (north + south) / 2, 0.14, 0.16, len)
    steel.rotation.x = -Math.atan(0.085)
  }
  // Buffer stop and the station platform.
  box(art, '#c94a3a', railX, H(north) + 0.8, north - 0.6, 3, 1.2, 0.6)
  box(art, '#d8b98f', railX + 5, H(24) + 0.5, 24, 4, 1, 18)
  const depot = new T.Group()
  depot.position.set(railX + 11, H(24), 24)
  art.add(depot)
  box(depot, '#c98d5a', 0, 2.2, 0, 7, 4.4, 14)
  box(depot, '#7a4632', 0, 4.7, 0, 8.4, 0.5, 15.4)
  box(depot, '#efe1bd', -3.55, 3.4, 0, 0.1, 0.8, 6)
  for (const z of [-4, 0, 4]) box(depot, '#3e5f73', -3.55, 1.6, z, 0.08, 1.6, 1.4)
  world.createCollider(R.ColliderDesc.cuboid(3.5, 2.2, 7).setTranslation(depot.position.x, depot.position.y + 2.2, depot.position.z))
  // Crossbuck posts, lamps and barrier arms on both approaches.
  const arms: T.Object3D[] = [],
    lamps: T.Mesh[] = []
  for (const i of [first - 1, last + 1]) {
    for (const side of [-1, 1]) {
      const post = trackPoint(i, side * 8.9),
        y = H(post.z)
      box(art, '#efe1bd', post.x, y + 1.2, post.z, 0.3, 2.4, 0.3)
      for (const tilt of [0.6, -0.6]) {
        const x = box(art, '#fff4d6', post.x, y + 2.7, post.z, 0.12, 0.3, 2.2)
        x.rotation.set(tilt, heading(i), 0, 'YXZ')
      }
      const lamp = new T.Mesh(new T.BoxGeometry(0.45, 0.45, 0.45), new T.MeshLambertMaterial({ color: '#5a2a24' }))
      lamp.position.set(post.x, y + 2.05, post.z)
      moving.add(lamp)
      lamps.push(lamp)
      const arm = new T.Group()
      arm.position.set(post.x, y + 1.2, post.z)
      arm.rotation.y = heading(i) + (side < 0 ? Math.PI : 0)
      moving.add(arm)
      for (let k = 0; k < 4; k++) box(arm, k % 2 ? '#c94a3a' : '#fff4d6', -(1 + k * 2), 0, 0, 2, 0.26, 0.2)
      arms.push(arm)
    }
  }
  // Freight train: a little diesel and two ore wagons.
  const train = new T.Group()
  moving.add(train)
  const cars = [
    ['#e0a43b', 7.5],
    ['#8a5a3e', 6.5],
    ['#8a5a3e', 6.5],
  ] as const
  let back = 0
  for (const [k, [color, len]] of cars.entries()) {
    const c = new T.Group()
    c.position.z = -back - len / 2
    train.add(c)
    box(c, '#3a3438', 0, 0.75, 0, 2.4, 0.5, len - 0.4)
    box(c, color, 0, 1.9, k ? 0 : -1.2, 2.6, k ? 1.8 : 2.4, k ? len - 0.8 : len - 3)
    if (!k) {
      box(c, '#efe1bd', 0, 2.6, len / 2 - 1.4, 2.4, 2.4, 2)
      box(c, '#3e5f73', 0, 3.1, len / 2 - 0.39, 1.8, 0.7, 0.05)
      box(c, '#3a3438', 0, 3.6, -1.6, 0.5, 1.4, 0.5)
    } else box(c, '#5c4a40', 0, 2.85, 0, 2.2, 0.2, len - 1.2)
    for (const z of [-len / 2 + 1.2, len / 2 - 1.2])
      for (const x of [-1, 1])
        mesh(c, new T.CylinderGeometry(0.42, 0.42, 0.3, 10), '#2b2b2f', x, 0.45, z).rotation.z = Math.PI / 2
    back += len + 0.6
  }
  const lit = new T.Color('#ff4a32'),
    dark = new T.Color('#5a2a24')
  const stationFront = 18,
    pocketFront = north + 8
  const place = (z: number) => {
    train.position.set(railX, H(z) + 0.15, z)
    train.rotation.set(Math.atan(0.085), Math.PI, 0, 'YXZ')
  }
  place(stationFront)
  return new Crossing(world, layout, railTiming, (c) => {
    for (const arm of arms) arm.rotation.z = -(1 - c.boom) * 1.35
    const flash = Math.floor(c.t * 3) % 2 === 0
    for (const [k, lamp] of lamps.entries())
      (lamp.material as T.MeshLambertMaterial).color.copy(c.phase !== 'open' && flash !== (k % 2 === 1) ? lit : dark)
    // Odd closures run the train out to the quarry, even ones bring it back.
    // The train backs out on return, so it always faces the quarry.
    const outbound = c.cycles % 2 === 0
    const along = c.phase === 'closed' ? (outbound ? c.progress : 1 - c.progress) : outbound ? 0 : 1
    place(stationFront + (pocketFront - stationFront) * along)
  })
}
