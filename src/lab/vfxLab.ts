// Racing VFX Lab (vfxlab.html, RACING_VFX_SPEC §10.3). The real game pieces
// on a flat asphalt pad: Rapier cars driven by physics.ts with scripted
// inputs, the race render pipeline (PixelPost, comic shading) and the
// src/vfx systems the races use. Scenarios: drift circles, nitro run, wall
// scrape, light / heavy car impacts and an 8-car pack. Day / night, car,
// nitro part, exhaust part and VFX quality switch live; the Blender preview
// of each effect can be shown beside the frame for comparison.
// window.vfxLab drives it from tools/vfx/lab-capture.mjs.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { loadModel } from '../model'
import { PixelPost } from '../post'
import { installComicShading, setComicShading } from '../comic'
import { Car, Clock, createWorld, dt, idle } from '../physics'
import { RacingVFXManager } from '../vfx/manager'
import { fromCar, fxCar, type FxCar } from '../vfx/types'
import { vfxQuality, nitroProfileFor } from '../vfx/profiles'
import { modifiers, type Part } from '../parts'
import type { VehicleId } from '../vehicles'

type Scenario = 'drift' | 'nitro' | 'scrape' | 'light' | 'heavy' | 'pack'
type Input = ReturnType<typeof idle>
const canvas = document.querySelector('canvas')!
const params = new URLSearchParams(location.search)

function asphalt() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#4a4d55'
  g.fillRect(0, 0, 512, 512)
  const img = g.getImageData(0, 0, 512, 512)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 22
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  g.putImageData(img, 0, 0)
  const t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(40, 40)
  t.colorSpace = T.SRGBColorSpace
  return t
}

async function boot() {
  await R.init()
  const makeModel = await loadModel()
  installComicShading()
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
  })
  renderer.info.autoReset = false
  const post = new PixelPost(renderer)
  post.setSamples(4)
  post.comic = true
  const scene = new T.Scene()
  scene.fog = new T.FogExp2('#b9d9ea', 0.006)
  const hemi = new T.HemisphereLight('#fff2d7', '#a9aa93', 2.05)
  const sun = new T.DirectionalLight('#ffe5bd', 2.05)
  sun.position.set(-40, 72, 36)
  scene.add(hemi, sun)
  const ground = new T.Mesh(
    new T.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
    new T.MeshLambertMaterial({ map: asphalt() }),
  )
  scene.add(ground)
  // Lane paint for scale.
  for (let z = -100; z < 100; z += 8) {
    const dash = new T.Mesh(
      new T.PlaneGeometry(0.18, 3).rotateX(-Math.PI / 2),
      new T.MeshLambertMaterial({ color: '#e8d27a' }),
    )
    dash.position.set(0, 0.01, z)
    scene.add(dash)
  }
  const world = createWorld()
  // Concrete wall with a steel rail along x = 7 (scrape scenario).
  const wall = new T.Mesh(
    new T.BoxGeometry(0.5, 1.1, 120),
    new T.MeshLambertMaterial({ color: '#c9c3b5' }),
  )
  wall.position.set(7.25, 0.55, 0)
  const rail = new T.Mesh(
    new T.BoxGeometry(0.12, 0.25, 120),
    new T.MeshLambertMaterial({ color: '#9aa3ab' }),
  )
  rail.position.set(6.96, 0.75, 0)
  scene.add(wall, rail)
  world.createCollider(R.ColliderDesc.cuboid(0.25, 0.55, 60).setTranslation(7.25, 0.55, 0))
  setComicShading(scene, true, true)

  const vfx = new RacingVFXManager(scene)
  const camera = new T.PerspectiveCamera(58, 1, 0.12, 600)
  const clock = new Clock()
  let scenario: Scenario = (params.get('scenario') as Scenario) || 'drift'
  let vehicleId: VehicleId = (params.get('car') as VehicleId) || 'V01'
  let nitroPart: Part = (params.get('nitro') as Part) || 'N01'
  let exhaustPart: Part = (params.get('exhaust') as Part) || 'X01'
  let view = params.get('view') || 'chase'
  let night = params.has('night')
  let enabled = true
  let paused = false
  let sim = 0
  let phase = 0
  let steer = Number(params.get('steer') ?? 0.75)
  const paints = [
    '#d94b3d',
    '#3f7fd9',
    '#e0b43a',
    '#3fae6a',
    '#9b59d0',
    '#e07b39',
    '#41b6c4',
    '#cfd3d6',
  ]
  interface Entry {
    car: Car
    model: ReturnType<typeof makeModel>
    fx: FxCar
    script: (t: number, car: Car) => Input
  }
  let entries: Entry[] = []
  function clearCars() {
    for (const e of entries) {
      world.removeRigidBody(e.car.body)
      e.model.root.removeFromParent()
    }
    entries = []
  }
  function addCar(
    i: number,
    id: VehicleId,
    x: number,
    z: number,
    yaw: number,
    script: Entry['script'],
  ) {
    const car = new Car(world, x, z, yaw, () => 'road', id)
    car.freeze = 0
    car.kit = {
      ...car.kit,
      nitro: i === 0 ? nitroPart : (['N01', 'N02', 'N03', 'N04'] as Part[])[i % 4],
      exhaust: i === 0 ? exhaustPart : 'X01',
    }
    car.installed = modifiers(car.kit)
    car.factors = modifiers(car.kit)
    const model = makeModel(paints[i % paints.length], id)
    model.applyKit(car.kit)
    scene.add(model.root)
    setComicShading(model.root, true, true)
    entries.push({ car, model, fx: fxCar(i, id), script })
  }
  const drive = (gas: number, turn: number, drift = false, boost = false, brake = 0): Input => ({
    ...idle(),
    gas,
    turn,
    drift,
    boost,
    brake,
  })
  function setup() {
    clearCars()
    vfx.clear()
    sim = phase = 0
    switch (scenario) {
      case 'drift':
        // Build speed, then hold a drift in a circle.
        addCar(0, vehicleId, -60, -40, 0, (t) => (t < 3 ? drive(1, 0) : drive(1, steer, true)))
        break
      case 'nitro':
        addCar(0, vehicleId, -2, -90, 0, (t, car) => {
          car.energy = 100
          return drive(1, 0, false, t > 1.5 && t % 4 < 2.6)
        })
        break
      case 'scrape':
        // Run up along the wall, then lean into it.
        addCar(0, vehicleId, 4.6, -55, 0, (t) => drive(1, t > 2.2 ? 0.3 : 0))
        break
      case 'light':
      case 'heavy': {
        const speed = scenario === 'light' ? 7 : 17
        addCar(0, vehicleId, 0, 0, Math.PI / 2, () => drive(0, 0))
        addCar(1, 'V01', -16 - speed * 0.4, 0.6, Math.PI / 2, (t, car) => {
          if (t < 0.05) car.body.setLinvel({ x: speed, y: 0, z: 0 }, true)
          return drive(t < 0.9 ? 0.6 : 0, 0)
        })
        break
      }
      case 'pack':
        // Eight cars drifting in staggered circles with nitro bursts.
        for (let i = 0; i < 8; i++) {
          const ids: VehicleId[] = ['V01', 'V02', 'V03']
          addCar(
            i,
            i ? ids[i % 3] : vehicleId,
            (i % 4) * 14 - 21,
            Math.floor(i / 4) * 30 - 40,
            0,
            (t, car) => {
              car.energy = 100
              const k = (t + i * 0.7) % 6
              return drive(1, k > 2 ? (i % 2 ? -1 : 1) * 0.8 : 0, k > 2.4, k > 1 && k < 2.2)
            },
          )
        }
        break
    }
    setNight(night)
  }
  function setNight(on: boolean) {
    night = on
    vfx.setNight(on)
    if (on) {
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
  }
  function tick() {
    phase += dt
    for (const e of entries) e.car.step(e.script(phase, e.car))
    world.step()
    sim += dt
    vfx.collect(
      world,
      entries.map((e) => e.car.body),
      sim,
    )
    // Loop the collision scenarios.
    if ((scenario === 'light' || scenario === 'heavy') && phase > 3.2) setup()
    if (scenario === 'scrape' && phase > 6) setup()
  }
  const target = new T.Vector3(),
    eye = new T.Vector3(),
    fwd = new T.Vector3()
  function placeCamera() {
    const lead = entries[0]
    if (!lead) return
    const p = lead.car.body.translation()
    target.set(p.x, p.y, p.z)
    if (scenario === 'light' || scenario === 'heavy') {
      eye.set(-4, 3.2, 9)
      camera.position.copy(eye)
      camera.lookAt(target.x - 1, 0.6, target.z)
      return
    }
    fwd.set(0, 0, 1).applyQuaternion(lead.car.body.rotation() as T.Quaternion)
    fwd.y = 0
    fwd.normalize()
    if (view === 'side')
      eye
        .copy(target)
        .addScaledVector(fwd, -3.5)
        .add(new T.Vector3(fwd.z, 0, -fwd.x).multiplyScalar(-6))
        .setY(target.y + 1.6)
    else if (view === 'top') eye.copy(target).add(new T.Vector3(0, 16, -0.01))
    else if (view === 'wall')
      eye
        .copy(target)
        .addScaledVector(fwd, -5)
        .add(new T.Vector3(fwd.z, 0, -fwd.x).multiplyScalar(2.4))
        .setY(target.y + 3.4)
    else if (view === 'low')
      eye
        .copy(target)
        .addScaledVector(fwd, -4.2)
        .setY(target.y + 0.9)
    else
      eye
        .copy(target)
        .addScaledVector(fwd, -6.5)
        .setY(target.y + 2.6)
    camera.position.lerp(eye, view === 'top' ? 1 : 0.2)
    camera.lookAt(target.x, target.y + 0.6, target.z)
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
  setup()

  const stats = { frameMs: 0, drawCalls: 0, triangles: 0, vfxMs: 0 }
  const frames: number[] = []
  let last = performance.now(),
    fxClock = 0
  /** Poses the models from physics and advances the effects by `seconds`. */
  function frame(seconds: number) {
    fxClock += seconds
    for (const e of entries) {
      const c = e.car,
        m = e.model
      m.applyKit(c.kit)
      m.root.position.copy(c.body.translation() as T.Vector3)
      m.root.quaternion.copy(c.body.rotation() as T.Quaternion)
      m.root.position.y -= c.config.com
      m.wheels.forEach((w, j) => {
        w.rotation.y = j < 2 ? c.angle : 0
        w.rotation.x += (c.speed / c.config.radius) * seconds
        w.position.y = c.config.radius + c.compression[j] - 0.024
      })
      fromCar(e.fx, c, m.root, 0)
    }
    placeCamera()
    camera.updateMatrixWorld()
    vfx.update(
      entries.map((e) => e.fx),
      camera,
      fxClock,
      seconds,
      enabled,
    )
  }
  renderer.setAnimationLoop((now) => {
    const ms = Math.max(0, now - last)
    last = now
    frames.push(ms)
    if (frames.length > 240) frames.shift()
    const seconds = paused ? 0 : Math.min(0.1, ms / 1000)
    if (!paused) clock.advance(seconds, tick)
    frame(seconds)
    renderer.info.reset()
    post.time = fxClock
    post.render(scene, camera)
    stats.drawCalls = renderer.info.render.calls
    stats.triangles = renderer.info.render.triangles
    stats.frameMs = stats.frameMs * 0.9 + ms * 0.1
    stats.vfxMs = stats.vfxMs * 0.9 + vfx.cpuMs * 0.1
    hud()
  })

  // ---------- Panel ----------
  const panel = document.querySelector('#panel')!
  const info = document.querySelector('#info')!
  const ref = document.querySelector<HTMLImageElement>('#reference')!
  function button(label: string, on: () => void, group?: string, active?: () => boolean) {
    const b = document.createElement('button')
    b.textContent = label
    b.onclick = () => {
      on()
      refreshButtons()
    }
    b.dataset.group = group ?? ''
    ;(b as HTMLButtonElement & { active?: () => boolean }).active = active
    panel.append(b)
    return b
  }
  function refreshButtons() {
    for (const b of panel.querySelectorAll('button'))
      b.classList.toggle('on', !!(b as HTMLButtonElement & { active?: () => boolean }).active?.())
  }
  const row = (text: string) => {
    const h = document.createElement('h3')
    h.textContent = text
    panel.append(h)
  }
  row('Scenario')
  for (const s of ['drift', 'nitro', 'scrape', 'light', 'heavy', 'pack'] as Scenario[])
    button(
      s,
      () => api.setScenario(s),
      'scenario',
      () => scenario === s,
    )
  row('Car / nitro / exhaust')
  for (const id of ['V01', 'V02', 'V03'] as VehicleId[])
    button(
      id,
      () => api.setVehicle(id),
      'car',
      () => vehicleId === id,
    )
  for (const n of ['N01', 'N02', 'N03', 'N04'] as Part[])
    button(
      n,
      () => api.setNitro(n),
      'nitro',
      () => nitroPart === n,
    )
  for (const x of ['X01', 'X02', 'X03', 'X04'] as Part[])
    button(
      x,
      () => api.setExhaust(x),
      'exhaust',
      () => exhaustPart === x,
    )
  row('Look')
  button(
    'night',
    () => setNight(!night),
    '',
    () => night,
  )
  button(
    'vfx',
    () => (enabled = !enabled),
    '',
    () => enabled,
  )
  button(
    'pause',
    () => (paused = !paused),
    '',
    () => paused,
  )
  for (const q of ['low', 'medium', 'high'] as const)
    button(
      q,
      () => api.setQuality(q),
      'q',
      () => vfx.quality.name === q,
    )
  for (const v of ['chase', 'side', 'wall', 'low', 'top'])
    button(
      v,
      () => (view = v),
      'view',
      () => view === v,
    )
  button(
    'blender preview',
    () => ref.classList.toggle('hidden'),
    '',
    () => !ref.classList.contains('hidden'),
  )
  refreshButtons()
  let hudAt = 0
  function hud() {
    if (performance.now() - hudAt < 250) return
    hudAt = performance.now()
    const s = vfx.stats(fxClock)
    info.textContent = `${scenario} ${vehicleId} ${nitroPart}(${nitroProfileFor(nitroPart).id}) ${exhaustPart} ${night ? 'night' : 'day'} q=${s.quality}
frame ${stats.frameMs.toFixed(1)} ms  vfx cpu ${stats.vfxMs.toFixed(2)} ms  draws ${stats.drawCalls}
smoke ${s.smoke}  sparks ${s.sparks} (bursts ${s.sparkBursts}, deduped ${s.sparkSuppressed})
marks ${s.skidLive} live / ${s.skidWritten} written, breaks ${s.skidBreaks}  flames ${s.flames}`
  }
  const previews: Record<Scenario, string> = {
    drift: 'smoke_preview.png',
    nitro: 'nitro_sheet.png',
    scrape: 'sparks_sheet.png',
    light: 'sparks_sheet.png',
    heavy: 'sparks_sheet.png',
    pack: 'smoke_sheet.png',
  }
  const api = {
    ready: true,
    setScenario(s: Scenario) {
      scenario = s
      ref.src = '/art-source/vfx/previews/' + previews[s]
      setup()
    },
    setVehicle(id: VehicleId) {
      vehicleId = id
      setup()
    },
    setNitro(p: Part) {
      nitroPart = p
      if (entries[0]) entries[0].car.kit = { ...entries[0].car.kit, nitro: p }
    },
    setExhaust(p: Part) {
      exhaustPart = p
      if (entries[0]) entries[0].car.kit = { ...entries[0].car.kit, exhaust: p }
    },
    setNight,
    setView(v: string) {
      view = v
    },
    setSteer(v: number) {
      steer = v
    },
    setQuality(q: keyof typeof vfxQuality) {
      vfx.setQuality(vfxQuality[q])
    },
    setEnabled(on: boolean) {
      enabled = on
    },
    setPaused(on: boolean) {
      paused = on
    },
    /** Steps the simulation by a fixed number of seconds (deterministic stills). */
    advance(seconds: number) {
      let left = seconds
      while (left > 1e-6) {
        const s = Math.min(1 / 60, left)
        tick()
        frame(s)
        left -= s
      }
    },
    showReference(on: boolean) {
      ref.classList.toggle('hidden', !on)
    },
    stats: () => {
      const c = entries[0]?.car
      const lead = c
        ? {
            speed: +c.speed.toFixed(1),
            slip: +((c.slip * 180) / Math.PI).toFixed(0),
            drift: +c.drift.toFixed(2),
            rearSlip: +c.wheelSlip[2].toFixed(1),
            boosting: c.boosting,
          }
        : null
      return { ...stats, ...vfx.stats(fxClock), lead, frames: [...frames] }
    },
    restart: setup,
    /** Fires one spark burst at a point (debug / capture). */
    spark(kind: 'scrape' | 'light' | 'heavy', x: number, y: number, z: number) {
      vfx.sparks.offer(
        {
          kind,
          point: new T.Vector3(x, y, z),
          normal: new T.Vector3(-1, 0, 0),
          tangent: new T.Vector3(0, 0, 12),
          carry: new T.Vector3(),
          severity: 5,
          pair: 'debug' + Math.random(),
        },
        sim,
      )
    },
    camera,
  }
  ref.src = '/art-source/vfx/previews/' + previews[scenario]
  Object.assign(window, { vfxLab: api })
}
boot()
