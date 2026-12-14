import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { batch, mesh } from './scenery'

/**
 * Garage props are rounded blocks (hybrid style, ART_DIRECTION §0): small
 * bevels catch the key light, and the set is batched with smooth shading.
 */
function box(p: T.Object3D, c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
  const r = Math.min(0.06, Math.min(w, h, d) * 0.25)
  return mesh(p, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z)
}

export function showroom(scene: T.Scene) {
  const stage = new T.Group()
  stage.position.set(240, 0, 180)
  scene.add(stage)
  box(stage, '#e3cfae', 0, -0.14, 0, 22, 0.25, 16)
  for (let x = -5; x <= 5; x++)
    for (let z = -3; z <= 3; z++) {
      if ((x + z) % 2 === 0) box(stage, '#93bdb0', x * 2, -0.009, z * 2, 2, 0.02, 2)
    }
  const back = -5.8
  for (const x of [-11, 11]) {
    box(stage, '#f0e2c6', x, 3.2, 0.1, 0.22, 6.4, 12)
    box(stage, '#62b3aa', x * 0.986, 1.18, 0.1, 0.12, 2.36, 12)
    for (let i = 0; i < 4; i++)
      glow(stage, '#d9f3ef', x * 0.983, 3.6, -4.5 + i * 2.3, 0.1, 1.65, 2.1)
  }

  box(stage, '#f5e8cc', 0, 3.2, back, 22, 6.4, 0.3)
  box(stage, '#5fb2aa', 0, 1.1, back + 0.2, 22, 2.2, 0.1)
  box(stage, '#a43f35', 0, 2.26, back + 0.22, 22, 0.18, 0.16)
  for (let j = 0; j < 2; j++)
    for (let i = -8; i <= 8; i++)
      box(
        stage,
        (i + j) % 2 ? '#2f3e52' : '#fbf1dc',
        i * 0.54,
        4.98 + j * 0.54,
        back + 0.2,
        0.54,
        0.54,
        0.1,
      )
  // A roll-up workshop door, steel tracks and workbench tool board.
  box(stage, '#263447', -5.4, 2.08, back + 0.25, 5.8, 4.16, 0.18)
  for (let i = 0; i < 14; i++)
    box(stage, i % 2 ? '#8ba8a5' : '#759a98', -5.4, 0.17 + i * 0.29, back + 0.4, 5.35, 0.26, 0.15)
  box(stage, '#976948', 3, 2.94, back + 0.3, 5, 1.45, 0.18)
  for (let i = 0; i < 9; i++) {
    const tool = box(
      stage,
      i % 3 ? '#566474' : '#e8b84d',
      1.15 + i * 0.46,
      2.86 + (i % 2) * 0.17,
      back + 0.42,
      0.11,
      0.63,
      0.13,
    )
    tool.rotation.z = ((i % 3) - 1) * 0.29
  }
  box(stage, '#9b493e', 3, 0.85, back + 0.8, 5.2, 1.7, 1)
  box(stage, '#e5bea1', 3, 1.77, back + 0.8, 5.45, 0.18, 1.2)
  for (let i = 0; i < 3; i++)
    box(stage, '#c2957b', 3, 0.48 + i * 0.38, back + 1.36, 4.85, 0.08, 0.1)
  for (const x of [-8.3, 7.4]) {
    box(stage, '#b9473e', x, 3, back + 0.32, 0.28, 6, 0.3)
    box(stage, '#edcc87', x, 4.3, back + 0.55, 1.2, 0.36, 0.36)
  }
  for (let i = 0; i < 3; i++)
    mesh(
      stage,
      new T.TorusGeometry(0.53, 0.19, 10, 28),
      '#37414b',
      6.4,
      0.24 + i * 0.34,
      back + 1.4,
    ).rotation.x = Math.PI / 2
  // Turntable (garage mock-up 2026-12-09): dark plinth, a lit amber ring of
  // lamps round the rim, cream lip and a grey deck.
  const disc = mesh(stage, new T.CylinderGeometry(3.36, 3.45, 0.2, 64), '#2c3138', 0, 0.1, 0.35)
  mesh(stage, new T.CylinderGeometry(3.27, 3.34, 0.11, 64), '#e8c388', 0, 0.25, 0.35)
  mesh(stage, new T.CylinderGeometry(3.16, 3.23, 0.08, 64), '#6c747c', 0, 0.335, 0.35)
  const ring = new T.Mesh(new T.TorusGeometry(3.41, 0.035, 8, 96), new T.MeshBasicMaterial({ color: '#ffb84a' }))
  ring.rotation.x = Math.PI / 2
  ring.position.set(0, 0.13, 0.35)
  stage.add(ring)
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    const lamp = i % 3 === 0
      ? glow(stage, '#ffcf6a', 3.16 * Math.sin(a), 0.382, 0.35 + 3.16 * Math.cos(a), 0.2, 0.03, 0.24)
      : box(stage, i % 3 === 1 ? '#d0c298' : '#b65343', 3.16 * Math.sin(a), 0.382, 0.35 + 3.16 * Math.cos(a), 0.18, 0.025, 0.22)
    lamp.rotation.y = a
  }
  disc.name = 'Turntable'
  workshop(stage, back)
  sunbeams(stage, back)
  batch(stage, true)
  return stage
}

/**
 * Bright garage (2026-12-14, user mock-up): warm daylight shafts slanting in
 * from the left windows and soft window patches on the floor and back wall.
 * Additive, unlit and fog-free, so they only lift the picture.
 */
function sunbeams(stage: T.Group, back: number) {
  const shaft = new T.MeshBasicMaterial({
    color: '#fff1c8',
    transparent: true,
    opacity: 0.16,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    fog: false,
  })
  const patch = new T.MeshBasicMaterial({
    color: '#fff4d8',
    transparent: true,
    opacity: 0.16,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
  })
  for (let i = 0; i < 4; i++) {
    const z = -4.5 + i * 2.3
    // A slanted slab of light from the window down to the floor.
    const beam = new T.Mesh(new T.PlaneGeometry(2.1, 7.2), shaft)
    beam.position.set(-7.4, 2.4, z)
    beam.rotation.set(0, Math.PI / 2, -0.78)
    beam.renderOrder = 2
    stage.add(beam)
    const pool = new T.Mesh(new T.PlaneGeometry(2.6, 1.9).rotateX(-Math.PI / 2), patch)
    pool.position.set(-4.6 + i * 0.35, 0.03, z + 0.2)
    pool.renderOrder = 2
    stage.add(pool)
  }
  // Window-light diamonds on the back wall, right of the door.
  for (let i = 0; i < 3; i++) {
    const p = new T.Mesh(new T.PlaneGeometry(1.4, 2.2), patch)
    p.position.set(0.8 + i * 1.9, 1.6 + (i % 2) * 0.3, back + 0.17)
    p.rotation.z = 0.35
    p.renderOrder = 2
    stage.add(p)
  }
}

/** Unlit panel (neon tubes, light boxes, screens). */
const glows = new Map<string, T.MeshBasicMaterial>()
function glow(parent: T.Object3D, color: string, x: number, y: number, z: number, w: number, h: number, d: number) {
  if (!glows.has(color)) glows.set(color, new T.MeshBasicMaterial({ color }))
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), glows.get(color)!)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
/** A text sign drawn on a canvas, unlit so it reads like neon. */
function neonSign(parent: T.Object3D, text: string, x: number, y: number, z: number, w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.round((512 * h) / w)
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#1c2433'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.strokeStyle = '#ff5a7a'
  pen.lineWidth = 8
  pen.strokeRect(10, 10, canvas.width - 20, canvas.height - 20)
  pen.font = 'italic 900 ' + Math.round(canvas.height * 0.5) + 'px Georgia'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = '#ffe27a'
  pen.fillText(text, canvas.width / 2, canvas.height / 2 + 4)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.NearestFilter
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }))
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
function tyre(parent: T.Object3D, x: number, y: number, z: number, upright = false, r = 0.42) {
  const t = mesh(parent, new T.TorusGeometry(r, r * 0.42, 10, 28), '#2f343b', x, y, z)
  if (!upright) t.rotation.x = Math.PI / 2
  else t.rotation.y = Math.PI / 2
  const hub = mesh(parent, new T.CylinderGeometry(r * 0.55, r * 0.55, r * 0.5, 20), '#9aa3a8', x, y, z)
  if (upright) hub.rotation.z = Math.PI / 2
  return t
}
/** Everything a working club garage keeps around the turntable. */
function workshop(stage: T.Group, back: number) {
  const red = '#c63832',
    chrome = '#cfd6d8',
    steel = '#7d8a90',
    ink = '#263447',
    yellow = '#e8b84d'
  // Floor: safety lines around the turntable, oil stains and a drain.
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    box(stage, i % 2 ? ink : yellow, 4.3 * Math.sin(a), -0.002, 0.35 + 4.3 * Math.cos(a), 0.5, 0.02, 0.22).rotation.y = a
  }
  for (const [x, z, r] of [
    [-7.6, -1.2, 0.9],
    [-6.4, 0.6, 0.5],
    [7.2, 3.6, 0.6],
    [-3.6, 5.2, 0.4],
  ])
    mesh(stage, new T.CylinderGeometry(r, r, 0.02, 20), '#c9b493', x, 0.0, z)
  box(stage, '#3a4248', 0, 0.0, 5.2, 1.6, 0.02, 0.5)
  for (let i = 0; i < 6; i++) box(stage, '#20262b', -0.65 + i * 0.26, 0.01, 5.2, 0.08, 0.02, 0.42)

  // Ceiling beams and hanging strip lights.
  for (const z of [-4, -0.5, 3]) {
    box(stage, '#8a7860', 0, 6.35, z, 22, 0.35, 0.4)
    for (const x of [-6, 0, 6]) {
      for (const dx of [-0.5, 0.5]) box(stage, '#59636b', x + dx, 6.0, z, 0.03, 0.7, 0.03)
      box(stage, '#59636b', x, 5.65, z, 2.6, 0.12, 0.45)
      glow(stage, '#fffbe8', x, 5.57, z, 2.4, 0.05, 0.3)
    }
  }

  // Neon shop sign over the roll-up door and a wall clock.
  neonSign(stage, 'MOTORVILLE GARAGE', -5.4, 4.75, back + 0.2, 5.4, 0.9)
  mesh(stage, new T.CylinderGeometry(0.42, 0.42, 0.08, 24), '#f5f1e6', 0.3, 4.1, back + 0.2).rotation.x = Math.PI / 2
  box(stage, ink, 0.3, 4.22, back + 0.26, 0.05, 0.28, 0.02)
  box(stage, ink, 0.4, 4.1, back + 0.26, 0.22, 0.05, 0.02)
  // Race posters: a car silhouette, a checkered flag and a trophy.
  for (const [x, bg, fg] of [
    [-1.6, '#2f7f7c', yellow],
    [7.0, '#d07d45', '#f5f1e6'],
    [9.2, '#354661', red],
  ] as const) {
    box(stage, '#f5f1e6', x, 3.7, back + 0.18, 1.3, 1.75, 0.04)
    box(stage, bg, x, 3.75, back + 0.21, 1.1, 1.45, 0.03)
    box(stage, fg, x, 3.55, back + 0.24, 0.8, 0.22, 0.02)
    box(stage, fg, x + 0.1, 3.72, back + 0.24, 0.42, 0.18, 0.02)
    for (const dx of [-0.25, 0.25]) mesh(stage, new T.CylinderGeometry(0.1, 0.1, 0.03, 20), ink, x + dx, 3.43, back + 0.26).rotation.x = Math.PI / 2
  }

  // Workbench dressing: vise, toolbox, desk lamp, a spare carburettor.
  box(stage, steel, 1.2, 1.98, back + 0.75, 0.4, 0.24, 0.3)
  box(stage, ink, 1.2, 2.14, back + 0.75, 0.5, 0.06, 0.12)
  box(stage, red, 2.4, 2.02, back + 0.7, 0.9, 0.34, 0.4)
  box(stage, '#9b2c28', 2.4, 2.22, back + 0.7, 0.92, 0.06, 0.42)
  box(stage, chrome, 2.4, 2.28, back + 0.7, 0.4, 0.05, 0.05)
  mesh(stage, new T.CylinderGeometry(0.12, 0.16, 0.06, 20), '#2f343b', 4.6, 1.9, back + 0.65)
  box(stage, '#2f343b', 4.6, 2.2, back + 0.65, 0.04, 0.6, 0.04).rotation.z = 0.3
  mesh(stage, new T.ConeGeometry(0.18, 0.22, 20), yellow, 4.75, 2.45, back + 0.65).rotation.z = 2.3
  mesh(stage, new T.CylinderGeometry(0.16, 0.16, 0.22, 20), chrome, 3.6, 1.98, back + 0.85)
  box(stage, steel, 3.6, 2.13, back + 0.85, 0.36, 0.08, 0.36)

  // Rolling tool chest with a top box.
  const chest = new T.Group()
  chest.position.set(9.3, 0, back + 0.75)
  stage.add(chest)
  box(chest, red, 0, 0.95, 0, 1.7, 1.6, 0.8)
  box(chest, red, 0, 2.15, -0.05, 1.6, 0.8, 0.65)
  box(chest, '#9b2c28', 0, 2.57, -0.05, 1.64, 0.06, 0.69)
  for (let i = 0; i < 6; i++) {
    box(chest, '#9b2c28', 0, 0.4 + i * 0.25, 0.41, 1.6, 0.03, 0.02)
    box(chest, chrome, 0, 0.52 + i * 0.25, 0.43, 1.2, 0.04, 0.04)
  }
  for (let i = 0; i < 3; i++) box(chest, chrome, 0, 1.92 + i * 0.22, 0.29, 1.1, 0.04, 0.04)
  for (const x of [-0.7, 0.7]) mesh(chest, new T.CylinderGeometry(0.09, 0.09, 0.08, 20), '#2f343b', x, 0.1, 0.25).rotation.z = Math.PI / 2

  // Tyre rack on the right wall: two shelves of race tyres.
  const rack = new T.Group()
  rack.position.set(10.2, 0, -2.2)
  stage.add(rack)
  for (const z of [-1.6, 1.6]) box(rack, steel, 0, 1.6, z, 0.12, 3.2, 0.12)
  for (const y of [0.25, 1.55]) {
    box(rack, steel, 0, y, 0, 0.9, 0.08, 3.3)
    for (let i = 0; i < 4; i++) tyre(rack, 0, y + 0.5, -1.2 + i * 0.8, true)
  }
  // Compressor, hose reel and an extinguisher further along the wall.
  const compressor = new T.Group()
  compressor.position.set(9.9, 0, 1.6)
  stage.add(compressor)
  mesh(compressor, new T.CylinderGeometry(0.45, 0.45, 1.5, 24), red, 0, 0.6, 0).rotation.x = Math.PI / 2
  box(compressor, '#2f343b', 0, 1.2, 0, 0.6, 0.4, 0.7)
  mesh(compressor, new T.CylinderGeometry(0.2, 0.2, 0.1, 24), chrome, 0, 1.2, 0.4).rotation.x = Math.PI / 2
  for (const z of [-0.6, 0.6]) mesh(compressor, new T.CylinderGeometry(0.14, 0.14, 0.1, 20), '#2f343b', 0.3, 0.14, z).rotation.z = Math.PI / 2
  mesh(stage, new T.TorusGeometry(0.35, 0.09, 10, 28), yellow, 10.85, 2.4, 3.2).rotation.y = Math.PI / 2
  mesh(stage, new T.CylinderGeometry(0.13, 0.13, 0.6, 20), red, 10.75, 1.2, 4.6)
  box(stage, '#2f343b', 10.75, 1.58, 4.6, 0.1, 0.16, 0.1)
  // Drinks fridge with a lit front.
  box(stage, '#e7ddbe', 10.2, 1.0, 5.6, 0.9, 2.0, 0.9)
  glow(stage, '#8fd8ff', 9.74, 1.15, 5.6, 0.02, 1.4, 0.65)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) box(stage, [red, yellow, '#419e9b'][i], 9.76, 0.62 + i * 0.45, 5.35 + j * 0.17, 0.03, 0.26, 0.1)

  // Two-post lift on the left with an engine block resting on its arms.
  const lift = new T.Group()
  lift.position.set(-8.2, 0, -1.4)
  stage.add(lift)
  for (const x of [-1.7, 1.7]) {
    box(lift, '#e8b84d', x, 2.0, 0, 0.42, 4.0, 0.42)
    box(lift, '#2f343b', x, 0.04, 0, 0.9, 0.08, 0.9)
    for (const z of [-1, 1]) box(lift, '#c99a35', x * 0.6, 1.45, z * 0.5, 1.5, 0.12, 0.16).rotation.y = z * 0.25
  }
  box(lift, '#e8b84d', 0, 4.05, 0, 3.8, 0.2, 0.3)
  box(lift, yellow, 0, 0.02, 1.4, 3.4, 0.02, 0.12)
  // Engine on a stand next to the lift, plus a hoist.
  const engine = new T.Group()
  engine.position.set(-7.4, 0, 2.6)
  stage.add(engine)
  box(engine, steel, 0, 0.45, 0, 0.12, 0.9, 0.12)
  box(engine, steel, 0, 0.05, 0, 1.2, 0.1, 0.12)
  box(engine, steel, 0, 0.05, 0, 0.12, 0.1, 1.0)
  box(engine, '#4f5c63', 0, 1.15, 0, 0.9, 0.7, 1.1)
  box(engine, red, 0, 1.6, 0, 0.7, 0.2, 0.9)
  for (let i = 0; i < 4; i++) mesh(engine, new T.CylinderGeometry(0.06, 0.06, 0.4, 20), chrome, 0.5, 1.2, -0.4 + i * 0.27).rotation.z = Math.PI / 2
  const hoist = new T.Group()
  hoist.position.set(-9.6, 0, 3.6)
  stage.add(hoist)
  box(hoist, red, 0, 1.4, 0, 0.18, 2.8, 0.18)
  box(hoist, red, 0.9, 2.7, 0, 1.9, 0.16, 0.16).rotation.z = -0.25
  box(hoist, '#2f343b', 1.75, 2.1, 0, 0.04, 0.9, 0.04)
  box(hoist, red, 0, 0.1, 0, 0.18, 0.18, 1.8)
  // Shelving with oil cans and parts boxes in the far left corner.
  const shelf = new T.Group()
  shelf.position.set(-9.8, 0, back + 0.6)
  stage.add(shelf)
  for (const x of [-0.8, 0.8]) box(shelf, steel, x, 1.6, 0, 0.08, 3.2, 0.7)
  for (let k = 0; k < 4; k++) {
    const y = 0.3 + k * 0.8
    box(shelf, '#8a7860', 0, y, 0, 1.7, 0.06, 0.7)
    for (let i = 0; i < 4; i++) {
      if ((i + k) % 3 === 0) box(shelf, '#c2957b', -0.55 + i * 0.37, y + 0.2, 0, 0.32, 0.34, 0.45)
      else mesh(shelf, new T.CylinderGeometry(0.11, 0.11, 0.3, 20), [red, '#419e9b', yellow][(i + k) % 3], -0.55 + i * 0.37, y + 0.18, 0.05)
    }
  }
  // Oil drums, cones, a floor jack, jack stands and a creeper.
  for (const [x, z, c] of [
    [-10.2, 5.4, '#419e9b'],
    [-9.3, 5.6, red],
    [-10.0, 4.5, '#354661'],
  ] as const) {
    mesh(stage, new T.CylinderGeometry(0.42, 0.42, 1.25, 24), c, x, 0.62, z)
    mesh(stage, new T.TorusGeometry(0.42, 0.03, 10, 28), '#2f343b', x, 0.4, z).rotation.x = Math.PI / 2
    mesh(stage, new T.TorusGeometry(0.42, 0.03, 10, 28), '#2f343b', x, 0.85, z).rotation.x = Math.PI / 2
  }
  for (const [x, z] of [
    [5.2, 4.6],
    [6.0, 5.2],
    [-4.8, 4.4],
  ]) {
    mesh(stage, new T.ConeGeometry(0.22, 0.6, 20), '#e8692e', x, 0.32, z)
    box(stage, '#e8692e', x, 0.02, z, 0.46, 0.04, 0.46)
    mesh(stage, new T.CylinderGeometry(0.15, 0.17, 0.08, 20), '#f5f1e6', x, 0.38, z)
  }
  const jack = new T.Group()
  jack.position.set(5.6, 0, -1.6)
  jack.rotation.y = -0.6
  stage.add(jack)
  box(jack, red, 0, 0.16, 0, 0.5, 0.2, 1.3)
  box(jack, '#2f343b', 0, 0.3, 0.55, 0.3, 0.1, 0.3)
  box(jack, red, 0, 0.5, -0.8, 0.08, 0.08, 1.0).rotation.x = -0.6
  for (const [x, z] of [
    [6.6, -3.0],
    [7.3, -3.1],
  ]) {
    mesh(stage, new T.ConeGeometry(0.28, 0.6, 4), steel, x, 0.3, z)
    box(stage, yellow, x, 0.68, z, 0.2, 0.12, 0.2)
  }
  const creeper = box(stage, '#2f5f74', -4.6, 0.12, 2.4, 0.7, 0.06, 1.6)
  creeper.rotation.y = 0.4
  // Trophy shelf above the bench.
  box(stage, '#8a7860', 3, 4.4, back + 0.35, 4.2, 0.08, 0.4)
  for (let i = 0; i < 5; i++) {
    const x = 1.3 + i * 0.85,
      h = 0.3 + (i % 3) * 0.12
    box(stage, '#5d4a3a', x, 4.5, back + 0.35, 0.3, 0.12, 0.25)
    mesh(stage, new T.CylinderGeometry(0.14, 0.06, h, 20), i % 2 ? '#c0c6cc' : yellow, x, 4.56 + h / 2, back + 0.35)
  }
}
