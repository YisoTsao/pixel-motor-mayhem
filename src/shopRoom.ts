import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { batch, mesh } from './scenery'

/**
 * Driftfizz parts & paint shop (2026-12-17): the shop page's own room, so
 * buying no longer happens in the garage. An evening boutique: deep blue
 * walls, a dark checker floor, a hexagonal display podium with a neon rim,
 * a rim wall, tyre stacks, a spray-can paint wall, a counter and neon signs.
 * Neon and light boxes are unlit; no extra lights, so switching rooms does
 * not recompile any shader. Same axis as the garage turntable (0, 0.35);
 * the car stands at y 0.38.
 */
export interface ShopRoom {
  root: T.Group
  /** Podium rim lamps; turn with the car like the garage turntable. */
  turntable: T.Object3D
  background: T.Color
}

const navy = '#1e2a47',
  wall = '#2f4570',
  trim = '#f3e6cc',
  ink = '#151c2e',
  chrome = '#d5dde2',
  gold = '#f0c050',
  pink = '#ff5fa2',
  cyan = '#5fe3ff',
  rubber = '#272b33'

function box(p: T.Object3D, c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
  const r = Math.min(0.06, Math.min(w, h, d) * 0.25)
  return mesh(p, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z)
}
const glows = new Map<string, T.MeshBasicMaterial>()
function glow(p: T.Object3D, color: string, x: number, y: number, z: number, w: number, h: number, d: number) {
  if (!glows.has(color)) glows.set(color, new T.MeshBasicMaterial({ color, fog: false }))
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), glows.get(color)!)
  m.position.set(x, y, z)
  p.add(m)
  return m
}
/** Canvas-drawn neon sign, unlit. */
function sign(p: T.Object3D, lines: string[], x: number, y: number, z: number, w: number, h: number, tube: string, text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.round((512 * h) / w)
  const pen = canvas.getContext('2d')!
  pen.fillStyle = ink
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.strokeStyle = tube
  pen.lineWidth = 10
  pen.strokeRect(12, 12, canvas.width - 24, canvas.height - 24)
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = text
  const row = (canvas.height - 40) / lines.length
  lines.forEach((line, i) => {
    pen.font = (i ? '700 ' : 'italic 900 ') + Math.round(row * (i ? 0.42 : 0.62)) + 'px Arial Black, Arial, sans-serif'
    pen.fillText(line, canvas.width / 2, 20 + row * (i + 0.5) + 3)
  })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.NearestFilter
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, fog: false }))
  m.position.set(x, y, z)
  p.add(m)
  return m
}
function rim(p: T.Object3D, x: number, y: number, z: number, r: number, face: 'z' | 'x', spokes: string) {
  const turn = (m: T.Mesh) => {
    if (face === 'z') m.rotation.x = Math.PI / 2
    else m.rotation.z = Math.PI / 2
    return m
  }
  turn(mesh(p, new T.TorusGeometry(r, r * 0.38, 8, 24), rubber, x, y, z))
  turn(mesh(p, new T.CylinderGeometry(r * 0.72, r * 0.72, r * 0.3, 20), chrome, x, y, z))
  turn(mesh(p, new T.CylinderGeometry(r * 0.22, r * 0.22, r * 0.4, 12), spokes, x, y, z))
  for (let i = 0; i < 5; i++) {
    const s = box(p, spokes, x, y, z, face === 'z' ? r * 0.16 : r * 0.36, r * 1.3, face === 'z' ? r * 0.36 : r * 0.16)
    if (face === 'z') s.rotation.z = (i * Math.PI * 2) / 5
    else s.rotation.x = (i * Math.PI * 2) / 5
  }
}

export function shopRoom(): ShopRoom {
  const root = new T.Group()
  root.name = 'shop-room'
  const set = new T.Group()
  root.add(set)
  const back = -5.8,
    side = 9

  // Floor: dark checker, a lighter aisle and a gold inlay ring round the podium.
  box(set, navy, 0, -0.14, 0, 22, 0.25, 18)
  for (let x = -5; x <= 5; x++)
    for (let z = -3; z <= 4; z++) if ((x + z) % 2 === 0) box(set, '#2a3758', x * 2, -0.009, z * 2, 2, 0.02, 2)
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2
    box(set, i % 2 ? gold : '#b48a3a', 4.4 * Math.sin(a), 0.004, 0.35 + 4.4 * Math.cos(a), 0.7, 0.02, 0.16).rotation.y = a
  }

  // Walls: deep blue with a cream dado rail and a pink skirting tube.
  box(set, wall, 0, 3.4, back, 22, 6.8, 0.3)
  box(set, '#24365a', 0, 0.9, back + 0.18, 22, 1.8, 0.08)
  box(set, trim, 0, 1.84, back + 0.2, 22, 0.12, 0.12)
  glow(set, pink, 0, 0.06, back + 0.2, 22, 0.06, 0.06)
  for (const x of [-side, side]) {
    box(set, wall, x, 3.4, 0.6, 0.3, 6.8, 13)
    box(set, '#24365a', x * 0.985, 0.9, 0.6, 0.08, 1.8, 13)
    box(set, trim, x * 0.982, 1.84, 0.6, 0.12, 0.12, 13)
    glow(set, cyan, x * 0.98, 0.06, 0.6, 0.06, 0.06, 13)
  }

  // Rim wall (back left): pegboard with eight rims in two rows.
  box(set, '#e9dcc0', -4.6, 3.55, back + 0.2, 6.4, 3.1, 0.08)
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 5; j++) box(set, '#cdbd9c', -7.4 + i * 0.51, 2.35 + j * 0.6, back + 0.26, 0.06, 0.06, 0.02)
  const spokeColours = [gold, '#e4513f', chrome, '#5d6b7a', cyan, gold, '#e4513f', '#7b5cff']
  for (let i = 0; i < 8; i++) rim(set, -7.0 + (i % 4) * 1.6, i < 4 ? 4.35 : 2.85, back + 0.45, 0.56, 'z', spokeColours[i])

  // Paint wall (back right): shelves of spray cans in rainbow order.
  const cans = ['#e4513f', '#f08a3c', gold, '#8fd14f', '#3fbf9f', cyan, '#4a7bff', '#7b5cff', pink, '#f6f1e6', '#2b2f38']
  box(set, '#3b2f2a', 4.7, 3.4, back + 0.3, 5.6, 3.6, 0.36)
  for (let s = 0; s < 4; s++) {
    const y = 1.9 + s * 0.82
    box(set, '#8a6a4f', 4.7, y, back + 0.55, 5.4, 0.07, 0.5)
    for (let i = 0; i < 11; i++) {
      const c = cans[(i + s * 3) % cans.length]
      mesh(set, new T.CylinderGeometry(0.15, 0.15, 0.5, 14), c, 2.4 + i * 0.46, y + 0.29, back + 0.6)
      mesh(set, new T.CylinderGeometry(0.08, 0.1, 0.1, 10), chrome, 2.4 + i * 0.46, y + 0.59, back + 0.6)
    }
  }
  sign(set, ['PAINT', 'FINISHES · DECALS'], 4.7, 5.75, back + 0.2, 4.2, 1, cyan, '#fff6d8')

  // Big shop sign over the middle of the back wall.
  sign(set, ['DRIFTFIZZ SHOP', 'PARTS · PAINT · CARS'], -4.6, 5.75, back + 0.2, 5.6, 1.15, pink, '#ffe27a')

  // Tyre stacks and a parts gondola on the left.
  for (const [x, z, n] of [
    [-7.6, -3.6, 5],
    [-6.6, -3.9, 4],
    [-7.7, -2.3, 3],
  ] as const)
    for (let i = 0; i < n; i++) {
      const tyre = mesh(set, new T.TorusGeometry(0.44, 0.2, 8, 22), rubber, x, 0.2 + i * 0.4, z)
      tyre.rotation.x = Math.PI / 2
      mesh(set, new T.CylinderGeometry(0.26, 0.26, 0.3, 14), '#9aa3a8', x, 0.2 + i * 0.4, z)
    }
  const gondola = new T.Group()
  gondola.position.set(-7.5, 0, 1.4)
  set.add(gondola)
  box(gondola, '#e9dcc0', 0, 1.2, 0, 1.2, 2.4, 3.6)
  const boxes = ['#e4513f', gold, cyan, '#4a7bff', pink, '#8fd14f']
  for (let s = 0; s < 3; s++) {
    box(gondola, '#8a6a4f', 0.62, 0.45 + s * 0.75, 0, 0.5, 0.06, 3.5)
    for (let i = 0; i < 5; i++) box(gondola, boxes[(i + s * 2) % boxes.length], 0.66, 0.72 + s * 0.75, -1.4 + i * 0.7, 0.44, 0.48, 0.56)
  }
  glow(gondola, gold, 0.63, 2.5, 0, 0.04, 0.22, 3.4)

  // Exhaust pipes and a spoiler on the right wall.
  for (let i = 0; i < 4; i++) {
    const pipe = mesh(set, new T.CylinderGeometry(0.12, 0.12, 2.2, 14), i % 2 ? chrome : '#b8742e', side - 0.35, 2.6 + i * 0.45, -2.4)
    pipe.rotation.x = Math.PI / 2
    mesh(set, new T.CylinderGeometry(0.17, 0.14, 0.3, 14), chrome, side - 0.35, 2.6 + i * 0.45, -1.2).rotation.x = Math.PI / 2
  }
  box(set, '#e4513f', side - 0.4, 4.85, -2.4, 0.3, 0.12, 2.6)
  for (const z of [-3.4, -1.4]) box(set, ink, side - 0.4, 4.6, z, 0.12, 0.5, 0.12)

  // Counter with a register and a little sale board (right front).
  const counter = new T.Group()
  counter.position.set(7.2, 0, 2.6)
  counter.rotation.y = -0.5
  set.add(counter)
  box(counter, '#e4513f', 0, 0.55, 0, 1.2, 1.1, 3.2)
  box(counter, trim, 0, 1.14, 0, 1.4, 0.1, 3.4)
  glow(counter, gold, -0.61, 0.72, 0, 0.02, 0.08, 3)
  box(counter, ink, 0, 1.4, -0.8, 0.55, 0.42, 0.5)
  glow(counter, '#8fd14f', -0.24, 1.48, -0.8, 0.04, 0.16, 0.38)
  sign(counter, ['SALE', 'TOKENS ONLY'], -0.7, 2.05, 0.9, 1.4, 0.8, gold, '#ffffff').rotation.y = -Math.PI / 2

  // Ceiling: track lights aimed at the podium and soft beam cones.
  for (const z of [-3.4, 0.4, 4]) {
    box(set, '#121827', 0, 6.4, z, 20, 0.12, 0.2)
    for (const x of [-5, 0, 5]) {
      box(set, '#2b3247', x, 6.2, z, 0.4, 0.28, 0.4)
      glow(set, '#fff3d0', x, 6.05, z, 0.3, 0.03, 0.3)
    }
  }
  // Pennant string across the room.
  const flags = [pink, gold, cyan, '#e4513f', '#8fd14f']
  for (let i = 0; i < 26; i++) {
    const x = -9 + i * 0.72,
      sag = 5.6 - Math.sin((i / 25) * Math.PI) * 0.5
    const f = mesh(set, new T.ConeGeometry(0.18, 0.38, 3), flags[i % flags.length], x, sag, -1.2)
    f.rotation.z = Math.PI
  }
  batch(set, true)

  // Beams of light on the podium (additive, kept out of the batch).
  const beam = new T.MeshBasicMaterial({
    color: '#fff1c8',
    transparent: true,
    opacity: 0.06,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    fog: false,
  })
  // Two lamps behind the car only: a beam in front would haze the car.
  for (const [x, z] of [
    [-2.4, -1.6],
    [2.4, -1.6],
  ]) {
    const cone = new T.Mesh(new T.ConeGeometry(1.6, 5.8, 20, 1, true), beam)
    // Apex at the ceiling lamp, base spread on the podium, leaning inwards.
    cone.position.set(x * 0.5, 3.1, 0.35 + z * 0.5)
    cone.rotation.set(z * 0.1, 0, -x * 0.1)
    cone.renderOrder = 2
    root.add(cone)
  }

  // Display podium: hexagonal plinth, gold lip and a glowing pink rim.
  const podium = new T.Group()
  podium.position.set(0, 0, 0.35)
  root.add(podium)
  mesh(podium, new T.CylinderGeometry(3.4, 3.55, 0.22, 6), ink, 0, 0.11, 0)
  mesh(podium, new T.CylinderGeometry(3.3, 3.38, 0.1, 6), gold, 0, 0.26, 0)
  mesh(podium, new T.CylinderGeometry(3.18, 3.24, 0.08, 6), '#3a4566', 0, 0.34, 0)
  const neon = new T.Mesh(new T.TorusGeometry(3.47, 0.04, 6, 6), new T.MeshBasicMaterial({ color: pink, fog: false }))
  neon.rotation.set(Math.PI / 2, 0, Math.PI / 6)
  neon.position.y = 0.16
  podium.add(neon)
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    glow(podium, cyan, 2.95 * Math.sin(a), 0.385, 2.95 * Math.cos(a), 0.36, 0.02, 0.12).rotation.y = a
  }
  // main.ts shadowFlags(): unlit neon and beams never take part.
  root.traverse((o) => {
    if (o instanceof T.Mesh && o.material instanceof T.MeshBasicMaterial) o.userData.noShadow = true
  })
  return { root, turntable: podium, background: new T.Color('#141b2e') }
}
