import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { kitProp, stoneShades } from './natureKit'
import { batch, box, mesh, pathLength, pointAlong, ribbon } from './scenery'
import {
  line,
  heading,
  nearby,
  pitEntry,
  pitExit,
  pitPick,
  pitOffset,
  seaLine,
  trackPoint,
  canal,
  crossing,
  sandbarZ,
} from './track'
import { Crossing, bridgeTiming, setActiveCrossing } from './crossing'
// M03 Seabreeze Boardwalk: an original harbour town. Coast road on the north
// with a plank boardwalk and sea rail, a red-and-cream lighthouse on the
// north-east point, blue-and-white cottages, a fish market at the start and
// container stacks by the southern warehouses.

const sea = '#3f9ea5',
  foam = '#e9f4ec',
  sand = '#ecd29a',
  turf = '#9cb874',
  plank = '#b98a5a',
  plankDark = '#8f6542',
  cream = '#f6e8c9',
  red = '#cc4a3c',
  navy = '#2f4a68',
  coral = '#ee8b62'

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function seabreezeScenery(scene: T.Scene, world: R.World): Crossing {
  const art = new T.Group()
  scene.add(art)
  scene.background = new T.Color('#b8e3e6')
  scene.fog = new T.FogExp2('#cfe7e0', 0.0034)
  const solid = (x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) =>
    world.createCollider(
      R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(x, y, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }),
    )

  // Ground: turf inland, a sand band, then the sea (visual only; the rail
  // keeps cars on land).
  box(art, turf, 0, -0.05, -20, 520, 0.1, 300)
  box(art, sand, 0, -0.04, (seaLine + 70) / 2, 520, 0.1, seaLine - 70)
  box(art, sea, 0, -0.35, seaLine + 120, 620, 0.1, 240)
  const rand = seeded(9127)
  for (let i = 0; i < 160; i++) {
    const x = -280 + rand() * 560,
      z = seaLine + 6 + rand() * 180
    box(art, foam, x, -0.28, z, 1.4 + rand() * 2.6, 0.04, 0.22)
  }
  // Breakers along the shore.
  for (let x = -250; x < 260; x += 3) box(art, foam, x, -0.27, seaLine + 1.5 + (x % 2), 2.4, 0.04, 0.5)

  function strip(
    first: number,
    last: number,
    edges: (i: number) => number[],
    color: string,
    height: number,
  ) {
    const vertices: number[] = []
    for (let i = first; i < last; i++)
      if (!onBridge(i))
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
        vertices.push(p.x, height, p.z)
      }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.computeVertexNormals()
    mesh(art, geometry, color, 0, 0, 0)
  }
  const layout = crossing!
  const onBridge = (i: number) => i >= layout.span[0] - 1 && i <= layout.span[1]
  const nearWater = (x: number, z: number, m: number) =>
    (Math.abs(x - canal.x) < canal.half + m && z > canal.south - m && z < seaLine) ||
    (x > canal.marina[0] - m && x < canal.marina[1] + m && z > canal.marina[2] - m && z < canal.marina[3] + m)
  strip(0, line.length, () => [-8.2, 8.2], '#d9d3c2', 0.03)
  strip(0, line.length, () => [-7, 7], '#56595e', 0.06)
  for (const side of [-6.4, 6.4]) strip(0, line.length, () => [side - 0.12, side + 0.12], cream, 0.075)
  for (let i = 0; i < line.length; i += 4) strip(i, i + 2, () => [-0.1, 0.1], '#e9b956', 0.075)
  for (let lane = 0; lane < 3; lane++) {
    strip(
      pitEntry,
      pitExit,
      (i) => [pitOffset(i, lane) - 1.6, pitOffset(i, lane) + 1.6],
      '#6a6d71',
      0.07,
    )
    const p = trackPoint(pitPick, pitOffset(pitPick, lane))
    const gate = new T.Group()
    gate.position.set(p.x, 0, p.z)
    gate.rotation.y = heading(pitPick)
    art.add(gate)
    for (const x of [-1.6, 1.6]) box(gate, cream, x, 1.8, 0, 0.18, 3.6, 0.18)
    box(gate, [red, '#e8b84d', '#3f8f8a'][lane], 0, 3.6, 0, 3.4, 0.5, 0.3)
  }
  for (let i = 0; i < 20; i++) {
    const p = trackPoint(0, (i - 9.5) * 0.7)
    box(art, i % 2 ? '#2b2e33' : '#fff4d6', p.x, 0.09, p.z, 0.7, 0.04, 1).rotation.y = heading(0)
  }

  // Boardwalk and sea rail on the outside of the coast road. Indices where
  // the left (positive offset) side faces the sea.
  const coast: number[] = []
  for (let i = 0; i < line.length; i++) {
    const out = trackPoint(i, 11)
    if (out.z > line[i].z + 3 && line[i].z > 60) coast.push(i)
  }
  for (const i of coast) {
    if (i >= layout.fork - 2 && i <= layout.merge + 2) continue
    const a = heading(i),
      len = line[i].distanceTo(line[(i + 1) % line.length]) + 0.3
    const deck = trackPoint(i, 11.5)
    box(art, i % 2 ? plank : plankDark, deck.x, 0.18, deck.z, 6.2, 0.16, len).rotation.y = a
    const rail = trackPoint(i, 14.6)
    if (i % 2 === 0) {
      box(art, cream, rail.x, 0.75, rail.z, 0.22, 1.3, 0.22).rotation.y = a
      if (i % 12 === 0) {
        const buoy = mesh(art, new T.TorusGeometry(0.42, 0.13, 6, 14), i % 24 ? red : cream, rail.x, 1.05, rail.z)
        buoy.rotation.y = a + Math.PI / 2
      }
    }
    box(art, cream, rail.x, 1.32, rail.z, 0.12, 0.12, len).rotation.y = a
    box(art, plankDark, rail.x, 0.86, rail.z, 0.08, 0.08, len).rotation.y = a
    solid(rail.x, 0.8, rail.z, 0.5, 1.6, len, a)
  }

  // Lighthouse on the north-east point.
  const lighthouse = new T.Group()
  lighthouse.position.set(170, 0, 104)
  art.add(lighthouse)
  mesh(lighthouse, new T.CylinderGeometry(7.5, 9, 2.2, 9), '#8d8a84', 0, 1.1, 0)
  for (let k = 0; k < 6; k++)
    mesh(
      lighthouse,
      new T.CylinderGeometry(2.6 - (k + 1) * 0.18, 2.6 - k * 0.18, 2.6, 10),
      k % 2 ? cream : red,
      0,
      2.2 + 1.3 + k * 2.6,
      0,
    )
  const top = 2.2 + 6 * 2.6
  mesh(lighthouse, new T.CylinderGeometry(2.2, 2.2, 0.35, 12), navy, 0, top + 0.18, 0)
  mesh(lighthouse, new T.CylinderGeometry(1.25, 1.25, 1.6, 8), '#ffe39a', 0, top + 1.15, 0)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    box(lighthouse, navy, Math.cos(a) * 1.3, top + 1.15, Math.sin(a) * 1.3, 0.12, 1.6, 0.12)
  }
  mesh(lighthouse, new T.ConeGeometry(1.7, 1.5, 8), red, 0, top + 2.7, 0)
  box(lighthouse, cream, 0, top + 3.7, 0, 0.12, 0.9, 0.12)
  for (const [x, z, r] of [
    [-8, 4, 3],
    [7, -6, 2.4],
    [9, 5, 2],
    [-5, -8, 2.2],
  ])
    kitProp(lighthouse, 'rock' + (r > 2.5 ? 3 : r > 2.1 ? 0 : 1), x, 0, z, x * 0.7, r / 1.4, 'near', stoneShades('#7d7a75'))
  solid(170, 5, 104, 6, 10, 6)

  // Pier with two moored boats.
  for (let k = 0; k < 14; k++) box(art, k % 2 ? plank : plankDark, -68, 0.35, seaLine + 3 + k * 2, 4, 0.2, 2.05)
  for (let k = 0; k < 7; k++)
    for (const x of [-70, -66]) box(art, plankDark, x, -0.1, seaLine + 4 + k * 4, 0.35, 1.2, 0.35)
  function boat(x: number, z: number, yaw: number, hull: string) {
    const g = new T.Group()
    g.position.set(x, -0.3, z)
    g.rotation.y = yaw
    art.add(g)
    box(g, hull, 0, 0.55, 0, 2.8, 1.1, 7)
    box(g, cream, 0, 1.15, 0, 3, 0.2, 7.2)
    const bow = box(g, hull, 0, 0.55, 4, 2, 1.1, 2)
    bow.rotation.y = Math.PI / 4
    box(g, cream, 0, 1.9, -1.2, 2, 1.4, 2.4)
    box(g, navy, 0, 2.05, -0.05, 1.7, 0.5, 0.1)
    box(g, cream, 0, 3.6, 0.6, 0.12, 4.2, 0.12)
  }
  boat(-60, seaLine + 14, 0.1, '#3d6f9a')
  boat(-76, seaLine + 22, -0.15, coral)
  boat(46, seaLine + 34, 1.2, '#f0c55a')
  boat(26, 76, 0.2, '#e8eef0')
  boat(38, 70, -0.1, coral)

  // Beach chairs and umbrellas between the road and the sea, west of the pier.
  for (let k = 0; k < 6; k++) {
    const x = -158 + k * 12,
      z = seaLine - 6 + (k % 2) * 2
    if (nearby(x, z).distance < 16) continue
    box(art, k % 2 ? coral : '#5fa7c4', x, 0.35, z, 0.9, 0.12, 1.8).rotation.x = -0.3
    box(art, cream, x + 1.6, 1.3, z, 0.1, 2.6, 0.1)
    mesh(art, new T.ConeGeometry(1.5, 0.6, 8), k % 2 ? '#f2e1b0' : red, x + 1.6, 2.7, z)
  }

  // Ice cream truck (original livery) parked by the boardwalk.
  const truckSpot = trackPoint(coast[Math.floor(coast.length * 0.65)] ?? 0, -12)
  const truck = new T.Group()
  truck.position.set(truckSpot.x, 0, truckSpot.z)
  truck.rotation.y = heading(coast[Math.floor(coast.length * 0.65)] ?? 0)
  art.add(truck)
  box(truck, '#f6d9e3', 0, 1.35, 0, 2.3, 2.1, 5)
  box(truck, '#86c9c0', 0, 0.55, 0, 2.35, 0.5, 5.05)
  box(truck, navy, 1.18, 1.5, -0.6, 0.06, 0.9, 2)
  box(truck, '#f0c55a', 0, 2.55, -0.4, 1.4, 0.3, 2.6)
  mesh(truck, new T.ConeGeometry(0.45, 0.9, 6), '#e8b84d', 0, 3.2, 0.7).rotation.x = Math.PI
  mesh(truck, new T.SphereGeometry(0.55, 8, 6), '#f39bb2', 0, 3.75, 0.7)
  for (const [x, z] of [
    [-1.1, 1.7],
    [1.1, 1.7],
    [-1.1, -1.7],
    [1.1, -1.7],
  ])
    mesh(truck, new T.CylinderGeometry(0.42, 0.42, 0.3, 10), '#2b2e33', x, 0.42, z).rotation.z = Math.PI / 2
  solid(truckSpot.x, 1.2, truckSpot.z, 2.4, 2.4, 5.2, truck.rotation.y)

  // Fish market at the start, on the inland side.
  const marketSpot = trackPoint(0, -19)
  const market = new T.Group()
  market.position.set(marketSpot.x, 0, marketSpot.z)
  market.rotation.y = heading(0)
  art.add(market)
  box(market, '#dfe9ee', 0, 2, 0, 7, 4, 14)
  for (let k = 0; k < 7; k++) box(market, k % 2 ? coral : cream, 3.7, 4.1, -6 + k * 2, 1.6, 0.25, 2).rotation.z = -0.35
  box(market, navy, 0, 4.4, 0, 7.4, 0.5, 14.4)
  box(market, cream, 3.55, 3.2, 0, 0.12, 0.9, 7)
  const fish = mesh(market, new T.ConeGeometry(0.9, 3, 4), '#5fa7c4', 3.7, 5.6, 0)
  fish.rotation.z = Math.PI / 2
  mesh(market, new T.ConeGeometry(0.8, 1.1, 4), '#5fa7c4', 3.7, 5.6, -2).rotation.x = Math.PI / 2
  solid(marketSpot.x, 2, marketSpot.z, 7.4, 4, 14.4, heading(0))

  // Blue-and-white cottages and warehouses inland, placed clear of the road.
  const roofs = [red, navy, '#3f8f8a', coral]
  const place = seeded(4411)
  let cottages = 0
  for (let attempt = 0; attempt < 400 && cottages < 26; attempt++) {
    const idx = Math.floor(place() * line.length),
      side = place() < 0.5 ? -1 : 1,
      d = 22 + place() * 26,
      p = trackPoint(idx, side * d)
    if (p.z > seaLine - 26) continue
    if (nearby(p.x, p.z).distance < 19) continue
    if (Math.hypot(p.x - marketSpot.x, p.z - marketSpot.z) < 16) continue
    if (Math.hypot(p.x - 170, p.z - 104) < 18) continue
    if (nearWater(p.x, p.z, 12)) continue
    cottages++
    const g = new T.Group()
    g.position.set(p.x, 0, p.z)
    g.rotation.y = heading(idx) + (place() < 0.5 ? 0 : Math.PI / 2)
    art.add(g)
    const warehouse = p.z < -50,
      w = warehouse ? 12 : 5 + place() * 2,
      dpt = warehouse ? 9 : 5,
      h = warehouse ? 6 : 3.2
    box(g, warehouse ? '#a8b7bf' : cottages % 2 ? '#e8eef0' : '#a9cfe0', 0, h / 2, 0, w, h, dpt)
    if (warehouse) {
      box(g, '#7f8f98', 0, h + 0.4, 0, w + 0.4, 0.8, dpt + 0.4)
      box(g, '#596a74', 0, 2, dpt / 2 + 0.05, 5, 4, 0.1)
    } else {
      const roof = box(g, roofs[cottages % roofs.length], 0, h + 0.9, 0, w + 0.6, 0.35, dpt * 0.75)
      roof.rotation.x = 0
      for (const s of [-1, 1]) {
        const half = box(g, roofs[cottages % roofs.length], 0, h + 0.75, (s * dpt) / 4, w + 0.6, 0.3, dpt * 0.62)
        half.rotation.x = s * 0.5
      }
      box(g, navy, w / 4, 1.6, dpt / 2 + 0.05, 1.2, 1.1, 0.08)
      box(g, plank, -w / 4, 1.05, dpt / 2 + 0.05, 1, 2.1, 0.08)
    }
    solid(p.x, h / 2, p.z, w, h, dpt, g.rotation.y)
  }

  // Container stacks by the warehouses.
  const boxes = ['#c8553d', '#3f7f9f', '#e1a93f', '#4f8f6a']
  for (let k = 0; k < 9; k++) {
    const x = -24 + (k % 3) * 7,
      z = -134 - Math.floor(k / 3) * 3.2
    if (nearby(x, z).distance < 16) continue
    const stack = 1 + (k % 2)
    for (let y = 0; y < stack; y++) box(art, boxes[(k + y) % 4], x, 1.3 + y * 2.6, z, 6, 2.5, 2.5)
    solid(x, 1.3 * stack, z, 6, 2.6 * stack, 2.5)
  }

  // Street lamps along the inside of the coast road.
  for (let i = 0; i < line.length; i += 10) {
    const p = trackPoint(i, -9.6)
    if (nearby(p.x, p.z).distance < 8 || nearWater(p.x, p.z, 2)) continue
    box(art, navy, p.x, 2.2, p.z, 0.18, 4.4, 0.18)
    box(art, '#ffe39a', p.x, 4.5, p.z, 0.5, 0.4, 0.5)
  }

  // Distant headlands frame the bay.
  for (let k = 0; k < 18; k++) {
    const a = Math.PI + (k / 17) * Math.PI,
      x = 300 * Math.cos(a),
      z = -40 + 210 * Math.sin(a)
    const top = 20 + ((k * 7) % 18)
    kitProp(art, 'mound' + (k % 3), x, -2, z, a, [4, (top + 2) / 9, 4], 'far', stoneShades(k % 2 ? '#7fa36a' : '#6d9461'))
  }
  const moving = new T.Group()
  scene.add(moving)
  const bridge = harbourBridge(art, moving, world, layout, solid)
  // Beach bypass: a packed-sand track with marker posts, and the sandbar ford.
  ribbon(art, layout.bypass, 7, '#d8b77c', 0.02)
  box(art, '#d8b77c', canal.x, 0.02, sandbarZ, canal.half * 2 + 2, 0.04, 9)
  for (let m = 6; m < pathLength(layout.bypass); m += 9) {
    const p = pointAlong(layout.bypass, m)
    for (const side of [-4.2, 4.2]) {
      const q = pointAlong(layout.bypass, m + 0.5)
      const a = Math.atan2(q.x - p.x, q.z - p.z)
      box(art, m % 18 < 9 ? red : cream, p.x + Math.cos(a) * side, 0.5, p.z - Math.sin(a) * side, 0.18, 1, 0.18)
    }
  }
  // Signpost at the fork.
  const sign = trackPoint(layout.fork - 6, 9.6)
  box(art, cream, sign.x, 1.2, sign.z, 0.16, 2.4, 0.16)
  const board = box(art, '#5fa7c4', sign.x, 2.5, sign.z, 2.6, 0.9, 0.12)
  board.rotation.y = heading(layout.fork - 6) + Math.PI / 2
  batch(art)
  setActiveCrossing(bridge)
  return bridge
}

/** The lift bridge over the harbour inlet, its water and the quay walls. */
function harbourBridge(
  art: T.Group,
  moving: T.Group,
  world: R.World,
  layout: NonNullable<typeof crossing>,
  solid: (x: number, y: number, z: number, w: number, h: number, d: number, yaw?: number) => void,
) {
  const [x0, x1, z0, z1] = canal.marina
  // Water sits just above the ground plane and below the road strips.
  box(art, sea, (x0 + x1) / 2, 0.012, (z0 + z1) / 2, x1 - x0, 0.02, z1 - z0)
  box(art, sea, canal.x, 0.012, (canal.south + seaLine) / 2 + 1, canal.half * 2, 0.02, seaLine - canal.south + 2)
  for (let z = canal.south + 3; z < seaLine; z += 4) box(art, foam, canal.x + ((z * 7) % 9) - 4, 0.025, z, 1.6, 0.01, 0.2)
  // Quay walls along the inlet and marina.
  const stone = '#b7b0a2'
  for (const side of [-1, 1]) {
    const x = canal.x + side * (canal.half + 0.3)
    box(art, stone, x, 0.15, (z1 + seaLine) / 2, 0.6, 0.3, seaLine - z1)
  }
  box(art, stone, (x0 + x1) / 2, 0.15, z0 - 0.3, x1 - x0 + 1.2, 0.3, 0.6)
  for (const x of [x0 - 0.3, x1 + 0.3]) box(art, stone, x, 0.15, (z0 + z1) / 2, 0.6, 0.3, z1 - z0)
  // Marina jetty.
  for (let k = 0; k < 8; k++) box(art, k % 2 ? plank : plankDark, 30 + k * 0.01, 0.25, z0 + 3 + k * 2.2, 2.4, 0.16, 2.25)

  const [first, last] = layout.span
  const a = heading(first),
    eastBank = trackPoint(first - 1, 0),
    westBank = trackPoint(last + 1, 0),
    length = eastBank.distanceTo(westBank) / 2
  const leaves = [eastBank, westBank].map((bank, k) => {
    const pivot = new T.Group()
    pivot.position.set(bank.x, 0.06, bank.z)
    pivot.rotation.y = Math.atan2(westBank.x - eastBank.x, westBank.z - eastBank.z) + (k ? Math.PI : 0)
    moving.add(pivot)
    const leaf = new T.Group()
    pivot.add(leaf)
    box(leaf, '#56595e', 0, 0.1, length / 2, 16.4, 0.3, length)
    box(leaf, '#7d5a3c', 0, -0.25, length / 2, 16, 0.5, length - 0.2)
    for (const x of [-6.4, 6.4]) box(leaf, cream, x, 0.27, length / 2, 0.24, 0.04, length)
    box(leaf, '#e9b956', 0, 0.27, length / 2, 0.2, 0.04, length * 0.6)
    for (const x of [-8.4, 8.4]) {
      box(leaf, red, x, 0.9, length / 2, 0.22, 0.22, length)
      for (let z = 0.5; z < length; z += 2) box(leaf, cream, x, 0.55, z, 0.16, 0.8, 0.16)
    }
    // Counterweight tower on the bank.
    box(pivot, navy, 0, 3.2, -1.6, 2, 6.4, 1.6).position.x = 9.6
    box(pivot, navy, 0, 3.2, -1.6, 2, 6.4, 1.6).position.x = -9.6
    box(pivot, cream, 0, 6.6, -1.6, 21.2, 0.8, 1.8)
    return leaf
  })
  // Side rails along the span keep cars out of the inlet.
  for (const side of [-8.8, 8.8]) {
    const p = trackPoint(Math.round((first + last) / 2), side)
    solid(p.x, 0.8, p.z, 0.5, 1.6, length * 2 + 2, a)
  }
  // Barrier arms and warning lamps on both approaches.
  const arms: T.Object3D[] = [],
    lamps: T.Mesh[] = []
  for (const i of [first - 1, last + 1]) {
    for (const side of [-1, 1]) {
      const post = trackPoint(i, side * 8.9)
      box(art, cream, post.x, 0.9, post.z, 0.35, 1.8, 0.35)
      const lamp = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 0.5), new T.MeshLambertMaterial({ color: '#5a2a24' }))
      lamp.position.set(post.x, 2.1, post.z)
      moving.add(lamp)
      lamps.push(lamp)
      const arm = new T.Group()
      arm.position.set(post.x, 1.3, post.z)
      arm.rotation.y = heading(i) + (side < 0 ? Math.PI : 0)
      moving.add(arm)
      for (let k = 0; k < 4; k++) box(arm, k % 2 ? red : cream, 1 + k * 2, 0, 0, 2, 0.28, 0.2).position.x = -(1 + k * 2)
      arms.push(arm)
    }
  }
  const lit = new T.Color('#ff4a32'),
    dark = new T.Color('#5a2a24')
  return new Crossing(world, layout, bridgeTiming, (c) => {
    const angle = c.raise * 1.15
    leaves[0].rotation.x = -angle
    leaves[1].rotation.x = -angle
    for (const arm of arms) arm.rotation.z = -(1 - c.boom) * 1.35
    const flash = c.phase !== 'open' && Math.floor(c.t * 3) % 2 === 0
    for (const [k, lamp] of lamps.entries())
      (lamp.material as T.MeshLambertMaterial).color.copy(flash !== (k % 2 === 1) && c.phase !== 'open' ? lit : dark)
  })
}
