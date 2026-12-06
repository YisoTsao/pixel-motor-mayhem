// M04–M10 circuit scenery (2026-12-05): ground, road with kerbs and paint,
// pit lane and gates, start gantry, outside barriers and each course's set
// pieces. Trackside furniture and far-field props come from props.ts.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { batch, box, mesh } from './scenery'
import { kitProp, stoneShades } from './natureKit'
import { circuitMechanism } from './mechanisms'
import { setActiveCrossing } from './crossing'
import { glow, grandstand, hangar, plane, controlTower, skiPylon, cabin, tower, sailboat, type Theme } from './props'
import { heading, line, pitEntry, pitExit, pitOffset, pitPick, trackId, trackPoint, type TrackId } from './track'

interface Look {
  theme: Theme
  sky: string
  fog: string
  fogDensity: number
  ground: string
  verge: string
  shoulder: string
  asphalt: string
  kerb: [string, string]
  /** Dusk lighting: dimmer warm sun, violet sky fill (M04 Neon Boulevard). */
  dusk?: boolean
}
export const looks: Partial<Record<TrackId, Look>> = {
  metro: {
    theme: 'city',
    dusk: true,
    sky: '#4a4f8a',
    fog: '#6a6a96',
    fogDensity: 0.0026,
    ground: '#7f9a72',
    verge: '#8d9a8a',
    shoulder: '#a7a9a4',
    asphalt: '#4a4d55',
    kerb: ['#d94b3d', '#f5f1e6'],
  },
  alpine: {
    theme: 'snow',
    sky: '#cfe3f4',
    fog: '#e3edf5',
    fogDensity: 0.0028,
    ground: '#c2d6ef',
    verge: '#b0c4df',
    shoulder: '#c9d3dc',
    asphalt: '#555a63',
    kerb: ['#3a7bd5', '#f5f1e6'],
  },
  jungle: {
    theme: 'jungle',
    sky: '#bfe6d6',
    fog: '#bfdcc4',
    fogDensity: 0.003,
    ground: '#5f9a52',
    verge: '#7a6a4a',
    shoulder: '#c9b48a',
    asphalt: '#4f4c4c',
    kerb: ['#e8692e', '#f5f1e6'],
  },
  airfield: {
    theme: 'airfield',
    sky: '#b8dcef',
    fog: '#cfe3df',
    fogDensity: 0.0022,
    ground: '#8fb26a',
    verge: '#9cbf74',
    shoulder: '#b9b8ad',
    asphalt: '#555a5f',
    kerb: ['#e8b84d', '#2f343b'],
  },
  pier: {
    theme: 'pier',
    sky: '#bfe2f0',
    fog: '#d3e6ea',
    fogDensity: 0.0022,
    ground: '#e3cf98',
    verge: '#d9c28a',
    shoulder: '#c9bfa8',
    asphalt: '#575a60',
    kerb: ['#e8b84d', '#d94b3d'],
  },
  maple: {
    theme: 'autumn',
    sky: '#c9dcef',
    fog: '#e3d6c4',
    fogDensity: 0.0026,
    ground: '#7f9150',
    verge: '#9c8a4e',
    shoulder: '#b9ad94',
    asphalt: '#52504f',
    kerb: ['#d94b3d', '#f5f1e6'],
  },
  works: {
    theme: 'factory',
    sky: '#c3cfd8',
    fog: '#c8c6bd',
    fogDensity: 0.0026,
    ground: '#8e8a7c',
    verge: '#a39a86',
    shoulder: '#b0aca2',
    asphalt: '#4d5056',
    kerb: ['#e8b84d', '#263447'],
  },
}
/** Comic sky colours (overhead, horizon) per circuit. */
export const circuitSky: Partial<Record<TrackId, [string, string]>> = {
  metro: ['#232a5c', '#ff8f6b'],
  alpine: ['#3f8ee0', '#e6f3ff'],
  jungle: ['#2a9ac0', '#c8f0d8'],
  airfield: ['#2b86d8', '#bfe4f4'],
  pier: ['#2c8fd6', '#ffe2b8'],
  maple: ['#3d7fd0', '#ffd9a8'],
  works: ['#5b7fa8', '#e8d8bf'],
  pinewood: ['#2f86d6', '#cfe8f2'],
  harbor: ['#2c7fd0', '#d6ecf5'],
  caldera: ['#5d7fc4', '#f4c69a'],
}

export function circuitScenery(scene: T.Scene, world: R.World) {
  const look = looks[trackId]!
  const art = new T.Group()
  scene.add(art)
  scene.background = new T.Color(look.sky)
  scene.fog = new T.FogExp2(look.fog, look.fogDensity)
  if (look.dusk)
    scene.traverse((o) => {
      if (o instanceof T.HemisphereLight) {
        o.intensity = 1.35
        o.color.set('#b8b4ff')
        o.groundColor.set('#4a4660')
      } else if (o instanceof T.DirectionalLight) {
        o.intensity = 1.25
        o.color.set('#ffb27a')
      }
    })
  const solid = (x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) =>
    world.createCollider(
      R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(x, y, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }),
    )
  box(art, look.ground, 0, -0.06, 0, 940, 0.1, 800)

  function strip(first: number, last: number, edges: (i: number) => number[], color: string, height: number) {
    const vertices: number[] = []
    for (let i = first; i < last; i++)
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
  const n = line.length
  strip(0, n, () => [-12, 12], look.verge, 0.01)
  strip(0, n, () => [-8.4, 8.4], look.shoulder, 0.03)
  strip(0, n, () => [-7, 7], look.asphalt, 0.06)
  for (const side of [-6.5, 6.5]) strip(0, n, () => [side - 0.12, side + 0.12], '#f5f1e6', 0.075)
  for (let i = 0; i < n; i += 4) strip(i, i + 2, () => [-0.1, 0.1], '#e9b956', 0.075)
  // Kerbs on both edges wherever the road bends.
  const bend = (i: number) => {
    const b = heading((i + 3) % n) - heading((i - 3 + n) % n)
    return Math.abs(Math.atan2(Math.sin(b), Math.cos(b)))
  }
  for (let i = 0; i < n; i++) {
    if (bend(i) < 0.22) continue
    for (const side of [-1, 1]) strip(i, i + 1, () => (side < 0 ? [-8.3, -7] : [7, 8.3]), look.kerb[i % 2], 0.08)
  }
  // Pit lane, its three gates, the garage block and the start line.
  for (let lane = 0; lane < 3; lane++) {
    strip(pitEntry, pitExit, (i) => [pitOffset(i, lane) - 1.6, pitOffset(i, lane) + 1.6], '#6a6d71', 0.07)
    const p = trackPoint(pitPick, pitOffset(pitPick, lane))
    const gate = new T.Group()
    gate.position.set(p.x, 0, p.z)
    gate.rotation.y = heading(pitPick)
    art.add(gate)
    for (const x of [-1.6, 1.6]) box(gate, '#f5e6c8', x, 1.8, 0, 0.18, 3.6, 0.18)
    box(gate, ['#d94b3d', '#e8b84d', '#3f8f8a'][lane], 0, 3.6, 0, 3.4, 0.5, 0.3)
  }
  const pitBox = trackPoint(pitPick, -24)
  const garage = new T.Group()
  garage.position.set(pitBox.x, 0, pitBox.z)
  garage.rotation.y = heading(pitPick) + Math.PI / 2
  art.add(garage)
  box(garage, '#e7ddbe', 0, 2, 0, 16.8, 4, 5.2)
  box(garage, '#d94b3d', 0, 4.2, 0, 17.4, 0.4, 5.8)
  for (let k = 0; k < 4; k++) box(garage, '#3e5f73', -6 + k * 4, 1.6, 2.62, 3, 3, 0.05)
  solid(pitBox.x, 2, pitBox.z, 16.8, 4, 5.2, heading(pitPick) + Math.PI / 2)
  for (let i = 0; i < 20; i++) {
    const p = trackPoint(0, (i - 9.5) * 0.7)
    box(art, i % 2 ? '#2b2e33' : '#fff4d6', p.x, 0.09, p.z, 0.7, 0.04, 1).rotation.y = heading(0)
  }
  // Start gantry: posts outside the shoulders, a lit board across the road.
  const gantry = new T.Group()
  gantry.position.copy(trackPoint(0, 0))
  gantry.rotation.y = heading(0)
  art.add(gantry)
  for (const x of [-9.6, 9.6]) {
    box(gantry, '#59636b', x, 3.4, 0, 0.6, 6.8, 0.6)
    const p = trackPoint(0, x)
    solid(p.x, 3.4, p.z, 0.6, 6.8, 0.6, heading(0))
  }
  box(gantry, '#263447', 0, 6.4, 0, 19.8, 1.4, 0.5)
  for (let k = 0; k < 5; k++) glow(gantry, '#ff4a32', -2.4 + k * 1.2, 6.4, -0.28, 0.6, 0.6, 0.05)
  for (let k = 0; k < 16; k++) box(gantry, k % 2 ? '#f5f1e6' : '#2b2e33', -7.5 + k, 7.3, 0, 1, 0.4, 0.4)
  // Grid boxes behind the line.
  for (let k = 0; k < 8; k++) {
    const i = (n - 2 - Math.floor(k / 2) * 2 + n) % n
    const p = trackPoint(i, k % 2 ? 2 : -2)
    box(art, '#f5f1e6', p.x, 0.08, p.z, 2.4, 0.02, 0.15).rotation.y = heading(i)
  }
  // Main grandstand opposite the pits.
  const stand = new T.Group()
  const sp = trackPoint(6, 26)
  stand.position.set(sp.x, 0, sp.z)
  stand.rotation.y = heading(6) - Math.PI / 2
  art.add(stand)
  grandstand(stand, 9, '#263447')
  solid(sp.x, 4.5, sp.z - 0, 36, 9, 8, heading(6) - Math.PI / 2)
  // Bend walls were replaced by the continuous guardrails (guardrail.ts).
  specials(art, world, look, solid)
  // Timed closure and the always-open shortcut (mechanisms.ts).
  const closure = circuitMechanism(scene, art, world)
  setActiveCrossing(closure)
  batch(art)
  return closure
}

type Solid = (x: number, y: number, z: number, w: number, h: number, d: number, yaw?: number) => void
/** Each course's signature set pieces. */
function specials(art: T.Group, world: R.World, look: Look, solid: Solid) {
  const rand = (() => {
    let s = 9001
    return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0), s / 4294967296)
  })()
  const place = (x: number, z: number, yaw = 0) => {
    const g = new T.Group()
    g.position.set(x, 0, z)
    g.rotation.y = yaw
    art.add(g)
    return g
  }
  switch (look.theme) {
    case 'city': {
      // The bay to the north with a sea wall, boats and a suspension bridge.
      box(art, '#3f86b5', 0, -0.2, 300, 940, 0.1, 200)
      box(art, '#b9b8ad', 0, 0.4, 199, 940, 1, 2)
      for (let k = 0; k < 8; k++) sailboat(place(-300 + k * 80 + rand() * 30, 230 + rand() * 120, rand() * 6), ['#d94b3d', '#e8b84d', '#f5e6c8'][k % 3])
      for (const x of [-120, 120]) {
        box(art, '#c63832', x, 30, 300, 4, 60, 4)
        box(art, '#c63832', x, 58, 300, 4, 3, 30)
      }
      box(art, '#8d989c', 0, 14, 300, 340, 2, 14)
      for (let x = -160; x <= 160; x += 8) box(art, '#c63832', x, 14 + Math.abs(x) * 0.25 * (1 - Math.abs(x) / 340) + 16, 300, 0.2, Math.max(1, 44 - Math.abs(Math.abs(x) - 120) * 0.35), 0.2)
      // Downtown plaza inside the loop with a fountain.
      box(art, '#b9b2a3', 10, 0.02, 10, 120, 0.04, 80)
      mesh(art, new T.CylinderGeometry(8, 9, 1.2, 16), '#d8d0bd', 10, 0.6, 10)
      mesh(art, new T.CylinderGeometry(7, 7, 0.2, 16), '#59b7d9', 10, 1.15, 10)
      mesh(art, new T.CylinderGeometry(0.8, 1.2, 4, 8), '#d8d0bd', 10, 2.5, 10)
      world.createCollider(R.ColliderDesc.cylinder(0.6, 9).setTranslation(10, 0.6, 10))
      // Neon Boulevard drive-in: a giant screen showing a chequered flag.
      const screen = place(10, 52, Math.PI)
      for (const x of [-15, 15]) box(screen, '#59636b', x, 9, 0, 1.2, 18, 1.2)
      box(screen, '#263447', 0, 12, -0.4, 32, 14, 0.6)
      for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) glow(screen, (i + j) % 2 ? '#fff4d6' : '#1b2238', -13.75 + i * 2.5, 7.4 + j * 2.3, 0, 2.5, 2.3, 0.05)
      glow(screen, '#ff4fd8', 0, 19.4, 0, 30, 0.5, 0.2)
      glow(screen, '#3ff2ff', 0, 4.6, 0, 30, 0.5, 0.2)
      solid(10, 9, 52, 32, 18, 2)
      break
    }
    case 'snow': {
      // Wind-blown drifts and ski tracks break up the snowfield.
      for (let k = 0; k < 160; k++) {
        const x = (rand() - 0.5) * 900,
          z = (rand() - 0.5) * 760
        const drift = box(art, k % 3 ? '#e6f0fb' : '#b9cbe2', x, 0.0, z, 8 + rand() * 30, 0.05, 2 + rand() * 6)
        drift.rotation.y = rand() * Math.PI
      }
      // Frozen lake inside the loop, a ski lodge and a lift up the slope.
      const lake = mesh(art, new T.CylinderGeometry(60, 60, 0.05, 28), '#bfe1f2', -10, 0.04, 20)
      lake.scale.z = 0.85
      for (let k = 0; k < 14; k++) box(art, '#e8f6ff', -10 + (rand() - 0.5) * 90, 0.08, 20 + (rand() - 0.5) * 80, 6 + rand() * 10, 0.02, 0.2).rotation.y = rand() * 3
      const lodge = place(-40, 330, 0.2)
      box(lodge, '#8a5a3a', 0, 5, 0, 40, 10, 16)
      for (const z of [-4.5, 4.5]) box(lodge, '#f4f6fb', 0, 12, z, 42, 0.8, 10).rotation.x = z > 0 ? -0.55 : 0.55
      for (let k = 0; k < 8; k++) glow(lodge, '#ffd36e', -16 + k * 4.5, 4, 8.05, 2.4, 2.4, 0.05)
      for (let k = 0; k < 7; k++) skiPylon(place(60 + k * 36, 280 + k * 22, -0.6))
      for (let k = 0; k < 5; k++) cabin(place(-200 + k * 26, 300 + (k % 2) * 14, rand()))
      break
    }
    case 'jungle': {
      // Sea and beach to the south, the volcano to the north-east.
      box(art, '#e8d39a', 0, -0.03, -250, 940, 0.06, 90)
      box(art, '#2f9aa8', 0, -0.25, -380, 940, 0.06, 200)
      for (let x = -440; x < 440; x += 3) box(art, '#f5f8f2', x, -0.2, -287 + (x % 2), 2.4, 0.04, 0.6)
      const v = place(380, 330)
      mesh(v, new T.CylinderGeometry(30, 170, 150, 14), '#6a4a52', 0, 75, 0)
      mesh(v, new T.CylinderGeometry(24, 30, 6, 14), '#4f3a40', 0, 153, 0)
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2
        const flow = box(v, '#ff7a3a', Math.sin(a) * 60, 110, Math.cos(a) * 60, 5, 80, 3)
        flow.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55)
      }
      // Stepped voxel smoke puffs above the crater.
      for (let k = 0; k < 5; k++)
        kitProp(v, 'mound' + (k % 3), (rand() - 0.5) * 20, 158 + k * 18, (rand() - 0.5) * 20, k * 1.3, [1.3 + k * 0.25, 1.5, 1.3 + k * 0.25], 'far', stoneShades('#c9c2c4'))
      glow(v, '#ffb13a', 0, 156, 0, 36, 1, 36)
      break
    }
    case 'pier': {
      // Rocket Pier: the rocket Ferris wheel on the boardwalk, plank deck over the sea.
      box(art, '#b98a5a', 20, 0.02, 40, 70, 0.04, 50)
      for (let x = -14; x < 55; x += 2) box(art, '#a0703e', x, 0.045, 40, 0.15, 0.02, 50)
      const wheel = place(20, 40)
      for (const x of [-3, 3]) {
        box(wheel, '#d8dde0', x, 13, -6, 1, 27, 1).rotation.x = 0.22
        box(wheel, '#d8dde0', x, 13, 6, 1, 27, 1).rotation.x = -0.22
      }
      const rim = new T.Group()
      rim.position.set(0, 26, 0)
      rim.rotation.y = Math.PI / 2
      wheel.add(rim)
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2
        box(rim, k % 2 ? '#e8b84d' : '#d94b3d', Math.cos(a) * 20, Math.sin(a) * 20, 0, 5.4, 1, 1).rotation.z = a + Math.PI / 2
        box(rim, '#f5e6c8', Math.cos(a) * 10, Math.sin(a) * 10, 0, 20, 0.3, 0.3).rotation.z = a
        if (k % 3 === 0) {
          // Rocket-shaped gondolas.
          box(rim, ['#419e9b', '#d94b3d', '#e8b84d'][(k / 3) % 3], Math.cos(a) * 20, Math.sin(a) * 20 - 2.6, 0, 1.8, 3, 1.8)
          mesh(rim, new T.ConeGeometry(1.1, 1.6, 6), '#f5e6c8', Math.cos(a) * 20, Math.sin(a) * 20 - 0.4, 0)
        }
      }
      solid(20, 13, 40, 9, 26, 16)
      // Rocket statues at the pier gate.
      for (const x of [-25, 65]) {
        const r = place(x, 40)
        mesh(r, new T.CylinderGeometry(2.2, 2.2, 12, 8), '#f5e6c8', 0, 7, 0)
        mesh(r, new T.ConeGeometry(2.2, 5, 8), '#d94b3d', 0, 15.5, 0)
        for (let k = 0; k < 3; k++) box(r, '#419e9b', Math.sin(k * 2.1) * 2.6, 2.4, Math.cos(k * 2.1) * 2.6, 0.5, 4.8, 2.4).rotation.y = k * 2.1
        solid(x, 7, 40, 5, 14, 5)
      }
      break
    }
    case 'autumn': {
      // Maple Ridge: hilltop lookout tower and a red covered bridge prop.
      const hill = place(-20, 0)
      kitProp(hill, 'mound1', 0, -1, 0, 0.4, [1.4, 1.3, 1.5], 'near', stoneShades('#9a8a4e'))
      const tower = new T.Group()
      tower.position.y = 10.5
      hill.add(tower)
      for (const [x, z] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) box(tower, '#8a5a3a', x, 7, z, 0.6, 14, 0.6)
      for (let y = 3; y < 14; y += 3.5) box(tower, '#a0703e', 0, y, 0, 5.6, 0.3, 5.6)
      box(tower, '#a0703e', 0, 14.2, 0, 7, 0.4, 7)
      box(tower, '#8a3b2e', 0, 16.6, 0, 7.6, 0.4, 7.6).rotation.y = Math.PI / 4
      mesh(tower, new T.ConeGeometry(5.6, 3, 4), '#8a3b2e', 0, 18.3, 0).rotation.y = Math.PI / 4
      solid(-20, 6, 0, 18, 12, 18)
      break
    }
    case 'factory': {
      // Wrenchworks: the giant gear tower over a brick works hall.
      const works = place(80, 60)
      box(works, '#a3543b', 0, 6, 0, 46, 12, 30)
      for (let x = -20; x <= 20; x += 8) box(works, '#cfe0e8', x, 7, 15.05, 5, 4, 0.1)
      box(works, '#59636b', 0, 12.4, 0, 47, 0.8, 31)
      const gear = new T.Group()
      gear.position.set(0, 30, 16)
      works.add(gear)
      mesh(gear, new T.CylinderGeometry(9, 9, 2, 20), '#e8b84d', 0, 0, 0).rotation.x = Math.PI / 2
      mesh(gear, new T.CylinderGeometry(3, 3, 2.4, 12), '#263447', 0, 0, 0).rotation.x = Math.PI / 2
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2
        box(gear, '#e8b84d', Math.cos(a) * 10, Math.sin(a) * 10, 0, 2.6, 2.4, 2).rotation.z = a
      }
      for (const x of [-12, 12]) box(works, '#263447', x, 21, 16, 1.4, 18, 1.4)
      for (let k = 0; k < 10; k++) box(works, k % 2 ? '#263447' : '#e8b84d', -22.5 + k * 5, 0.6, 15.3, 5, 1.2, 0.1)
      solid(80, 6, 60, 46, 12, 30)
      break
    }
    case 'airfield': {
      // Runway apron along the main straight with thresholds and numbers.
      const apron = (x0: number, x1: number, z: number) => {
        box(art, '#6a6f74', (x0 + x1) / 2, 0.015, z, x1 - x0, 0.03, 60)
        for (let x = x0 + 20; x < x1 - 20; x += 30) box(art, '#f5f1e6', x, 0.045, z + 24, 14, 0.02, 0.8)
        for (let k = 0; k < 8; k++) {
          box(art, '#f5f1e6', x0 + 6, 0.045, z - 21 + k * 6, 8, 0.02, 2.4)
          box(art, '#f5f1e6', x1 - 6, 0.045, z - 21 + k * 6, 8, 0.02, 2.4)
        }
      }
      apron(-330, 330, -78)
      for (let k = 0; k < 5; k++) {
        const x = -220 + k * 105
        const h = place(x, -160)
        hangar(h, ['#d8d0bd', '#cfd6e0', '#e7ddbe'][k % 3])
        solid(x, 6, -160, 30, 12, 22)
        plane(place(x + 6, -132, Math.PI + (rand() - 0.5) * 0.4), ['#f5f1e6', '#d94b3d', '#3a7bd5'][k % 3], ['#d94b3d', '#f5f1e6', '#e8b84d'][k % 3])
      }
      const towerSpot = place(0, 150)
      controlTower(towerSpot)
      world.createCollider(R.ColliderDesc.cylinder(9, 2.8).setTranslation(0, 9, 150))
      tower(place(-90, 160), 40, 16, 10, '#e7ddbe', rand)
      solid(-90, 5, 160, 40, 10, 16)
      for (let k = 0; k < 4; k++) plane(place(-150 + k * 24, 140, 0.3), '#f5f1e6', ['#3a7bd5', '#d94b3d'][k % 2])
      break
    }
  }
}
