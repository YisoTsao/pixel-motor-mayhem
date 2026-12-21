import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { finishIndex, heading, hidden, line, pitEntry, pitExit, pitOffset, pitPick, route, spacing, sprint, trackPoint, roadHeight, widthScale } from '../track'
import { bridgeSpan, hasBridge, inSpan, leftEdge, roadSurface, site } from './layout'
import { AtlasBuilder, shared } from './atlas'
import { box, mesh } from '../scenery'
// 3D course road (M11–M13): a smooth ribbon sampled every quarter centreline step (about
// 2.1 m), following the elevation profile and bank from track.ts. Asphalt
// ±7 m (pit lane widens the left side), continuous kerbs, gravel shoulders to
// ±11.6 m and skirts that hide the terrain seam (the bridge deck fascia on
// the bridge). The top surfaces form one trimesh collider.

// M14 has ~7 m points over 10 km: two rings per point keeps the hairpins
// round at about a quarter of the triangles.
const RINGS_PER_POINT = sprint ? 2 : 4
const n = line.length
/** Gravel run-off width beyond the kerb (narrower on the mountain road). */
const SHOULDER = sprint ? 3.2 : 4.6

interface Ring {
  s: number
  p: T.Vector3
  right: T.Vector3
  along: number
  left: number
  /** Asphalt half width on the right (7 m on the circuits). */
  half: number
  bend: number
  bridge: boolean
  hidden: boolean
}
function rings(): Ring[] {
  const out: Ring[] = []
  const count = n * RINGS_PER_POINT
  for (let k = 0; k <= count; k++) {
    const s = (k / RINGS_PER_POINT) % n,
      u = s / n,
      p = route.getPointAt(u),
      t = route.getTangentAt(u)
    const right = new T.Vector3(t.z, 0, -t.x).normalize()
    const i = Math.floor(s),
      f = s - i
    const half = 7 * (widthScale(i) * (1 - f) + widthScale((i + 1) % n) * f)
    const left = sprint ? -half : leftEdge(i, pitOffset) * (1 - f) + leftEdge((i + 1) % n, pitOffset) * f
    let bend = heading((i + 2) % n) - heading((i - 2 + n) % n)
    bend = Math.atan2(Math.sin(bend), Math.cos(bend))
    out.push({
      s,
      p,
      right,
      along: (k / RINGS_PER_POINT) * spacing,
      left,
      half,
      bend,
      bridge: hasBridge && inSpan(i, bridgeSpan),
      hidden: hidden(i),
    })
  }
  return out
}

/** Point on the road cross-section at offset (right positive), plus lift. */
function at(r: Ring, offset: number, lift = 0) {
  return new T.Vector3(
    r.p.x + r.right.x * offset,
    roadSurface(r.s, offset) + lift,
    r.p.z + r.right.z * offset,
  )
}

export function buildRoad(art: T.Object3D, world?: R.World) {
  const list = rings()
  const top = new AtlasBuilder(),
    under = new AtlasBuilder()
  const collide: number[] = []
  const d = 16 / 64
  function strip(
    a: Ring,
    b: Ring,
    o0a: number,
    o1a: number,
    o0b: number,
    o1b: number,
    tile: string,
    lift: number,
    alongU = false,
    solid = true,
    contact = lift,
  ) {
    const p = [at(a, o0a, lift), at(a, o1a, lift), at(b, o1b, lift), at(b, o0b, lift)]
    // Order: counter-clockwise seen from above (right vector x forward = up).
    top.face([p[0], p[3], p[2], p[1]], tile)
    // Override planar UVs: road textures follow the road, not the world.
    patchLastQuad(top, [
      alongU ? [a.along * d, o0a * d] : [o0a * d, a.along * d],
      alongU ? [b.along * d, o0b * d] : [o0b * d, b.along * d],
      alongU ? [b.along * d, o1b * d] : [o1b * d, b.along * d],
      alongU ? [a.along * d, o1a * d] : [o1a * d, a.along * d],
    ])
    if (solid) {
      const surface = contact === lift ? p : [at(a, o0a, contact), at(a, o1a, contact), at(b, o1b, contact), at(b, o0b, contact)]
      for (const i of [0, 3, 2, 0, 2, 1]) collide.push(surface[i].x, surface[i].y, surface[i].z)
    }
  }
  for (let k = 0; k < list.length - 1; k++) {
    const a = list[k],
      b = list[k + 1]
    // The last visible half-step still owns a strip up to the boundary.
    if (a.hidden) continue
    // Retain the original wheel contact heights even on newly painted straights.
    const contact = Math.abs(a.bend) > 0.16 ? 0.06 : 0
    const deck = (a.bridge || b.bridge) && site.bridgeDeck
    // Asphalt (left edge widens over the pit lane), or the site's bridge deck.
    strip(a, b, a.left, a.half, b.left, b.half, deck || 'asphalt', 0.02)
    // Continuous red/white stripes, including bridges and the pit apron.
    for (const side of [-1, 1]) {
      const ea = side < 0 ? a.left : a.half,
        eb = side < 0 ? b.left : b.half
      const ka = ea + side * 1.3,
        kb = eb + side * 1.3
      const wa = ea + side * SHOULDER,
        wb = eb + side * SHOULDER
      if (side < 0) {
        strip(a, b, ka, ea, kb, eb, 'kerb', 0.06, true, true, contact)
        strip(a, b, wa, ka, wb, kb, deck || 'gravel', 0.0)
      } else {
        strip(a, b, ea, ka, eb, kb, 'kerb', 0.06, true, true, contact)
        strip(a, b, ka, wa, kb, wb, deck || 'gravel', 0.0)
      }
      // Close both vertical seams without adding collision walls.
      for (const [x, y, base, facing] of [[ea, eb, 0.02, -side], [ka, kb, 0, side]]) {
        const face = [at(a, x, 0.06), at(b, y, 0.06), at(b, y, base), at(a, x, base)]
        top.face(facing > 0 ? face : face.reverse(), 'kerb')
        const v = x * d
        patchLastQuad(top, [[a.along * d, v], [b.along * d, v], [b.along * d, v + 0.01], [a.along * d, v + 0.01]])
      }
      // Skirt down from the outer edge (deck fascia on the bridge).
      const oa = at(a, wa, 0),
        ob = at(b, wb, 0)
      const depth = a.bridge || b.bridge ? 2.6 : 4
      const da = oa.clone().setY(oa.y - depth),
        db = ob.clone().setY(ob.y - depth)
      const tile = a.bridge || b.bridge ? 'concrete' : 'rock'
      if (side > 0) under.face([ob, db, da, oa], tile)
      else under.face([oa, da, db, ob], tile)
      if ((a.bridge || b.bridge) && side > 0) {
        // Deck underside.
        const la = at(a, a.left - SHOULDER, -2.6),
          lb = at(b, b.left - SHOULDER, -2.6)
        under.face([db, lb, la, da], 'concrete')
      }
    }
    // Painted edge lines and centre dashes.
    if (!deck) {
      strip(a, b, -a.half + 0.25, -a.half + 0.5, -b.half + 0.25, -b.half + 0.5, 'paint', 0.035, false, false)
      strip(a, b, a.half - 0.5, a.half - 0.25, b.half - 0.5, b.half - 0.25, 'paint', 0.035, false, false)
    }
    if (a.along % 9 < 3.5 && !deck)
      strip(a, b, -0.12, 0.12, -0.12, 0.12, 'paint', 0.035, false, false)
    // Pit lane: lane dividers.
    const i = Math.floor(a.s)
    if (i > pitEntry + 8 && i < pitExit - 8)
      for (const lane of [0, 1]) {
        const o = pitOffset(i, lane) - 1.62
        if (a.along % 4 < 2) strip(a, b, o - 0.1, o + 0.1, o - 0.1, o + 0.1, 'paint', 0.035, false, false)
      }
  }
  const road = top.mesh(shared())
  road.name = 'WorldRoad'
  art.add(road)
  const skirts = under.mesh(shared())
  art.add(skirts)
  // Start / finish chequer (and the sprint's finish line at the foot) and
  // the pit lane gates (shared style with M01).
  // Project the shared corners onto the actual banked triangles. Flat boxes
  // can sink at one end or float on the downhill finish. Done once at load.
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 6)
  for (const index of sprint ? [0, finishIndex] : [0]) {
    const width = 14 * widthScale(index) - 1.1
    const cells = Math.round(width / 0.66)
    const forward = route.getTangentAt(index / n)
    const rows = [-0.66, 0, 0.66].map(distance =>
      Array.from({ length: cells + 1 }, (_, c) => {
        const offset = (c / cells - 0.5) * width
        const p = at(list[index * RINGS_PER_POINT], offset).addScaledVector(forward, distance)
        ray.ray.origin.copy(p).y += 3
        const hit = ray.intersectObject(road, false)[0]
        p.y = (hit?.point.y ?? p.y + 0.02) + 0.018
        return p
      }),
    )
    const squares: T.Vector3[][] = [[], []]
    for (let r = 0; r < 2; r++)
      for (let c = 0; c < cells; c++) {
        const a = rows[r], b = rows[r + 1]
        squares[(c + r) % 2].push(a[c], b[c], b[c + 1], a[c], b[c + 1], a[c + 1])
      }
    squares.forEach((points, i) => {
      const geo = new T.BufferGeometry().setFromPoints(points)
      geo.computeVertexNormals()
      mesh(art, geo, i ? '#1a1d26' : '#f5f1e6', 0, 0, 0).name = 'TimingLine'
    })
  }
  for (let lane = 0; lane < (sprint ? 0 : 3); lane++) {
    const p = trackPoint(pitPick, pitOffset(pitPick, lane))
    const gate = new T.Group()
    gate.position.set(p.x, roadHeight(p.z, p.x), p.z)
    gate.rotation.y = heading(pitPick)
    art.add(gate)
    for (const x of [-1.6, 1.6]) box(gate, '#f5f1e6', x, 1.8, 0, 0.18, 3.6, 0.18)
    box(gate, ['#c8402f', '#e8b84d', '#2b4f8f'][lane], 0, 3.6, 0, 3.4, 0.5, 0.3)
  }
  if (world)
    world.createCollider(
      R.ColliderDesc.trimesh(new Float32Array(collide), new Uint32Array(collide.length / 3).map((_, i) => i))
        .setFriction(1),
    )
  return { road, skirts, triangles: collide.length / 9 }
}

/** Replaces the tiling UVs of the last two triangles (one quad) added. */
function patchLastQuad(b: AtlasBuilder, uv: [number, number][]) {
  const arr = (b as unknown as { uvs: number[] }).uvs
  // face() emitted triangles (0,1,2) and (0,2,3) of [p0, p3, p2, p1]:
  // vertex order p0, p3, p2, p0, p2, p1 -> uv indices 0, 1, 2, 0, 2, 3.
  const order = [0, 1, 2, 0, 2, 3]
  const start = arr.length - 12
  order.forEach((k, j) => {
    arr[start + j * 2] = uv[k][0]
    arr[start + j * 2 + 1] = uv[k][1]
  })
}
