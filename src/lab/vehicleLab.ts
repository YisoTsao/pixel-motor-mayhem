// Vehicle Quality Lab (dev/vehicle-lab/, VEHICLE_V2.0 §15). Every car, old and
// new, through the game's own pieces: src/model.ts bodies and wheels, the race
// render pipeline (PixelPost, comic shading), Rapier cars from physics.ts and
// the src/vfx effects. Three modes:
//   show     turntable / orbit, master reference beside the car, paint, parts,
//            LOD, wireframe, lamps, brake lights, steering and wheel spin
//   drive    the car on an asphalt pad with scripted inputs (circle, drift,
//            nitro, brake) for wheels, smoke, skids and nitro flames
//   compare  all cars side by side at true scale
// window.vehicleLab drives it from tools/vehicles/lab-capture.mjs.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { loadModel, poseWheels, type CarModel } from '../model'
import { PixelPost } from '../post'
import { installComicShading, setComicShading } from '../comic'
import { Car, Clock, createWorld, dt, idle } from '../physics'
import { RacingVFXManager } from '../vfx/manager'
import { fromCar, fxCar, type FxCar } from '../vfx/types'
import { modifiers, parts, partsIn, stock, type Part, type Slot } from '../parts'
import { paints } from '../profile'
import { fits } from '../partsV2'
import { vehicle, vehicleIds, type VehicleId } from '../vehicles'

type Mode = 'show' | 'drive' | 'compare'
type Drive = 'circle' | 'drift' | 'nitro' | 'brake'
type View = 'hero' | 'front' | 'side' | 'rear' | 'top' | 'free'
const canvas = document.querySelector('canvas')!
const params = new URLSearchParams(location.search)
/** Master sheets per car (references/ is served in dev only). */
const masters: Partial<Record<VehicleId, string>> = {
  V01: 'references/vehicles/VEHICLE_001.png',
  V02: 'references/vehicles/VEHICLE_002.png',
  V03: 'references/vehicles/VEHICLE_003.png',
}
for (const id of vehicleIds) {
  const art = vehicle(id).art
  if (art) masters[id] = `references/vehicles/master/${art.master}.png`
}

function asphalt() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#4a4d55'
  g.fillRect(0, 0, 256, 256)
  const img = g.getImageData(0, 0, 256, 256)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 22
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  g.putImageData(img, 0, 0)
  const t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(60, 60)
  t.colorSpace = T.SRGBColorSpace
  return t
}

async function boot() {
  await R.init()
  const makeModel = await loadModel(vehicleIds)
  installComicShading()
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true })
  renderer.info.autoReset = false
  const post = new PixelPost(renderer)
  post.setSamples(4)
  post.comic = true
  const scene = new T.Scene()
  scene.fog = new T.FogExp2('#b9d9ea', 0.004)
  const hemi = new T.HemisphereLight('#fff2d7', '#a9aa93', 2.05)
  const sun = new T.DirectionalLight('#ffe5bd', 2.05)
  sun.position.set(-40, 72, 36)
  scene.add(hemi, sun)
  const ground = new T.Mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: asphalt() }))
  scene.add(ground)
  const world = createWorld()
  setComicShading(scene, true, true)
  const vfx = new RacingVFXManager(scene)
  const camera = new T.PerspectiveCamera(40, 1, 0.1, 800)
  const controls = new OrbitControls(camera, canvas)
  controls.target.set(0, 0.7, 0)
  controls.enableDamping = true
  const clock = new Clock()

  const state = {
    mode: (params.get('mode') as Mode) || 'show',
    drive: (params.get('drive') as Drive) || 'drift',
    car: (params.get('car') as VehicleId) || 'V05',
    view: (params.get('view') as View) || 'hero',
    paint: 0,
    paint2: 0,
    lod: Number(params.get('lod') ?? 0),
    kit: stock() as Record<Slot, Part>,
    autoRotate: params.has('spin'),
    wheelSpin: false,
    steer: 0,
    lamps: params.has('lamps'),
    brake: false,
    wireframe: params.has('wire'),
    night: params.has('night'),
    reference: params.has('ref'),
  }
  let models: { id: VehicleId; model: CarModel; car?: Car; fx?: FxCar }[] = []
  let phase = 0,
    sim = 0,
    fxClock = 0
  const paintOf = (i: number) => paints[i] ?? undefined
  function build() {
    for (const m of models) {
      m.model.root.removeFromParent()
      if (m.car) world.removeRigidBody(m.car.body)
    }
    models = []
    vfx.clear()
    phase = sim = 0
    const ids = state.mode === 'compare' ? vehicleIds : [state.car]
    ids.forEach((id, i) => {
      const def = vehicle(id)
      const model = makeModel(paintOf(state.paint), id, state.lod, def.art ? paintOf(state.paint2) : undefined)
      scene.add(model.root)
      setComicShading(model.root, true, true)
      const entry: (typeof models)[number] = { id, model }
      if (state.mode === 'drive') {
        const car = new Car(world, 0, -40, 0, () => 'road', id)
        car.freeze = 0
        car.kit = { ...state.kit }
        car.installed = car.factors = modifiers(car.kit)
        entry.car = car
        entry.fx = fxCar(0, id)
      } else {
        model.root.position.x = state.mode === 'compare' ? (i - (ids.length - 1) / 2) * 2.7 : 0
        model.root.position.y = 0
      }
      model.applyKit(state.kit)
      models.push(entry)
    })
    applyLook()
    placeView()
  }
  function applyLook() {
    for (const { model } of models) {
      if (model.setLamps) model.setLamps(state.lamps)
      else if (model.lights) model.lights.visible = state.lamps
      model.brake?.(state.brake ? 1 : 0)
      model.root.traverse((o) => {
        if (o instanceof T.Mesh) for (const m of [o.material].flat()) (m as T.MeshBasicMaterial).wireframe = state.wireframe
      })
    }
    vfx.setNight(state.night)
    if (state.night) {
      hemi.color.set('#6f7fb8')
      hemi.groundColor.set('#1c2030')
      hemi.intensity = 0.9
      sun.color.set('#a8bcff')
      sun.intensity = 0.8
      ;(scene.fog as T.FogExp2).color.set('#141a2c')
      post.skyTop.set('#0b1022')
      post.skyHorizon.set('#2a3456')
    } else {
      hemi.color.set('#fff2d7')
      hemi.groundColor.set('#a9aa93')
      hemi.intensity = 2.05
      sun.color.set('#ffe5bd')
      sun.intensity = 2.05
      ;(scene.fog as T.FogExp2).color.set('#b9d9ea')
      post.skyTop.set('#2f86d6')
      post.skyHorizon.set('#cfe8f2')
    }
    const ref = document.querySelector<HTMLImageElement>('#reference')!
    const src = masters[state.car]
    ref.classList.toggle('hidden', !state.reference || !src || state.mode === 'compare')
    if (src && ref.getAttribute('src') !== '/' + src) ref.src = '/' + src
  }
  const views: Record<Exclude<View, 'free'>, [number, number, number]> = {
    hero: [-5.2, 2.6, 5.6],
    front: [0, 1.0, 8.5],
    side: [8.5, 1.0, 0],
    rear: [0, 1.3, -8.5],
    top: [0, 10, 0.01],
  }
  function placeView() {
    if (state.mode === 'drive') return
    const k = state.mode === 'compare' ? 3.2 : 1
    if (state.view !== 'free') {
      const [x, y, z] = views[state.view]
      camera.position.set(x * k, y * k, z * k)
    }
    controls.target.set(0, 0.7, 0)
    controls.update()
  }
  const drive = (gas: number, turn: number, drift = false, boost = false, brake = 0) => ({ ...idle(), gas, turn, drift, boost, brake })
  function script(t: number, car: Car) {
    switch (state.drive) {
      case 'circle':
        return drive(0.65, 0.55)
      case 'drift':
        return t < 3 ? drive(1, 0) : drive(1, 0.75, true)
      case 'nitro':
        car.energy = 100
        return drive(1, 0, false, t > 1.5 && t % 4 < 2.6)
      case 'brake':
        return t % 6 < 4 ? drive(1, 0) : drive(0, 0, false, false, 1)
    }
  }
  function tick() {
    phase += dt
    for (const m of models) if (m.car) m.car.step(script(phase, m.car))
    world.step()
    sim += dt
    vfx.collect(world, models.flatMap((m) => (m.car ? [m.car.body] : [])), sim)
    // Keep the pad loop near the origin.
    const lead = models[0]?.car
    if (lead && Math.hypot(lead.body.translation().x, lead.body.translation().z) > 220) build()
  }
  const eye = new T.Vector3(),
    fwd = new T.Vector3()
  function frame(seconds: number) {
    fxClock += seconds
    if (state.mode === 'drive') {
      for (const { car, model, fx } of models) {
        if (!car) continue
        model.applyKit(car.kit)
        model.root.position.copy(car.body.translation() as T.Vector3)
        model.root.quaternion.copy(car.body.rotation() as T.Quaternion)
        model.root.position.y -= car.config.com
        poseWheels(model, car.angle, car.speed * seconds, car.config, car.compression)
        model.brake?.(car.braking)
        fromCar(fx!, car, model.root, 0)
      }
      const lead = models[0]?.car
      if (lead) {
        const p = lead.body.translation()
        fwd.set(0, 0, 1).applyQuaternion(lead.body.rotation() as T.Quaternion).setY(0).normalize()
        eye.set(p.x, p.y, p.z).addScaledVector(fwd, -7).setY(p.y + 2.8)
        camera.position.lerp(eye, 0.15)
        camera.lookAt(p.x, p.y + 0.6, p.z)
      }
    } else {
      for (const { model, id } of models) {
        poseWheels(model, (state.steer * 35 * Math.PI) / 180, state.wheelSpin ? seconds * 3 : 0, vehicle(id).chassis, [0, 0, 0, 0])
        if (state.autoRotate) model.root.rotation.y += seconds * 0.5
      }
      controls.update()
    }
    camera.updateMatrixWorld()
    vfx.update(models.flatMap((m) => (m.fx ? [m.fx] : [])), camera, fxClock, seconds, true)
  }
  function resize() {
    const w = innerWidth,
      h = innerHeight,
      s = Math.min(devicePixelRatio, 1080 / h)
    renderer.setSize(w, h, false)
    post.resize(Math.round(w * s), Math.round(h * s))
    post.lineScale = Math.max(1, (h * s) / 540)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  resize()
  build()

  const stats = { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0, carTriangles: 0 }
  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    const ms = Math.max(0, now - last)
    last = now
    const seconds = Math.min(0.1, ms / 1000)
    if (state.mode === 'drive') clock.advance(seconds, tick)
    frame(seconds)
    renderer.info.reset()
    post.time = fxClock
    post.render(scene, camera)
    stats.drawCalls = renderer.info.render.calls
    stats.triangles = renderer.info.render.triangles
    stats.frameMs = stats.frameMs * 0.9 + ms * 0.1
    stats.fps = 1000 / Math.max(1, stats.frameMs)
    hud()
  })

  // ---------- Panel ----------
  const panel = document.querySelector('#panel')!
  const info = document.querySelector('#info')!
  type Btn = HTMLButtonElement & { active?: () => boolean; allowed?: () => boolean }
  function button(label: string, on: () => void, active?: () => boolean, disabled = false, allowed?: () => boolean) {
    const b = document.createElement('button') as Btn
    b.textContent = label
    b.disabled = disabled
    b.allowed = allowed
    b.onclick = () => {
      on()
      refresh()
    }
    b.active = active
    panel.append(b)
    return b
  }
  const refresh = () => {
    for (const b of panel.querySelectorAll<Btn>('button')) {
      b.classList.toggle('on', !!b.active?.())
      if (b.allowed) b.disabled = !b.allowed()
    }
  }
  const row = (text: string) => {
    const h = document.createElement('h3')
    h.textContent = text
    panel.append(h)
  }
  row('Car')
  for (const id of vehicleIds) button(id, () => api.set({ car: id }), () => state.car === id)
  row('Mode')
  for (const m of ['show', 'drive', 'compare'] as Mode[]) button(m, () => api.set({ mode: m }), () => state.mode === m)
  for (const d of ['circle', 'drift', 'nitro', 'brake'] as Drive[]) button(d, () => api.set({ mode: 'drive', drive: d }), () => state.mode === 'drive' && state.drive === d)
  row('View')
  for (const v of ['hero', 'front', 'side', 'rear', 'top'] as View[]) button(v, () => api.set({ view: v }), () => state.view === v)
  button('auto rotate', () => api.set({ autoRotate: !state.autoRotate }), () => state.autoRotate)
  button('master', () => api.set({ reference: !state.reference }), () => state.reference)
  row('Look')
  button('night', () => api.set({ night: !state.night }), () => state.night)
  button('lamps', () => api.set({ lamps: !state.lamps }), () => state.lamps)
  button('brake', () => api.set({ brake: !state.brake }), () => state.brake)
  button('wheel spin', () => api.set({ wheelSpin: !state.wheelSpin }), () => state.wheelSpin)
  button('wireframe', () => api.set({ wireframe: !state.wireframe }), () => state.wireframe)
  for (const l of [0, 1, 2]) button('LOD' + l, () => api.set({ lod: l }), () => state.lod === l)
  row('Steer')
  const steer = document.createElement('input')
  Object.assign(steer, { type: 'range', min: '-1', max: '1', step: '0.05', value: '0' })
  steer.oninput = () => (state.steer = Number(steer.value))
  panel.append(steer)
  row('Paint / second paint')
  paints.forEach((p, i) => button(i ? String(i) : 'stock', () => api.set({ paint: i }), () => state.paint === i))
  panel.append(document.createElement('br'))
  paints.forEach((p, i) => button('2:' + (i ? i : 'stock'), () => api.set({ paint2: i }), () => state.paint2 === i, !vehicle(state.car).art))
  for (const [slot, label] of [
    ['decal', 'Livery'],
    ['rims', 'Rims'],
    ['tires', 'Tyres'],
    ['rear', 'Spoiler / rear'],
    ['exhaust', 'Exhaust'],
    ['nitro', 'Nitro'],
    ['tireLook', 'Tyre look'],
    ['spoiler', 'Spoiler'],
    ['tips', 'Exhaust tips'],
    ['hood', 'Hood scoop'],
    ['roof', 'Roof'],
    ['bodykit', 'Body kit'],
  ] as [Slot, string][]) {
    row(label)
    // Parts that do not fit the current car are greyed out (src/partsV2.ts fits).
    for (const part of partsIn(slot))
      button(part, () => api.fit(part), () => state.kit[slot] === part, false, () => fits(part, state.car, state.kit))
  }

  function hud() {
    const def = vehicle(state.car)
    info.textContent = [
      `${state.car} ${def.name}  ${def.art ? `art ${def.art.status}` : 'V01-V03 hybrid'}  mode ${state.mode}`,
      `fps ${stats.fps.toFixed(0)}  frame ${stats.frameMs.toFixed(1)} ms  draw calls ${stats.drawCalls}  triangles ${stats.triangles}`,
      `car triangles (LOD${state.lod}) ${stats.carTriangles}`,
    ].join('\n')
  }
  function countCar() {
    let n = 0
    models[0]?.model.root.traverse((o) => {
      if (o instanceof T.Mesh && o.visible) {
        const g = o.geometry as T.BufferGeometry
        n += (g.index ? g.index.count : g.getAttribute('position').count) / 3
      }
    })
    stats.carTriangles = Math.round(n)
  }
  const api = {
    state,
    stats,
    /** Simulated seconds of the current drive scenario. */
    phase: () => phase,
    set(patch: Partial<typeof state>) {
      const rebuild = ['mode', 'car', 'paint', 'paint2', 'lod', 'drive'].some((k) => k in patch && patch[k as keyof typeof state] !== state[k as keyof typeof state])
      Object.assign(state, patch)
      if ('view' in patch && patch.view !== 'free') placeView()
      if (rebuild) build()
      else applyLook()
      countCar()
      refresh()
    },
    fit(part: Part) {
      if (!fits(part, state.car, state.kit)) return false
      const slot = parts[part].slot
      state.kit = { ...state.kit, [slot]: part }
      for (const m of models) {
        m.model.applyKit(state.kit)
        if (m.car) {
          m.car.kit = { ...state.kit }
          m.car.installed = m.car.factors = modifiers(m.car.kit)
        }
      }
      countCar()
      refresh()
      return true
    },
    /** Resolves after `n` rendered frames (captures). */
    frames: (n = 3) =>
      new Promise<void>((resolve) => {
        let k = 0
        const step = () => (++k >= n ? resolve() : requestAnimationFrame(step))
        requestAnimationFrame(step)
      }),
    capture(on: boolean) {
      document.body.classList.toggle('capture', on)
    },
  }
  Object.assign(window, { vehicleLab: api })
  countCar()
  refresh()
  document.title = 'Vehicle Quality Lab · ready'
}
void boot()
