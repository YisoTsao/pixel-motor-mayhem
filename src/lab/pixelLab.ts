// PixelEnvironmentLab (lab.html?track=pinewood|harbor|caldera|moonlit): a 3D course
// world (M11–M13), the real V01
// car and the shared pixel pipeline on one page, for art review. Four render
// modes from the same camera:
//   original   full resolution, flat tile colours, smooth Lambert
//   texture    full resolution, pixel atlas (nearest), smooth Lambert
//   pixelated  low-res render target + atlas, smooth Lambert, no ink
//   comic      low-res + atlas + cel bands + ink outlines + comic sky
// Parameters: pixel resolution, texture density, toon steps, outline width,
// fog distance, shadow intensity, colour saturation and halftone.
// window.lab drives it from tools/world-capture.mjs.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Car, createWorld, dt, idle } from '../physics'
import { heading, line, profileAt, elevation, route, trackSurface, spacing, trackId, tracks } from '../track'
import { loadModel } from '../model'
import { readInput } from '../input'
import { PixelPost } from '../post'
import { installComicShading, setComicShading, setToonSteps } from '../comic'
import { Backdrop } from '../backdrop'
import { atlasUniforms, loadAtlas, setAtlasFilter } from '../world/atlas'
import { loadKit } from '../world/kit'
import { loadBake } from '../world/bake'
import { worldLook, worldScenery } from '../world/scenery'
import { sections, site, siteId } from '../world/layout'
import { pixelModes, type PixelModeName } from '../pixelPipeline'

type RenderMode = 'original' | 'texture' | 'pixelated' | 'comic'
interface Params {
  pixelHeight: number
  textureDensity: number
  toonSteps: number
  outlineWidth: number
  fogDistance: number
  shadowIntensity: number
  saturation: number
  halftone: number
}

const query = new URLSearchParams(location.search)
const canvas = document.querySelector('canvas')!
const panel = document.querySelector<HTMLElement>('#panel')!

async function boot() {
  const [, makeModel] = await Promise.all([R.init(), loadModel(), loadAtlas(), loadKit(siteId), loadBake(siteId)])
  installComicShading()
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.info.autoReset = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.BasicShadowMap
  const post = new PixelPost(renderer)
  post.skyTop.set(worldLook.skyTop)
  post.skyHorizon.set(worldLook.skyHorizon)
  const scene = new T.Scene()
  const hemi = new T.HemisphereLight('#fff2d7', '#a9aa93', 2.05)
  const sun = new T.DirectionalLight('#ffe5bd', 2.05)
  const sunOffset = new T.Vector3(-40, 72, 36).normalize().multiplyScalar(90)
  scene.add(hemi, sun, sun.target)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 240 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.04
  // Night courses (M14): the same moonlight rig as the game.
  if (site.night) {
    hemi.color.set(site.night.hemisphere[0])
    hemi.groundColor.set(site.night.hemisphere[1])
    hemi.intensity = site.night.hemisphere[2]
    sun.color.set(site.night.moon[0])
    sun.intensity = site.night.moon[1]
    sunOffset.fromArray(site.night.direction ?? [-34, 70, -60]).normalize().multiplyScalar(90)
    post.sunDir.copy(sunOffset).normalize()
    post.skyMode = site.night.sky ?? 'moon'
  }
  const world = createWorld()
  const t0 = performance.now()
  const pine = worldScenery(scene, world)
  const buildMs = performance.now() - t0
  const backdrop = new Backdrop(trackId)
  scene.add(backdrop.group)
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.userData.noShadow) return
    o.castShadow = !o.userData.receiveOnly
    o.receiveShadow = true
  })
  // The real V01 car on the course (physics body so it can also be driven).
  const car = new Car(world, 0, 0, 0, trackSurface, 'V01')
  const model = makeModel('#d94b3d', 'V01')
  scene.add(model.root)
  model.root.traverse((o) => {
    if (o instanceof T.Mesh && !o.userData.noShadow) o.castShadow = o.receiveShadow = true
  })
  const camera = new T.PerspectiveCamera(53, 1, 0.12, 4200)

  // ------------------------------------------------------------ presets
  // Each preset parks the car on the road and frames it like the chase view,
  // so environment pixels are judged against the car's pixels.
  interface Preset {
    name: string
    index: number
    back: number
    up: number
    side: number
    ahead: number
    /** Fixed camera [x, y, z] and target, for views away from the road. */
    eye?: [number, number, number]
    target?: [number, number, number]
    /** Chase-style camera that looks at a fixed point instead of ahead. */
    look?: [number, number, number]
  }
  const fixed = (name: string, index: number, eye: Preset['eye'], target: Preset['target']): Preset => ({
    name,
    index,
    back: 0,
    up: 0,
    side: 0,
    ahead: 0,
    eye,
    target,
  })
  const at = (k: number, plus: number) => (sections[k].start + plus) % line.length
  // Site extras: the master shot first, then the landmark views.
  const extras: Record<typeof siteId, Preset[]> = {
    pinewood: [
      { name: 'Master: hairpin cliffs', index: at(2, 22), back: 12, up: 5, side: 3, ahead: 10 },
      { name: 'Summit view down valley', index: at(4, 13), back: -4, up: 7, side: 16, ahead: 0, look: [40, 10, 220] },
      { name: 'Bridge from below', index: at(3, 17), back: -50, up: -18, side: 60, ahead: 0 },
      fixed('Overview', 0, [40, 520, 760], [10, 20, -90]),
      fixed('Waterfall from the bridge', at(3, 17), [-24, 72, -206], [-50, 52, -292]),
      fixed('Village and lake', 281, [150, 46, 330], [20, 8, 170]),
    ],
    harbor: [
      fixed('Master: poster view', 0, [170, 210, 560], [150, 0, -130]),
      { name: 'Bridge crossing', index: at(3, 30), back: 12, up: 5, side: 3, ahead: 10 },
      fixed('Docks and cranes', at(1, 30), [-95, 26, 40], [-10, 14, -120]),
      fixed('Container close-up', at(1, 20), [-70, 7, 128], [-26, 2, 62]),
      fixed('Lighthouse headland', at(4, 10), [330, 80, -560], [455, 30, -420]),
      fixed('Seawall and tetrapods', at(6, 10), [585, 22, 120], [500, 4, 20]),
      fixed('Overview', 0, [80, 680, 820], [80, 0, -100]),
    ],
    caldera: [
      fixed('Master: poster view', 0, [-40, 330, 640], [20, 60, -380]),
      { name: 'Rope bridge', index: at(3, 8), back: 12, up: 5, side: -3, ahead: 10 },
      { name: 'Rope bridge from below', index: at(3, 13), back: -40, up: -16, side: 55, ahead: 0 },
      fixed('Into the crater', at(4, 12), [70, 120, -320], [168, 44, -455]),
      fixed('Temple ruins', at(5, 6), [330, 75, -250], [392, 22, -392]),
      fixed('Waterfall', at(1, 22), [-720, 34, 70], [-596, 14, 44]),
      fixed('Overview', 0, [0, 950, 980], [0, 0, -260]),
    ],
    fjord: [fixed('Northern shore', 0, [-510, 305, -215], [-160, 200, -320])],
    moonlit: [
      fixed('Master: hairpin ladder', at(2, 30), [-60, 150, -40], [-260, 60, 10]),
      { name: 'Hairpin ladder', index: at(2, 14), back: 12, up: 5, side: 3, ahead: 10 },
      fixed('Lake torii', 0, [-120, 104, -230], [-150, 100, -300]),
      fixed('Onsen town', at(5, 6), [250, 40, 210], [250, 24, 290]),
      fixed('Gorge bridge from below', at(4, 4), [100, 30, 200], [66, 28, 240]),
      fixed('Overview', 0, [100, 900, 900], [60, 0, -40]),
    ],
  }
  const presets: Preset[] = [
    ...sections.map((s) => ({
      name: s.id + ' ' + s.name,
      // Section 1 is framed on the pit straight just before the start line.
      index: s.id === 1 ? 281 : (s.start + 6) % line.length,
      back: 9,
      up: 3.3,
      side: 0,
      ahead: 12,
    })),
    ...extras[siteId],
  ]
  let preset = presets.find((p) => p.name.startsWith(query.get('preset') ?? '')) ?? presets[8]
  const park = (index: number) => {
    const p = line[index]
    car.reset(p.x, p.z, heading(index), profileAt(elevation, index))
    car.freeze = 0
    for (let k = 0; k < 40; k++) {
      car.step(idle())
      world.step()
    }
  }
  function frame(p: Preset) {
    if (p.eye && p.target) {
      camera.position.set(...p.eye)
      camera.lookAt(...p.target)
      return
    }
    const s = p.index,
      u = s / line.length,
      at = route.getPointAt(u),
      f = route.getTangentAt(u),
      right = new T.Vector3(f.z, 0, -f.x).normalize()
    const y = profileAt(elevation, s)
    camera.position
      .set(at.x, y, at.z)
      .addScaledVector(f, -p.back)
      .addScaledVector(right, p.side)
      .add(new T.Vector3(0, p.up + 1.2, 0))
    const look = new T.Vector3(at.x, y + 1.2, at.z).addScaledVector(f, p.ahead)
    if (p.look) look.set(...p.look)
    camera.lookAt(look)
  }

  // ------------------------------------------------------------ pipeline
  let mode: RenderMode = (query.get('mode') as RenderMode) ?? 'comic'
  let quality: PixelModeName = (query.get('quality') as PixelModeName) ?? 'comic'
  const params: Params = {
    pixelHeight: pixelModes[quality].height,
    textureDensity: 1,
    toonSteps: 3,
    outlineWidth: 1,
    fogDistance: 1400,
    shadowIntensity: 1,
    saturation: 1.18,
    halftone: 0,
  }
  function apply() {
    const pixel = mode === 'pixelated' || mode === 'comic'
    const w = innerWidth,
      h = innerHeight
    const s = pixel ? Math.min(1, params.pixelHeight / h) : 1
    renderer.setPixelRatio(1)
    renderer.setSize(Math.round(w * s), Math.round(h * s), false)
    post.resize(Math.round(w * s), Math.round(h * s))
    canvas.classList.toggle('pixel', pixel)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    post.enabled = pixel
    post.comic = mode === 'comic'
    post.outlineWidth = mode === 'comic' ? params.outlineWidth : 0
    post.saturation = params.saturation
    post.halftone = mode === 'comic' ? params.halftone : 0
    const comicShade = mode === 'comic'
    setComicShading(scene, comicShade)
    setToonSteps(scene, comicShade && params.toonSteps !== 3 ? params.toonSteps : null)
    atlasUniforms.pwTextured.value = mode === 'original' ? 0 : 1
    atlasUniforms.pwDensity.value = params.textureDensity
    setAtlasFilter(mode !== 'original')
    // Exponential fog reaching ~90 % at the fog distance.
    const fogDistance = preset?.name === 'Overview' ? Math.max(params.fogDistance, 4000) : params.fogDistance
    ;(scene.fog as T.FogExp2).density = 2.3 / fogDistance / (comicShade ? 1.6 : 1)
    sun.shadow.intensity = params.shadowIntensity
    renderPanel()
  }

  // ------------------------------------------------------------ driving
  const keys = new Set<string>()
  let driving = query.has('drive')
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return
    keys.add(e.code)
    if (e.code === 'KeyH') panel.classList.toggle('hidden')
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
  const chase = { pos: new T.Vector3(), look: new T.Vector3() }

  // ------------------------------------------------------------ panel
  function renderPanel() {
    const btn = (label: string, on: boolean, fn: () => void) => {
      const b = document.createElement('button')
      b.textContent = label
      b.setAttribute('aria-pressed', String(on))
      b.onclick = () => {
        fn()
        apply()
      }
      return b
    }
    const slider = (label: string, key: keyof Params, min: number, max: number, step: number) => {
      const l = document.createElement('label')
      const v = document.createElement('span')
      v.textContent = String(params[key])
      const input = document.createElement('input')
      Object.assign(input, { type: 'range', min, max, step, value: String(params[key]) })
      input.oninput = () => {
        params[key] = Number(input.value)
        v.textContent = input.value
        apply()
      }
      l.append(label, v, input)
      return l
    }
    const group = (title: string, ...children: HTMLElement[]) => {
      const f = document.createElement('fieldset')
      const legend = document.createElement('legend')
      legend.textContent = title
      f.append(legend, ...children)
      return f
    }
    panel.replaceChildren()
    const h = document.createElement('h1')
    h.textContent = 'PIXEL ENVIRONMENT LAB · ' + tracks[trackId].code
    panel.append(
      h,
      group(
        'Render',
        ...(['original', 'texture', 'pixelated', 'comic'] as RenderMode[]).map((m) =>
          btn({ original: 'Original', texture: '3D Pixel Texture', pixelated: 'Pixelated 3D', comic: 'Pixel Comic 3D' }[m], mode === m, () => (mode = m)),
        ),
      ),
      group(
        'Quality',
        ...(Object.keys(pixelModes) as PixelModeName[]).map((q) =>
          btn(pixelModes[q].label + ' ' + pixelModes[q].height + 'p', quality === q, () => {
            quality = q
            params.pixelHeight = pixelModes[q].height
          }),
        ),
      ),
      group(
        'Parameters',
        slider('Pixel resolution (rows)', 'pixelHeight', 144, 720, 2),
        slider('Texture density', 'textureDensity', 0.5, 2, 0.25),
        slider('Toon steps', 'toonSteps', 2, 6, 1),
        slider('Outline width (px)', 'outlineWidth', 0, 2, 1),
        slider('Fog distance (m)', 'fogDistance', 300, 3000, 50),
        slider('Shadow intensity', 'shadowIntensity', 0, 1, 0.05),
        slider('Colour saturation', 'saturation', 0.8, 1.6, 0.02),
        slider('Halftone', 'halftone', 0, 1, 0.1),
      ),
      group(
        'Camera',
        ...presets.map((p) => btn(p.name, p === preset && !driving, () => setPreset(p.name))),
        btn(driving ? 'Driving (WASD)' : 'Drive', driving, () => {
          driving = !driving
        }),
      ),
    )
    const stats = document.createElement('div')
    stats.id = 'stats'
    panel.append(stats)
  }
  function setPreset(name: string) {
    preset = presets.find((p) => p.name.startsWith(name)) ?? preset
    driving = false
    if (preset.name !== 'Overview') park(preset.index)
    frame(preset)
    apply()
  }

  // ------------------------------------------------------------ loop
  addEventListener('resize', apply)
  apply()
  setPreset(preset.name)
  let last = performance.now(),
    acc = 0
  const fps = { sum: 0, count: 0, avg: 0 }
  const samples: number[] = []
  const lab = {
    ready: false,
    buildMs,
    stats: pine.stats,
    baked: pine.baked,
    site: siteId,
    presets: presets.map((p) => p.name),
    setMode(m: RenderMode) {
      mode = m
      apply()
    },
    setQuality(q: PixelModeName) {
      quality = q
      params.pixelHeight = pixelModes[q].height
      apply()
    },
    set(key: keyof Params, value: number) {
      params[key] = value
      apply()
    },
    setPreset,
    drive(on: boolean) {
      driving = on
    },
    /** Frame times over the last `ms` of real rendering. */
    async measure(ms = 3000) {
      samples.length = 0
      await new Promise((r) => setTimeout(r, ms))
      const sorted = [...samples].sort((a, b) => a - b)
      return {
        frames: sorted.length,
        avgMs: +(sorted.reduce((a, b) => a + b, 0) / Math.max(1, sorted.length)).toFixed(2),
        p95Ms: +(sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(2),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        size: [canvas.width, canvas.height],
        programs: renderer.info.programs?.length ?? 0,
      }
    },
  }
  ;(window as unknown as { lab: typeof lab }).lab = lab
  renderer.setAnimationLoop(() => {
    const now = performance.now(),
      frameMs = now - last
    last = now
    samples.push(frameMs)
    if (driving) {
      acc += Math.min(0.1, frameMs / 1000)
      while (acc >= dt) {
        car.step(readInput(keys, false))
        world.step()
        acc -= dt
      }
      const p = car.body.translation(),
        q = new T.Quaternion().copy(car.body.rotation()),
        f = new T.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize()
      const want = new T.Vector3(p.x, p.y, p.z).addScaledVector(f, -7.5).add(new T.Vector3(0, 2.8, 0))
      chase.pos.lerp(want, chase.pos.lengthSq() ? Math.min(1, frameMs / 120) : 1)
      chase.look.set(p.x, p.y + 1.1, p.z).addScaledVector(f, 6)
      camera.position.copy(chase.pos)
      camera.lookAt(chase.look)
    }
    const b = car.body.translation()
    model.root.position.set(b.x, b.y - car.config.com, b.z)
    model.root.quaternion.copy(car.body.rotation())
    model.wheels.forEach((w, j) => (w.position.y = car.config.radius + car.compression[j] - 0.024))
    const focus = new T.Vector3(b.x, b.y, b.z)
    const texel = 80 / 2048
    sun.target.position.set(Math.round(focus.x / texel) * texel, focus.y, Math.round(focus.z / texel) * texel)
    sun.position.copy(sun.target.position).add(sunOffset)
    pine.update(camera, frameMs / 1000)
    backdrop.update(camera)
    renderer.info.reset()
    post.time = now / 1000
    post.render(scene, camera)
    fps.sum += frameMs
    fps.count++
    if (fps.sum > 500) {
      fps.avg = fps.sum / fps.count
      fps.sum = fps.count = 0
      const el = document.querySelector('#stats')
      if (el)
        el.textContent =
          `${mode} · ${canvas.width}×${canvas.height}\n` +
          `frame ${fps.avg.toFixed(1)} ms · ${renderer.info.render.calls} draws\n` +
          `${(renderer.info.render.triangles / 1000).toFixed(0)}k tris · speed ${(car.speed * 3.6).toFixed(0)} km/h\n` +
          `trees ${pine.stats.trees} · build ${buildMs.toFixed(0)} ms${pine.baked ? ' (baked)' : ''}\n` +
          `lap ${(line.length * spacing).toFixed(0)} m`
    }
    lab.ready = true
  })
}
boot().catch((error) => {
  panel.textContent = 'Lab failed to start: ' + String(error)
  console.error(error)
})
