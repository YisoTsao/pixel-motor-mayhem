import './style.css'
import './clubUI.css'
import './mobileUI.css'
import './density.css'
import './simpleUI.css'
import './americanUI.css'
import './textFit.css'
import { clubMark, confirmPurchase, courseImage, courseMap, raceTime } from './clubUI'
import { GarageViewer } from './garageViewer'
import partThumbnails from '../public/assets/parts/catalogue.json'
import { settingsPanel } from './settings'
import { icon, type IconName } from './icons'
import { Backdrop } from './backdrop'
import { t, setLang, detectLang, lang } from './i18n'
import { LabRecording } from './telemetry'
import {
  readProfile,
  saveProfile,
  award,
  lastAward,
  equip,
  equip2,
  finishes,
  paints,
  challenges,
  claim,
  fitPart,
  kitFor,
  partPrice,
  selectVehicle,
  vehiclePrices,
} from './profile'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Clock, Car, createWorld, dt, idle } from './physics'
import { chassisOf, gridVehicle, playableVehicles, vehicle, vehicleIds, type VehicleId } from './vehicles'
import { mountTouchPad, readKeyboard, TouchInput } from './input'
import { combine, readGamepad, readPadShoulders, SteerFilter, steerShapeDefaults, toPhysics } from './vehicleInput'
import { CameraRig, cameraProfiles, View } from './camera'
import { drawMinimap } from './hud'
import {
  motorville,
  circuit,
  world3d,
  touring,
  trackId,
  tracks,
  visibleTrackIds,
  coursePreview,
  type TrackId,
  roadHeight,
  bounds,
  circuitSky,
  route,
  line,
  heading,
  nearby,
  trackSurface,
  pitEntry,
  pitExit,
  raceLaps,
  sprint,
  hidden,
} from './track'
import { drawParts, effectLines, parts, stock, modifiers, slots, partsIn, performanceSlots, type Part, type Slot } from './parts'
import { fits } from './partsV2'
import type { Kit } from './profile'
import { compareRaceOrder, Entry, racePlace } from './race'
import { updateDraft } from './drafting'
import { platform } from './platform'
import { Feedback } from './feedback'
import { DrivingEffects } from './effects'
import { fromCar, fxCar } from './vfx/types'
import { vfxQualityFor } from './vfx/profiles'
import { PixelPost } from './post'
import { bootDone, bootFailed, bootStage, reserve, track } from './bootProgress'
import { DashFx, installComicShading, setComicShading } from './comic'
import { AutoQuality, tier as tierNamed, type Tier } from './quality'
import { readPrefs, storePrefs } from './preferences'
import { CheckpointRush } from './checkpoints'
import { Crown, crownStart, crownGrid } from './crown'
import { labOrigin, setupFixtures } from './fixtures'
import { showroom } from './showroom'
import { carnivalFrame } from './carnivalSet'
import { contactShadow, useContactShadow } from './contactShadow'
import { hideBakedSets, loadFairgrounds } from './baked'
import { factoryNear, factoryReady, loadNatureKit, setFactoryKit } from './natureKit'
import { loadModel, cockpit, lodFor, poseWheels, type CarModel } from './model'
import { worldFrame } from './world/frame'
import { applyDensity } from './uiDensity'

const ui = document.querySelector<HTMLElement>('#ui')!
/**
 * Loads the env atlas and factory kit for M01 and registers the factory
 * trees with the nature kit. Failures leave the voxel kit in place.
 */
let motorvilleFactory:
  | {
      kit: typeof import('./world/kit')
      items: { name: string; parent: T.Object3D; local: T.Matrix4; farOnly: boolean }[]
      geometry: (name: string, lod: 'near' | 'far') => T.BufferGeometry
    }
  | undefined
async function loadMotorvilleLibrary() {
  try {
    const [atlas, kit] = await Promise.all([import('./world/atlas'), import('./world/kit')])
    if (atlas.atlasVariant() === 'legacy') return
    await Promise.all([atlas.loadAtlas(), kit.loadKit('env-factory')])
    // Far LODs are authored narrower / taller than the near mesh: fit them
    // to the near bounds so the swap does not change the silhouette size.
    const fitted = new Map<string, T.BufferGeometry>()
    const fit = (name: string, lod: 'near' | 'far') => {
      if (!kit.hasKit(name)) return undefined
      if (lod === 'near' || !kit.hasKit(name + '_lod')) return kit.kitGeometry(name)
      let g = fitted.get(name)
      if (!g) {
        const near = kit.kitGeometry(name),
          far = kit.kitGeometry(name + '_lod').clone()
        near.computeBoundingBox()
        far.computeBoundingBox()
        const a = near.boundingBox!.getSize(new T.Vector3()),
          b = far.boundingBox!.getSize(new T.Vector3())
        far.scale(a.x / b.x, a.y / b.y, a.z / b.z)
        fitted.set(name, (g = far))
      }
      return g
    }
    motorvilleFactory = { kit, items: [], geometry: (name, lod) => fit(name, lod)! }
    const items = motorvilleFactory.items
    setFactoryKit({
      place: (name, parent, local, farOnly) => items.push({ name, parent, local, farOnly }),
      geometry: fit,
      // Camera distance for the near meshes: desktop (hi atlas) 60 m,
      // touch / low tier 36 m.
      nearDistance: atlas.atlasKind() === 'hi' ? 60 : 36,
    })
  } catch (error) {
    console.warn('Motorville material library unavailable; using the voxel kit', error)
  }
}
/**
 * Lets the browser paint the loader before a long synchronous step. A timer
 * backs up the frame: background tabs get no animation frames, and boot
 * must not stall there.
 */
const yieldFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve())
    setTimeout(resolve, 50)
  })
async function boot() {
  // First-load progress bar (bootProgress.ts): the downloads below carry
  // weights by size; scenery building and the first frames are reserved.
  const sceneryDone = reserve(3),
    gridDone = reserve(2)
  bootStage('engine')
  bootStage('cars')
  // QA (Vehicle Expansion V2.0): `?labCar=V05` races a lab car that is not in
  // car select yet. Only for this session; the saved profile keeps its car.
  const labParam = new URLSearchParams(location.search).get('labCar') as VehicleId | null
  const labCar = labParam && vehicleIds.includes(labParam) ? labParam : undefined
  const platformReady = track(platform.init(), 1)
  const [, model, fairgrounds] = await Promise.all([
    track(R.init(), 2),
    track(loadModel(labCar ? [...playableVehicles(), labCar] : undefined), 3),
    track(motorville ? loadFairgrounds() : Promise.resolve(new T.Group()), motorville ? 4 : 0),
    track(loadNatureKit(), 1),
    platformReady,
    // M11–M13 build their world from the pixel atlas, the site's Blender
    // kit and its baked terrain and scatter.
    track(
      world3d
        ? import('./world/kit').then(async (kit) => {
            bootStage('track')
            const [{ loadAtlas }, { loadBake }] = await Promise.all([import('./world/atlas'), import('./world/bake')])
            await Promise.all([
              track(platformReady.then(() => loadAtlas()), 2),
              track(kit.loadKit(trackId), 2),
              track(loadBake(trackId), 3),
            ])
          })
        : undefined,
      world3d ? 1 : 0,
    ),
    // Environment Art V7 (M01): material library atlas and factory trees,
    // except in the pixel picture, which keeps the voxel kit and flat ground.
    track(motorville ? platformReady.then(loadMotorvilleLibrary) : undefined, motorville ? 3 : 0),
  ])
  bootStage('scenery')
  await yieldFrame()
  if (motorville) {
    const baked = fairgrounds.getObjectByName('fairgrounds-baked')
    if (baked instanceof T.Mesh && Array.isArray(baked.material)) {
      const { libraryGround, libraryReady } = await import('./world/libraryGround')
      if (libraryReady()) libraryGround(baked.material[0] as T.MeshLambertMaterial)
    }
  }
  const renderer = new T.WebGLRenderer({
    canvas: document.querySelector('canvas')!,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  })
  // Draw calls are summed over the scene and the post pass each frame.
  renderer.info.autoReset = false
  const post = new PixelPost(renderer)
  // Pixel Comic is the default art style; `?comicLab` adds an in-race A/B
  // button that switches the look without saving it.
  installComicShading()
  const comicLab = new URLSearchParams(location.search).has('comicLab')
  const autopilot = new URLSearchParams(location.search).has('autopilot')
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const dash = new DashFx(document.querySelector('canvas')!)
  const scene = new T.Scene()
  scene.background = new T.Color('#a8d7dd')
  scene.fog = new T.FogExp2('#c0d6c5', 0.0037)
  const hemisphere = new T.HemisphereLight('#fff2d7', '#a9aa93', 2.05)
  scene.add(hemisphere)
  const sun = new T.DirectionalLight('#ffe5bd', 2.05)
  const sunOffset = new T.Vector3(-40, 72, 36).normalize().multiplyScalar(90)
  sun.position.copy(sunOffset)
  scene.add(sun, sun.target)
  if (motorville) {
    // Carnival daylight (2026-12-14): a clear, sunny noon over Motorville,
    // a warmer sun and a light blue haze instead of the green one.
    ;(scene.fog as T.FogExp2).color.set('#cfe6f0')
    scene.background = new T.Color('#9fd3ee')
    sun.color.set('#fff0cf')
    sun.intensity = 2.3
    hemisphere.color.set('#fff6e2')
  }
  // Shadows around the camera focus: crisp in the pixel picture, soft in the
  // hybrid one (applyShadows picks the type); see quality.ts for sizes.
  renderer.shadowMap.type = T.PCFShadowMap
  const span = 34
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 200 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.04
  scene.add(fairgrounds)
  const garageScene = new T.Scene()
  // Bright daylight garage (2026-12-14, user mock-up): warm sky fill, a
  // sunny key and a cool fill keep the room light and airy.
  garageScene.background = new T.Color('#f3e4c8')
  garageScene.add(new T.HemisphereLight('#fff6e4', '#b9ab92', 2.2))
  const [keyLight] = (
    [
      ['#fff1cf', 2.15, -5, 7, 5],
      ['#e8f5ff', 1.3, 3, 4, -4],
      ['#ffe2b0', 0.8, -8, 5, -2],
    ] as const
  ).map(([color, intensity, x, y, z]) => {
    const light = new T.DirectionalLight(color, intensity)
    light.position.set(x, y, z)
    garageScene.add(light, light.target)
    return light
  })
  // Studio garage: key-light shadows, a soft contact shadow and ambient
  // occlusion, on the tiers with real shadows (high, standard).
  // `?flatGarage` turns all three off for A/B comparison.
  const studio = !new URLSearchParams(location.search).has('flatGarage')
  const studioLook = () => studio && currentTier().shadow > 0
  // The key light casts tight pixel shadows around the turntable only.
  const keyOffset = keyLight.position.clone()
  keyLight.shadow.mapSize.set(1024, 1024)
  Object.assign(keyLight.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 20 })
  keyLight.shadow.camera.updateProjectionMatrix()
  keyLight.shadow.bias = -0.0005
  keyLight.shadow.normalBias = 0.02
  const stage = showroom(garageScene)
  stage.position.set(0, 0, 0)
  const viewer = new GarageViewer()
  const wireframe = new URLSearchParams(location.search).has('vehicleWire')
  /**
   * Club page frame shared by home, garage and shop (mobile UI V3, 2026-12-07):
   * a top bar, the 3D stage (the viewer frames the car inside it), a scrolling
   * sheet and a fixed action bar. CSS places the stage above the sheet on
   * portrait phones and beside the panel in landscape and on desktop.
   */
  function shell(kind: string) {
    document.body.classList.remove('showcase')
    ui.innerHTML =
      '<section class="poster club-panel shell ' + kind + '"><header class="shell-top"></header><div class="stage"></div><div class="sheet"></div><footer class="actions"></footer></section>'
    const section = ui.querySelector<HTMLElement>('section')!
    return {
      section,
      top: section.querySelector<HTMLElement>('.shell-top')!,
      stage: section.querySelector<HTMLElement>('.stage')!,
      sheet: section.querySelector<HTMLElement>('.sheet')!,
      actions: section.querySelector<HTMLElement>('.actions')!,
    }
  }
  /** Token balance chip for the top bar. */
  function walletChip() {
    const chip = document.createElement('span')
    chip.className = 'wallet-chip'
    chip.textContent = String(profile.tokens)
    chip.setAttribute('aria-label', t('Balance {n}', { n: profile.tokens }))
    return chip
  }
  function mountViewer(section: HTMLElement, label: string, interactive: boolean) {
    const region = document.createElement('aside')
    region.className = 'club-viewer'
    const plate = document.createElement('b')
    plate.textContent = label
    region.append(plate)
    viewer.attach(region, renderer.domElement, interactive, display.lights ? () => {
      if (!display.lights) return false
      const on = !display.lights.visible
      // Pop-up lamp cars open and close their pods with the lights.
      if (display.setLamps) display.setLamps(on)
      else display.lights.visible = on
      return on
    } : undefined)
    section.append(region)
  }
  const world = createWorld()
  const rig = new CameraRig(world)
  // Night courses (M14): moonlight replaces the sun, and the player's car
  // gets a headlight beam (the only real extra light; lamps and windows are
  // self-lit tiles and additive light pools).
  let nightRig: import('./world/nightProfile').NightRig | undefined
  let shotOverride:
    | { eye: [number, number, number]; target: [number, number, number]; fov?: number; backdrop?: boolean; fog?: number }
    | undefined
  let baseFog = 0
  let headBeam: T.SpotLight | undefined,
    beamDecal: T.Mesh | undefined
  if (world3d) {
    const { worldScenery } = await import('./world/scenery')
    const { site } = await import('./world/layout')
    worldScenery(scene, world)
    if (site.night) {
      const { hemisphere: [skyColour, groundColour, ambient], moon: [moonColour, moonlight], headlights } = site.night
      hemisphere.color.set(skyColour)
      hemisphere.groundColor.set(groundColour)
      hemisphere.intensity = ambient
      sun.color.set(moonColour)
      sun.intensity = moonlight
      sunOffset.fromArray(site.night.direction ?? [-34, 70, -60]).normalize().multiplyScalar(90)
      post.sunDir.copy(sunOffset).normalize()
      post.skyMode = site.night.sky ?? 'moon'
      // Night Environment Rendering Profile (world/nightProfile.ts):
      // desktop or mobile budget for real lights, reflections and fog.
      const { NightRig, nightProfile } = await import('./world/nightProfile')
      const profile = nightProfile()
      nightRig = new NightRig(scene, profile, site.night.sky ? headlights / 1.3 : 0)
      if (headlights > 0) {
        if (profile.headlightSpot) {
          headBeam = new T.SpotLight('#ffe7b8', 34 * headlights, 90, 0.5, 0.55, 1)
          headBeam.castShadow = false
          scene.add(headBeam, headBeam.target)
        }
        // The beam on the road: the cel bands leave a grazing spot light
        // almost black on asphalt, so the road gets an additive light cone.
        if (!nightRig.projectedBeam) beamDecal = headlightDecal(headlights * profile.beam)
        if (beamDecal) scene.add(beamDecal)
      }
    }
    // Summits and cliffs look across the whole map: see further, and keep depth
    // precision for the road over the terrain at that range.
    rig.camera.far = 4200
    rig.camera.near = 0.12
    rig.camera.updateProjectionMatrix()
  } else setupFixtures(scene, world)
  if (!world3d) {
    // Trackside furniture and far-field set pieces on every course.
    const { dressTrack } = await import('./props')
    dressTrack(scene, world)
  }
  sceneryDone()
  bootStage('grid')
  await yieldFrame()
  // M01 factory props (Environment Art V7): one instanced proximity scatter.
  let fairScatter: import('./world/kit').ProximityScatter | undefined
  if (motorville && motorvilleFactory && factoryReady()) {
    const { kit, items, geometry } = motorvilleFactory
    // dressTrack's batch() refreshed every group's matrixWorld last (after the
    // hills lifted the far props), so it holds the final transform.
    const placed = items.map(({ name, parent, local, farOnly }) => ({
      name,
      farOnly,
      matrix: new T.Matrix4().multiplyMatrices(parent.matrixWorld, local),
    }))
    fairScatter = new kit.ProximityScatter(placed, geometry, factoryNear())
    scene.add(fairScatter.group)
    // fairgroundArt.ts placed the factory diner and grandstand.
    hideBakedSets(fairgrounds, ['diner', 'grandstand'])
  }
  const backdrop = new Backdrop(trackId, motorville && factoryReady())
  scene.add(backdrop.group)
  const profile = readProfile()
  if (labCar) profile.vehicle = labCar
  let eventId = '',
    firstFinish = 0
  const colors = [
    paints[profile.paint],
    '#d89f46',
    '#457e82',
    '#587b54',
    '#865d75',
    '#ded1ae',
    '#9580a6',
    '#3f7793',
  ]
  const names = ['You', 'Penny', 'Axle', 'Dot', 'Lucky', 'Red', 'Mabel', 'Sparks']
  /** Second paint of a two-tone V2.0 car (undefined: factory colour). */
  const secondPaint = (id: VehicleId) => {
    const i = profile.paint2By[id]
    return i ? paints[i] : undefined
  }
  const models = colors.map((color, i) => {
    // Bots switch detail with camera distance (Phase 9); the player stays at LOD0.
    const m = model(color, gridVehicle(i, profile.vehicle), i ? 'auto' : 0, i ? undefined : secondPaint(profile.vehicle))
    scene.add(m.root)
    return m
  })
  // Player and showroom bodies are cached per car and paint.
  const displayCars = new Map<string, CarModel>()
  const showroomCar = (id: VehicleId, paint: number) => {
    const second = secondPaint(id)
    const key = id + ':' + paint + ':' + (second ?? '')
    let m = displayCars.get(key)
    if (!m) {
      m = model(paints[paint], id, 0, second)
      displayCars.set(key, m)
      garageScene.add(m.root)
      if (wireframe) m.root.traverse((o) => {
        if (o instanceof T.Mesh) o.material = new T.MeshBasicMaterial({ color: '#f6b654', wireframe: true })
      })
      shadowFlags(m.root)
    }
    return m
  }
  shadowFlags(stage)
  let display = showroomCar(profile.vehicle, profile.paint)
  let interior = cockpit(models[0].root, models[0].shell, vehicle(profile.vehicle).cockpit)
  const playerModels = new Map([
    [profile.vehicle + ':' + profile.paint, { body: models[0], interior }],
  ])
  const entries = names.map(
    (name, i) =>
      new Entry(
        new Car(world, 0, 0, 0, trackSurface, gridVehicle(i, profile.vehicle)),
        name,
        (i % 2 ? 1 : -1) * (1.4 + i * 0.12),
      ),
  )
  const cars = entries.map((e) => e.car)
  const priorPos = cars.map((c) => new T.Vector3().copy(c.body.translation())),
    priorRot = cars.map((c) => new T.Quaternion().copy(c.body.rotation()))
  let practiceKit = kitFor(profile, profile.vehicle)
  const prefs = readPrefs()
  const applyLanguage = () =>
    setLang(
      prefs.language === 'auto'
        ? platform.crazyGamesBuild || platform.locale
          ? detectLang([platform.locale ?? 'en'])
          : detectLang(navigator.languages ?? [navigator.language], platform.countryCode)
        : prefs.language,
    )
  applyLanguage()
  // Comic skies per touring course.
  if (circuit) {
    const [top, horizon] = circuitSky[trackId]!
    post.skyTop.set(top)
    post.skyHorizon.set(horizon)
  }
  const fogDensity = (scene.fog as T.FogExp2).density
  const applyArtStyle = () => {
    setComicShading(scene, prefs.comic, !prefs.pixel)
    setComicShading(garageScene, prefs.comic, !prefs.pixel)
    document.body.classList.toggle('pixel-render', prefs.pixel)
    ;(scene.fog as T.FogExp2).density = fogDensity * (prefs.comic ? 0.55 : 1)
    document.body.classList.toggle('comic-art', prefs.comic)
  }
  applyArtStyle()
  const player = entries[0],
    keys = new Set<string>(),
    clock = new Clock(),
    touch = platform.touchControls,
    touchInput = new TouchInput(),
    steerFilter = new SteerFilter()
  document.body.classList.toggle('touch-ui', touch)
  // Dynamic Racing Camera: mobile profiles on touch screens (camera.ts).
  rig.touch = touch
  if (new URLSearchParams(location.search).has('telemetry')) Object.assign(window, { cameraProfiles })
  /** Analog steering tuning from Settings (docs/STEERING_PHYSICS_SPEC.md). */
  const applyControlPrefs = () => {
    steerFilter.shape.sensitivity = prefs.steerSensitivity
    steerFilter.shape.highSpeedAssist = prefs.steerAssist ? steerShapeDefaults.highSpeedAssist : 0
    document.body.style.setProperty('--touch-size', String(prefs.touchScale))
  }
  applyControlPrefs()
  // Rotation, blur or fullscreen changes release the pads; drop filtered steer too.
  touchInput.onRelease(() => steerFilter.reset())
  /** Let go of every key, finger and filtered steering value. */
  function resetInput() {
    keys.clear()
    touchInput.reset()
    steerFilter.reset()
  }
  let lastInput = idle()
  let eventMode: 'GP' | 'CC' | 'CP' = 'GP',
    checkpoint = new CheckpointRush(0, 8),
    crown = new Crown(8)
  const trophy = new T.Group()
  scene.add(trophy)
  trophy.visible = false
  const brass = new T.MeshLambertMaterial({ color: '#e8b84d', flatShading: true })
  const ring = new T.Mesh(new T.CylinderGeometry(0.64, 0.48, 0.36, 8), brass)
  trophy.add(ring)
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      tip = new T.Mesh(new T.ConeGeometry(0.25, 0.65, 4), brass)
    tip.position.set(Math.sin(a) * 0.47, 0.43, Math.cos(a) * 0.47)
    trophy.add(tip)
  }
  const marker = new T.Group()
  for (const side of [-1, 1]) {
    const post = new T.Mesh(new T.CylinderGeometry(0.12, 0.14, 4.4, 8), brass)
    post.position.set(side * 6.9, 2.2, 0)
    marker.add(post)
  }
  const banner = document.createElement('canvas')
  banner.width = 256
  banner.height = 32
  const pen = banner.getContext('2d')!
  pen.fillStyle = '#263447'
  pen.fillRect(0, 0, 256, 32)
  pen.fillStyle = '#e8b84d'
  pen.font = 'bold 22px sans-serif'
  pen.textAlign = 'center'
  pen.fillText('CHECKPOINT', 128, 24)
  const fabric = new T.CanvasTexture(banner)
  fabric.colorSpace = T.SRGBColorSpace
  fabric.magFilter = T.NearestFilter
  const flag = new T.Mesh(
    new T.PlaneGeometry(14, 1.65),
    new T.MeshBasicMaterial({ map: fabric, side: T.DoubleSide }),
  )
  flag.position.y = 4.4
  flag.rotation.y = Math.PI
  marker.add(flag)
  marker.visible = false
  scene.add(marker)
  let testing = false,
    brakeFrom: T.Vector3 | null = null,
    brakeDistance = 0,
    elapsedLab = 0
  /** Countdown value when the held gas was pressed (-1 = not held). */
  let gasFrom = -1,
    perfectStart = false
  const perfectWindow = 0.5
  let mode: 'home' | 'grid' | 'race' | 'pause' | 'results' = 'home',
    previous: 'race' | 'grid' = 'race',
    cam: View = View.Chase,
    count = 3,
    time = 0,
    debug = false,
    frameMs = 0,
    stepMs = 0,
    physicsMs = 0,
    autoGas = touch && prefs.autoThrottle,
    hudElapsed = 0
  const audio = new AudioContext(),
    feedback = new Feedback(audio),
    effects = new DrivingEffects(scene)
  const fxCars: ReturnType<typeof fxCar>[] = []
  let vfxSim = 0
  if (nightRig) {
    for (const m of models) {
      nightRig.attachTail(m.root, m.shell)
      if (nightRig.projectedBeam && m !== models[0]) {
        const spill = headlightDecal(.26 * nightRig.projectedBeam)
        if (spill) {
          spill.matrixAutoUpdate = true
          spill.scale.set(.9, 1, .65)
          m.root.add(spill)
        }
      }
      // Pop-up lamps (V2.0 cars) open for the night.
      m.setLamps?.(true)
    }
    // Drift smoke stays readable at night: cooler, brighter billboard puffs.
    effects.setNight(true)
  }
  function sound() {
    void audio.resume()
  }
  let fellBehind = false,
    comeback = false
  function place() {
    fellBehind = comeback = false
    finishShown = 0
    viewed = 0
    effects.clear()
    entries.forEach((e, i) => {
      const t = 1 - (4 + Math.floor(i / 2) * 5.5) / route.getLength(),
        p = route.getPointAt(t),
        f = route.getTangentAt(t),
        a = Math.atan2(f.x, f.z),
        off = i % 2 ? 2 : -2
      e.car.reset(
        p.x + off * Math.cos(a),
        p.z - off * Math.sin(a),
        a,
        roadHeight(p.z - off * Math.sin(a), p.x + off * Math.cos(a)),
      )
      e.car.modeSpeed = 1
      // Bots spread from 92 % to 100 % of the pace plan so the pack strings out.
      e.skill = i ? 0.92 + (0.08 * ((i * 5) % 8)) / 7 : 1
      e.margin = 1
      Object.assign(e.car.config, chassisOf(e.car.vehicleId))
      e.car.energy = 50
      e.onBranch = false
      e.savedBranch = -1
      e.branchCount = 0
      e.branchProgress = 0
      e.branchDistance = 0
      e.lastLapStart = e.bestLap = e.resets = e.car.scoredDrift = 0
      e.pitLap = 0
      e.pitChoice = null
      e.pitWish = -1
      // Garage setups race (Yiso, 2026-12-04): the player brings their kit and
      // each bot rolls a setup from the same part pool. Pit lanes still swap parts.
      e.car.kit = e === player ? kitFor(profile, profile.vehicle) : botKit()
      e.car.factors = modifiers(e.car.kit)
      e.car.installed = modifiers(e.car.kit)
      e.next = 1
      e.lastGate = 0
      e.lap = 1
      e.finish = 0
      e.lastDistance = 0
      e.stuck = e.overturned = 0
      e.index = nearby(p.x, p.z).index
    })
  }
  function botKit() {
    const kit = stock()
    for (const slot of performanceSlots) {
      if (Math.random() < 0.45) continue
      const options = partsIn(slot).slice(1)
      kit[slot] = options[Math.floor(Math.random() * options.length)]
    }
    return kit
  }
  /** Rebuild the player's physics body and models after a car or paint change. */
  function applyPlayerCar() {
    if (player.car.vehicleId !== profile.vehicle) {
      world.removeRigidBody(player.car.body)
      const car = new Car(world, 0, 0, 0, trackSurface, profile.vehicle)
      player.car = car
      cars[0] = car
    }
    practiceKit = kitFor(profile, profile.vehicle)
    const key = profile.vehicle + ':' + profile.paint + ':' + (secondPaint(profile.vehicle) ?? ''),
      old = models[0],
      cached = playerModels.get(key),
      next = cached?.body ?? model(paints[profile.paint], profile.vehicle, 0, secondPaint(profile.vehicle))
    if (next !== old) {
      next.root.position.copy(old.root.position)
      next.root.quaternion.copy(old.root.quaternion)
      scene.remove(old.root)
      scene.add(next.root)
      shadowFlags(next.root)
      models[0] = next
    }
    interior = cached?.interior ?? cockpit(next.root, next.shell, vehicle(profile.vehicle).cockpit)
    playerModels.set(key, { body: next, interior })
    display.root.visible = false
    display = showroomCar(profile.vehicle, profile.paint)
    place()
  }
  function button(label: string, fn: () => void, primary = false) {
    const b = document.createElement('button')
    b.textContent = label
    if (primary) b.className = 'primary'
    // iOS Safari sends no click for a tap while another finger is down (the
    // stick or a pedal), so HUD and pause buttons ignored taps mid-race. A
    // second-finger tap fires on pointerup instead; the click that some
    // browsers still send after it is swallowed.
    let second: number | null = null, sx = 0, sy = 0, firedAt = -1e9
    const fire = () => {
      if (!feedback.effect('ui_click', 0.24)) feedback.tone(340, 440, 0.055, 0.024)
      fn()
    }
    b.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || e.isPrimary) return
      second = e.pointerId
      sx = e.clientX
      sy = e.clientY
    })
    b.addEventListener('pointerup', (e) => {
      if (e.pointerId !== second) return
      second = null
      const box = b.getBoundingClientRect()
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 14 || e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) return
      if (b.disabled) return
      firedAt = performance.now()
      fire()
    })
    b.addEventListener('pointercancel', (e) => {
      if (e.pointerId === second) second = null
    })
    b.addEventListener('touchend', (e) => {
      if (performance.now() - firedAt < 50) e.preventDefault()
    }, { passive: false })
    b.onclick = () => {
      if (performance.now() - firedAt < 700) return
      fire()
    }
    return b
  }
  /** Square HUD button with a pixel icon; the label stays as its accessible name. */
  function iconButton(label: string, name: IconName, fn: () => void) {
    const b = button(label, fn)
    b.className = 'icon-button'
    b.innerHTML = icon(name)
    b.setAttribute('aria-label', label)
    b.title = label
    return b
  }
  function home() {
    if (touring && mode !== 'home') {
      const url = new URL(location.href)
      url.searchParams.delete('track')
      url.searchParams.set('menu', '1')
      location.assign(url)
      return
    }
    testing = false
    place()
    resetInput()
    mode = 'home'
    previewKit = null
    comparing = false
    previewPaint = null
    viewer.reset()
    const { top, stage, sheet, actions } = shell('club-home')
    const title = document.createElement('h1')
    title.textContent = 'Driftfizz'
    const gear = iconButton(t('Settings'), 'gear', () => settings(home))
    gear.classList.add('top-icon')
    top.append(clubMark(), title, walletChip(), gear)
    display.root.visible = false
    display = showroomCar(profile.vehicle, profile.paint)
    if (display.lights) display.lights.visible = true
    garageView = profile.vehicle
    // Simple UI (2026-12-09): the 3D garage is the hero; the sheet holds the
    // current car (switchable between owned cars), three five-pip stats and
    // one gold Quick race that names its course. Events, Garage and Club sit
    // in one row below; the featured course card and Home tab are gone.
    const def = vehicle(profile.vehicle)
    const card = document.createElement('article')
    card.className = 'car-card'
    const picker = document.createElement('div'),
      name = document.createElement('h2'),
      role = document.createElement('small')
    picker.className = 'car-switch'
    name.textContent = def.name
    role.textContent = t(def.role)
    const owned = playableVehicles().filter((id) => profile.cars.includes(id))
    const heading = document.createElement('div')
    heading.append(name, role)
    if (owned.length > 1) {
      const step = (d: number) => () => {
        const id = owned[(owned.indexOf(profile.vehicle) + d + owned.length) % owned.length]
        selectVehicle(profile, id)
        saveProfile(profile)
        applyPlayerCar()
        home()
      }
      const prev = button('◀', step(-1)),
        next = button('▶', step(1))
      prev.setAttribute('aria-label', t('Previous car'))
      next.setAttribute('aria-label', t('Next car'))
      picker.append(prev, heading, next)
    } else picker.append(heading)
    card.append(picker, segStats(carStats(profile.vehicle, kitFor(profile, profile.vehicle)).slice(0, 3)))
    const quick = button('', () => {
      eventMode = 'GP'
      start()
    }, true)
    quick.classList.add('cta')
    const label = document.createElement('b'),
      course = document.createElement('small')
    label.textContent = t('Quick race')
    course.textContent = t(tracks[trackId].name) + ' · ' + t('{n} laps', { n: raceLaps })
    quick.append(label, course)
    sheet.append(card, quick)
    actions.className = 'bottom-nav home-links'
    navLinks(actions, null)
    mountViewer(stage, def.name + ' / ' + profile.vehicle, false)
  }
  let garageView: VehicleId = profile.vehicle
  let previewPaint: number | null = null
  let garageTab: 'stats' | 'paint' = 'stats'
  /**
   * A label in the player's language with a small English caption under it
   * (garage mock-up, 2026-12-09); English players see the label once.
   */
  function bilingual<E extends HTMLElement>(el: E, key: string): E {
    el.textContent = ''
    const main = document.createElement('span')
    main.textContent = t(key)
    el.append(main)
    if (lang() !== 'en') {
      const en = document.createElement('small')
      en.className = 'en'
      en.textContent = key.toUpperCase()
      en.setAttribute('aria-hidden', 'true')
      el.append(en)
    }
    return el
  }
  /** Back button; the word hides on short landscape phones (textFit.css). */
  function backButton(go: () => void) {
    const leave = button('', go)
    leave.className = 'back'
    leave.setAttribute('aria-label', t('Back'))
    leave.innerHTML = '<i aria-hidden="true">◀</i> <span></span>'
    leave.querySelector('span')!.textContent = t('Back')
    return leave
  }
  /** Top bar for club pages: back, title with its English caption, tokens, settings. */
  function garageTop(top: HTMLElement, title: string, back: () => void) {
    const leave = backButton(back)
    const heading = bilingual(document.createElement('h1'), title)
    const gear = iconButton(t('Settings'), 'gear', () => settings(back))
    gear.classList.add('top-icon')
    top.append(leave, heading, walletChip(), gear)
  }
  /** Opens the parts shop on the player's car, on a performance or a looks slot. */
  function openShop(looks = false) {
    previewPaint = null
    shopPick = null
    if (looks !== styleGroup.includes(shopSlot)) shopSlot = looks ? 'rims' : 'engine'
    garageView = profile.vehicle
    display.root.visible = false
    display = showroomCar(profile.vehicle, profile.paint)
    workbench()
  }
  /** Main navigation along the bottom: events, garage, club and shop. */
  function navLinks(host: HTMLElement, current: 'garage' | 'club' | 'shop' | null) {
    host.className = 'bottom-nav home-links main-nav'
    for (const [id, text, glyph, go] of [
      ['events', 'Events', 'flag', events],
      ['garage', 'Garage', 'car', () => {
        garageTab = 'stats'
        garageView = profile.vehicle
        garage()
      }],
      ['club', 'Club', 'trophy', records],
      ['shop', 'Shop', 'wrench', () => openShop()],
    ] as const) {
      const link = bilingual(button(t(text), go), text)
      link.insertAdjacentHTML('afterbegin', icon(glyph))
      if (id === current) link.setAttribute('aria-current', 'page')
      host.append(link)
    }
  }
  /** Garage tabs: performance, paint, then parts and looks (both open the shop page). */
  function garageTabs(active: 'stats' | 'paint' | 'parts' | 'looks') {
    const nav = document.createElement('nav')
    nav.className = 'garage-tabs'
    nav.setAttribute('role', 'tablist')
    for (const [id, label] of [
      ['stats', 'Stats'],
      ['paint', 'Paint'],
      ['parts', 'Parts'],
      ['looks', 'Looks'],
    ] as const) {
      const tab = bilingual(button(t(label), () => {
        if (id === active) return
        if (id === 'parts' || id === 'looks') {
          openShop(id === 'looks')
          return
        }
        if (active === 'parts' || active === 'looks') {
          previewKit = null
          shopPick = null
        }
        if (id === 'stats') previewPaint = null
        garageTab = id
        garage()
      }), label)
      tab.setAttribute('role', 'tab')
      tab.setAttribute('aria-selected', String(id === active))
      nav.append(tab)
    }
    return nav
  }
  function garage() {
    const id = garageView,
      def = vehicle(id),
      owned = profile.cars.includes(id),
      current = profile.vehicle === id
    if (!current) garageTab = 'stats'
    if (previewPaint !== null) garageTab = 'paint'
    // Keep the scroll only when the garage redraws itself (tab, car, paint).
    const scroll = ui.querySelector('.garage .sheet')?.scrollTop ?? 0
    const { section, top, stage, sheet, actions } = shell('garage')
    garageTop(top, 'Garage', home)
    sheet.innerHTML = '<nav class="picker"></nav>'
    const order = playableVehicles(),
      step = (d: number) => () => {
        previewPaint = null
        garageView = order[(order.indexOf(id) + d + order.length) % order.length]
        garage()
      }
    const title = document.createElement('h2')
    title.textContent = def.name
    const prev = button('◀', step(-1)),
      next = button('▶', step(1))
    prev.setAttribute('aria-label', t('Previous car'))
    next.setAttribute('aria-label', t('Next car'))
    sheet.querySelector('.picker')!.append(prev, title, next)
    // Class badge and a one-line description under the name (garage mock-up).
    const meta = document.createElement('div')
    meta.className = 'car-meta'
    const badge = document.createElement('span')
    badge.className = 'class-badge'
    badge.textContent = lang() === 'en' ? def.role.toUpperCase() : t(def.role) + ' / ' + def.role.toUpperCase()
    const line = document.createElement('p')
    line.className = 'car-line'
    line.textContent = t(def.blurb)
    meta.append(badge, line)
    sheet.append(meta)
    if (current) sheet.append(garageTabs(garageTab))
    // Showroom follows the car being browsed.
    display.root.visible = false
    display = showroomCar(id, current ? previewPaint ?? profile.paint : (profile.paintBy[id] ?? 0))
    mountViewer(stage, def.name + ' / ' + id, true)
    if (garageTab === 'stats') {
      // Six rated stats, 0–100 on continuous bars.
      const stats = segStats(carStats(id, owned ? kitFor(profile, id) : stock()))
      stats.classList.add('two')
      sheet.append(stats)
    }
    if (!owned) {
      const buy = button(
        t('Buy · {price}', { price: vehiclePrices[id] }),
        () => {
          confirmPurchase(
            t('Spend {price} · balance after purchase {balance}', { price: vehiclePrices[id], balance: profile.tokens - vehiclePrices[id] }),
            t('Buy · {price}', { price: vehiclePrices[id] }),
            () => {
              if (!storePurchase((draft) => selectVehicle(draft, id))) return
              applyPlayerCar()
              garage()
            },
          )
        },
        true,
      )
      buy.disabled = profile.tokens < vehiclePrices[id]
      actions.append(buy)
      return
    }
    if (!current) {
      actions.append(
        button(
          t('Race this car'),
          () => {
            selectVehicle(profile, id)
            const saved = saveProfile(profile)
            applyPlayerCar()
            garage()
            if (!saved) ui.querySelector('.actions')!.append(t('Storage unavailable'))
          },
          true,
        ),
      )
      return
    }
    if (garageTab === 'paint') {
      // Finish 0 is the car's own factory colour (no paint override).
      const swatch = (i: number) => paints[i] ?? def.paintMaterials[1]
      const grid = document.createElement('div')
      grid.className = 'finishes'
      finishes.forEach((name, i) => {
        const unlocked = profile.unlocked.includes(i),
          control = button('', () => {
            previewPaint = i === profile.paint ? null : i
            garage()
          })
        const label = document.createElement('b'),
          state = document.createElement('small')
        label.textContent = t(name)
        state.textContent = i === profile.paint ? t('Fitted') : unlocked ? t('Owned') : '30'
        control.append(label, state)
        control.setAttribute('aria-label', t(name) + ' · ' + state.textContent)
        control.title = t(name) + ' · ' + state.textContent
        control.setAttribute('aria-pressed', String(i === (previewPaint ?? profile.paint)))
        control.style.setProperty('--swatch', swatch(i))
        if (i === profile.paint) control.classList.add('current')
        else if (!unlocked) control.classList.add('locked')
        grid.append(control)
      })
      const hint = document.createElement('p')
      hint.className = 'hint-line'
      hint.textContent = t('Tap a colour to preview it on the car, then confirm.')
      // Swatch picker caption: the colour on the car now and its state.
      const shown = previewPaint ?? profile.paint,
        caption = document.createElement('p')
      caption.className = 'swatch-caption'
      caption.innerHTML = '<i></i><b></b><small></small>'
      caption.querySelector('i')!.style.setProperty('--swatch', swatch(shown))
      caption.querySelector('b')!.textContent = t(finishes[shown])
      caption.querySelector('small')!.textContent =
        shown === profile.paint ? t('Fitted') : profile.unlocked.includes(shown) ? t('Owned') : '30'
      sheet.append(hint, grid, caption)
      if (current && def.art && def.art.paint2 !== def.art.paint) {
        // Two-tone cars (V05, V06, V12): second colour from the owned finishes, free.
        const head = document.createElement('p')
        head.className = 'hint-line'
        head.textContent = t('Second colour')
        const second = document.createElement('div')
        second.className = 'finishes second'
        for (const i of profile.unlocked) {
          const chosen = (profile.paint2By[id] ?? 0) === i
          const control = button('', () => {
            if (!storePurchase((draft) => equip2(draft, i))) return
            applyPlayerCar()
            garage()
          })
          const label = document.createElement('b')
          label.textContent = i ? t(finishes[i]) : t('Factory')
          control.append(label)
          control.setAttribute('aria-pressed', String(chosen))
          control.style.setProperty('--swatch', i ? paints[i]! : def.art.paint2)
          if (chosen) control.classList.add('current')
          second.append(control)
        }
        sheet.append(head, second)
      }
      if (previewPaint !== null && previewPaint !== profile.paint) {
        const paint = previewPaint, price = profile.unlocked.includes(paint) ? 0 : 30
        const buy = button(price ? t('Buy · {price}', { price }) : t('Fit paint'), () => {
          const commit = () => {
            if (!storePurchase((draft) => equip(draft, paint))) return
            previewPaint = null
            applyPlayerCar()
            garage()
          }
          if (price) confirmPurchase(t('Spend {price} · balance after purchase {balance}', { price, balance: profile.tokens - price }), buy.textContent!, commit)
          else commit()
        }, true)
        buy.disabled = profile.tokens < price
        actions.append(buy, button(t('Cancel preview'), () => { previewPaint = null; garage() }))
      }
    }
    // No quick race here (2026-12-10): racing starts from Events or the home
    // card; the garage keeps the test drive for the car being tuned.
    const drive = bilingual(button(t('Test drive'), testDrive), 'Test drive')
    drive.classList.add('drive')
    drive.insertAdjacentHTML('afterbegin', icon('wheel'))
    actions.append(drive)
    const nav = document.createElement('nav')
    navLinks(nav, 'garage')
    section.append(nav)
    sheet.scrollTop = scroll
  }
  function storePurchase(update: (draft: typeof profile) => boolean) {
    const draft = structuredClone(profile)
    if (!update(draft)) return false
    if (!saveProfile(draft)) {
      const footer = ui.querySelector('footer')!
      footer.querySelector('[role="alert"]')?.remove()
      const error = document.createElement('p')
      error.setAttribute('role', 'alert')
      error.textContent = t('Storage unavailable')
      footer.append(error)
      return false
    }
    Object.assign(profile, draft)
    return true
  }
  /** Shop preview: the kit shown on the display car until it is confirmed. */
  let previewKit: Kit | null = null,
    shopSlot: Slot = 'engine',
    shopPick: Part | null = null,
    comparing = false
  /** Raw garage stats from a chassis and its part factors. */
  function rawStats(id: VehicleId, kit: Kit) {
    const c = vehicle(id).chassis,
      m = modifiers(kit),
      speed = c.target * m.speed * m.asphalt * 3.6
    return [
      { label: 'Top speed', value: speed, text: speed.toFixed(0) + ' km/h', bar: (speed - 120) / 150 },
      { label: 'Acceleration', value: c.accel * m.accel, text: (c.accel * m.accel).toFixed(1) + ' m/s²', bar: (c.accel * m.accel - 7) / 7 },
      {
        label: 'Handling',
        value: c.steering * c.grip * m.grip * m.steer * m.yaw ** 0.3,
        text: (c.steering * c.grip * m.grip * m.steer * m.yaw ** 0.3).toFixed(2),
        bar: (c.steering * c.grip * m.grip * m.steer * m.yaw ** 0.3 - 0.7) / 0.85,
      },
      { label: 'Braking', value: c.brake * m.brake, text: (c.brake * m.brake).toFixed(1) + ' m/s²', bar: (c.brake * m.brake - 10) / 14 },
      { label: 'Off-road', value: c.offroad * m.offroad, text: (c.offroad * m.offroad).toFixed(2), bar: (c.offroad * m.offroad - 0.6) / 0.9 },
      {
        label: 'Turbo',
        value: (1 + m.boost) / m.drain,
        text: '×' + (1 + m.boost).toFixed(2) + ' · ' + (3 / m.drain).toFixed(1) + ' s',
        bar: ((1 + m.boost) / m.drain - 0.9) / 0.7,
      },
    ]
  }
  /**
   * Stat bars, 0–1, relative to the stock cars (2026-12-09 simple UI): the
   * slowest stock car sits at 0.4 (two pips), the best at 0.8 (four pips) and
   * upgrades fill the fifth pip. Fixed ranges went stale after each retune.
   */
  let statRanges: { min: number; max: number }[] | null = null
  function carStats(id: VehicleId, kit: Kit) {
    if (!statRanges) {
      const all = playableVehicles().map((v) => rawStats(v, stock()))
      statRanges = all[0].map((_, i) => {
        const values = all.map((rows) => rows[i].value)
        return { min: Math.min(...values), max: Math.max(...values) }
      })
    }
    return rawStats(id, kit).map((row, i) => {
      const { min, max } = statRanges![i]
      const span = max - min > 1e-6 ? max - min : Math.abs(max) * 0.25 || 1
      const offset = max - min > 1e-6 ? 0 : 0.2
      return { ...row, bar: 0.4 + offset + 0.4 * ((row.value - min) / span) }
    })
  }
  const statIcons: Record<string, IconName> = {
    'Top speed': 'gauge',
    Acceleration: 'accel',
    Handling: 'wheel',
    Braking: 'disc',
    'Off-road': 'mountain',
    Turbo: 'turbo',
  }
  /**
   * Rated stat rows: icon, label with its English caption, one continuous
   * bar and a 0–100 score (2026-12-10, replaces the ten-segment bars). Scores
   * come from the 0–1 bars, so stock cars sit between 40 and 80. With `next`
   * (parts shop preview) the bar shows the change: gold for a gain, hatched
   * red for a loss, and the score shown is the previewed one.
   */
  function segStats(rows: { label: string; bar: number }[], next?: { bar: number }[]) {
    const list = document.createElement('dl')
    list.className = 'seg-stats'
    const score = (bar: number) => Math.max(1, Math.min(99, Math.round(bar * 100)))
    rows.forEach((row, i) => {
      const now = score(row.bar),
        after = next ? score(next[i].bar) : now
      const item = document.createElement('div'),
        dt = bilingual(document.createElement('dt'), row.label),
        dd = document.createElement('dd'),
        bar = document.createElement('span'),
        fill = document.createElement('i'),
        value = document.createElement('b')
      dt.insertAdjacentHTML('afterbegin', icon(statIcons[row.label] ?? 'star'))
      bar.className = 'meter'
      bar.setAttribute('aria-hidden', 'true')
      fill.className = 'fill'
      fill.style.width = Math.min(now, after) + '%'
      bar.append(fill)
      if (after !== now) {
        const delta = document.createElement('i')
        delta.className = after > now ? 'delta up' : 'delta down'
        delta.style.left = Math.min(now, after) + '%'
        delta.style.width = Math.abs(after - now) + '%'
        bar.append(delta)
        item.className = after > now ? 'gain' : 'loss'
      }
      value.textContent = String(after)
      dd.setAttribute('aria-label', t(row.label) + ' ' + after + ' / 100')
      dd.append(bar, value)
      item.append(dt, dd)
      list.append(item)
    })
    return list
  }
  const styleGroup: readonly Slot[] = slots.filter((slot) => !performanceSlots.includes(slot))
  const partGroups: readonly (readonly [string, readonly Slot[]])[] = [
    ['Power', ['engine', 'intake', 'exhaust', 'gearbox', 'nitro']],
    ['Grip', ['tires', 'suspension', 'brakes']],
    ['Body', ['rear', 'weight']],
    ['Looks', ['rims', 'tireLook', 'neon', 'decal']],
    // V2.0 shared looks and the car's own body kits.
    ['Add-ons', ['spoiler', 'tips', 'hood', 'roof', 'bodykit']],
  ]
  /** Readable tab names for slot keys that are not words. */
  const slotLabels: Partial<Record<Slot, string>> = { tireLook: 'Tyre look', bodykit: 'Body kit' }
  /** Slots with at least one shop part that fits the current car (src/partsV2.ts). */
  const shopSlots = (list: readonly Slot[], fitted: Kit) =>
    list.filter((slot) => partsIn(slot).some((id) => !id.endsWith('01') && fits(id, profile.vehicle, fitted)))
  const partImages = new Map<string, HTMLImageElement>()
  function workbench() {
    const def = vehicle(profile.vehicle),
      fitted = practiceKit,
      pick = shopPick && parts[shopPick].slot === shopSlot ? shopPick : fitted[shopSlot]
    previewKit = { ...fitted, [shopSlot]: pick }
    comparing = false
    // Keep the scroll only when the shop redraws itself, not from the garage.
    const scroll = ui.querySelector('.shop .sheet')?.scrollTop ?? 0
    const active = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.shopFocus : undefined
    const { top, stage, sheet, actions } = shell('shop')
    garageTop(top, 'Parts shop', () => {
      previewKit = null
      shopPick = null
      garageTab = 'stats'
      garage()
    })
    sheet.innerHTML =
      '<h2></h2><p class="wallet"></p><nav class="tabs"></nav><div class="items"></div><div class="compare-box"></div><div class="shop-tools"></div>'
    const section = sheet
    section.querySelector('h2')!.before(garageTabs(styleGroup.includes(shopSlot) ? 'looks' : 'parts'))
    mountViewer(stage, def.name + ' / ' + def.id, true)
    section.querySelector('h2')!.textContent = def.name
    section.querySelector('.wallet')!.textContent = t('Pick a part to preview it, then confirm.')
    const tabs = section.querySelector('.tabs')!
    // Four small groups instead of one ten-slot row (2026-12-09).
    const categories = partGroups
      .map(([group, list]) => [group, shopSlots(list, fitted)] as const)
      .filter(([, list]) => list.length)
    if (!categories.some(([, list]) => list.includes(shopSlot))) {
      // e.g. the hood tab after switching to a car with no hood mount.
      shopSlot = categories[0][1][0]
      shopPick = null
      return workbench()
    }
    const activeGroup = categories.find(([, list]) => list.includes(shopSlot))![0]
    for (const [group, list] of categories) {
      const groupButton = button(t(group), () => {
        if (activeGroup === group) return
        shopSlot = list[0]
        shopPick = null
        workbench()
      })
      groupButton.className = 'catalogue-group'
      groupButton.setAttribute('aria-pressed', String(group === activeGroup))
      tabs.append(groupButton)
    }
    const slotBar = document.createElement('div')
    slotBar.className = 'slot-bar'
    tabs.append(slotBar)
    for (const slot of categories.find(([group]) => group === activeGroup)![1]) {
        // The view stays where the player left it: picking a slot or a part
        // only swaps the part (2026-12-11; the old per-slot camera jumps
        // read as the view running away).
        const tab = button(t(slotLabels[slot] ?? slot), () => {
          shopSlot = slot
          shopPick = null
          workbench()
        })
        tab.className = 'tab' + (slot === shopSlot ? ' on' : '') + (fitted[slot].endsWith('01') ? '' : ' modded')
        tab.dataset.shopFocus = slot
        tab.setAttribute('aria-pressed', String(slot === shopSlot))
        slotBar.append(tab)
    }
    const items = section.querySelector('.items')!
    for (const id of partsIn(shopSlot).filter((part) => fits(part, profile.vehicle, fitted))) {
      const info = parts[id],
        owned = id.endsWith('01') || profile.parts.includes(id),
        card = button('', () => {
          shopPick = id
          workbench()
        })
      card.className = 'part-card' + (id === pick ? ' picked' : '') + (id === fitted[shopSlot] ? ' fitted' : '')
      card.dataset.shopFocus = id
      card.setAttribute('aria-pressed', String(id === pick))
      const name = document.createElement('b'),
        note = document.createElement('span'),
        tag = document.createElement('em')
      name.textContent = t(info.name)
      note.textContent = t(info.note)
      tag.textContent =
        id === fitted[shopSlot] ? t('Fitted') : owned ? t('Owned') : String(partPrice(id))
      if (!owned && profile.tokens < partPrice(id)) card.classList.add('short')
      const symbol = () => {
        const element = document.createElement('span')
        element.className = 'part-symbol'
        element.innerHTML = icon(shopSlot === 'rims' || shopSlot === 'tires' ? 'drift' : shopSlot === 'brakes' ? 'brake' : 'turbo')
        return element
      }
      let thumbnail: HTMLElement = symbol()
      if ((partThumbnails as Partial<Record<VehicleId, string[]>>)[profile.vehicle]?.includes(id)) {
        // Reuse the same <img> across re-renders so picking a part does not
        // flash blank thumbnails while Safari decodes them again.
        const key = profile.vehicle + '-' + id
        let image = partImages.get(key)
        if (!image) {
          const fresh = document.createElement('img')
          fresh.alt = ''
          fresh.decoding = 'async'
          fresh.src = import.meta.env.BASE_URL + 'assets/parts/' + key + '.webp'
          fresh.onerror = () => {
            partImages.delete(key)
            fresh.replaceWith(symbol())
          }
          partImages.set(key, fresh)
          image = fresh
        }
        thumbnail = image
      }
      // Compatibility: every catalogue part fits every car (parts.ts has no
      // per-car limits); say so, and whether the 3D model shows it.
      const fits = document.createElement('small')
      fits.className = 'fits'
      fits.textContent = t('Fits {car}', { car: def.name })
      card.append(thumbnail, name, note, fits, tag)
      items.append(card)
    }
    // Garage UI (2026-12-11): the changes the picked part makes and the full
    // six-row panel, both always in view (the fold hid the stats).
    const before = carStats(profile.vehicle, fitted),
      after = carStats(profile.vehicle, previewKit)
    const changes = document.createElement('ul')
    changes.className = 'stat-changes'
    // Same 1–99 score as the bars (segStats), so the line and the bar agree.
    const score = (bar: number) => Math.max(1, Math.min(99, Math.round(bar * 100)))
    before.forEach((row, k) => {
      const a = score(row.bar),
        b = score(after[k].bar),
        d = b - a
      if (pick === fitted[shopSlot] || !d) return
      const li = document.createElement('li')
      li.className = d > 0 ? 'up' : 'down'
      li.textContent = t(row.label) + '  ' + a + ' → ' + b + '  (' + (d > 0 ? '+' : '') + d + ')'
      changes.append(li)
    })
    if (!changes.childElementCount) {
      const li = document.createElement('li')
      li.textContent = pick === fitted[shopSlot] ? t('Fitted setup') : t('No stat change')
      changes.append(li)
    }
    const full = document.createElement('div')
    full.className = 'all-stats'
    full.append(pick === fitted[shopSlot] ? segStats(before) : segStats(before, after))
    section.querySelector('.compare-box')!.append(changes, full)
    section.querySelector('.compare-box .seg-stats')!.classList.add('two')
    const footer = actions,
      tools = section.querySelector<HTMLElement>('.shop-tools')!
    const owned = pick.endsWith('01') || profile.parts.includes(pick),
      price = partPrice(pick)
    const confirm = button(
      pick === fitted[shopSlot]
        ? t('Fitted')
        : owned
          ? t('Confirm · fit {part}', { part: t(parts[pick].name) })
          : t('Confirm · buy for {price}', { price }),
      () => {
        const commit = () => {
          if (!storePurchase((draft) => fitPart(draft, pick))) return
          practiceKit = kitFor(profile, profile.vehicle)
          shopPick = null
          feedback.tone(520, 780, 0.09, 0.03)
          workbench()
        }
        if (owned) commit()
        else confirmPurchase(
          t('Spend {price} · balance after purchase {balance}', { price, balance: profile.tokens - price }),
          t('Buy · {price}', { price }),
          commit,
        )
      },
      true,
    )
    confirm.disabled = pick === fitted[shopSlot] || (!owned && profile.tokens < price)
    footer.append(confirm)
    if (pick !== fitted[shopSlot]) {
      const compare = button(t('Show fitted setup'), () => {
        comparing = !comparing
        compare.textContent = t(comparing ? 'Show preview' : 'Show fitted setup')
        compare.setAttribute('aria-pressed', String(comparing))
      })
      compare.setAttribute('data-compare', '')
      tools.append(compare)
      footer.append(
        button(t('Cancel preview'), () => {
          shopPick = null
          workbench()
        }),
      )
    }
    tools.append(
      button(t('Stock setup'), () => {
        if (!storePurchase((draft) => {
          for (const part of Object.values(stock())) fitPart(draft, part)
          return true
        })) return
        practiceKit = kitFor(profile, profile.vehicle)
        shopPick = null
        workbench()
      }),
    )
    footer.append(button(t('Test drive'), testDrive))
    sheet.scrollTop = scroll
    if (active) section.querySelector<HTMLElement>('[data-shop-focus="' + active + '"]')?.focus({ preventScroll: true })
  }
  let selectedCourse: (typeof visibleTrackIds)[number] = 'motorville'
  /** Keep the course preview intact while switching between events. */
  function events() {
    ui.innerHTML = '<section class="poster club-events"><aside class="course-side"><header></header><div class="course-list"></div></aside><article class="course-detail"><header><small></small><h2></h2></header><figure></figure><div class="course-facts"></div><footer></footer></article></section>'
    const section = ui.querySelector<HTMLElement>('section')!
    const header = section.querySelector('.course-side header')!
    const title = document.createElement('h2')
    title.textContent = t('Choose an event')
    const leave = backButton(home)
    header.append(leave, clubMark(), title)
    const list = section.querySelector('.course-list')!
    const cards: { id: TrackId, card: HTMLButtonElement, best: HTMLElement }[] = []
    for (const id of visibleTrackIds) {
      const card = button('', () => {
        if (selectedCourse === id) return
        selectedCourse = id
        refresh()
      })
      const image = courseImage(id)
      // One row per course: picture, name, code and length, personal best.
      const name = document.createElement('b'),
        length = document.createElement('small'),
        bestTime = document.createElement('em')
      name.textContent = t(tracks[id].name)
      length.textContent = tracks[id].code + ' · ' + (coursePreview(id).length / 1000).toFixed(2) + ' km'
      card.append(image, name, length, bestTime)
      cards.push({ id, card, best: bestTime })
      list.append(card)
    }
    // Detail picture: one cached <img> per course, swapped rather than rebuilt.
    const figure = section.querySelector('figure')!
    const detailImages = new Map<TrackId, HTMLImageElement>()
    const detailImage = (id: TrackId) => {
      let image = detailImages.get(id)
      if (!image) {
        const fresh = courseImage(id)
        fresh.onerror = () => {
          if (selectedCourse !== id || figure.querySelector('.retry')) return
          const retry = button(t('Retry'), () => {
            fresh.hidden = false
            fresh.src = fresh.src.split('?')[0] + '?retry=' + Date.now()
            retry.remove()
          })
          retry.classList.add('retry')
          fresh.hidden = true
          figure.append(retry)
        }
        detailImages.set(id, fresh)
        image = fresh
      }
      return image
    }
    const facts = section.querySelector('.course-facts')!
    const footer = section.querySelector('footer')!
    const go = button(t('Start race'), () => {
        if (selectedCourse === trackId) {
          eventMode = 'GP'
          start()
        } else {
          const url = new URL(location.href)
          url.searchParams.set('track', selectedCourse)
          url.searchParams.delete('menu')
          location.assign(url)
        }
      }, true)
    go.insertAdjacentHTML('afterbegin', icon('play'))
    footer.append(go)
    function refresh() {
      for (const { id, card, best } of cards) {
        card.setAttribute('aria-pressed', String(id === selectedCourse))
        const courseBest = id === 'motorville' ? profile.best : profile.bests[id]
        best.textContent = courseBest ? raceTime(courseBest) : t('Not raced')
        best.className = !courseBest ? 'none' : ''
      }
      const track = tracks[selectedCourse], map = coursePreview(selectedCourse)
      const best = selectedCourse === 'motorville' ? profile.best : profile.bests[selectedCourse]
      section.querySelector('.course-detail small')!.textContent = track.code
      section.querySelector('.course-detail h2')!.textContent = t(track.event)
      const image = detailImage(selectedCourse)
      if (figure.firstElementChild !== image) figure.replaceChildren(image)
      // Mode ribbon across the picture corner.
      const downhill = selectedCourse === 'fjord'
      figure.dataset.mode = t(downhill ? 'Downhill' : 'Grand Prix')
      for (const index of [-1, 1]) {
        const adjacent = visibleTrackIds[visibleTrackIds.indexOf(selectedCourse) + index]
        if (adjacent) detailImage(adjacent)
      }
      // Fact tiles: icon, value and label (American club UI, 2026-12-09).
      const data = document.createElement('dl')
      data.className = 'fact-tiles'
      for (const [glyph, label, value] of [
        ['laps', 'Laps', downhill ? '1' : '3'] as const,
        ['road', 'Length', (map.length / 1000).toFixed(2) + ' km'] as const,
        ['clock', 'Personal best', best ? raceTime(best) : '—'] as const,
      ]) {
        const tile = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd')
        dt.innerHTML = icon(glyph) + '<span></span>'
        dt.querySelector('span')!.textContent = t(label)
        dd.textContent = value
        tile.append(dt, dd)
        data.append(tile)
      }
      const description = document.createElement('p')
      description.textContent = t(downhill ? 'Descend 230 m to the lighthouse. No pit stops.' : 'Grand Prix · Three laps, two pit upgrades.')
      facts.replaceChildren(courseMap(map), data, description)
    }
    refresh()
    list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }
  /**
   * Club pages share one shell (American club UI, 2026-12-09): the player's
   * car stays on the turntable, the sheet holds enamel-sign sections.
   */
  function clubShell(kind: string, title: string, back: () => void) {
    display.root.visible = false
    display = showroomCar(profile.vehicle, profile.paint)
    const parts = shell('club-sub ' + kind)
    garageTop(parts.top, title, back)
    mountViewer(parts.stage, vehicle(profile.vehicle).name + ' / ' + profile.vehicle, false)
    return parts
  }
  /** Section heading as a small banner with an icon. */
  function sectionBanner(name: IconName, key: string) {
    const h = bilingual(document.createElement('h3'), key)
    h.className = 'club-banner'
    h.insertAdjacentHTML('afterbegin', icon(name))
    return h
  }
  function records() {
    const { section, sheet, actions } = clubShell('club-records', 'Club', home)
    const secs = (n: number) => (n ? t('{n} s', { n: n.toFixed(2) }) : '—')
    // Member card: club plate, the player's car and a race tally.
    const card = document.createElement('article')
    card.className = 'member-card'
    card.innerHTML = '<span class="plate" aria-hidden="true">DFZ</span><div><small></small><b></b><em></em></div><strong></strong>'
    card.querySelector('small')!.textContent = t('MOTORVILLE MOTOR CLUB')
    card.querySelector('b')!.textContent = t('Member card') + ' · ' + vehicle(profile.vehicle).name
    card.querySelector('em')!.textContent = t('Club member since day one')
    card.querySelector('strong')!.textContent = '#' + String(profile.races).padStart(3, '0')
    // Stat plaques.
    const plaques = document.createElement('div')
    plaques.className = 'plaques'
    const rate = profile.races ? Math.round((profile.wins / profile.races) * 100) + '%' : '—'
    for (const [glyph, key, value] of [
      ['flag', 'Races', String(profile.races)],
      ['trophy', 'Wins', String(profile.wins)],
      ['medal', 'Win rate', rate],
      ['clock', 'GP best', profile.best ? raceTime(profile.best) : '—'],
      ['laps', 'Fastest lap', secs(profile.lapBest)],
      ['crown', 'Crown hold', profile.crownBest ? t('{n} s', { n: profile.crownBest.toFixed(1) }) : '—'],
    ] as const) {
      const plaque = document.createElement('div')
      plaque.className = 'plaque'
      plaque.innerHTML = icon(glyph) + '<b></b>'
      plaque.querySelector('b')!.textContent = value
      plaque.append(bilingual(document.createElement('span'), key))
      plaques.append(plaque)
    }
    // Collection meters: paints and cars.
    const collection = document.createElement('div')
    collection.className = 'meters'
    const owned = playableVehicles().filter((id) => profile.cars.includes(id)).length
    for (const [key, n, total] of [
      ['Paints', profile.unlocked.length, finishes.length],
      ['Cars', owned, playableVehicles().length],
    ] as const) {
      const row = document.createElement('div')
      row.className = 'meter'
      row.innerHTML = '<span></span><i><u></u></i><b></b>'
      row.querySelector('span')!.textContent = t(key)
      ;(row.querySelector('u') as HTMLElement).style.width = Math.round((n / total) * 100) + '%'
      row.querySelector('b')!.textContent = n + ' / ' + total
      collection.append(row)
    }
    // Course records board.
    const board = document.createElement('ol')
    board.className = 'record-board'
    for (const id of visibleTrackIds) {
      const best = id === 'motorville' ? profile.best : profile.bests[id]
      const row = document.createElement('li')
      row.innerHTML = '<span class="code"></span><b></b><em></em>'
      row.querySelector('.code')!.textContent = tracks[id].code
      row.querySelector('b')!.textContent = t(tracks[id].name)
      const time = row.querySelector('em')!
      time.textContent = best ? raceTime(best) : t('Not raced')
      if (!best) time.className = 'none'
      board.append(row)
    }
    // Link cards.
    const links = document.createElement('nav')
    links.className = 'club-links link-cards'
    const claimable = challenges.filter((c) => profile.completed.includes(c.id) && !profile.claimed.includes(c.id)).length
    for (const [glyph, key, go] of [
      ['medal', 'Challenges', challengeList],
      ['book', 'Controls', help],
    ] as const) {
      const link = bilingual(button(t(key), go), key)
      link.insertAdjacentHTML('afterbegin', icon(glyph))
      if (key === 'Challenges' && claimable) {
        const dot = document.createElement('em')
        dot.className = 'badge-count'
        dot.textContent = String(claimable)
        dot.title = claimable + ' ' + t('awards to claim')
        link.append(dot)
      }
      links.append(link)
    }
    sheet.append(card, sectionBanner('trophy', 'Club log'), plaques, sectionBanner('star', 'Collection'), collection,
      sectionBanner('flag', 'Course records'), board, links)
    actions.remove()
    const nav = document.createElement('nav')
    navLinks(nav, 'club')
    section.append(nav)
  }
  let closeSettings: (() => void) | undefined
  function settings(back: () => void) {
    ui.replaceChildren()
    const mount = document.createElement('div')
    ui.append(mount)
    const unmount = settingsPanel(
      mount,
      prefs,
      (value) => {
        Object.assign(prefs, value)
        applyLanguage()
        applyArtStyle()
        autoGas = touch && prefs.autoThrottle
        applyControlPrefs()
        syncViewport()
        resize()
        return storePrefs(prefs)
      },
      () => closeSettings?.(),
    )
    closeSettings = () => {
      closeSettings = undefined
      unmount()
      back()
    }
  }
  function challengeList() {
    const { sheet, actions } = clubShell('club-awards', 'Club awards', records)
    actions.remove()
    const list = document.createElement('div')
    list.className = 'award-list'
    for (const ch of challenges) {
      if (ch.id === 'crown' && !profile.completed.includes(ch.id)) continue
      const row = document.createElement('article'),
        name = document.createElement('b'),
        text = document.createElement('p'),
        state = document.createElement('div')
      row.className = 'award'
      row.insertAdjacentHTML('afterbegin', icon('medal'))
      name.textContent = t(ch.title)
      text.textContent = t(ch.text)
      state.className = 'award-state'
      if (profile.claimed.includes(ch.id)) {
        row.classList.add('done')
        state.innerHTML = '<span class="stamp"></span>'
        state.querySelector('span')!.textContent = t('Collected')
      } else if (profile.completed.includes(ch.id)) {
        row.classList.add('ready')
        state.append(
          button(t('Claim {n}', { n: ch.tokens }), () => {
            if (claim(profile, ch.id)) {
              const ok = saveProfile(profile)
              challengeList()
              if (!ok) ui.querySelector('.sheet')!.append(t('Storage unavailable'))
            }
          }, true),
        )
      } else {
        state.innerHTML = '<span class="token-chip"></span>'
        state.querySelector('span')!.textContent = String(ch.tokens)
      }
      const body = document.createElement('div')
      body.append(name, text)
      row.append(body, state)
      list.append(row)
    }
    sheet.append(sectionBanner('medal', 'Club awards'), list)
  }
  function appendCredits(sheet: HTMLElement) {
    const note = document.createElement('p')
    note.className = 'credit-note'
    note.textContent = t('Original vehicle, fairgrounds, music and sound design produced for Driftfizz.')
    const nav = document.createElement('nav')
    nav.className = 'license-chips'
    for (const [id, label] of [
      ['three', 'Three.js'],
      ['rapier', 'Rapier'],
      ['react', 'React'],
      ['react-dom', 'React DOM'],
      ['pixel-motor-mayhem-audio', 'Funked Up · Pixel Sprinter · Game SFX'],
    ]) {
      const link = document.createElement('a')
      link.textContent = label
      link.href = import.meta.env.BASE_URL + 'licenses/' + id + '.txt'
      link.target = '_blank'
      link.rel = 'noopener'
      nav.append(link)
    }
    // M14 follows real roads: OpenStreetMap (ODbL) and GSI elevation.
    const map = document.createElement('p')
    map.className = 'credit-note'
    map.textContent = t('M14 road data © OpenStreetMap contributors (ODbL). Elevation: Geospatial Information Authority of Japan (GSI).')
    const mapLink = document.createElement('a')
    mapLink.textContent = t('Map data')
    mapLink.href = import.meta.env.BASE_URL + 'licenses/map-data.txt'
    mapLink.target = '_blank'
    mapLink.rel = 'noopener'
    nav.append(mapLink)
    sheet.append(sectionBanner('star', 'Motor club credits'), note, map, sectionBanner('book', 'Libraries'), nav)
  }
  function help() {
    const { sheet, actions } = clubShell('club-help', 'Controls', records)
    actions.remove()
    const keys = document.createElement('dl')
    keys.className = 'keycaps'
    for (const [caps, key] of [
      [['W', '↑'], 'Accelerate'],
      [['S', '↓'], 'Brake / reverse'],
      [['A', 'D'], 'Steer'],
      [['Space'], 'Drift'],
      [['Shift'], 'Turbo'],
      [['C'], 'Change view'],
      [['R'], 'Back to last gate'],
      [['Esc'], 'Pause'],
      [['F3'], 'Wheel telemetry'],
    ] as const) {
      const dt = document.createElement('dt'),
        dd = document.createElement('dd')
      for (const cap of caps) {
        const k = document.createElement('kbd')
        k.textContent = cap
        dt.append(k)
      }
      dd.textContent = t(key)
      keys.append(dt, dd)
    }
    const touchNote = document.createElement('p')
    touchNote.className = 'credit-note'
    touchNote.textContent = t('Touch: the left stick steers; pedals and turbo sit on the right.')
    sheet.append(sectionBanner('book', 'Keyboard'), keys, touchNote)
    appendCredits(sheet)
  }
  const recording = new LabRecording()
  let returnFromDrive = garage
  function testDrive() {
    if (mode === 'home') returnFromDrive = ui.querySelector('.shop') ? workbench : garage
    previewPaint = null
    previewKit = null
    recording.reset()
    sound()
    place()
    testing = true
    for (const slot of slots) player.car.install(practiceKit[slot])
    elapsedLab = 0
    brakeFrom = null
    brakeDistance = 0
    player.car.reset(labOrigin.x, labOrigin.z, 0)
    mode = 'race'
    time = 0
    resetInput()
    clock.remainder = 0
    hud()
    watch(true)
  }
  /**
   * Landscape suggestion (mobile UI V3, 2026-12-07): the first time a phone
   * starts a race in portrait, offer landscape. Portrait stays playable;
   * "don't remind me" is stored with the profile settings.
   */
  let landscapeAsked = platform.crazyGamesBuild
  function suggestLandscape(go: () => void) {
    const asked = landscapeAsked
    landscapeAsked = true
    let off = false
    try {
      off = platform.storage.getItem('pmm.landscapeHint') === 'off'
    } catch {
      /* Session-only mode */
    }
    if (!touch || off || asked || !matchMedia('(orientation: portrait)').matches) return go()
    const modal = document.createElement('dialog')
    modal.className = 'purchase-dialog landscape-hint'
    modal.innerHTML = '<div class="rotate-art" aria-hidden="true"><i></i><b></b></div><h2></h2><p></p><div class="choices"></div>'
    modal.querySelector('h2')!.textContent = t('Landscape recommended')
    modal.querySelector('p')!.textContent = t('Turn your phone sideways for a wider view of the road and roomier controls.')
    const choices = modal.querySelector('.choices')!
    const close = () => {
      modal.close()
      modal.remove()
    }
    const rotate = button(t('Play in landscape'), async () => {
      try {
        // CrazyGames provides fullscreen itself and forbids in-game requests.
        if (!platform.crazyGamesBuild && !document.fullscreenElement)
          await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })
        await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')
        if (!matchMedia('(orientation: landscape)').matches) throw new Error('not rotated')
        close()
        go()
      } catch {
        // No orientation lock (iOS Safari, iframes): ask for a manual turn.
        modal.querySelector('p')!.textContent = t('Rotate your phone to landscape. The race adjusts automatically.')
        rotate.remove()
      }
    }, true)
    const portrait = button(t('Keep playing in portrait'), () => {
      close()
      go()
    })
    const never = button(t('Do not remind me again'), () => {
      try {
        platform.storage.setItem('pmm.landscapeHint', 'off')
      } catch {
        /* Session-only mode */
      }
      close()
      go()
    })
    choices.append(rotate, portrait, never)
    modal.addEventListener('cancel', (e) => {
      e.preventDefault()
      close()
      go()
    })
    document.body.append(modal)
    modal.showModal()
  }
  let firstRaceGuide: 'drive' | 'drift' | 'boost' | 'done' = 'done'
  let driftGuideStarted = 0
  function start(intro = false) {
    if (!intro && !landscapeAsked && mode === 'home') return suggestLandscape(start)
    firstRaceGuide = intro ? 'drive' : 'done'
    testing = false
    eventId = crypto.randomUUID()
    firstFinish = 0
    sound()
    if (prefs.sound && !platform.muted) void feedback.prepareRace()
    place()
    crown = new Crown(8)
    if (eventMode === 'CC')
      entries.forEach((e, i) => {
        const grid = crownGrid(i)
        e.car.reset(grid.x, grid.z, grid.yaw)
      })
    const seed = new Uint32Array(1)
    crypto.getRandomValues(seed)
    checkpoint = new CheckpointRush(seed[0], entries.length)
    for (const e of entries) e.seed = seed[0]
    resetInput()
    mode = 'grid'
    count = 3
    if (!feedback.effect('countdown_3', 0.38)) feedback.tone(365, 365, 0.15)
    gasFrom = -1
    perfectStart = false
    time = 0
    clock.remainder = 0
    hud()
    watch(true)
  }
  function hud() {
    document.body.classList.remove('showcase')
    ui.innerHTML =
      '<div class="hud"></div><div class="controls"></div><div class="pit"></div><div class="pit-cards" hidden></div><div class="count"></div><div class="dash" hidden><span id="dial"></span><span id="rpm"></span></div><div class="speed"><small class="lap"></small><span><b>0</b> km/h <small class="drive-gear"></small></span><i class="turbo"><s></s></i><small class="turbo-n"></small><small class="note" hidden></small></div><div class="diag" hidden></div>'
    ui.querySelector('.controls')!.append(
      iconButton(t('View · C'), 'camera', cycle),
      Object.assign(iconButton(t('Pause'), 'pause', pause), { className: 'icon-button pause-button' }),
    )
    applyArtStyle()
    if (comicLab) {
      const updateLook = () => {
        applyArtStyle()
        toggle.textContent = prefs.comic ? 'Pixel Comic' : 'Original'
        toggle.setAttribute('aria-pressed', String(prefs.comic))
      }
      const toggle = button('Original', () => {
        prefs.comic = !prefs.comic
        updateLook()
      })
      toggle.className = 'comic-toggle'
      toggle.setAttribute('aria-label', 'Pixel Comic')
      ui.append(toggle)
      updateLook()
    }
    if (testing)
      ui.querySelector('.controls')!.append(
        button(t('Tune'), tune),
        button(t('Export'), () => recording.download(player.car, clock.dropped)),
      )
    if (!testing) {
      const mini = document.createElement('canvas')
      mini.className = 'minimap'
      mini.width = 155
      mini.height = 120
      mini.setAttribute('aria-label', 'Motorville map and driver positions')
      ui.append(mini)
    }
    if (touch) {
      const reset = iconButton(t('Reset car'), 'reset', resetPlayer)
      reset.classList.add('reset-car')
      ui.querySelector('.controls')!.prepend(reset)
      mountTouchPad(
        ui,
        touchInput,
        { autoGas, steer: prefs.touchSteer, stick: prefs.stickType, scale: prefs.touchScale, opacity: prefs.touchOpacity },
        button,
      )
    } else if (firstRaceGuide === 'done') {
      const hint = document.createElement('div')
      hint.className = 'hint'
      hint.textContent = t('WASD  Drive    /    SPACE  Drift    /    SHIFT  Turbo    /    R  Recover')
      ui.append(hint)
    }
    if (firstRaceGuide !== 'done') {
      const guide = document.createElement('aside')
      guide.className = 'race-guide'
      guide.setAttribute('aria-live', 'polite')
      guide.innerHTML = '<small></small><span></span>'
      ui.append(guide)
    }
    refresh()
  }
  function refreshFirstRaceGuide() {
    const guide = ui.querySelector<HTMLElement>('.race-guide')
    if (!guide) return
    if (time >= 48 || player.finish || (firstRaceGuide === 'boost' && player.car.boosting))
      firstRaceGuide = 'done'
    if (firstRaceGuide === 'drive' && (time >= 14 || (time >= 4 && Math.abs(lastInput.turn) > 0.2))) {
      firstRaceGuide = 'drift'
      driftGuideStarted = time
    }
    if (firstRaceGuide === 'drift' && time - driftGuideStarted >= 5 && player.car.energy >= 25)
      firstRaceGuide = 'boost'
    if (firstRaceGuide === 'done') {
      guide.remove()
      return
    }
    if (guide.dataset.step === firstRaceGuide) return
    guide.dataset.step = firstRaceGuide
    const [title, control] = firstRaceGuide === 'drive'
      ? ['Finish 3 laps', touch
        ? (autoGas ? 'Steer with the left control' : 'Press the pedal to accelerate')
        : '↑ Accelerate · ← → Steer']
      : firstRaceGuide === 'drift'
        ? ['Drift to charge nitro', touch ? 'Steer and hold Drift' : 'Steer and hold SPACE']
        : ['Nitro ready', touch ? 'Tap ⚡' : 'Press SHIFT']
    guide.querySelector('small')!.textContent = t(title)
    guide.querySelector('span')!.textContent = t(control)
  }
  function cycle() {
    cam = ((cam + 1) % 3) as View
    watch(true)
    refresh()
  }
  function pause() {
    if (mode !== 'grid' && mode !== 'race') return
    previous = mode
    mode = 'pause'
    feedback.update(player.car, false, false)
    // Background tabs can suspend the animation loop before the next frame.
    platform.play(false)
    resetInput()
    clock.remainder = 0
    ui.innerHTML =
      '<section class="poster center modal" role="dialog" aria-modal="true"><small>' +
      t('MOTORVILLE MOTOR CLUB') +
      '</small><h2>' +
      t('Race paused') +
      '</h2><div class="modal-actions"></div></section>'
    // One column of equal buttons (2026-12-11, user: the pause card had
    // buttons of every width); paired actions share a row.
    const actions = ui.querySelector('.modal-actions')!
    const wide = (b: HTMLButtonElement) => (b.classList.add('wide'), b)
    actions.append(
      wide(button(t('Resume'), resume, true)),
      ...(previous === 'race'
        ? [
            wide(
              button(t('Back to last checkpoint'), () => {
                resume()
                resetPlayer()
              }),
            ),
          ]
        : []),
      button(t('Restart'), () => confirmExit(testing ? testDrive : start)),
      button(t('Home'), () => confirmExit(home)),
    )
    const settingsButton = button(t('Settings'), () => settings(resume))
    actions.append(touch ? settingsButton : wide(settingsButton))
    if (touch)
      actions.append(
        button(t(autoGas ? 'Auto throttle · On' : 'Auto throttle · Off'), () => {
          autoGas = !autoGas
          resume()
        }),
      )
  }
  function tune() {
    pause()
    ui.innerHTML =
      '<section class="poster center modal"><small>' +
      player.car.vehicleId +
      ' · ' +
      t('TEST DRIVE') +
      '</small><h2>' +
      t('Chassis tuning') +
      '</h2><div id="sliders"></div></section>'
    for (const [key, label, min, max, step] of [
      ['accel', 'Acceleration (m/s²)', 5, 12, 0.1],
      ['stiffnessScale', 'Tire stiffness scale', 1, 6, 0.1],
      ['steering', 'Steering multiplier', 0.7, 1.3, 0.01],
    ] as const) {
      const row = document.createElement('label'),
        slider = document.createElement('input'),
        value = document.createElement('output')
      row.textContent = t(label) + ' '
      slider.type = 'range'
      slider.min = String(min)
      slider.max = String(max)
      slider.step = String(step)
      slider.value = String(player.car.config[key])
      value.value = slider.value
      slider.oninput = () => {
        player.car.config[key] = Number(slider.value)
        value.value = slider.value
      }
      row.append(slider, value)
      ui.querySelector('#sliders')!.append(row)
    }
    for (const [label, offset] of [
      ['Straight', 0],
      ['8° ramp', -21],
      ['15° ramp', 21],
    ] as const) {
      ui.querySelector('section')!.append(
        button(t(label), () => {
          player.car.reset(labOrigin.x + offset, labOrigin.z, 0)
          brakeFrom = null
          brakeDistance = 0
          resume()
          watch(true)
        }),
      )
    }
    ui.querySelector('section')!.append(
      button(t('Resume'), resume, true),
      button(t('Leave test drive'), () => { home(); returnFromDrive() }),
    )
  }
  function confirmExit(action: () => void) {
    ui.innerHTML =
      '<section class="poster center modal" role="dialog" aria-modal="true"><small>' +
      t('RACE CONTROL') +
      '</small><h2>' +
      t('Discard this race?') +
      '</h2><p>' +
      t('Your current lap and race time will be lost.') +
      '</p><div class="modal-actions"></div></section>'
    ui.querySelector('.modal-actions')!.append(button(t('Keep racing'), resume, true), button(t('Discard'), action))
  }
  function resume() {
    mode = previous
    clock.remainder = 0
    resetInput()
    hud()
  }
  /** Banner shown the moment the player crosses the line in a Grand Prix. */
  let finishShown = 0
  /** Car the camera follows: 0 is the player; after the finish the player can watch any car. */
  let viewed = 0
  /** After the player's finish in a Grand Prix: AI drives their car, the camera may switch cars. */
  const spectating = () => mode === 'race' && eventMode === 'GP' && player.finish > 0
  function spectate(step: number) {
    if (!spectating()) return
    viewed = (viewed + step + entries.length) % entries.length
    rig.reset()
    spectateLabel()
  }
  function spectateLabel() {
    const label = ui.querySelector('.spectate b')
    if (!label) return
    const e = entries[viewed]
    label.textContent = (viewed ? e.name : t('You')) + ' · ' + vehicle(e.car.vehicleId).name
  }
  function finishBanner() {
    finishShown = time
    feedback.tone(660, 880, 0.3)
    const place = racePlace(entries, player)
    const banner = document.createElement('section')
    banner.className = 'poster center finish-banner'
    const title = document.createElement('h2')
    title.textContent = t('FINISHED')
    const line = document.createElement('p')
    line.textContent = t('Place {rank} / 8 · {result}', { rank: place, result: raceTime(player.finish) })
    const timer = document.createElement('small')
    timer.className = 'finish-timer'
    // Watch the rest of the race (2026-12-12, user): the AI drives on for the
    // player; ◀ ▶ (or ← → / A D) switch the camera between the cars.
    const watchBar = document.createElement('div')
    watchBar.className = 'spectate'
    const prev = button('◀', () => spectate(-1)),
      next = button('▶', () => spectate(1))
    prev.setAttribute('aria-label', t('Previous car'))
    next.setAttribute('aria-label', t('Next car'))
    const label = document.createElement('span')
    label.innerHTML = '<small></small><b></b>'
    label.querySelector('small')!.textContent = t('Watching')
    watchBar.append(prev, label, next)
    banner.append(title, line, watchBar, button(t('Results'), finish, true), timer)
    ui.append(banner)
    spectateLabel()
    // The big banner moves to the bottom edge after a moment so the view stays clear.
    setTimeout(() => banner.classList.add('docked'), 2500)
  }
  const raceEndAfter = 30
  function finish() {
    if (mode === 'results') return
    mode = 'results'
    platform.play(false)
    finishShown = 0
    const order = entries.slice().sort(compareRaceOrder)
    const cp = eventMode === 'CP',
      cpOrder = checkpoint.order(entries),
      cc = eventMode === 'CC',
      rank = cp ? cpOrder.indexOf(0) + 1 : cc ? crown.rank(0) : order.indexOf(player) + 1,
      completed = cp || cc || player.finish > 0
    const playedVictory = completed && rank === 1 && prefs.music && feedback.effect('victory_jingle', 0.43)
    if (!playedVictory) {
      feedback.tone(440, 550, 0.18)
      feedback.tone(554, 660, 0.2, 0.06, 0.16)
      feedback.tone(660, 880, 0.4, 0.06, 0.34)
    }
    // Touring courses keep their bests in the per-course map.
    const best = () => (circuit ? (profile.bests[trackId] ?? 0) : profile.best)
    const previousBest = best()
    const reward = award(profile, eventId, rank, cp || cc || touring ? 0 : player.finish, completed, {
      driftSeconds: player.car.scoredDrift,
      comeback: eventMode === 'GP' && comeback,
      shortcut: eventMode === 'GP' && player.branchCount > 0,
      clean: eventMode === 'GP' && player.resets === 0,
      crownSeconds: cc ? crown.scores[0] : 0,
      bestLap: cp || cc || touring ? 0 : player.bestLap,
    })
    const report = lastAward
    if (touring && player.finish && (!best() || player.finish < best())) {
      profile.bests[trackId] = player.finish
    }
    const newBest =
      eventMode === 'GP' && player.finish > 0 && (!previousBest || player.finish < previousBest)
    const saved = saveProfile(profile)
    const secs = raceTime
    const section = document.createElement('section')
    section.className = 'poster center results club-results'
    const add = (tag: string, text: string, className = '') => {
      const el = document.createElement(tag)
      el.textContent = text
      if (className) el.className = className
      section.append(el)
      return el
    }
    section.append(clubMark())
    add('small', t(!completed ? 'DNF' : rank === 1 ? 'Winner' : rank <= 3 ? 'Podium' : 'Finished'), 'result-status')
    section.dataset.rank = String(rank)
    add('h2', cp ? t('Checkpoint Rush') : cc ? t('Crown Chase') : t(tracks[trackId].event))
    add(
      'p',
      t('Place {rank} / 8 · {result}', {
        rank,
        result: cp
          ? t('{n} pts', { n: checkpoint.scores[0] })
          : cc
            ? t('{n} s held', { n: crown.scores[0].toFixed(1) })
            : completed
              ? secs(player.finish)
              : t('Finish window closed'),
      }),
      'place',
    )
    add(
      'p',
      vehicle(profile.vehicle).name + ' · ' + (cp
        ? t('{n} checkpoint windows', { n: checkpoint.cycle })
        : cc
          ? t('Best crown hold {n} s', { n: profile.crownBest.toFixed(1) })
          : touring
            ? t('{track} best {time}', {
                track: t(tracks[trackId].name),
                time: best() ? secs(best()) : '—',
              })
            : t('Local GP best {time}', { time: profile.best ? secs(profile.best) : '—' })) +
        (newBest ? ' · ' + t('New best time!') : '') +
        (saved ? '' : t(' · storage unavailable')),
    )
    // Reward breakdown: every token line, challenges and the next garage goal.
    const reward_ = document.createElement('div')
    reward_.className = 'reward'
    const head = document.createElement('b')
    head.textContent = t('Rewards')
    const list = document.createElement('ul')
    for (const line of report.lines) {
      const li = document.createElement('li')
      li.innerHTML = '<span></span><b></b>'
      li.querySelector('span')!.textContent = t(line.label)
      li.querySelector('b')!.textContent = '+' + line.tokens
      list.append(li)
    }
    if (!report.lines.length) {
      const li = document.createElement('li')
      li.textContent = report.repeat
        ? t('Already rewarded for this event.')
        : t('No reward for an unfinished race.')
      list.append(li)
    }
    const total = document.createElement('p')
    total.className = 'total'
    total.textContent = t('Total +{n} · Balance {balance}', { n: reward, balance: profile.tokens })
    reward_.append(head, list, total)
    for (const id of report.unlocked) {
      const ch = challenges.find((c) => c.id === id)!
      const note = document.createElement('p')
      note.className = 'unlock'
      note.textContent = t('Challenge complete · {title} · claim {n} in Challenges', {
        title: t(ch.title),
        n: ch.tokens,
      })
      reward_.append(note)
    }
    const goals = [
      ...playableVehicles()
        .filter((id) => !profile.cars.includes(id))
        .map((id) => ({ name: vehicle(id).name, price: vehiclePrices[id] })),
      ...finishes
        .map((name, i) => ({ name: t('{item} paint', { item: t(name) }), price: 30, i }))
        .filter(({ i }) => !profile.unlocked.includes(i))
        .slice(0, 1),
    ].sort((a, b) => a.price - b.price)
    if (goals.length) {
      const goal = goals.find((g) => g.price > profile.tokens) ?? goals[0]
      const next = document.createElement('p')
      next.className = 'goal'
      next.textContent =
        goal.price <= profile.tokens
          ? t('You can afford {item} in the Garage', { item: goal.name })
          : t('Next: {item} · {need} more', { item: goal.name, need: goal.price - profile.tokens })
      reward_.append(next)
    }
    const body = document.createElement('div')
    body.className = 'result-body'
    section.append(body)
    ui.replaceChildren(section)
    const standings = document.createElement('ol')
    standings.className = 'standings'
    const classified = cp
      ? cpOrder.map((i) => entries[i])
      : cc
        ? entries
            .slice()
            .sort((a, b) => crown.scores[entries.indexOf(b)] - crown.scores[entries.indexOf(a)])
        : order
    classified.forEach((e) => {
      const row = document.createElement('li')
      if (e === player) row.className = 'you'
      const racer = document.createElement('span')
      racer.textContent = t(e.name)
      const clock = document.createElement('b')
      const status = document.createElement('span')
      status.className = 'finish-status'
      clock.textContent = cp
        ? t('{n} pts', { n: checkpoint.scores[entries.indexOf(e)] })
        : cc ? t('{n} s held', { n: crown.scores[entries.indexOf(e)].toFixed(1) })
          : e.finish ? secs(e.finish) : '—'
      if (!cp && !cc) status.textContent = t(e.finish ? 'Finished' : player.finish ? 'Still racing' : 'DNF')
      row.append(racer, clock, status)
      standings.append(row)
    })
    const classification = document.createElement('div')
    classification.className = 'classification'
    const standingsTitle = document.createElement('b')
    standingsTitle.textContent = t('Standings')
    classification.append(standingsTitle, standings)
    if (eventMode === 'GP' && player.bestLap > 0) {
      const stat = document.createElement('p')
      stat.textContent = t('Fastest lap') + ' · ' + raceTime(player.bestLap)
      reward_.append(stat)
    }
    body.append(classification, reward_)
    const actions = document.createElement('footer')
    section.append(actions)
    actions.append(
      button(t('Rematch'), start, true),
      button(t('Garage'), () => {
        if (touring) {
          const url = new URL(location.href)
          url.searchParams.delete('track')
          url.searchParams.set('menu', 'garage')
          location.assign(url)
          return
        }
        home()
        garage()
      }),
      button(t('Home'), home),
    )
    if (platform.offersRewards && completed) {
      const bonus = button(t('Watch ad · +10'), async () => {
        const controls = ui.querySelectorAll('button')
        controls.forEach((b) => (b.disabled = true))
        const ok = await platform.reward()
        controls.forEach((b) => (b.disabled = false))
        if (ok) {
          profile.tokens += 10
          const stored = saveProfile(profile)
          bonus.textContent = stored
            ? t('Bonus claimed · {n}', { n: profile.tokens })
            : t('Bonus claimed · save unavailable')
          bonus.disabled = true
          total.textContent = t('Total +{n} · Balance {balance}', { n: reward + 10, balance: profile.tokens })
        } else bonus.textContent = t('Ad unavailable · Try again')
      })
      actions.append(bonus)
    }
  }
  let padShoulders = { prev: false, next: false }
  function refresh() {
    refreshFirstRaceGuide()
    const h = ui.querySelector('.hud')
    if (!h) return
    const c = player.car,
      rank = racePlace(entries, player)
    const lap = ui.querySelector<HTMLElement>('.speed .lap')!
    lap.hidden = testing || eventMode !== 'GP'
    lap.textContent = t('LAP {lap}/{n}', { lap: Math.min(raceLaps, player.lap), n: raceLaps })
    h.classList.toggle('rank', !testing && eventMode === 'GP')
    if (testing) h.textContent = t('TEST DRIVE · {car}', { car: player.car.vehicleId })
    else {
      h.innerHTML = '<small></small><b></b><span>/8</span>'
      h.querySelector('small')!.textContent = t('POS')
      h.querySelector('b')!.textContent = String(rank)
    }
    if (eventMode === 'CC' && !testing)
      h.textContent = t('CROWN · {holder}   {left} s   /   Held {held} s', {
        holder: t(entries[crown.holder]?.name ?? 'Centre plaza'),
        left: Math.ceil(crown.remaining),
        held: crown.scores[0].toFixed(1),
      })
    if (eventMode === 'CP' && !testing)
      h.textContent =
        t('GATE {n} · {pts} pts · {left} s', {
          n: checkpoint.cycle,
          pts: checkpoint.scores[0],
          left: Math.ceil(checkpoint.remaining),
        }) + (checkpoint.window <= 2 ? t(' · Next gate opening') : '')
    const v = c.body.linvel(),
      speed = Math.round(3.6 * Math.hypot(v.x, v.z))
    ui.querySelector('.speed b')!.textContent = String(speed)
    const gear = ui.querySelector<HTMLElement>('.drive-gear')!
    gear.textContent = c.gear === 0 ? 'R' : String(c.gear)
    gear.setAttribute('aria-label', c.gear === 0 ? t('Reverse') : t('Gear {n}', { n: c.gear }))
    const reset = ui.querySelector<HTMLButtonElement>('.reset-car')
    if (reset) reset.disabled = mode !== 'race' || !!player.finish
    ui.querySelector<HTMLElement>('.speed')!.style.setProperty('--needle', -120 + Math.min(1, speed / 260) * 240 + 'deg')
    ui.querySelector('.speed .turbo-n')!.textContent = t('TURBO {n} / 100', { n: Math.floor(c.energy) })
    ui.querySelector<HTMLElement>('.speed .turbo s')!.style.width = Math.min(100, c.energy) + '%'
    // Turbo charging feedback: the bar glows and a tag names the source.
    const drafting = c.draftTime >= 0.8,
      charging = c.driftEnergyThisTick > 0
    ui.querySelector('.speed .turbo')!.classList.toggle('charging', drafting || charging)
    const note = ui.querySelector<HTMLElement>('.speed .note')!
    note.hidden = !(drafting || charging) || testing
    note.textContent = charging ? t('DRIFT CHARGE') : t('SLIPSTREAM')
    const pit = ui.querySelector<HTMLElement>('.pit')!
    pit.hidden =
      testing ||
      eventMode !== 'GP' ||
      player.index < pitEntry - 15 ||
      player.index > pitExit ||
      player.lap > 2
    // Pit Stop Upgrade cards (2026-12-11): the three offers as touch /
    // click / 1-2-3 cards with the part picture, its real effects and the
    // pick; the race never pauses. After the stop, the line names the part.
    const fitted = !!player.pitChoice && player.pitLap === player.lap
    const offering = !pit.hidden && !fitted
    if (!pit.hidden) pit.textContent = fitted ? t('Fitted · {part}', { part: t(parts[player.pitChoice!].name) }) : ''
    pit.hidden ||= offering
    pitCards(offering)
    // Gamepad: LB / RB step the pick through none → A → B → C (edge-triggered).
    const shoulders = readPadShoulders()
    if (offering && shoulders) {
      const step = (shoulders.next && !padShoulders.next ? 1 : 0) - (shoulders.prev && !padShoulders.prev ? 1 : 0)
      if (step) player.pitWish = ((player.pitWish + 1 + step + 4) % 4) - 1
    }
    padShoulders = shoulders ?? { prev: false, next: false }
    // A GP gate the player drove past without scoring holds their position
    // back: say so, instead of a silent wrong place.
    if (!testing && eventMode === 'GP' && !player.finish && player.missedGate()) {
      pit.hidden = false
      pit.textContent = t(touch ? 'Missed checkpoint · tap Reset to return' : 'Missed checkpoint · press R to return')
    }
    const countEl = ui.querySelector<HTMLElement>('.count')!
    const countText =
      mode === 'grid'
        ? String(Math.ceil(count))
        : !testing && perfectStart && time < 1.4
          ? t('PERFECT START!')
          : !testing && time < 0.7
            ? t('GO!')
            : ''
    // Countdown plate in the HUD style (gold tag over a big italic numeral);
    // rebuilt and re-punched only when the value changes.
    if (countEl.dataset.v !== countText) {
      countEl.dataset.v = countText
      countEl.classList.toggle('long', mode !== 'grid' && countText !== '' && perfectStart && time < 1.4)
      countEl.classList.toggle('go', mode !== 'grid' && countText !== '')
      countEl.replaceChildren()
      if (countText) {
        const tag = document.createElement('small')
        tag.textContent = mode === 'grid' ? t('READY') : t('START')
        const big = document.createElement('b')
        big.textContent = countText
        countEl.append(tag, big)
        countEl.classList.remove('pop')
        void countEl.offsetWidth
        countEl.classList.add('pop')
      }
    }
    // The 3D cabin already carries the dashboard; the speed box covers readouts.
    ui.querySelector<HTMLElement>('.dash')!.hidden = true
    ui.querySelector('#dial')!.textContent = speed + ' kph'
    ui.querySelector('#rpm')!.textContent = Math.round(c.rpm) + ' rpm'
    const map = ui.querySelector<HTMLCanvasElement>('canvas.minimap')
    if (map)
      drawMinimap(map, line, {
        skip: sprint ? hidden : undefined,
        cars: entries.map((e) => e.car.body.translation()),
        highlight: eventMode === 'CC' ? crown.holder : -1,
        gates: eventMode === 'CP' ? [checkpoint.next, checkpoint.index] : [],
        heading: (() => {
          const q = player.car.body.rotation()
          return Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))
        })(),
      })
    const diag = ui.querySelector<HTMLElement>('.diag')!
    diag.hidden = !debug
    if (debug)
      diag.textContent =
        (testing
          ? 'Brake ' + brakeDistance.toFixed(2) + ' m   Session ' + elapsedLab.toFixed(1) + ' s\n'
          : '') +
        'Fz N   ' +
        c.wheelLoad.map(Math.round).join(' / ') +
        '\nSlip   ' +
        ((c.slip * 180) / Math.PI).toFixed(1) +
        '°   time ' +
        time.toFixed(2) +
        ' s\nStep   ' +
        physicsMs.toFixed(2) +
        ' ms   frame ' +
        frameMs.toFixed(1) +
        ' ms\nDraws  ' +
        renderer.info.render.calls +
        '   dropped ' +
        clock.dropped.toFixed(3) +
        ' s'
  }
  function recover(i: number) {
    const entry = entries[i]
    // The car jumps back to the road: end its tyre marks and its flame.
    effects.vfx.respawn(i)
    if (testing) return entry.reset(entries, { ...labOrigin, yaw: 0 })
    if (eventMode === 'CC') {
      const restored = entry.reset(entries, crownGrid(i))
      if (restored) crown.drop(entries, i)
      return restored
    }
    return entry.reset(entries)
  }
  function resetPlayer() {
    if (mode === 'race' && !player.finish) recover(0)
  }
  /** One VehicleInput per physics tick from every device (INPUT_MANAGER_SPEC). */
  function readDriver() {
    const sources = [readKeyboard(keys), touchInput.source],
      pad = readGamepad()
    if (pad) sources.push(pad)
    const car = player.car
    const context = {
      speedRatio: Math.abs(car.speed) / car.config.target,
      range: car.analogRange(steerFilter.shape.rangeMargin),
      drift: car.drift,
    }
    lastInput = toPhysics(combine(sources, steerFilter, dt, context, autoGas))
    return lastInput
  }
  function tick() {
    if (mode !== 'grid' && mode !== 'race') return
    cars.forEach((c, i) => {
      priorPos[i].copy(c.body.translation())
      priorRot[i].copy(c.body.rotation())
    })
    const active = mode === 'race',
      // QA: `?autopilot` lets the bot driver steer the player car (captures);
      // the drift, nitro and steer keys still apply on top (VFX captures).
      input =
        autopilot && active && !testing && !player.finish
          ? {
              ...player.drive(),
              drift: keys.has('Space'),
              boost: keys.has('ShiftLeft'),
              ...(keys.has('KeyA') ? { turn: 1 } : keys.has('KeyD') ? { turn: -1 } : {}),
            }
          : readDriver()
    if (testing) {
      const car = player.car
      car.step(input)
      world.step()
      elapsedLab += dt
      time = elapsedLab
      recording.record(car, input)
      const p = car.body.translation()
      if (input.brake && car.speed > 1 && !brakeFrom) brakeFrom = new T.Vector3().copy(p)
      if (brakeFrom) {
        brakeDistance = Math.hypot(p.x - brakeFrom.x, p.z - brakeFrom.z)
        if (!input.brake || car.speed <= 0.2) brakeFrom = null
      }
      if (
        player.needsRecovery(
          input.gas > 0 && !input.brake,
          Math.abs(p.x - labOrigin.x) > 70 ||
            p.z < labOrigin.z - 85 ||
            p.z > labOrigin.z + 505 ||
            p.y < -5,
        )
      )
        recover(0)
      return
    }
    entries.forEach((e, i) =>
      e.car.step(
        active && (!e.finish || eventMode === 'GP')
          ? i
            ? eventMode === 'CC'
              ? crown.drive(entries, i)
              : eventMode === 'CP'
                ? checkpoint.drive(e)
                : e.drive()
            : // Finished: the bot driver takes the player's car round (cool-down lap).
              e.finish
              ? e.drive()
              : input
          : idle(),
      ),
    )
    world.step()
    // Sparks from this step's real contacts (points, normal, impulse).
    vfxSim += dt
    if (prefs.effects) effects.vfx.collect(world, entries.map((e) => e.car.body), vfxSim)
    if (mode === 'grid') {
      const last = Math.ceil(count)
      // Perfect start: press gas in the last half second of the countdown.
      gasFrom = input.gas > 0 ? (gasFrom < 0 ? count : gasFrom) : -1
      count -= dt
      if (count <= 0) {
        mode = 'race'
        if (firstVisit) {
          firstVisit = false
          try {
            platform.storage.setItem('pmm.hasDriven', '1')
          } catch {
            /* Session-only mode */
          }
        }
        time = 0
        perfectStart = !autoGas && gasFrom >= 0 && gasFrom <= perfectWindow
        if (perfectStart) player.car.launch = 1.2
        if (!feedback.effect('countdown_go', 0.43)) feedback.tone(660, 880, 0.28)
        if (perfectStart) feedback.tone(880, 1320, 0.2)
      } else if (Math.ceil(count) !== last) {
        if (!feedback.effect(last === 3 ? 'countdown_2' : 'countdown_1', 0.38))
          feedback.tone(365, 365, 0.15)
      }
    }
    if (!active) return
    time += dt
    updateDraft(cars)
    const previousLap = player.lap
    entries.forEach((e, i) => {
      const p = e.car.body.translation()
      const outside =
        p.y < -3 ||
        Math.abs(p.x) > bounds.x ||
        Math.abs(p.z) > bounds.z
      const bot = i > 0 || e.finish > 0
      if (e.needsRecovery(bot || (input.gas > 0 && !input.brake), outside, bot && eventMode === 'GP')) {
        recover(i)
        return
      }
      if (eventMode === 'GP') e.update(time)
      else e.index = nearby(p.x, p.z).index
    })
    if (eventMode === 'CP') {
      checkpoint.tick(entries)
      if (checkpoint.done) finish()
      return
    }
    if (eventMode === 'CC') {
      crown.tick(entries)
      if (crown.done) finish()
      return
    }
    if (raceLaps > 1 && player.lap === raceLaps && previousLap < raceLaps)
      feedback.effect('final_lap', 0.38)
    const position = racePlace(entries, player)
    if (position >= 7) fellBehind = true
    if (fellBehind && position <= 3) comeback = true
    if (!firstFinish && entries.some((e) => e.finish)) firstFinish = time
    if (player.finish && !finishShown) finishBanner()
    const timer = ui.querySelector('.finish-timer')
    // The race ends when everyone is home or 30 s after the winner; until then
    // the finished player watches (their car on AI).
    if (timer && finishShown)
      timer.textContent = t('Results in {n}', { n: Math.max(1, Math.ceil(raceEndAfter - (time - firstFinish))) })
    if (entries.every((e) => e.finish) || (firstFinish && time - firstFinish >= raceEndAfter)) finish()
  }
  const factoryKit = stock()
  const beamFrom = new T.Vector3(),
    beamTo = new T.Vector3()
  let pitKey = ''
  /** Renders the pit upgrade cards; DOM is rebuilt only when the offer or pick changes. */
  function pitCards(show: boolean) {
    const box = ui.querySelector<HTMLElement>('.pit-cards')
    if (!box) return
    box.hidden = !show
    if (!show) {
      pitKey = ''
      return
    }
    const offer = drawParts(player.seed, player.lap)
    const key = player.lap + ':' + player.pitWish + ':' + offer.join()
    if (key === pitKey) return
    pitKey = key
    box.replaceChildren(
      ...offer.map((id, k) => {
        const card = document.createElement('button')
        card.type = 'button'
        card.className = 'pit-card' + (player.pitWish === k ? ' picked' : '')
        card.setAttribute('aria-pressed', String(player.pitWish === k))
        // Compact chips (2026-12-11, user: the three big cards blocked the
        // view): letter, name and effects on one slim strip above the road.
        const lane = document.createElement('i')
        lane.textContent = ['A', 'B', 'C'][k]
        if (!touch) lane.title = String(k + 1)
        const text = document.createElement('span')
        const name = document.createElement('b')
        name.textContent = t(parts[id].name)
        const list = document.createElement('ul')
        for (const line of effectLines(id)) {
          const li = document.createElement('li')
          li.className = line.good ? 'up' : 'down'
          li.textContent = t(line.label) + ' ' + (line.percent > 0 ? '+' : '') + line.percent + '%'
          list.append(li)
        }
        text.append(name, list)
        card.title = t(parts[id].name) + ' · ' + t('This race')
        card.append(lane, text)
        card.addEventListener('pointerdown', (e) => {
          e.stopPropagation()
          player.pitWish = player.pitWish === k ? -1 : k
        })
        return card
      }),
    )
  }
  // Name tags over the cars in a race (2026-12-12, user): place and name,
  // fading out with distance; the followed car has none.
  const tagLayer = document.createElement('div')
  tagLayer.className = 'name-tags'
  tagLayer.setAttribute('aria-hidden', 'true')
  // Over the 3D view, under the HUD and the finish bar.
  ui.before(tagLayer)
  const tags: HTMLElement[] = []
  const tagAt = new T.Vector3()
  function nameTags(camera: T.Camera) {
    const show = (mode === 'race' || mode === 'grid') && !testing && eventMode === 'GP'
    tagLayer.hidden = !show
    // The player no longer drives after the finish: hide the touch controls.
    document.body.classList.toggle('spectating', spectating())
    if (!show) return
    const box = renderer.domElement.getBoundingClientRect()
    entries.forEach((e, i) => {
      let tag = tags[i]
      if (!tag) {
        tag = tags[i] = document.createElement('span')
        tag.className = 'name-tag'
        tag.innerHTML = '<i></i><b></b>'
        tagLayer.append(tag)
      }
      tag.classList.toggle('you', i === 0)
      const root = models[i].root
      // 35 cm over this car's roof, measured once while it stands on the grid.
      if (root.userData.tagHeight === undefined) {
        root.updateMatrixWorld(true)
        root.userData.tagHeight = new T.Box3().setFromObject(models[i].shell).max.y - root.position.y + 0.35
      }
      tagAt.copy(root.position)
      tagAt.y += root.userData.tagHeight
      const distance = tagAt.distanceTo(camera.position)
      tagAt.project(camera)
      // A car right by the camera (passing the followed one) would throw its tag across the view.
      const visible = i !== viewed && distance > 7 && distance < 90 && tagAt.z < 1 && Math.abs(tagAt.x) < 1.05 && Math.abs(tagAt.y) < 1.05
      tag.style.visibility = visible ? 'visible' : 'hidden'
      if (!visible) return
      tag.querySelector('i')!.textContent = String(racePlace(entries, e))
      tag.querySelector('b')!.textContent = i ? e.name : t('You')
      tag.style.opacity = String(Math.min(1, (90 - distance) / 30))
      tag.style.transform = `translate(${box.left + ((tagAt.x + 1) / 2) * box.width}px, ${box.top + ((1 - tagAt.y) / 2) * box.height}px) translate(-50%, -100%)`
    })
  }
  function watch(snap = false) {
    if (snap) rig.reset()
    const homeView = mode === 'home'
    if (homeView) {
      const kit = comparing ? practiceKit : previewKit ?? profile.kits[display.id] ?? factoryKit
      display.applyKit(kit)
      // Soft floor shadow, redrawn only when the fitted parts change.
      if (studioLook()) contactShadow(renderer, display.root, JSON.stringify(kit))
      useContactShadow(display.root, studioLook())
    }
    display.root.visible = homeView
    stage.visible = homeView
    if (homeView) return viewer.frame(stage, display.root, frameMs, calmMotion.matches)
    if (viewed && !spectating()) viewed = 0
    const followed = entries[viewed] ?? player,
      // Only the player's car has a cockpit interior: other cars use the chase view.
      view = viewed && cam === View.Cockpit ? View.Chase : cam
    const used = rig.update({
      root: models[viewed].root,
      car: followed.car,
      view,
      home: false,
      frameMs,
      snap,
      effects: prefs.effects,
      cockpit: vehicle(followed.car.vehicleId).cockpit,
    })
    nameTags(used)
    if (shotOverride && used instanceof T.PerspectiveCamera) {
      used.position.set(...shotOverride.eye)
      used.lookAt(...shotOverride.target)
      if (shotOverride.fov && used.fov !== shotOverride.fov) {
        used.fov = shotOverride.fov
        used.updateProjectionMatrix()
      }
    }
    backdrop.update(used)
    if (backdrop.group.userData.hidden) backdrop.group.visible = false
    if (nightRig) nightRig.update(models[0].root, (k) => entries[k]?.car.braking ?? 0)
    if (headBeam || beamDecal) {
      const root = models[0].root
      root.updateMatrixWorld()
      if (headBeam) {
        headBeam.position.copy(root.localToWorld(beamFrom.set(0, 1.4, 1.9)))
        headBeam.target.position.copy(root.localToWorld(beamTo.set(0, -0.8, 26)))
      }
      if (beamDecal) beamDecal.matrix.copy(root.matrixWorld)
    }
    // Front wheels left (positive angle) turn the rim counter-clockwise.
    interior.steering.rotation.z = -player.car.angle * 2.5
    const inside = cam === View.Cockpit && viewed === 0
    interior.cabin.visible = inside
    models[0].shell.visible = !inside
    models[0].trim.visible = !inside
    const seated = models[0].root.getObjectByName('driver')
    if (seated) seated.visible = !inside
    return used
  }
  document.addEventListener('keydown', (e) => {
    // Pit cards: 1 / 2 / 3 pick (again to clear) while the offer is shown.
    const cardsShown = !ui.querySelector<HTMLElement>('.pit-cards')?.hidden
    if (cardsShown && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
      const k = Number(e.code.slice(5)) - 1
      player.pitWish = player.pitWish === k ? -1 : k
    }
    if (
      ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) &&
      mode === 'race'
    )
      e.preventDefault()
    if (!e.repeat) {
      if (e.code === 'Escape' && closeSettings) {
        closeSettings()
        return
      }
      if (e.code === 'Escape') {
        if (mode === 'pause') resume()
        else pause()
      }
      if (spectating()) {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') spectate(-1)
        if (e.code === 'ArrowRight' || e.code === 'KeyD') spectate(1)
        if (e.code === 'Enter') finish()
      }
      if (mode === 'race' || mode === 'grid') {
        if (e.code === 'KeyC') cycle()
        if (e.code === 'KeyR') resetPlayer()
        if (e.code === 'F3') {
          e.preventDefault()
          debug = !debug
          refresh()
        }
      }
    }
    if (mode === 'race' || mode === 'grid') keys.add(e.code)
  })
  document.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  const budget = Number(new URLSearchParams(location.search).get('autoBudget')) || (touch ? 33.3 : 16.7)
  const auto = new AutoQuality(touch ? 'low' : 'high', budget)
  function currentTier(): Tier {
    return prefs.quality === 'auto' ? auto.current : tierNamed(prefs.quality)
  }
  /** Every mesh casts and receives except effects and blob shadows. */
  function shadowFlags(root: T.Object3D) {
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || o.userData.noShadow) return
      o.castShadow = !o.userData.receiveOnly
      o.receiveShadow = true
    })
  }
  function applyShadows() {
    const size = currentTier().shadow,
      on = size > 0,
      type = prefs.pixel ? T.BasicShadowMap : T.PCFShadowMap
    if (renderer.shadowMap.enabled !== on || renderer.shadowMap.type !== type) {
      renderer.shadowMap.enabled = on
      renderer.shadowMap.type = type
      for (const root of [scene, garageScene])
        root.traverse((o) => {
          if (o instanceof T.Mesh)
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true
        })
    }
    sun.castShadow = on
    keyLight.castShadow = on && studio
    if (on && sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    }
  }
  function followSun(focus: T.Vector3) {
    // Snap to shadow texels so edges do not crawl while driving.
    const texel = (span * 2) / Math.max(1, sun.shadow.mapSize.x)
    sun.target.position.set(
      Math.round(focus.x / texel) * texel,
      focus.y,
      Math.round(focus.z / texel) * texel,
    )
    sun.position.copy(sun.target.position).add(sunOffset)
  }
  function resize() {
    // Pixel picture: a low-resolution frame upscaled by CSS. Hybrid: up to the
    // device resolution, capped per tier, with MSAA on the tiers that afford it.
    // The canvas box, not the window: on phones it extends past the visible
    // viewport into the safe-area edges (style.css #world, full bleed).
    const tier = currentTier(),
      box = renderer.domElement.getBoundingClientRect(),
      w = Math.max(1, Math.round(box.width) || innerWidth),
      h = Math.max(1, Math.round(box.height) || innerHeight),
      height = prefs.pixel ? tier.height : tier.smoothHeight,
      s = Math.min(prefs.pixel ? 1 : Math.max(1, devicePixelRatio), (height * 16) / 9 / w, height / h)
    renderer.setSize(Math.round(w * s), Math.round(h * s), false)
    post.setSamples(prefs.pixel ? 0 : tier.samples)
    post.resize(Math.round(w * s), Math.round(h * s))
    post.lineScale = prefs.pixel ? 1 : Math.max(1, (h * s) / 540)
    applyShadows()
    rig.resize(w, h)
  }
  shadowFlags(scene)
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('resize', () => onViewport())
  // Phone browsers change the visible height as the address bar and toolbar
  // slide, and on rotation; keep the canvas and --app-height in step.
  // The renderer is resized, never rebuilt, so selections survive rotation.
  // Density (comfortable / compact / ultra) follows the usable size,
  // orientation and safe area; see src/uiDensity.ts.
  const syncViewport = () => applyDensity(prefs.uiScale, prefs.hudScale)
  let viewportFrame = 0
  const onViewport = () => {
    cancelAnimationFrame(viewportFrame)
    viewportFrame = requestAnimationFrame(() => {
      syncViewport()
      resize()
    })
  }
  syncViewport()
  window.visualViewport?.addEventListener('resize', onViewport)
  window.addEventListener('orientationchange', onViewport)
  document.addEventListener('fullscreenchange', onViewport)
  gridDone()
  bootDone()
  const requestedMenu = new URLSearchParams(location.search).get('menu')
  let firstVisit = true
  try {
    firstVisit = !platform.storage.getItem('pmm.hasDriven')
  } catch {
    /* Session-only mode */
  }
  if (firstVisit && requestedMenu === null && !sprint) start(true)
  else if (touring) start()
  else {
    home()
    if (requestedMenu === 'garage') garage()
    if (requestedMenu === 'parts') workbench()
    if (requestedMenu === 'events') events()
  }
  platform.loaded()
  // iOS only resumes Web Audio inside touchend / click handlers, so keep
  // listening on every gesture until the context is actually running.
  const unlockEvents = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const
  const unlockSound = () => {
    if (audio.state === 'running')
      for (const name of unlockEvents) document.removeEventListener(name, unlockSound, true)
    else void audio.resume()
  }
  for (const name of unlockEvents) document.addEventListener(name, unlockSound, true)
  let last = performance.now(),
    fxClock = 0,
    renderedPanel: Element | null = null
  renderer.setAnimationLoop((now) => {
    frameMs = Math.max(0, now - last)
    last = now
    const panel = ui.firstElementChild
    if (mode === 'home' && panel === renderedPanel && panel?.classList.contains('club-events')) return
    renderedPanel = panel
    const running = mode === 'race' || mode === 'grid',
      begin = performance.now()
    if (running)
      clock.advance(frameMs / 1000, () => {
        const start = performance.now()
        tick()
        stepMs = performance.now() - start
      })
    physicsMs = performance.now() - begin
    for (let i = 0; i < models.length; i++) {
      const c = entries[i].car,
        m = models[i]
      m.applyKit(c.kit)
      m.root.position.copy(c.body.translation())
      m.root.quaternion.copy(c.body.rotation())
      if (running) {
        const alpha = Math.max(0, Math.min(1, clock.remainder / dt))
        m.root.position.lerp(priorPos[i], 1 - alpha)
        m.root.quaternion.slerp(priorRot[i], 1 - alpha)
      }
      m.root.position.y -= c.config.com
      poseWheels(m, c.angle, running ? c.speed * Math.min(0.1, frameMs / 1000) : 0, c.config, c.compression)
      m.brake?.(c.braking)
      if (m.setLod) {
        const level = lodFor(m.root.position.distanceTo(rig.camera.position), m.root.userData.lod ?? 1)
        if (level !== m.root.userData.lod) m.setLod((m.root.userData.lod = level))
      }
    }
    platform.play(mode === 'race')
    feedback.music = prefs.music
    feedback.enabled = prefs.sound && !platform.muted
    const musicScene = mode === 'race' ? 'race' : mode === 'results' ? 'results'
      : panel?.matches('.garage, .shop') ? 'garage' : 'menu'
    feedback.update(player.car, mode === 'race', mode !== 'pause' && !document.hidden, musicScene)
    marker.visible = !testing && eventMode === 'CP' && mode !== 'home'
    if (marker.visible) {
      marker.position.copy(line[checkpoint.index])
      marker.rotation.y = heading(checkpoint.index)
    }
    trophy.visible = !testing && eventMode === 'CC' && mode !== 'home'
    if (trophy.visible) {
      trophy.position.copy(
        crown.holder >= 0 ? entries[crown.holder].car.body.translation() : crownStart,
      )
      trophy.position.y += 1.85
      trophy.rotation.y = time * 1.7
    }
    const camera = watch(),
      fxSeconds = running ? Math.min(0.1, frameMs / 1000) : 0
    fxClock += fxSeconds
    if (prefs.quality === 'auto' && auto.sample(frameMs, mode === 'race')) resize()
    effects.density = currentTier().density
    if (renderer.shadowMap.enabled)
      followSun(mode === 'home' ? display.root.position : (player.car.body.translation() as T.Vector3))
    if (mode === 'home') {
      keyLight.target.position.copy(display.root.position)
      keyLight.position.copy(display.root.position).add(keyOffset)
    }
    // Racing VFX read the physics state; the drawn cars trail it by the
    // interpolation lag, which the effects take back out.
    effects.vfx.setQuality(vfxQualityFor(currentTier().name))
    const lag = running ? (1 - Math.max(0, Math.min(1, clock.remainder / dt))) * dt : 0
    entries.forEach((e, i) => {
      fxCars[i] ??= fxCar(i, e.car.vehicleId)
      fromCar(fxCars[i], e.car, models[i]?.root ?? null, lag)
    })
    fxCars.length = entries.length
    effects.update(
      entries.map((e) => e.car),
      fxCars,
      camera,
      fxClock,
      fxSeconds,
      prefs.effects && mode !== 'home',
    )
    post.enabled = prefs.outlines && currentTier().outlines
    // Comic feedback: speed lines and the dash overlay follow the player's
    // nitro; reduced motion or Driving effects off skips both.
    const lively = prefs.comic && prefs.effects && !calmMotion.matches && mode === 'race'
    const boosting = lively && player.car.boosting
    post.comic = prefs.comic
    // Garage studio look: ambient occlusion in creases, never in a race.
    post.ao = mode === 'home' && studioLook() ? 0.55 : 0
    effects.comic = prefs.comic
    post.time = fxClock
    // Speed lines only while the nitro burns (near-top-speed lines read as
    // nitro without it); they stay on the outer ring, never over the road.
    // Touch screens draw the same lines on the crisp dash canvas instead
    // (the post pass runs at a few hundred pixels there and blurs them).
    post.rush += ((boosting && !touch ? 1 : 0) - post.rush) * Math.min(1, fxSeconds * 6)
    // Nitro dash: the canvas speed lines (with their punch) where the post
    // pass draws none. No text, no edge glow.
    dash.update(
      running && prefs.effects && !calmMotion.matches && player.car.boosting,
      touch || !(post.enabled && prefs.comic),
      fxSeconds,
    )
    if (world3d && mode !== 'home') worldFrame(camera, fxSeconds)
    if (fairScatter && mode !== 'home') fairScatter.update(camera.position)
    if (motorville && mode !== 'home') carnivalFrame(fxSeconds)
    renderer.info.reset()
    post.render(mode === 'home' ? garageScene : scene, camera)
    if (mode === 'home') viewer.afterRender()
    hudElapsed += frameMs
    if (running && hudElapsed >= 90) {
      refresh()
      hudElapsed = 0
    }
  })
  window.addEventListener('pagehide', (event) => {
    resetInput()
    if (event.persisted) {
      pause()
      return
    }
    platform.play(false)
    renderer.setAnimationLoop(null)
    post.dispose()
    renderer.dispose()
    world.free()
    void audio.close()
  })
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('telemetry'))
    Object.defineProperty(window, 'raceTelemetry', {
      get: () => ({
        mode,
        time,
        cam,
        lap: player.lap,
        nextGate: player.next,
        guide:
          eventMode === 'CP'
            ? checkpoint.drive(player)
            : eventMode === 'GP'
              ? player.drive()
              : crown.drive(entries, 0),
        dropped: clock.dropped,
        frameMs,
        steer: player.car.steer,
        input: { ...lastInput },
        throttle: player.car.throttle,
        braking: player.car.braking,
        kit: { ...player.car.kit },
        stepMs,
        physicsMs,
        airTicks: player.car.airTicks,
        landingSpeed: player.car.landingSpeed,
        slip: player.car.slip,
        drift: player.car.drift,
        boost: player.car.boosting,
        drawCalls: renderer.info.render.calls,
        // Bots' detail level and camera distance (Phase 9 distance LOD).
        botLods: models.slice(1).map((m) => [m.id, m.root.userData.lod ?? null, +m.root.position.distanceTo(rig.camera.position).toFixed(1)]),
        tier: currentTier().name,
        autoQuality: auto.log,
        shadows: renderer.shadowMap.enabled,
        triangles: renderer.info.render.triangles,
        comic: prefs.comic,
        pixel: prefs.pixel,
        render: [renderer.domElement.width, renderer.domElement.height],
        position: player.car.body.translation(),
        speed: player.car.speed,
        gear: player.car.gear,
        rpm: player.car.rpm,
        resets: player.resets,
        energy: player.car.energy,
        contacts: player.car.contacts,
      }),
    })
  if (new URLSearchParams(location.search).has('telemetry'))
    // Capture tooling only: hold the chase camera at a fixed eye / target
    // (undefined releases it). Used for set-piece and acceptance stills.
    Object.defineProperty(window, 'raceShot', {
      value: (shot?: typeof shotOverride) => {
        shotOverride = shot
        // Bird's-eye stills: hide the camera-following backdrop rings and
        // thin the fog (fog: density multiplier).
        backdrop.group.userData.hidden = shot?.backdrop === false
        if (scene.fog instanceof T.FogExp2) {
          baseFog ||= scene.fog.density
          scene.fog.density = baseFog * (shot?.fog ?? 1)
        }
      },
    })
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('telemetry'))
    // Racing VFX counters (pools, bursts, marks, flames, CPU ms).
    Object.defineProperty(window, 'raceVfx', { value: Object.assign(() => effects.vfx.stats(fxClock), { manager: () => effects.vfx }) })
  if (new URLSearchParams(location.search).has('telemetry'))
    // Capture tooling only: the scene, for probes that list what sits where.
    Object.defineProperty(window, 'raceScene', { value: scene })
  if (new URLSearchParams(location.search).has('telemetry'))
    // Capture tooling only: put the player car on the centreline at index i.
    Object.defineProperty(window, 'raceWarp', {
      value: (i: number) => {
        const p = line[i]
        player.car.reset(p.x, p.z, heading(i), roadHeight(p.z, p.x))
        player.car.freeze = 0
        effects.vfx.respawn(0)
      },
    })
}
boot().catch((error) => {
  console.error(error)
  bootFailed()
  ui.innerHTML =
    '<section class="poster"><h2>The fairgrounds could not open</h2><p></p><button>Retry</button></section>'
  ui.querySelector('p')!.textContent = String(error)
  ui.querySelector('button')!.onclick = () => location.reload()
})

/**
 * Headlight beam on the road (night courses): a flat additive cone in the
 * car's frame, bright near the bumper and fading out about 26 m ahead.
 */
function headlightDecal(strength: number) {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const g = canvas.getContext('2d')!
  const image = g.createImageData(64, 128)
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 64; x++) {
      const u = (x + 0.5) / 32 - 1,
        v = (y + 0.5) / 128
      // Soft fan: dim at the bumper (no bright block above the car in the
      // chase view), brightest 6-10 m ahead, feathered sides.
      const along = Math.min(1, v / 0.3) ** 1.5 * Math.pow(1 - v, 1.3),
        across = Math.max(0, 1 - u * u) ** 2
      const a = Math.round(255 * along * across)
      const k = (y * 64 + x) * 4
      image.data.set([255, 236, 196, a], k)
    }
  g.putImageData(image, 0, 0)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  // Trapezoid: 2.4 m wide at the bumper, 9 m wide 26 m ahead (about the
  // road width, so the cone does not spill over the verge and rails).
  const geometry = new T.BufferGeometry()
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1.2, 0.06, 1.9, 1.2, 0.06, 1.9, 4.5, 0.06, 28, -4.5, 0.06, 28], 3),
  )
  geometry.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
  geometry.setIndex([0, 2, 1, 0, 3, 2])
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: strength,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  mesh.name = 'HeadlightBeam'
  mesh.matrixAutoUpdate = false
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  mesh.userData.noShadow = true
  return mesh
}

