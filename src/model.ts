import { vehicle, vehicleIds, type CockpitView, type VehicleId } from './vehicles'
import { vehicleKit } from './kitModel'
import { combinePaintedParts } from './coloredMesh'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mesh, box } from './scenery'
export type CarModel = ReturnType<Awaited<ReturnType<typeof loadModel>>>
/**
 * Loads every race car body once and returns a factory for painted instances.
 * Wheels are built from the chassis (track, base, radius) so they line up with
 * the physics contact points; V01 also carries its hand-placed trim.
 */
export async function loadModel() {
  const loader = new GLTFLoader()
  const bodies = new Map(
    await Promise.all(
      vehicleIds.map(
        async (id) =>
          [
            id,
            await loader.loadAsync(import.meta.env.BASE_URL + 'assets/' + vehicle(id).asset),
          ] as const,
      ),
    ),
  )
  const pool = new Map<string, T.Group>()
  const wheelTemplates = new Map<VehicleId, T.Group>()
  return (paint?: string, id: VehicleId = 'V01') => {
    const def = vehicle(id),
      { track, base, radius } = def.chassis,
      key = id + (paint ?? 'stock')
    const root = new T.Group(),
      shell = pool.get(key)?.clone() ?? bodies.get(id)!.scene.clone(true)
    if (!pool.has(key)) {
      if (paint)
        shell.traverse((m) => {
          const shade = m instanceof T.Mesh ? def.paintMaterials.indexOf(m.material.name) : -1
          if (m instanceof T.Mesh && shade >= 0) {
            const mat = m.material.clone()
            mat.color.set(paint).multiplyScalar([0.65, 1, 1.12][shade])
            m.material = mat
          }
        })
      combinePaintedParts(shell)
      pool.set(key, shell.clone())
    }
    root.add(shell)
    const wheels: T.Group[] = []
    const k = radius / 0.34,
      width = def.tireWidth
    for (const z of [base / 2, -base / 2])
      for (const s of [-1, 1]) {
        const template = wheelTemplates.get(id)
        const wheel = template?.clone() ?? new T.Group()
        wheel.rotation.order = 'YXZ'
        wheel.position.set((s * track) / 2, radius, z)
        root.add(wheel)
        wheels.push(wheel)
        if (template) {
          wheel.scale.x = s
          continue
        }
        for (const [r, d, offset, color] of [
          [0.34 * k, width, 0, '#30353e'],
          [0.25 * k, 0.025, width / 2 + 0.005, '#f5e6c8'],
          [0.18 * k, 0.032, width / 2 + 0.025, id === 'V02' ? '#5e6b3a' : '#aa3433'],
          [0.09 * k, 0.035, width / 2 + 0.045, '#bac1bc'],
        ] as const) {
          mesh(wheel, new T.CylinderGeometry(r, r, d, 20), color, offset, 0, 0).rotation.z =
            Math.PI / 2
        }
        if (id === 'V02')
          // Chunky off-road tread blocks.
          for (let i = 0; i < 14; i++) {
            const a = (i * Math.PI * 2) / 14
            box(
              wheel,
              '#262a2f',
              0,
              Math.cos(a) * radius,
              Math.sin(a) * radius,
              width * 0.9,
              0.07,
              0.11,
            ).rotation.x = -a
          }
        combinePaintedParts(wheel)
        wheelTemplates.set(id, wheel.clone())
        wheel.scale.x = s
      }
    const shadow = new T.Mesh(
      new T.CircleGeometry(1, 24),
      new T.MeshBasicMaterial({
        color: '#30353e',
        transparent: true,
        opacity: 0.23,
        depthWrite: false,
      }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.set(track * 0.74, base * 0.88, 1)
    shadow.position.y = 0.092
    // Contact blob under the car; the sun's shadow (standard/high) adds to it.
    shadow.userData.noShadow = true
    root.add(shadow)
    const trim = new T.Group()
    root.add(trim)
    if (id === 'V01') cherryTrim(trim)
    return { root, shell, wheels, trim, id, applyKit: vehicleKit(root, id) }
  }
}

/** Cherry Bomb lamps, grille, exhausts, wing and door roundels. */
function cherryTrim(trim: T.Group) {
  for (const x of [-0.6, 0.6]) {
    box(trim, '#263447', x, 0.91, -1.73, 0.12, 0.22, 0.14)
    mesh(
      trim,
      new T.CylinderGeometry(0.084, 0.084, 0.42, 12),
      '#879397',
      x,
      0.3,
      -1.99,
    ).rotation.x = Math.PI / 2
  }
  box(trim, '#ae3734', 0, 1.05, -1.75, 1.87, 0.09, 0.34)
  // Round sealed beams, chrome rings and a recessed grille read at chase distance.
  for (const side of [-1, 1]) {
    for (const dx of [0.47, 0.72]) {
      const x = side * dx
      mesh(
        trim,
        new T.CylinderGeometry(0.118, 0.118, 0.072, 16),
        '#697981',
        x,
        0.665,
        2.102,
      ).rotation.x = Math.PI / 2
      mesh(
        trim,
        new T.CylinderGeometry(0.089, 0.097, 0.031, 16),
        '#ffdf9b',
        x,
        0.665,
        2.151,
      ).rotation.x = Math.PI / 2
    }
    box(trim, '#b3262c', side * 0.63, 0.64, -2.121, 0.34, 0.11, 0.06)
    box(trim, '#e8c2a1', side * 0.63, 0.67, -2.156, 0.28, 0.032, 0.019)
    box(trim, '#bec8c1', side * 0.923, 0.795, -0.39, 0.07, 0.047, 0.21)
    const disk = mesh(
      trim,
      new T.CylinderGeometry(0.205, 0.205, 0.021, 20),
      '#f5e6c8',
      side * 0.946,
      0.638,
      -0.04,
    )
    disk.rotation.z = Math.PI / 2
    const pixels = ['1110111', '1010001', '1010010', '1010010', '1110010']
    pixels.forEach((row, y) =>
      [...row].forEach((pixel, x) => {
        if (pixel === '1')
          box(
            trim,
            '#29383e',
            side * 0.963,
            0.638 + (0.08 - y * 0.04),
            -0.04 - side * (x - 3) * 0.041,
            0.015,
            0.042,
            0.043,
          )
      }),
    )
  }
  for (const x of [-0.52, 0.52]) box(trim, '#8e999a', x, 0.385, 2.146, 0.092, 0.195, 0.11)
  for (let i = 0; i < 3; i++) box(trim, '#9caaa8', 0, 0.53 + i * 0.073, 2.125, 0.64, 0.03, 0.038)
  combinePaintedParts(trim)
}

// Dashboard and hood cutaway use the player's body space and metres.
export function cockpit(root: T.Group, shell: T.Group, view: CockpitView = vehicle('V01').cockpit) {
  const cabin = new T.Group()
  root.add(cabin)
  const hood = new T.Group()
  cabin.add(hood)
  shell.updateWorldMatrix(true, true)
  shell.traverse((item) => {
    if (!(item instanceof T.Mesh)) return
    const g = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone()
    const xyz = g.getAttribute('position'),
      nrm = g.getAttribute('normal'),
      positions: number[] = [],
      normals: number[] = [],
      colors: number[] = []
    const transform = new T.Matrix4().multiplyMatrices(
      shell.matrixWorld.clone().invert(),
      item.matrixWorld,
    )
    g.applyMatrix4(transform)
    for (let i = 0; i < xyz.count; i += 3) {
      if (
        Math.min(xyz.getZ(i), xyz.getZ(i + 1), xyz.getZ(i + 2)) < view.hood.minZ ||
        Math.max(xyz.getY(i), xyz.getY(i + 1), xyz.getY(i + 2)) > view.hood.maxY
      )
        continue
      for (let j = i; j < i + 3; j++) {
        positions.push(xyz.getX(j), xyz.getY(j), xyz.getZ(j))
        normals.push(nrm.getX(j), nrm.getY(j), nrm.getZ(j))
        const col = g.getAttribute('color')
        if (col) colors.push(col.getX(j), col.getY(j), col.getZ(j))
      }
    }
    const buffer = new T.BufferGeometry()
    buffer.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    buffer.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    if (colors.length) buffer.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    hood.add(new T.Mesh(buffer, item.material))
    g.dispose()
  })
  if (view.dash) {
    // Deep enough to close the gap under the hood's rear edge.
    box(cabin, '#943c37', 0, 0.83, 0.84, 1.64, 0.19, 0.66)
    box(cabin, '#263447', 0, 0.936, 0.84, 1.64, 0.035, 0.62)
  }
  const steering = new T.Group()
  // Low and raked toward the driver so the road ahead stays clear.
  steering.position.set(0, view.wheel.y, view.wheel.z)
  steering.rotation.x = view.wheel.rake
  steering.scale.setScalar(view.wheel.scale)
  cabin.add(steering)
  mesh(steering, new T.TorusGeometry(0.173, 0.022, 6, 28), '#f5e6c8', 0, 0, 0)
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3
    box(
      steering,
      '#b9a78d',
      Math.sin(a) * 0.08,
      Math.cos(a) * 0.08,
      0,
      0.024,
      0.16,
      0.026,
    ).rotation.z = -a
  }
  mesh(steering, new T.SphereGeometry(0.045, 12, 6), '#d94b3d', 0, 0, 0)
  cabin.visible = false
  return { cabin, steering }
}
