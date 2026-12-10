import * as T from 'three'
import { combinePaintedParts } from './coloredMesh'
import { vehicle } from './vehicles'

type Point = [number, number]
type Section = [z: number, half: number, bottom: number, shoulder: number, crown: number]
const trim = '#26303c',
  rubber = '#26252c',
  steel = '#a9b7b9',
  cream = '#f6e2b7'
const muscle: Section[] = [
  [-2.14, 0.82, 0.37, 0.73, 0.81],
  [-1.96, 0.94, 0.3, 0.87, 0.92],
  [-1.48, 0.95, 0.29, 0.89, 0.94],
  [-0.83, 0.88, 0.27, 0.84, 0.91],
  [0.55, 0.89, 0.27, 0.81, 0.89],
  [1.27, 0.94, 0.29, 0.82, 0.91],
  [1.94, 0.91, 0.31, 0.77, 0.85],
  [2.14, 0.8, 0.37, 0.7, 0.77],
]
const cabin: Section[] = [
  [-0.77, 0.64, 1.25, 1.29, 1.33],
  [-0.55, 0.69, 1.31, 1.36, 1.43],
  [0.1, 0.66, 1.32, 1.37, 1.43],
  [0.25, 0.62, 1.29, 1.34, 1.4],
]

function add(g: T.Group, name: string, geo: T.BufferGeometry, color: string, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({ color }))
  mesh.name = name
  mesh.position.set(x, y, z)
  g.add(mesh)
  return mesh
}
function extrude(points: Point[], depth: number, bevel: number) {
  const s = new T.Shape()
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)))
  s.closePath()
  return new T.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    steps: 1,
  })
}
function plate(
  g: T.Group,
  name: string,
  w: number,
  h: number,
  d: number,
  b: number,
  color: string,
  x: number,
  y: number,
  z: number,
) {
  const geo = extrude(
    [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2],
    ],
    d - 2 * b,
    b,
  )
  geo.translate(0, 0, -(d - 2 * b) / 2)
  return add(g, name, geo, color, x, y, z)
}
function loft(sections: Section[], lod: number) {
  const rings = sections
    .filter((_, i) => lod === 0 || i % 2 === 0 || i === sections.length - 1)
    .map(([z, w, low, shoulder, crown]) => [
      [-w * 0.78, low, z],
      [w * 0.78, low, z],
      [w * 0.97, low + 0.13, z],
      [w, shoulder - 0.06, z],
      [w * 0.93, shoulder, z],
      [w * 0.76, crown, z],
      [-w * 0.76, crown, z],
      [-w * 0.93, shoulder, z],
      [-w, shoulder - 0.06, z],
      [-w * 0.97, low + 0.13, z],
    ])
  const xyz: number[] = []
  const n = rings[0].length
  for (let r = 1; r < rings.length; r++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        a = rings[r - 1],
        b = rings[r]
      xyz.push(...a[i], ...a[j], ...b[j], ...a[i], ...b[j], ...b[i])
    }
  for (let i = 1; i < n - 1; i++)
    xyz.push(
      ...rings[0][0],
      ...rings[0][i + 1],
      ...rings[0][i],
      ...rings.at(-1)![0],
      ...rings.at(-1)![i],
      ...rings.at(-1)![i + 1],
    )
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.computeVertexNormals()
  return geo
}
function side(
  g: T.Group,
  name: string,
  points: Point[],
  x: number,
  sign: number,
  color: string,
  depth = 0.014,
  bevel = 0.008,
) {
  const geo = extrude(points, depth, bevel)
  geo.rotateY(-Math.PI / 2)
  geo.scale(sign, 1, 1)
  if (sign < 0) {
    const p = geo.attributes.position,
      v = new T.Vector3()
    for (let i = 0; i < p.count; i += 3) {
      v.fromBufferAttribute(p, i + 1)
      p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2))
      p.setXYZ(i + 2, v.x, v.y, v.z)
    }
    geo.computeVertexNormals()
  }
  return add(g, name, geo, color, x * sign)
}
function panel(g: T.Group, name: string, points: T.Vector3[], color: string) {
  const origin = points[0],
    u = points[1].clone().sub(origin).normalize(),
    normal = u.clone().cross(points[2].clone().sub(origin)).normalize(),
    v = normal.clone().cross(u)
  const geo = extrude(
    points.map((p) => {
      const d = p.clone().sub(origin)
      return [d.dot(u), d.dot(v)]
    }),
    0.004,
    0,
  )
  geo.applyMatrix4(new T.Matrix4().makeBasis(u, v, normal).setPosition(origin))
  return add(g, name, geo, color)
}
function cylinder(
  g: T.Group,
  name: string,
  color: string,
  r: number,
  d: number,
  x: number,
  y: number,
  z: number,
  axle: 'x' | 'z',
  segments = 16,
) {
  const m = add(g, name, new T.CylinderGeometry(r, r, d, segments), color, x, y, z)
  if (axle === 'x') m.rotation.z = Math.PI / 2
  else m.rotation.x = Math.PI / 2
  return m
}
export function heroExhaust(part = 'X01') {
  const g = new T.Group()
  g.name = 'Exhaust'
  const xs = part === 'X03' ? [0.42] : part === 'X01' ? [-0.62, -0.46, 0.46, 0.62] : [-0.59, 0.59]
  for (const x of xs) {
    const r = part === 'X03' ? 0.11 : 0.067
    if (part === 'X04') {
      cylinder(g, 'Side pipe', steel, 0.064, 1.18, Math.sign(x) * 1.01, 0.3, -0.07, 'z')
      cylinder(g, 'Side pipe bore', trim, 0.047, 0.018, Math.sign(x) * 1.01, 0.3, -0.665, 'z')
      continue
    }
    const lip = add(
      g,
      'Rolled tip',
      new T.TorusGeometry(r * 0.82, r * 0.18, 6, 14),
      part === 'X02' ? '#748ad2' : steel,
      x,
      0.28,
      -2.2,
    )
    lip.scale.y = 0.88
    cylinder(g, 'Pipe', '#555d69', r * 0.92, 0.26, x, 0.28, -2.073, 'z')
    cylinder(g, 'Bore', '#17161c', r * 0.72, 0.008, x, 0.28, -2.207, 'z')
  }
  return g
}
export function heroWing(part = 'R01', color = '#bd392a') {
  const g = new T.Group()
  g.name = 'Spoiler'
  const high = part === 'R04',
    y = high ? 1.53 : 1.16
  if (part === 'R02' || part === 'R03') return g
  for (const s of [-1, 1]) {
    plate(
      g,
      'Stanchion',
      0.06,
      y - 0.85,
      0.16,
      0.013,
      trim,
      s * 0.58,
      (y + 0.85) / 2,
      -1.78,
    ).rotation.x = -0.24
    plate(
      g,
      'Endplate',
      0.025,
      high ? 0.23 : 0.12,
      0.38,
      0.008,
      high ? color : trim,
      s * 0.91,
      y,
      -1.84,
    )
  }
  plate(
    g,
    'Airfoil',
    1.79,
    0.046,
    high ? 0.36 : 0.27,
    0.018,
    high ? trim : color,
    0,
    y,
    -1.84,
  ).rotation.x = -0.11
  return g
}
// Wheels match the hard-surface voxel body: 12-sided tyres and rims, flat
// shaded, spokes over a dark dish. Hybrid style (ART_DIRECTION §0): round
// lips and tyres, smooth shaded by kitModel.
export function heroRim(part = 'M01', segments = 20) {
  const g = new T.Group()
  g.name = 'Rim'
  const color = { M01: '#c3b6a2', M02: '#dbe2e2', M03: '#e1a845', M04: '#515059' }[part] ?? steel
  const x = vehicle('V01').tireWidth / 2
  const rim = add(
    g,
    'Forged rim lip',
    new T.TorusGeometry(0.219, 0.023, 6, segments),
    color,
    x + 0.014,
  )
  rim.rotation.y = Math.PI / 2
  cylinder(g, 'Hub', color, 0.073, 0.033, x + 0.019, 0, 0, 'x', 6)
  cylinder(g, 'Dish', '#24262c', 0.212, 0.012, x - 0.004, 0, 0, 'x', segments)
  cylinder(g, 'Centre cap', '#bd392a', 0.026, 0.012, x + 0.04, 0, 0, 'x', 6)
  const count = part === 'M02' ? 16 : part === 'M04' ? 6 : part === 'M03' ? 5 : 10
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2
    plate(
      g,
      'Tapered spoke',
      count > 8 ? 0.018 : 0.025,
      0.15,
      0.038,
      0.006,
      color,
      x + 0.015,
      0.134 * Math.cos(a),
      0.134 * Math.sin(a),
    ).rotation.x = a + 0.13
  }
  return g
}
export function heroWheel(lod = 0, part = 'T01') {
  const g = new T.Group()
  const { radius } = vehicle('V01').chassis,
    w = vehicle('V01').tireWidth / 2,
    segments = lod ? 14 : 28
  const tire = [
    [0.225, -w],
    [0.26, -w],
    [radius - 0.03, -w + 0.018],
    [radius, -w + 0.059],
    [radius, w - 0.059],
    [radius - 0.026, w - 0.02],
    [0.278, w],
    [0.225, w],
    [0.225, -w],
  ].map(([r, x]) => new T.Vector2(r, x))
  add(g, 'Tire', new T.LatheGeometry(tire, segments).rotateZ(-Math.PI / 2), rubber)
  cylinder(g, 'BrakeDisc', '#747982', 0.203, 0.021, w - 0.025, 0, 0, 'x', segments)
  const rings = new T.TorusGeometry(0.305, 0.006, 6, segments).rotateY(Math.PI / 2)
  const sidewall = part === 'T02' ? '#c3b498' : part === 'T04' ? '#d8a356' : '#3c3940'
  add(g, 'Molded sidewall', rings, sidewall, w - 0.009)
  if (part === 'T03')
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      plate(
        g,
        'Tread shoulder',
        0.075,
        0.024,
        0.055,
        0.005,
        '#41414a',
        i % 2 ? 0.108 : -0.108,
        (radius - 0.017) * Math.cos(a),
        (radius - 0.017) * Math.sin(a),
      ).rotation.x = a
    }
  if (!lod)
    for (const axis of part === 'T02'
      ? [0.01]
      : part === 'T04'
        ? [-0.025, 0.025]
        : [-0.065, 0, 0.065])
      add(
        g,
        'Tread groove',
        new T.TorusGeometry(radius - 0.002, 0.004, 3, segments).rotateY(Math.PI / 2),
        '#16171e',
        axis,
      )
  return g
}

export function buildCherryBody(paint = '#d7482e', lod = 0) {
  const g = new T.Group()
  g.name = 'Cherry Bomb'
  const arch = 0.415
  // Narrow monocoque clears the inner wheel faces. Sculpted quarter panels
  // carry actual arch cut-outs, rather than painting black circles on the body.
  add(
    g,
    'Body',
    loft(
      muscle.map(([z, w, low, shoulder, crown]) => [z, w * 0.68, low, shoulder, crown]),
      lod,
    ),
    paint,
  )
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  for (const s of [-1, 1]) {
    for (const z of [-1.325, 1.325]) {
      const end = Math.sign(z) * 2.09
      const left = Math.min(end, z - 0.55),
        right = Math.max(end, z + 0.55)
      const contour: Point[] = [[left, 0.36]]
      for (let i = 0; i <= (lod ? 7 : 12); i++) {
        const a = Math.PI * (1 - i / (lod ? 7 : 12))
        contour.push([z + arch * Math.cos(a), 0.36 + arch * Math.sin(a)])
      }
      contour.push([right, 0.36], [right, 0.75], [z + 0.45, 0.83], [z - 0.45, 0.85], [left, 0.77])
      side(g, 'Wheel arch', contour, 0.963, s, paint, 0.27, 0.018)
    }
    side(
      g,
      'Door',
      [
        [-0.79, 0.32],
        [0.79, 0.32],
        [0.83, 0.77],
        [0.63, 0.85],
        [-0.68, 0.87],
        [-0.83, 0.78],
      ],
      0.917,
      s,
      paint,
      0.25,
      0.019,
    )
    side(
      g,
      'SideSkirt',
      [
        [-0.84, 0.29],
        [0.84, 0.29],
        [0.78, 0.37],
        [-0.78, 0.37],
      ],
      0.938,
      s,
      trim,
      0.16,
    )
    side(
      g,
      'Door inset',
      [
        [-0.71, 0.45],
        [0.69, 0.45],
        [0.73, 0.49],
        [-0.65, 0.5],
      ],
      0.923,
      s,
      '#9b3028',
    )
    side(
      g,
      'Race number plate',
      [
        [-0.43, 0.5],
        [0.17, 0.5],
        [0.25, 0.57],
        [0.25, 0.76],
        [-0.41, 0.76],
        [-0.47, 0.69],
      ],
      0.932,
      s,
      cream,
    )
    const number = ['1110111', '1010001', '1010010', '1010010', '1110010']
    const digits = s < 0 ? number : number.map((row) => [...row].reverse().join(''))
    digits.forEach((row, y) =>
      [...row].forEach((pixel, x) => {
        if (pixel === '0') return
        const z = -0.35 + x * 0.063,
          h = 0.72 - y * 0.036
        side(
          g,
          '07 vinyl',
          [
            [z, h],
            [z + 0.06, h],
            [z + 0.06, h + 0.033],
            [z, h + 0.033],
          ],
          0.956,
          s,
          trim,
          0.003,
          0,
        )
      }),
    )
    for (let i = 0; i < (lod ? 0 : 6); i++)
      for (let j = 0; j < 2; j++)
        if ((i + j) % 2 === 0) {
          const z = -0.7 + i * 0.09,
            h = 0.386 + j * 0.028
          side(
            g,
            'Checker vinyl',
            [
              [z, h],
              [z + 0.087, h],
              [z + 0.087, h + 0.027],
              [z, h + 0.027],
            ],
            0.925,
            s,
            cream,
            0.003,
            0,
          )
        }
    plate(g, 'Door pull', 0.035, 0.018, 0.15, 0.008, steel, s * 0.935, 0.8, -0.58)
    plate(g, 'Side mirror', 0.105, 0.06, 0.14, 0.014, paint, s * 0.83, 1.01, 0.51)
    side(
      g,
      'Rear pillar',
      [
        [-1.47, 0.9],
        [-0.65, 1.32],
        [-0.53, 1.36],
        [-0.56, 1.26],
        [-1.11, 0.9],
      ],
      0.683,
      s,
      paint,
      0.053,
    )
    side(
      g,
      'A pillar',
      [
        [0.18, 1.34],
        [0.24, 1.35],
        [0.76, 0.91],
        [0.62, 0.91],
      ],
      0.686,
      s,
      paint,
      0.073,
    )
    side(
      g,
      'Side glass',
      [
        [-1.16, 0.94],
        [-0.63, 1.27],
        [-0.52, 1.31],
        [0.18, 1.31],
        [0.57, 0.95],
      ],
      0.698,
      s,
      '#426b7e',
    )
    side(
      g,
      'Window highlight',
      [
        [-0.64, 1.24],
        [-0.51, 1.3],
        [0.15, 1.3],
        [0.23, 1.24],
        [-0.48, 1.26],
      ],
      0.707,
      s,
      '#83a8b3',
      0.003,
      0,
    )
    side(
      g,
      'B pillar',
      [
        [-0.54, 0.9],
        [-0.48, 0.9],
        [-0.42, 1.33],
        [-0.49, 1.34],
      ],
      0.708,
      s,
      paint,
    )
    plate(g, 'Seat', 0.33, 0.37, 0.22, 0.026, '#542c30', s * 0.36, 0.88, -0.43).rotation.x = -0.17
    plate(
      g,
      'Seat harness',
      0.045,
      0.27,
      0.025,
      0.008,
      '#e6be7f',
      s * 0.36,
      0.9,
      -0.314,
    ).rotation.x = -0.17
    const cage = add(
      g,
      'RollCage',
      new T.CylinderGeometry(0.021, 0.021, 0.5, 8),
      '#a08a6c',
      s * 0.57,
      1.11,
      -0.62,
    )
    cage.rotation.x = -0.12
  }
  add(
    g,
    'Roof',
    loft(
      cabin.map(([z, w, , shoulder, crown]) => [z, w, shoulder - 0.055, shoulder, crown]),
      lod,
    ),
    paint,
  )
  panel(
    g,
    'Windshield',
    [v(-0.65, 0.929, 0.785), v(0.65, 0.929, 0.785), v(0.49, 1.401, 0.219), v(-0.49, 1.401, 0.219)],
    '#294a61',
  )
  panel(
    g,
    'Windshield highlight',
    [v(-0.54, 1.055, 0.641), v(-0.43, 1.055, 0.641), v(0.24, 1.35, 0.288), v(0.12, 1.35, 0.288)],
    '#617f92',
  )
  panel(
    g,
    'Back glass',
    [v(0.63, 0.96, -1.5), v(-0.63, 0.96, -1.5), v(-0.5, 1.34, -0.81), v(0.5, 1.34, -0.81)],
    '#254351',
  )
  cylinder(g, 'RollCage crossbar', '#a08a6c', 0.021, 1.15, 0, 1.32, -0.65, 'x', 8)
  plate(g, 'Dashboard', 1.16, 0.11, 0.29, 0.02, trim, 0, 0.9, 0.58)
  const wheel = add(
    g,
    'SteeringWheel',
    new T.TorusGeometry(0.146, 0.021, 6, 16),
    trim,
    0.36,
    0.96,
    0.3,
  )
  wheel.rotation.x = -0.25
  plate(g, 'Hood', 1.15, 0.047, 1.05, 0.025, paint, 0, 0.914, 1.311).rotation.x = 0.042
  for (const x of [-0.16, 0.16]) {
    plate(g, 'Hood stripe', 0.128, 0.009, 1.04, 0.002, cream, x, 0.949, 1.31).rotation.x = 0.042
    plate(g, 'Deck stripe', 0.128, 0.01, 0.5, 0.002, cream, x, 0.944, -1.76)
    plate(g, 'Roof stripe', 0.128, 0.008, 0.58, 0.001, cream, x, 1.44, -0.15)
  }
  plate(g, 'FrontBumper', 1.66, 0.14, 0.24, 0.035, steel, 0, 0.405, 2.038)
  plate(g, 'Front splitter', 1.73, 0.065, 0.35, 0.018, trim, 0, 0.286, 2.02)
  plate(g, 'Grille', 1.6, 0.27, 0.1, 0.027, trim, 0, 0.63, 2.153)
  for (let i = 0; i < 5; i++)
    plate(g, 'Grille rib', 0.75, 0.015, 0.02, 0.003, steel, 0, 0.55 + i * 0.042, 2.213)
  plate(g, 'RearBumper', 1.71, 0.135, 0.18, 0.027, steel, 0, 0.413, -2.095)
  plate(g, 'Rear fascia', 1.62, 0.22, 0.095, 0.027, trim, 0, 0.644, -2.168)
  plate(g, 'Plate', 0.27, 0.125, 0.022, 0.01, cream, 0, 0.578, -2.228)
  for (const s of [-1, 1]) {
    for (const x of [0.51, 0.73]) {
      cylinder(g, 'Headlight bezel', steel, 0.113, 0.04, s * x, 0.651, 2.213, 'z')
      const lamp = cylinder(g, 'Headlights', '#ffe8a6', 0.086, 0.025, s * x, 0.651, 2.241, 'z')
      lamp.material.emissive.set('#e3a543')
      lamp.material.emissiveIntensity = 0.45
    }
    for (const x of [0.45, 0.61, 0.76]) {
      const light = plate(
        g,
        'Taillights',
        0.105,
        0.084,
        0.025,
        0.012,
        '#e94a39',
        s * x,
        0.652,
        -2.233,
      )
      light.material.emissive.set('#c92317')
      light.material.emissiveIntensity = 0.4
    }
  }
  for (const pane of g.children)
    if (pane instanceof T.Mesh && /^Side glass|Windshield$|Back glass/.test(pane.name)) {
      pane.material.transparent = true
      pane.material.opacity = 0.7
    }
  return g
}

/** Batches opaque surfaces, lamps and glazing by render behavior. */
export function batchCherryBody(g: T.Group) {
  const body = new T.Group(),
    lights = new T.Group(),
    glass = new T.Group()
  for (const part of [...g.children]) {
    const pane = /^Side glass|Windshield$|Back glass/.test(part.name)
    ;(pane ? glass : part.name.endsWith('lights') ? lights : body).add(part)
  }
  combinePaintedParts(body)
  combinePaintedParts(lights)
  lights.name = 'Lamps'
  combinePaintedParts(glass)
  ;(lights.children[0] as T.Mesh).material = new T.MeshBasicMaterial({ vertexColors: true })
  const glassMesh = glass.children[0] as T.Mesh
  glassMesh.material = new T.MeshPhongMaterial({
    vertexColors: true,
    opacity: 0.7,
    transparent: true,
    depthWrite: false,
    shininess: 64,
    specular: '#8aa2b6',
  })
  glassMesh.userData.noShadow = true
  g.add(body, lights, glass)
  return g
}
