// V2.0 shared customization parts (CAR_ART_009 / 010, docs/vehicles/
// VEHICLE_CUSTOMIZATION_SPEC.md): compatibility rules and the 3D models of
// rims, tyre looks, spoilers, exhaust tips, hood scoops, roof items and livery
// decals. Looks only; performance stays in parts.ts. Body kits (K02-K13) are
// modelled per car in Blender and toggled in src/model.ts.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { combinePaintedParts } from './coloredMesh'
import { parts, type Part, type Slot } from './parts'
import { mesh } from './scenery'
import { vehicle, type VehicleId } from './vehicles'

type Mount = { pos: readonly number[]; maxHeight: number; span?: number; requires?: string }
/** Mount points of V01-V03 (tools/vehicles/parts_v2.json vehicleSockets). */
const legacyMounts: Partial<Record<VehicleId, { spoiler: Mount | null; hood: Mount | null; roof: Mount | null }>> = {
  V01: { spoiler: { pos: [0, 1.02, -1.9], span: 1.8, maxHeight: 0.5 }, hood: { pos: [0, 1.0, 1.3], maxHeight: 0.22 }, roof: { pos: [0, 1.44, -0.4], maxHeight: 0.42 } },
  V02: { spoiler: null, hood: { pos: [0, 1.0, 1.2], maxHeight: 0.22 }, roof: { pos: [0, 1.88, -0.5], maxHeight: 0.3 } },
  V03: { spoiler: null, hood: null, roof: null },
}
export const mountsOf = (id: VehicleId) => vehicle(id).mounts ?? legacyMounts[id] ?? { spoiler: null, hood: null, roof: null }

/** Part heights above their mount, m (CAR_ART_009 scale). */
const heights: Partial<Record<Part, number>> = {
  P02: 0.08, P03: 0.22, P04: 0.32, P05: 0.42,
  H02: 0.08, H03: 0.2, H04: 0.14,
  U02: 0.22, U03: 0.16, U04: 0.38, U05: 0.2, U06: 0.3, U07: 0.3, U08: 0.28, U09: 0.22, U10: 0.3,
}
/** Body kits belong to one car each. */
const kitCar: Partial<Record<Part, VehicleId>> = {
  K02: 'V04', K03: 'V04', K04: 'V05', K05: 'V05', K06: 'V06', K07: 'V06',
  K08: 'V07', K09: 'V07', K10: 'V11', K11: 'V11', K12: 'V12', K13: 'V12',
}
/** Cars with stock roof gear that U11 (clean roof) can take off. */
const stockRoofGear: readonly VehicleId[] = ['V06']

/**
 * Whether a part can be fitted (VEHICLE_COMPATIBILITY_SPEC §2): performance
 * parts fit every car; a look needs its mount, room under the mount's height
 * limit and, for body kits, the right car. `kit` lets the V04 hood mount open
 * up once the cowl hood (K02) replaces the blower.
 */
export function fits(part: Part, id: VehicleId, kit?: Partial<Record<Slot, Part>>) {
  const { slot } = parts[part]
  if (part.endsWith('01')) return true
  const m = mountsOf(id)
  const under = (mount: Mount | null) => !!mount && (heights[part] ?? 0) <= mount.maxHeight + 1e-9
  switch (slot) {
    case 'tireLook':
      // Looks replace the template tyre of the V2.0 cars; V01-V03 keep theirs.
      return !!vehicle(id).art
    case 'spoiler':
      return under(m.spoiler)
    case 'hood':
      return under(m.hood) && (!m.hood?.requires || kit?.bodykit === m.hood.requires)
    case 'roof':
      return part === 'U11' ? stockRoofGear.includes(id) : under(m.roof)
    case 'bodykit':
      return kitCar[part] === id
  }
  return true
}

// ---------- models ----------
const chrome = '#d8dde0',
  carbon = '#26282c'
function rbox(g: T.Object3D, color: string, x: number, y: number, z: number, w: number, h: number, d: number) {
  const r = Math.min(0.02, Math.min(w, h, d) * 0.3)
  return mesh(g, new RoundedBoxGeometry(w, h, d, 2, r), color, x, y, z)
}
function cylX(g: T.Object3D, color: string, x: number, y: number, z: number, r: number, len: number, n = 20) {
  const m = mesh(g, new T.CylinderGeometry(r, r, len, n), color, x, y, z)
  m.rotation.z = Math.PI / 2
  return m
}
const done = (g: T.Group) => {
  if (g.children.length) combinePaintedParts(g, false, true)
  return g
}

/** Rim face in a wheel's frame (axle along x, outer face toward +x). */
export function rimModel(part: Part, radius: number, width: number) {
  const g = new T.Group(),
    rr = radius * 0.62,
    face = width / 2 - 0.02
  const style = {
    M05: { color: '#e8d5b5', spokes: 10, w: 0.018, cap: '#c63832' },
    M06: { color: '#c9cdd0', spokes: 5, w: 0.07, cap: '#3a3f46' },
    M07: { color: '#d8dde0', spokes: 12, w: 0.014, cap: '#3a3f46' },
    M08: { color: '#efe6d2', spokes: 0, w: 0, cap: '#c63832' },
    M09: { color: '#5a5e66', spokes: 4, w: 0.09, cap: '#d8dde0' },
    M10: { color: '#f2b53a', spokes: 3, w: 0.07, cap: '#26282c' },
  }[part as 'M05'] ?? { color: '#c9cdd0', spokes: 6, w: 0.03, cap: '#3a3f46' }
  cylX(g, '#4a4d52', face - 0.05, 0, 0, rr - 0.01, 0.02, 28)
  const lip = mesh(g, new T.TorusGeometry(rr - 0.012, 0.014, 8, 32), style.color, face, 0, 0)
  lip.rotation.y = Math.PI / 2
  if (part === 'M08') {
    cylX(g, style.color, face - 0.01, 0, 0, rr - 0.02, 0.02, 28)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      cylX(g, '#2b2d31', face + 0.002, Math.cos(a) * rr * 0.55, Math.sin(a) * rr * 0.55, rr * 0.13, 0.022, 12)
    }
  } else {
    const mesh2 = part === 'M07'
    for (let k = 0; k < (mesh2 ? 2 : 1); k++)
      for (let i = 0; i < style.spokes; i++) {
        const a = (i * 2 * Math.PI) / style.spokes + (mesh2 ? k * 0.26 : 0)
        const s = rbox(g, style.color, face - 0.01, Math.cos(a) * rr * 0.5, Math.sin(a) * rr * 0.5, 0.025, style.w, rr * 0.92)
        s.rotation.x = -a + (part === 'M09' ? 0.45 : mesh2 ? (k ? 0.35 : -0.35) : 0)
      }
  }
  cylX(g, style.cap, face + 0.008, 0, 0, rr * 0.2, 0.03, 16)
  return done(g)
}

/** Tyre in a wheel's frame for a tyre look (replaces the template tyre). */
export function tyreModel(part: Part, radius: number, width: number) {
  const g = new T.Group(),
    ri = radius * 0.64,
    w = width / 2,
    sh = Math.min(0.045, radius * 0.14)
  const profile: [number, number][] = [
    [ri, -w + 0.012], [radius * 0.86, -w - 0.006], [radius - sh, -w], [radius, -w + sh],
    [radius, w - sh], [radius - sh, w], [radius * 0.86, w + 0.006], [ri, w - 0.012],
  ]
  const lathe = new T.LatheGeometry(profile.map(([r, x]) => new T.Vector2(r, x)), 28)
  lathe.rotateZ(-Math.PI / 2)
  mesh(g, lathe, part === 'Y05' ? '#38363b' : '#2c2a2e', 0, 0, 0)
  if (part === 'Y03' || part === 'Y06')
    for (const x of [-w * 0.4, 0, w * 0.4]) {
      const groove = mesh(g, new T.TorusGeometry(radius + 0.001, 0.008, 4, 40), '#1c1b1e', x, 0, 0)
      groove.rotation.y = Math.PI / 2
    }
  if (part === 'Y04' || part === 'Y05') {
    const h = part === 'Y04' ? 0.03 : 0.045,
      n = 22
    for (let i = 0; i < n; i++)
      for (const [x0, off] of [[-w * 0.45, 0], [w * 0.45, 0.5]] as const) {
        const a = ((i + off) * 2 * Math.PI) / n
        const b = rbox(g, '#2c2a2e', x0, Math.cos(a) * (radius + h / 2 - 0.006), Math.sin(a) * (radius + h / 2 - 0.006), w * (part === 'Y05' ? 0.9 : 0.75), h, 0.09)
        b.rotation.x = -a + Math.PI / 2
      }
  }
  if (part === 'Y06') {
    const band = mesh(g, new T.TorusGeometry(radius * 0.8, 0.03, 4, 36), '#f5e6c8', w + 0.004, 0, 0)
    band.rotation.y = Math.PI / 2
  }
  return done(g)
}

/** Spoiler at the car's spoiler mount. */
export function spoilerModel(part: Part, span: number) {
  const g = new T.Group()
  const spec = {
    P02: { post: 0, blade: 0.05, chord: 0.22, color: carbon },
    P03: { post: 0.17, blade: 0.05, chord: 0.3, color: '#e8862a' },
    P04: { post: 0.28, blade: 0.05, chord: 0.36, color: '#c63832' },
    P05: { post: 0.36, blade: 0.06, chord: 0.46, color: carbon },
  }[part as 'P02']!
  const top = spec.post + spec.blade / 2
  rbox(g, spec.color, 0, top, -0.05, span, spec.blade, spec.chord).rotation.x = 0.1
  if (spec.post)
    for (const x of [-span * 0.32, span * 0.32]) rbox(g, carbon, x, spec.post / 2, 0.02, 0.05, spec.post, 0.1).rotation.x = part === 'P04' ? -0.3 : 0
  if (part === 'P05' || part === 'P04')
    for (const x of [-span / 2, span / 2]) rbox(g, part === 'P05' ? '#c63832' : carbon, x, top, -0.05, 0.03, 0.18, spec.chord + 0.04)
  return done(g)
}

/** One exhaust tip pointing along +z (the caller turns it to the socket). */
export function tipModel(part: Part, r: number) {
  const g = new T.Group()
  const len = 0.16
  const tube = (x: number, rad: number, color: string, square = false) => {
    const geo = square ? new RoundedBoxGeometry(rad * 2, rad * 1.6, len, 2, 0.012) : new T.CylinderGeometry(rad, rad, len, 18).rotateX(Math.PI / 2)
    mesh(g, geo, color, x, 0, len / 2)
    const hole = square ? new T.BoxGeometry(rad * 1.5, rad * 1.1, 0.01) : new T.CylinderGeometry(rad * 0.72, rad * 0.72, 0.01, 16).rotateX(Math.PI / 2)
    mesh(g, hole, '#1e1f22', x, 0, len + 0.002)
  }
  const R = Math.max(0.05, r * 1.2)
  if (part === 'Z02') tube(0, R * 1.25, chrome)
  if (part === 'Z03') for (const x of [-R * 0.95, R * 0.95]) tube(x, R * 0.85, chrome)
  if (part === 'Z04') for (const x of [-R * 0.95, R * 0.95]) tube(x, R * 0.85, chrome, true)
  if (part === 'Z05') {
    // Heat-blued titanium: gold at the root, blue and violet at the lip.
    const bands = ['#c9b58a', '#c79a52', '#6d7fd0', '#4a4fb3']
    bands.forEach((c, i) => {
      const seg = new T.CylinderGeometry(R * 1.2, R * 1.2, len / 4, 18).rotateX(Math.PI / 2)
      mesh(g, seg, c, 0, 0, (i + 0.5) * (len / 4))
    })
    mesh(g, new T.CylinderGeometry(R * 0.86, R * 0.86, 0.01, 16).rotateX(Math.PI / 2), '#1e1f22', 0, 0, len + 0.002)
  }
  return done(g)
}

/** Hood scoop, base at y 0, nose toward +z. */
export function scoopModel(part: Part) {
  const g = new T.Group()
  if (part === 'H02') {
    rbox(g, '#efe6d2', 0, 0.04, 0, 0.5, 0.08, 0.5)
    rbox(g, '#1e1f22', 0, 0.045, 0.252, 0.38, 0.04, 0.01)
  }
  if (part === 'H03') {
    rbox(g, '#c63832', 0, 0.1, 0, 0.44, 0.2, 0.46)
    rbox(g, '#1e1f22', 0, 0.12, 0.232, 0.32, 0.12, 0.01)
  }
  if (part === 'H04') {
    rbox(g, '#efe6d2', 0, 0.07, 0, 0.58, 0.14, 0.42)
    for (const x of [-0.18, 0, 0.18]) rbox(g, '#1e1f22', x, 0.075, 0.212, 0.13, 0.08, 0.01)
  }
  return done(g)
}

/** Roof item, base at y 0 on the roof, nose toward +z. */
export function roofModel(part: Part) {
  const g = new T.Group()
  const rack = (w = 1.2, l = 1.3) => {
    for (const x of [-w / 2, w / 2]) rbox(g, carbon, x, 0.1, 0, 0.04, 0.04, l)
    for (const z of [-l / 2 + 0.1, 0, l / 2 - 0.1]) rbox(g, carbon, 0, 0.1, z, w, 0.035, 0.04)
    for (const x of [-w / 2, w / 2]) for (const z of [-l / 2 + 0.15, l / 2 - 0.15]) rbox(g, carbon, x, 0.04, z, 0.05, 0.08, 0.05)
  }
  switch (part) {
    case 'U02':
      rbox(g, carbon, 0, 0.06, 0.2, 1.1, 0.05, 0.06)
      for (const x of [-0.42, -0.14, 0.14, 0.42]) {
        mesh(g, new T.CylinderGeometry(0.1, 0.1, 0.07, 18).rotateX(Math.PI / 2), carbon, x, 0.13, 0.24)
        mesh(g, new T.CylinderGeometry(0.08, 0.08, 0.01, 18).rotateX(Math.PI / 2), '#fff4d2', x, 0.13, 0.28)
      }
      break
    case 'U03':
      rack()
      break
    case 'U04':
      rack()
      rbox(g, '#b5793a', 0, 0.24, 0, 0.8, 0.22, 0.9)
      for (const z of [-0.2, 0.2]) rbox(g, carbon, 0, 0.24, z, 0.82, 0.235, 0.04)
      break
    case 'U05':
      for (const z of [-0.35, 0.35]) rbox(g, carbon, 0, 0.05, z, 1.1, 0.04, 0.05)
      mesh(g, new T.SphereGeometry(0.5, 20, 10), '#f5efe2', 0, 0.12, 0).scale.set(0.55, 0.06, 2.2)
      mesh(g, new T.SphereGeometry(0.5, 20, 10), '#d9534a', 0, 0.125, 0).scale.set(0.12, 0.061, 2.18)
      break
    case 'U06':
      mesh(g, new T.SphereGeometry(0.16, 18, 12), '#f6c94a', 0, 0.12, -0.04).scale.set(1, 0.75, 1.2)
      mesh(g, new T.SphereGeometry(0.1, 16, 12), '#f6c94a', 0, 0.26, 0.08)
      mesh(g, new T.SphereGeometry(0.05, 12, 8), '#e8862a', 0, 0.25, 0.18).scale.set(1, 0.45, 1.3)
      for (const x of [-0.05, 0.05]) mesh(g, new T.SphereGeometry(0.015, 8, 6), '#1e1f22', x, 0.29, 0.16)
      break
    case 'U07':
      rbox(g, '#f5efe2', 0, 0.1, 0, 0.22, 0.2, 0.18)
      mesh(g, new T.SphereGeometry(0.11, 16, 12), '#f5efe2', 0, 0.26, 0)
      for (const x of [-0.07, 0.07]) mesh(g, new T.ConeGeometry(0.035, 0.06, 4), '#f5efe2', x, 0.36, 0)
      rbox(g, '#c63832', 0, 0.17, 0.09, 0.16, 0.03, 0.02)
      rbox(g, '#f5efe2', 0.13, 0.25, 0.02, 0.05, 0.12, 0.05).rotation.z = -0.3
      mesh(g, new T.SphereGeometry(0.025, 8, 6), '#e8b84d', 0, 0.14, 0.1)
      break
    case 'U08': {
      const s = new T.Shape()
      s.moveTo(0.2, 0)
      s.quadraticCurveTo(0.05, 0.08, -0.12, 0.28)
      s.quadraticCurveTo(-0.14, 0.12, -0.25, 0)
      const fin = new T.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 })
      fin.rotateY(-Math.PI / 2)
      fin.translate(0.02, 0, 0)
      mesh(g, fin, '#7f8a92', 0, 0, 0)
      break
    }
    case 'U09':
      // Paper party crown: red and cream zigzag, deliberately unlike the gold race crown.
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        const tooth = mesh(g, new T.ConeGeometry(0.06, 0.12, 3), i % 2 ? '#f5efe2' : '#d9534a', Math.cos(a) * 0.16, 0.14, Math.sin(a) * 0.16)
        tooth.rotation.y = -a
      }
      mesh(g, new T.CylinderGeometry(0.17, 0.17, 0.08, 20, 1, true), '#d9534a', 0, 0.04, 0)
      break
    case 'U10': {
      // Voxel alien: the one place blocky pixels are intended (parts_v2 U10).
      const rows = ['.1...1.', '..111..', '.11111.', '11.1.11', '1111111', '1.1.1.1']
      rows.forEach((row, r) =>
        [...row].forEach((c, k) => {
          if (c === '1') rbox(g, '#7ad04a', (k - 3) * 0.05, 0.3 - r * 0.05, 0, 0.05, 0.05, 0.08)
        }),
      )
      break
    }
  }
  return done(g)
}

/** Livery overlays on the body frame (half width, sill, hood, nose, tail). */
export function decalModel(part: Part, b: { half: number; sill: number; hood: number; hoodFront: number; hoodBack: number; deck: number; deckZ: number; nose: number; tail: number; roof: number }) {
  const g = new T.Group()
  const cream = '#f5f1e6',
    side = (s: number, y: number, z: number, h: number, l: number, color = cream, tilt = 0) => {
      const m = rbox(g, color, s * (b.half + 0.012), y, z, 0.02, h, l)
      m.rotation.x = tilt
    }
  const mid = b.sill + 0.28
  for (const s of [-1, 1]) {
    if (part === 'D05') for (const dz of [-0.2, 0.2]) side(s, mid, dz, 0.42, 0.12, cream, 0.5)
    if (part === 'D06') {
      // Two rows of checkers along the doors, between the wheel arches.
      const z0 = b.nose * 0.42,
        z1 = b.tail * 0.42,
        n = 16
      for (let i = 0; i < n; i++)
        for (const row of [0, 1]) side(s, mid - 0.1 + row * 0.08, z0 + ((z1 - z0) * (i + 0.5)) / n, 0.075, (z0 - z1) / n, (i + row) % 2 ? cream : '#1e2124')
    }
    if (part === 'D08') for (const dz of [-0.9, -1.05, -1.2]) side(s, mid + 0.06, dz * ((b.nose - b.tail) / 4.3), 0.36, 0.06, '#e8b84d', 0.6)
  }
  if (part === 'D07') {
    rbox(g, cream, 0, b.hood + 0.02, (b.hoodFront + b.hoodBack) / 2, 0.32, 0.02, (b.hoodFront - b.hoodBack) * 0.95)
    rbox(g, cream, 0, b.roof + 0.015, b.hoodBack - 0.9, 0.3, 0.02, 0.9)
    rbox(g, cream, 0, b.deck + 0.02, b.deckZ, 0.32, 0.02, 0.6)
  }
  return done(g)
}

const v2Looks = new Set<Slot>(['tireLook', 'spoiler', 'tips', 'hood', 'roof'])
/** True for parts this module models (the rest stay in kitModel). */
export const isV2Look = (part: Part) =>
  v2Looks.has(parts[part].slot) || ['M05', 'M06', 'M07', 'M08', 'M09', 'M10', 'D05', 'D06', 'D07', 'D08'].includes(part)
