import { playableVehicles, vehicle, type CockpitView, type VehicleId } from './vehicles'
import { batchCherryBody, buildCherryBody } from './vehicleFactory'
import { vehicleKit } from './kitModel'
import { combinePaintedParts } from './coloredMesh'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mesh, box } from './scenery'
/** Pre-hybrid voxel bodies, kept for ?vehicleArt=voxel comparisons. */
const voxelAssets: Partial<Record<VehicleId, string>> = { V01: 'cherry-hd.glb', V02: 'mudhound.glb', V03: 'pocketrocket.glb' }
export type CarModel = ReturnType<Awaited<ReturnType<typeof loadModel>>>

async function loadBody(loader: GLTFLoader, asset: string) {
  const base = import.meta.env.BASE_URL + 'assets/'
  if (!import.meta.env.PROD || import.meta.env.MODE !== 'crazygames' || !asset.startsWith('vehicles/'))
    return loader.loadAsync(base + asset)
  const res = await fetch(base + asset + '.gz')
  if (!res.ok) throw new Error('Vehicle asset unavailable: ' + asset)
  const packed = await res.arrayBuffer()
  const header = new Uint8Array(packed, 0, Math.min(2, packed.byteLength))
  // A host may already have decoded the gzip body via Content-Encoding.
  const data = header[0] === 0x1f && header[1] === 0x8b
    ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : packed
  return loader.parseAsync(data, base + 'vehicles/')
}
/**
 * Loads the race car bodies once and returns a factory for painted instances.
 * Wheels are built from the chassis (track, base, radius) so they line up with
 * the physics contact points; V01 also carries its hand-placed trim.
 * `ids` defaults to the selectable cars, so lab cars (V2.0) cost no download
 * until a lab page or ?labCar asks for them.
 */
export async function loadModel(ids: readonly VehicleId[] = playableVehicles()) {
  // ?vehicleArt=factory keeps the V3 Cherry Bomb factory body, =legacy the
  // first 1/16 m Cherry Bomb, =voxel the voxel bodies of every car; by
  // default the cars use their hybrid smooth bodies.
  const art = new URLSearchParams(location.search).get('vehicleArt')
  const legacy = art === 'legacy',
    factory = art === 'factory',
    voxelArt = art === 'voxel'
  const loader = new GLTFLoader()
  const bodies = new Map(
    await Promise.all(
      ids.filter((id) => !factory || id !== 'V01').map(
        async (id) =>
          [
            id,
            await loadBody(loader, legacy && id === 'V01' ? 'cherry.glb' : (voxelArt && voxelAssets[id]) || vehicle(id).asset),
          ] as const,
      ),
    ),
  )
  const pool = new Map<string, T.Group>()
  const wheelTemplates = new Map<string, T.Group>()
  return (paint?: string, id: VehicleId = 'V01', level: number | 'auto' = 0, paint2?: string): ModelParts => {
    if (!bodies.has(id) && !(factory && id === 'V01')) throw new Error(`car ${id} was not loaded (loadModel ids)`)
    if (vehicle(id).art) return factoryCar(bodies.get(id)!.scene, id, paint, level, paint2, pool)
    // V01-V03 have two fixed levels: 'auto' (race bots) keeps their LOD1.
    const lod = level === 'auto' ? 1 : level
    const def = vehicle(id),
      { track, base, radius } = def.chassis,
      key = id + (paint ?? 'stock') + ':' + lod
    const wheelKey = id + ':' + lod
    // hero: V01 with shop-part wheels, rims, exhaust and wing (kitModel).
    const hero = id === 'V01' && !legacy
    const factoryBody = hero && factory
    const root = new T.Group(),
      shell = pool.get(key)?.clone() ?? (factoryBody ? batchCherryBody(buildCherryBody(paint, lod)) : bodies.get(id)!.scene.clone(true))
    // tools/voxel_hd.py bodies: 'Body' plus a 1/16 m 'BodyLod1', unlit lamps,
    // glazing and (unless the wheels are shop parts) a voxel wheel. Hybrid
    // bodies (tools/blender_smooth_cars.py) share that layout and mark
    // their nodes smooth, so they keep their own normals.
    const suffix = lod ? 'Lod1' : ''
    const source = factoryBody ? undefined : bodies.get(id)!.scene
    const voxel = !!source?.getObjectByName('Body')
    const smooth = !!source?.getObjectByName('Body')?.userData.smooth
    const voxelWheel = hero ? undefined : source?.getObjectByName('Wheel' + suffix)
    if (!pool.has(key) && !factoryBody) {
      if (voxel)
        for (const name of ['Wheel', 'WheelLod1', lod ? 'Body' : 'BodyLod1'])
          shell.getObjectByName(name)?.removeFromParent()
      if (paint)
        shell.traverse((m) => {
          const shade = m instanceof T.Mesh ? def.paintMaterials.indexOf(m.material.name) : -1
          if (m instanceof T.Mesh && shade >= 0) {
            const mat = m.material.clone()
            mat.color.set(paint).multiplyScalar([0.65, 1, 1.12][shade])
            m.material = mat
          }
        })
      if (voxel) {
        const glow = takePart(shell, 'glow'),
          glass = takePart(shell, 'glass')
        combinePaintedParts(shell, true, smooth)
        if (glass) {
          // Lighter tint (2026-12-09) so the driver reads through the glass.
          glass.material = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false })
          glass.name = 'Glass'
          shell.add(glass)
        }
        if (glow) {
          // Lamps stay visible when switched off: an unlit copy draws over a
          // dim lit one, and the garage toggles only the unlit 'Lamps' group.
          const off = glow.clone()
          off.material = new T.MeshLambertMaterial({ vertexColors: true, color: '#5a5a5a' })
          glow.material = new T.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
          const lamps = new T.Group()
          lamps.name = 'Lamps'
          lamps.add(glow)
          shell.add(off, lamps)
        }
      } else combinePaintedParts(shell)
    }
    if (!pool.has(key)) pool.set(key, shell.clone())
    root.add(shell)
    const wheels: T.Group[] = []
    const k = radius / 0.34,
      width = def.tireWidth
    for (const z of [base / 2, -base / 2])
      for (const s of [-1, 1]) {
        const template = wheelTemplates.get(wheelKey)
        const wheel = template?.clone() ?? new T.Group()
        wheel.rotation.order = 'YXZ'
        wheel.position.set((s * track) / 2, radius, z)
        wheel.name = z > 0 ? s > 0 ? 'Wheel_FL' : 'Wheel_FR' : s > 0 ? 'Wheel_RL' : 'Wheel_RR'
        root.add(wheel)
        wheels.push(wheel)
        if (hero || template) {
          wheel.scale.x = s
          continue
        }
        if (voxelWheel) {
          wheel.add(voxelWheel.clone())
          combinePaintedParts(wheel, true, smooth)
          wheelTemplates.set(wheelKey, wheel.clone())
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
          // Staggered off-road lugs in two rows. A full-width band of blocks
          // read as a tank track from behind; offset lugs read as a tyre.
          for (let i = 0; i < 20; i++) {
            const a = (i * Math.PI * 2) / 20
            box(
              wheel,
              '#262a2f',
              (i % 2 ? 0.22 : -0.22) * width,
              Math.cos(a) * radius,
              Math.sin(a) * radius,
              width * 0.42,
              0.055,
              0.1,
            ).rotation.x = -a
          }
        combinePaintedParts(wheel)
        wheelTemplates.set(wheelKey, wheel.clone())
        wheel.scale.x = s
      }
    const shadow = new T.Mesh(
      pixelDisc(),
      blobMaterial(),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.set(track * 0.74, base * 0.88, 1)
    shadow.position.y = 0.092
    // Contact blob under the car; the sun's shadow (standard/high) adds to it.
    shadow.userData.noShadow = true
    shadow.name = 'Blob'
    root.add(shadow)
    root.add(driver(id, paint ?? '#d94b3d'))
    const trim = new T.Group()
    root.add(trim)
    if (id === 'V01' && !hero) cherryTrim(trim)
    const lights = hero ? shell.getObjectByName('Lamps') : undefined
    return {
      root,
      shell,
      wheels: wheels as T.Object3D[],
      trim,
      lights: lights as T.Object3D | undefined,
      id,
      applyKit: vehicleKit(root, id, wheels, hero ? paint ?? '#bd392a' : undefined, lod),
    }
  }
}

/** What every car model offers the race, garage and labs. V2.0 cars add pivots. */
export interface ModelParts {
  root: T.Group
  shell: T.Group
  /** Physics order: front right, front left, rear right, rear left. */
  wheels: T.Object3D[]
  trim: T.Group
  lights?: T.Object3D
  id: VehicleId
  applyKit: ReturnType<typeof vehicleKit>
  /** V2.0: pop-up lamps open (headlights on) or closed. */
  setLamps?: (on: boolean) => void
  /** V2.0: brake lights, 0 (tail lights only) to 1 (full brake). */
  brake?: (amount: number) => void
  /** V2.0: steering wheel node and its column axis (model space). */
  steeringWheel?: { node: T.Object3D; axis: T.Vector3 }
  /** V2.0 built with lod 'auto': show one detail level (0-2), see lodFor. */
  setLod?: (level: number) => void
}

/** LOD bands by camera distance (VEHICLE_ASSET_SPEC §4: 0-15 / 15-45 / 45+ m), 2 m hysteresis. */
export function lodFor(distance: number, current: number) {
  const edges = [15, 45]
  let level = current
  while (level < 2 && distance > edges[level] + 2) level++
  while (level > 0 && distance < edges[level - 1] - 2) level--
  return level
}

/**
 * Wheel pose for one rendered frame: front steering angle, distance rolled and
 * suspension compression per wheel. V2.0 cars steer and spin separate
 * pivots (Wheel_xx > Steer > Spin, VEHICLE_ASSET_SPEC §1); V01-V03 keep the
 * single YXZ wheel group.
 */
export function poseWheels(
  m: ModelParts,
  angle: number,
  distance: number,
  chassis: { radius: number; radiusFront?: number },
  compression: readonly number[],
) {
  m.wheels.forEach((w, j) => {
    const steer = w.userData.steer as T.Object3D | undefined,
      roll = w.userData.spin as T.Object3D | undefined
    // Each axle rolls and rides on its own radius (big rear tyres spin slower).
    const r = j < 2 ? (chassis.radiusFront ?? chassis.radius) : chassis.radius
    ;(steer ?? w).rotation.y = j < 2 ? angle : 0
    ;(roll ?? w).rotation.x += distance / r
    w.position.y = r + compression[j] - 0.024
  })
  // Left (positive angle) turns the rim counter-clockwise, as in the cockpit.
  if (m.steeringWheel) m.steeringWheel.node.quaternion.setFromAxisAngle(m.steeringWheel.axis, -angle * 2.5)
}

const glassMaterial = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false })
const lampOn = new T.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
const lampOff = new T.MeshLambertMaterial({ vertexColors: true, color: '#5a5a5a' })
const SHADED = new Set(['paint2', 'decal'])

/**
 * Bakes a node's meshes into per-class meshes: one opaque (paint, second
 * paint, decals, trim and chrome, colours multiplied into the vertices like
 * combinePaintedParts), glass, lamps and tail lamps.
 */
function bakeNode(source: T.Object3D, colours: Record<string, string>, separate: (name: string) => boolean = () => false) {
  const opaque = new T.Group(),
    glass = new T.Group(),
    glow = new T.Group(),
    tail = new T.Group()
  source.updateWorldMatrix(true, true)
  const inverse = source.matrixWorld.clone().invert()
  source.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    // Meshes of child pivots belong to them (a one-primitive node is the Mesh itself).
    let p: T.Object3D | null = o
    while (p && p !== source) {
      if (p.userData.popup || p.userData.axis || separate(p.name)) return
      p = p.parent
    }
    const name = (o.material as T.Material).name
    const m = new T.Mesh(o.geometry, new T.MeshLambertMaterial({ color: '#ffffff' }))
    m.matrix.multiplyMatrices(inverse, o.matrixWorld)
    m.matrix.decompose(m.position, m.quaternion, m.scale)
    if (name === 'glass') glass.add(m)
    else if (name === 'glow') glow.add(m)
    else if (name === 'tail') tail.add(m)
    else {
      ;(m.material as T.MeshLambertMaterial).color.set(SHADED.has(name) ? colours[name] : name === 'trim' || name === 'chrome' ? '#ffffff' : colours.paint)
      opaque.add(m)
    }
  })
  const out = new T.Group()
  if (opaque.children.length) {
    combinePaintedParts(opaque, true, true)
    out.add(opaque.children[0])
  }
  if (glass.children.length) {
    combinePaintedParts(glass, true, true)
    const g = glass.children[0] as T.Mesh
    g.material = glassMaterial
    g.name = 'Glass'
    g.userData.noShadow = true
    out.add(g)
  }
  if (glow.children.length) {
    combinePaintedParts(glow, true, true)
    const on = glow.children[0] as T.Mesh
    on.material = lampOn
    const off = on.clone()
    off.material = lampOff
    const lamps = new T.Group()
    lamps.name = 'Lamps'
    lamps.add(on)
    out.add(off, lamps)
  }
  if (tail.children.length) {
    combinePaintedParts(tail, true, true)
    const t = tail.children[0] as T.Mesh
    t.name = 'Tail'
    t.material = new T.MeshBasicMaterial({ vertexColors: true })
    out.add(t)
  }
  return out
}

/** Baked tyre + rim templates of factory cars, per paint key and axle. */
const wheelParts = new Map<string, T.Group>()
/** Tail lamp brightness: dim when cruising, full on the brakes. */
const TAIL_IDLE = 0.62

/**
 * A V2.0 factory car (GLB contract v3, tools/vehicles/factory): one LOD of the
 * body baked per paint, pivot nodes for pop-up lamps and the steering wheel,
 * and Wheel_xx > Steer > Spin > (mirrored) tyre and rim templates.
 */
function factoryCar(
  source: T.Group,
  id: VehicleId,
  paint: string | undefined,
  level: number | 'auto',
  paint2: string | undefined,
  pool: Map<string, T.Group>,
): ModelParts {
  const def = vehicle(id),
    art = def.art!
  const colours = { paint: paint ?? art.paint, paint2: paint2 ?? art.paint2, decal: art.decal }
  /** Baked shell, pivots and wheel parts of one LOD, shared by every car instance. */
  const templateFor = (lod: number) => {
    const key = `${id}:${colours.paint}:${colours.paint2}:${lod}`
    let template = pool.get(key)
    if (template) return { template, key }
    template = new T.Group()
    const lodNode = source.getObjectByName(`LOD${Math.min(2, lod)}`)!
    lodNode.updateWorldMatrix(true, true)
    // Stock nodes a shop part can hide and body kits stay separate groups.
    const swappable = new Set((source.getObjectByName('VehicleRoot')?.userData.swappable as string[] | undefined) ?? [])
    const base = (name: string) => name.replace(/_LOD\d$/, '')
    const separate = (name: string) => swappable.has(base(name)) || name.startsWith('Kit_')
    const shell = bakeNode(lodNode, colours, separate)
    shell.name = 'Shell'
    template.add(shell)
    // Pivots keep their own origin so they can turn; swappable nodes and kits too.
    lodNode.traverse((o) => {
      const own = o.userData.popup || o.userData.axis
      if (!own && !(o.parent === lodNode && separate(o.name))) return
      const pivot = bakeNode(o, colours)
      pivot.name = base(o.name)
      pivot.position.copy(o.position)
      pivot.userData = { ...o.userData }
      if (o.name.startsWith('Kit_')) pivot.visible = false
      template!.add(pivot)
    })
    // Wheel templates: tyre and rim baked separately so a shop rim can hide the stock one.
    const sfx = lod ? `_LOD${Math.min(2, lod)}` : ''
    for (const axle of ['Front', 'Rear']) {
      const group = new T.Group()
      group.name = 'Wheel' + axle
      for (const part of ['Tire', 'Rim']) {
        const node = source.getObjectByName(`${part}_${axle}${sfx}`)
        if (!node) continue
        const baked = bakeNode(node, colours)
        baked.name = part === 'Rim' ? 'StockRim' : 'Tyre'
        group.add(baked)
      }
      wheelParts.set(key + axle, group)
    }
    pool.set(key, template)
    return { template, key }
  }
  // 'auto' (race bots): all three levels in one car, switched by setLod.
  const lods = level === 'auto' ? [0, 1, 2] : [level]
  const root = new T.Group()
  const levels = lods.map((lod) => {
    const { template, key } = templateFor(lod)
    const shell = template.getObjectByName('Shell')!.clone() as T.Group
    const pivots = template.children.filter((c) => c.name !== 'Shell').map((c) => c.clone())
    shell.add(...pivots)
    return { lod, key, shell, pivots }
  })
  // One level: its shell is the car's shell (unchanged); several: a group of them.
  const shell = levels.length === 1 ? levels[0].shell : new T.Group()
  if (levels.length > 1) shell.add(...levels.map((l) => l.shell))
  root.add(shell)
  const pivots = levels.flatMap((l) => l.pivots)
  // Tail lamps need their own material per car for the brake light.
  const tails: T.MeshBasicMaterial[] = []
  shell.traverse((o) => {
    if (o instanceof T.Mesh && o.name === 'Tail') {
      o.material = (o.material as T.MeshBasicMaterial).clone()
      ;(o.material as T.MeshBasicMaterial).color.setScalar(TAIL_IDLE)
      tails.push(o.material as T.MeshBasicMaterial)
    }
  })
  const popups = pivots.filter((p) => p.userData.popup)
  const wheelNode = (name: string) => source.getObjectByName(name)!
  const wheels: T.Object3D[] = [],
    holders: T.Group[] = [],
    stockRims: T.Object3D[] = []
  // Physics order: front right, front left, rear right, rear left.
  for (const name of ['Wheel_FR', 'Wheel_FL', 'Wheel_RR', 'Wheel_RL']) {
    const node = wheelNode(name),
      info = node.userData
    const outer = new T.Group(),
      steer = new T.Group(),
      spin = new T.Group(),
      holder = new T.Group()
    outer.name = name
    outer.position.copy(node.position)
    steer.name = 'Steer'
    spin.name = 'Spin'
    holder.scale.x = info.mirror ? -1 : 1
    holder.userData = { radius: info.radius, width: info.width }
    // Per level a container in the holder (tyre, stock rim) and in the steer
    // pivot (knuckle-mounted kits); shop rims and tyres sit beside them.
    const holderLevels: T.Group[] = [],
      steerLevels: T.Group[] = []
    for (const l of levels) {
      const parts = wheelParts.get(l.key + (info.axle === 'front' ? 'Front' : 'Rear'))!.clone()
      const inHolder = new T.Group(),
        inSteer = new T.Group()
      inHolder.add(...parts.children)
      const rim = inHolder.getObjectByName('StockRim')
      if (rim) stockRims.push(rim)
      holder.add(inHolder)
      steer.add(inSteer)
      holderLevels.push(inHolder)
      steerLevels.push(inSteer)
    }
    spin.add(holder)
    steer.add(spin)
    outer.add(steer)
    outer.userData = { steer, spin, holderLevels, steerLevels }
    root.add(outer)
    wheels.push(outer)
    holders.push(holder)
  }
  const { track, base } = def.chassis
  const blob = new T.Mesh(
    pixelDisc(),
    blobMaterial(),
  )
  blob.rotation.x = -Math.PI / 2
  blob.scale.set(track * 0.74, base * 0.88, 1)
  blob.position.y = 0.092
  blob.userData.noShadow = true
  blob.name = 'Blob'
  root.add(blob)
  root.add(driver(id, colours.paint))
  const trim = new T.Group()
  root.add(trim)
  // Body lamps toggle together (one group per level inside); the pop-up lamp faces stay in their pods.
  const lights = new T.Group()
  const lampLevels = levels.map((l) => {
    const g = new T.Group()
    for (const lamps of l.shell.children.filter((o) => o.name === 'Lamps')) g.add(lamps)
    lights.add(g)
    return g
  })
  shell.add(lights)
  // The steering wheel turns at LOD0 (the only level near enough to see it turn).
  const wheel = pivots.find((p) => p.userData.axis)
  // Cycle fenders (V11 K11) hang on the front knuckles: parent them to the Steer pivots.
  levels.forEach((l, i) => {
    for (const p of l.pivots.filter((q) => q.userData.steer)) {
      const outer = wheels.find((w) => w.name === 'Wheel_' + p.userData.steer)
      if (!outer) continue
      p.position.set(0, 0, 0)
      ;(outer.userData.steerLevels as T.Group[])[i].add(p)
    }
  })
  const setLod = (lod: number) =>
    levels.forEach((l, i) => {
      const on = l.lod === lod
      l.shell.visible = lampLevels[i].visible = on
      for (const w of wheels) {
        ;(w.userData.holderLevels as T.Group[])[i].visible = on
        ;(w.userData.steerLevels as T.Group[])[i].visible = on
      }
    })
  const kits = pivots.filter((p) => p.userData.kit)
  const stockTyres = holders.map((h) => h.getObjectByName('Tyre')).filter((t): t is T.Object3D => !!t)
  const nodes = (name: string) => pivots.filter((p) => p.name === name)
  const kit = vehicleKit(root, id, holders, undefined, levels[0].lod === 0 && levels.length > 1 ? 1 : levels[0].lod)
  if (levels.length > 1) setLod(1)
  return {
    root,
    shell,
    wheels,
    trim,
    lights,
    id,
    applyKit: (fitted) => {
      kit(fitted)
      // A shop rim replaces the stock rim; a tyre look the stock tyre.
      const stock = (fitted.rims ?? 'M01') === 'M01'
      for (const r of stockRims) r.visible = stock
      for (const t of stockTyres) t.visible = (fitted.tireLook ?? 'Y01') === 'Y01'
      // Body kit: show it, hide the stock nodes it replaces; shop looks hide
      // the stock wing, tips and roof gear they stand in for.
      const body = fitted.bodykit ?? 'K01'
      const hidden = new Set<string>()
      for (const k of kits) {
        k.visible = k.userData.kit === body
        if (k.visible) for (const h of (k.userData.hides as string[]) ?? []) hidden.add(h)
      }
      if ((fitted.spoiler ?? 'P01') !== 'P01' || fitted.rear === 'R04') hidden.add('Spoiler')
      if ((fitted.tips ?? 'Z01') !== 'Z01') hidden.add('Exhaust')
      if ((fitted.roof ?? 'U01') !== 'U01') hidden.add('Roof')
      for (const name of ['Spoiler', 'Exhaust', 'Roof', 'Engine', 'Blower', 'Cone', 'ServiceWindow', 'Hood', 'Splitter', 'Bumper', 'RearBumper'])
        for (const n of nodes(name)) n.visible = !hidden.has(name)
    },
    setLamps: (on) => {
      lights.visible = on
      for (const p of popups) p.rotation.x = on ? p.userData.popup.open : p.userData.popup.closed
    },
    brake: (amount) => {
      const k = TAIL_IDLE + (1 - TAIL_IDLE) * Math.min(1, amount * 1.5)
      for (const m of tails) m.color.setScalar(k)
    },
    steeringWheel: wheel ? { node: wheel, axis: new T.Vector3(...(wheel.userData.axis as [number, number, number])).normalize() } : undefined,
    setLod: levels.length > 1 ? setLod : undefined,
  }
}

/** Detaches a voxel body's faces of one material ('glow', 'glass') as one mesh. */
function takePart(shell: T.Object3D, material: string) {
  const parts: T.Mesh[] = []
  shell.traverse((m) => {
    if (m instanceof T.Mesh && m.material.name === material) parts.push(m)
  })
  if (!parts.length) return undefined
  const g = new T.Group()
  for (const m of parts) g.add(m.removeFromParent())
  combinePaintedParts(g, true)
  return g.children[0] as T.Mesh
}

/**
 * Seat geometry per car, metres in the body frame (+X is the car's left, so
 * x > 0 is the US driver's seat). hip and head are [y, z]; hands [y, z].
 */
type Seat = { x: number; hip: readonly [number, number]; head: readonly [number, number]; hands: readonly [number, number] }
// V2.0 cars carry their seat in the vehicle definition (vehicle(id).seat).
const seats: Partial<Record<VehicleId, Seat>> = {
  // V01 sits higher in the hybrid body (solid below the 0.975 m belt), so the
  // shoulders and chest show through the side glass; the helmet clears the roof.
  V01: { x: 0.38, hip: [0.74, -0.32], head: [1.19, -0.36], hands: [1.0, 0.28] },
  V02: { x: 0.27, hip: [0.9, -0.48], head: [1.33, -0.5], hands: [1.06, 0.22] },
  V03: { x: 0, hip: [0.34, -0.45], head: [0.9, -0.5], hands: [0.62, 0.08] },
}
const helmets = ['#f5e6c8', '#e8b84d', '#419e9b', '#f4f6fb', '#d94b3d', '#354661']
/**
 * Cartoon driver: helmet with visor and paint stripe, suit, arms and gloves on
 * the wheel (ART_DIRECTION §4: helmet and gloves only, no rig). Hidden in the
 * first-person view, where the camera sits in the helmet.
 */
function driver(id: VehicleId, paint: string) {
  const g = new T.Group()
  g.name = 'driver'
  const seat = (seats[id] ?? vehicle(id).seat)!,
    [hipY, hipZ] = seat.hip,
    [headY, headZ] = seat.head,
    [handY, handZ] = seat.hands
  let hash = 0
  for (const ch of paint) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const shell = helmets[hash % helmets.length] === paint.toLowerCase() ? '#f5e6c8' : helmets[hash % helmets.length]
  // Light race suit so the figure reads through tinted glass and inside the
  // dark cabin; dark gloves and the car colour on the shoulders.
  const suit = '#eee7d6',
    glove = '#263447',
    belt = '#e8b84d'
  const x = seat.x
  // A seated racer (hybrid style, 2026-12-09): rounded torso leaning back
  // from the hips, neck, helmet, harness, and arms that bend at the elbow to
  // reach the wheel. Open cars also show thighs running toward the pedals.
  const hip = new T.Vector3(x, hipY, hipZ),
    shoulder = new T.Vector3(x, headY - 0.25, headZ + 0.03),
    chest = hip.clone().lerp(shoulder, 0.55)
  limb(g, suit, hip, shoulder, 0.17).scale.set(1.25, 1, 0.8)
  limb(g, suit, chest, shoulder.clone().add(new T.Vector3(0, 0.02, 0.02)), 0.19).scale.set(1.3, 1, 0.85)
  limb(g, paint, shoulder.clone().add(new T.Vector3(-0.17, 0.01, 0)), shoulder.clone().add(new T.Vector3(0.17, 0.01, 0)), 0.075)
  limb(g, '#d8c3a5', shoulder, new T.Vector3(x, headY - 0.1, headZ), 0.06)
  // Harness straps over both shoulders down to the lap belt.
  for (const side of [-1, 1])
    limb(g, belt, shoulder.clone().add(new T.Vector3(side * 0.09, 0.03, 0.13)), hip.clone().add(new T.Vector3(side * 0.05, 0.06, 0.16)), 0.022)
  limb(g, belt, hip.clone().add(new T.Vector3(-0.16, 0.08, 0.14)), hip.clone().add(new T.Vector3(0.16, 0.08, 0.14)), 0.025)
  // Helmet: a round shell, a wrapped visor and a paint stripe over the crown.
  mesh(g, new T.SphereGeometry(0.18, 20, 14), shell, x, headY + 0.04, headZ).scale.set(1, 0.95, 1.02)
  // Visor wraps the front (+Z): three.js measures phi from -X, so centre it on pi/2.
  mesh(g, new T.SphereGeometry(0.182, 20, 8, Math.PI / 2 - 0.75, 1.5, 1.3, 0.45), '#151a24', x, headY + 0.04, headZ)
  mesh(g, new T.TorusGeometry(0.183, 0.02, 6, 24, Math.PI), paint, x, headY + 0.04, headZ).rotation.set(0, Math.PI / 2, 0)
  for (const side of [-1, 1]) {
    // Arms: shoulder to elbow (dropped and pushed out) to the glove on the rim.
    const from = shoulder.clone().add(new T.Vector3(side * 0.2, -0.03, 0)),
      hand = new T.Vector3(x + side * 0.15, handY, handZ),
      elbow = from.clone().lerp(hand, 0.5).add(new T.Vector3(side * 0.07, -0.09, -0.02))
    limb(g, suit, from, elbow, 0.055)
    limb(g, suit, elbow, hand, 0.048)
    mesh(g, new T.SphereGeometry(0.06, 12, 8), glove, hand.x, hand.y, hand.z).scale.set(1, 0.9, 1.15)
    if (id !== 'V01') {
      // Thighs toward the pedals, seen in the open buggy and kart.
      const knee = hip.clone().add(new T.Vector3(side * 0.12, 0.12, 0.42))
      limb(g, suit, hip.clone().add(new T.Vector3(side * 0.1, 0, 0)), knee, 0.075)
      limb(g, suit, knee, knee.clone().add(new T.Vector3(0, -0.18, 0.3)), 0.06)
    }
  }
  combinePaintedParts(g, false, true)
  return g
}

/** Rounded limb (capsule) from a to b, radius r, for the driver figure. */
function limb(g: T.Object3D, c: string, a: T.Vector3, b: T.Vector3, r: number) {
  const dir = b.clone().sub(a),
    length = Math.max(0.001, dir.length())
  const m = mesh(g, new T.CapsuleGeometry(r, length, 4, 12), c, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
  return m
}

/** Unit disc with stair-stepped edges: a hard pixel contact shadow. */
/**
 * The contact blob is unlit, so it must only ever darken what lies under it.
 * A grey blob (#30353e) was lighter than asphalt at night and showed as a
 * pale patch under every car; near-black at a slightly lower opacity keeps
 * the daytime look and stays a shadow on the moonlit tracks.
 */
function blobMaterial() {
  return new T.MeshBasicMaterial({ color: '#07080b', transparent: true, opacity: 0.26, depthWrite: false })
}

function pixelDisc(steps = 6) {
  const shape = new T.Shape()
  const pts: [number, number][] = []
  for (let i = 0; i < steps; i++) {
    const x = 1 - i / steps,
      y = Math.sqrt(1 - ((i + 0.5) / steps) ** 2)
    pts.push([x, Math.round(y * steps) / steps * 0.98], [1 - (i + 1) / steps, Math.round(y * steps) / steps * 0.98])
  }
  // Quarter outline mirrored into the other three quadrants.
  const quarter = pts.map(([x, y]) => [x, y] as [number, number])
  const ring = [
    ...quarter,
    ...quarter.slice().reverse().map(([x, y]) => [-x, y] as [number, number]),
    ...quarter.map(([x, y]) => [-x, -y] as [number, number]),
    ...quarter.slice().reverse().map(([x, y]) => [x, -y] as [number, number]),
  ]
  shape.moveTo(...ring[0])
  for (const p of ring.slice(1)) shape.lineTo(...p)
  return new T.ShapeGeometry(shape)
}

/** Cherry Bomb lamps, grille, exhausts, wing and door roundels. */
function cherryTrim(trim: T.Group) {
  // Raised rear wing on two struts, with end plates and the cream stripes.
  for (const x of [-0.6, 0.6]) box(trim, '#263447', x, 1.0, -1.76, 0.1, 0.36, 0.14)
  box(trim, '#ae3734', 0, 1.2, -1.8, 1.95, 0.08, 0.4)
  for (const x of [-0.12, 0.12]) box(trim, '#f5e6c8', x, 1.243, -1.8, 0.15, 0.012, 0.4)
  for (const x of [-0.99, 0.99]) box(trim, '#8f2b2d', x, 1.19, -1.8, 0.05, 0.24, 0.44)
  // Quad exhaust: two twin chrome tips under the bumper.
  for (const x of [-0.52, -0.36, 0.36, 0.52]) {
    mesh(trim, new T.CylinderGeometry(0.07, 0.07, 0.42, 12), '#b8c2c6', x, 0.3, -1.99).rotation.x =
      Math.PI / 2
    mesh(trim, new T.CylinderGeometry(0.048, 0.048, 0.02, 12), '#151a24', x, 0.3, -2.205).rotation.x =
      Math.PI / 2
  }
  // Black tail panel and plate between the lamps.
  box(trim, '#151a24', 0, 0.645, -2.135, 1.62, 0.2, 0.03)
  box(trim, '#e8e4d8', 0, 0.43, -2.14, 0.42, 0.14, 0.02)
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
  // Tail lamps stay lit whatever the sun does: three amber cells in a red
  // frame per side, one unlit draw.
  const lamps = new T.Group()
  for (const side of [-1, 1]) {
    box(lamps, '#d9302a', side * 0.58, 0.645, -2.152, 0.5, 0.16, 0.012)
    for (const dx of [0.42, 0.58, 0.74]) box(lamps, '#ffc04a', side * dx, 0.645, -2.16, 0.12, 0.11, 0.01)
  }
  combinePaintedParts(lamps)
  for (const item of lamps.children) if (item instanceof T.Mesh) item.material = lampMaterial
  trim.add(lamps)
}
const lampMaterial = new T.MeshBasicMaterial({ vertexColors: true })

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
    // Closed cabin (2026-12-11, user: the first-person view was dark and
    // felt filled in): a slim painted dash under the windscreen with two
    // gauges, and a grey floor that only shows on tall portrait views.
    // The old full-width navy slab covered the hood and is gone.
    box(cabin, '#943c37', 0, 0.975, 0.66, 1.5, 0.07, 0.16)
    box(cabin, '#f5e6c8', 0, 1.012, 0.6, 1.5, 0.012, 0.035)
    // Closed foot well (2026-12-11, user: dark shadow at the nose): the
    // floor, a firewall under the dash and the door sides hide the front
    // tyres and the road that showed through under the dash, in warm tones.
    box(cabin, '#9a8468', 0, 0.6, 0.12, 1.56, 0.02, 1.3)
    box(cabin, '#a8423b', 0, 0.78, 0.76, 1.56, 0.38, 0.04)
    for (const side of [-1, 1]) {
      box(cabin, '#a8423b', side * 0.77, 0.79, 0.2, 0.03, 0.4, 1.2)
      // Inner wheel-arch liners between the hood and the fenders.
      box(cabin, '#a8423b', side * 0.6, 0.74, 1.14, 0.03, 0.28, 0.72)
    }
    for (const x of [0.2, -0.2]) {
      mesh(cabin, new T.CylinderGeometry(0.07, 0.07, 0.02, 16), '#263447', x, 1.03, 0.66).rotation.x = -0.9
      mesh(cabin, new T.CylinderGeometry(0.055, 0.055, 0.022, 16), '#f5e6c8', x, 1.031, 0.659).rotation.x = -0.9
    }
  }
  const steering = new T.Group()
  // Raised into the lower third of the view so the rim and the gloves on it
  // show while the road ahead stays clear; it turns with the front wheels.
  steering.position.set(0, view.wheel.y, view.wheel.z)
  steering.rotation.x = view.wheel.rake
  steering.scale.setScalar(view.wheel.scale)
  cabin.add(steering)
  // Column from the hub down into the dash.
  const column = mesh(cabin, new T.CylinderGeometry(0.02, 0.026, 0.36, 8), '#2f333b', 0, view.wheel.y - 0.09, view.wheel.z + 0.15)
  column.rotation.x = -1
  const spin = new T.Group()
  steering.add(spin)
  mesh(spin, new T.TorusGeometry(0.173, 0.024, 8, 32), '#2b2f36', 0, 0, 0)
  mesh(spin, new T.TorusGeometry(0.173, 0.026, 8, 8, 0.5), '#f5e6c8', 0, 0, 0).rotation.z = Math.PI / 2 - 0.25
  // Spokes at three, six and nine o'clock.
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
    box(spin, '#b9a78d', Math.sin(a) * 0.08, Math.cos(a) * 0.08, 0, 0.026, 0.16, 0.024).rotation.z = -a
  }
  mesh(spin, new T.CylinderGeometry(0.05, 0.05, 0.03, 14), '#d94b3d', 0, 0, -0.01).rotation.x = Math.PI / 2
  // Gloves at ten to two.
  for (const side of [-1, 1]) {
    const a = side * 1.05
    mesh(spin, new T.SphereGeometry(0.038, 10, 8), '#263447', Math.sin(a) * 0.173, Math.cos(a) * 0.173, -0.015).scale.set(1, 1.25, 0.9)
  }
  cabin.visible = false
  return { cabin, hood, steering: spin }
}
