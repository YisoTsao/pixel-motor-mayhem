import './style.css'
import './clubUI.css'
import './mobileUI.css'
import './density.css'
import './simpleUI.css'
import { setUnderglowLevel } from './kitModel'
import './americanUI.css'
import './textFit.css'
import './ui/driftfizz.css'
import './ui/phoneTidy.css'
import './ui/deviceLayout.css'
import './ui/gameShell.css'
import { bottomSheet } from './ui/bottomSheet'
import { dfIcon, type DfIconName } from './ui/dfIcons'
import { BRAND, logoSVG } from './ui/brand'
import { clubMark, confirmPurchase, courseImage, courseMap, raceTime } from './clubUI'
import { GarageViewer } from './garageViewer'
import partThumbnails from '../public/assets/parts/catalogue.json'
import { settingsPanel } from './settings'
import { icon, type IconName } from './icons'
import { Backdrop } from './backdrop'
import { t, setLang, detectLang, lang } from './i18n'
import { awardCategories } from './achievements'
import { LabRecording } from './telemetry'
import {
  readProfile,
  saveProfile,
  profileKey,
  award,
  lastAward,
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
  buyVehicle,
  buyPart,
  unlockPaint,
  installPart,
  paintCar,
} from './profile'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Clock, Car, createWorld, dt, idle } from './physics'
import { chassisOf, gridVehicle, playableVehicles, vehicle, vehicleIds, type VehicleId } from './vehicles'
import { mountTouchPad, readKeyboard, TouchInput } from './input'
import { combine, readGamepad, readPadShoulders, SteerFilter, steerShapeDefaults, toPhysics } from './vehicleInput'
import { rearApproach, CameraRig, cameraProfiles, gridCameraBlend, View } from './camera'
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
  offsetAt,
  trackSurface,
  pitEntry,
  pitExit,
  raceKey,
  raceLaps,
  lapOptions,
  sprint,
  hidden,
  spacing,
} from './track'
import { findCorners, nextCorner, lookaheadFor } from './cornerGuide'
import { drawParts, effectLines, parts, stock, modifiers, slots, partsIn, performanceSlots, type Part, type Slot } from './parts'
import { fits } from './partsV2'
import type { Kit } from './profile'
import { Entry, raceOrder } from './race'
import { updateDraft } from './drafting'
import { platform } from './platform'
import { installFullBleed } from './fullBleed'
import { Feedback } from './feedback'
import { DrivingEffects } from './effects'
import { fromCar, fxCar } from './vfx/types'
import { vfxQualityFor } from './vfx/profiles'
import { PixelPost } from './post'
import { bootDone, bootFailed, bootStage, reserve, track } from './bootProgress'
import { DashFx, installComicShading, setComicShading } from './comic'
import { AutoQuality, tier as tierNamed, type Tier } from './quality'
import { readPrefs, storePrefs } from './preferences'
import { SaveNotice } from './saveNotice'
import { firstPodiumBonus, payout } from './rewards'
import { botSkill, difficulties, levels } from './difficulty'
import { nextGoal } from './goals'
import { addRun, decodeGhost, Elimination, eliminationEvery, eliminationSeconds, eliminationStart, GhostTape, ghostPose, ghostRate, ghostTimeAt, medalFor, medals, medalTimes, type Ghost } from './modes'
import { CheckpointRush } from './checkpoints'
import { Crown, crownStart, crownGrid } from './crown'
import { labOrigin, setupFixtures, setupLab } from './fixtures'
import { showroom } from './showroom'
import { garageLights, loadGarageV4, type GarageKit } from './garageV4'
import { shopRoom } from './shopRoom'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { carnivalFrame } from './carnivalSet'
import { contactShadow, useContactShadow } from './contactShadow'
import { hideBakedSets, loadFairgrounds } from './baked'
import { factoryNear, factoryReady, loadNatureKit, setFactoryKit } from './natureKit'
import { loadModel, cockpit, lodFor, poseWheels, type CarModel } from './model'
import { worldFrame } from './world/frame'
import { applyDensity } from './uiDensity'
import { ViewportManager } from './viewport'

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
  // Loader labels follow the saved Language setting (English by default);
  // 'auto' is resolved once the platform is ready, below.
  const saved = readPrefs().language
  setLang(saved === 'auto' ? detectLang(navigator.languages ?? [navigator.language]) : saved)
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
  // Driftfizz V4 garage kit (Blender GLB); `?legacyGarage` keeps the old room.
  const legacyGarage = new URLSearchParams(location.search).has('legacyGarage')
  const garageKitLoad: Promise<GarageKit | null> = legacyGarage
    ? Promise.resolve(null)
    : track(loadGarageV4(), 1).catch((error: unknown) => {
        console.warn('garage-v4.glb failed, using the procedural garage', error)
        return null
      })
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
  const garageKit = await garageKitLoad
  // V4 bright garage: skylight key, warm and cool fills; the legacy room keeps
  // its 2026-12-14 rig.
  const keyLight = garageKit
    ? garageLights(garageScene)
    : (() => {
        garageScene.background = new T.Color('#f3e4c8')
        garageScene.add(new T.HemisphereLight('#fff6e4', '#b9ab92', 2.2))
        const [key] = (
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
        return key
      })()
  if (garageKit) {
    // Soft room reflections for the glossy floor only: scene.environment
    // would also tint every Lambert and Basic material (three r187).
    const pmrem = new T.PMREMGenerator(renderer)
    garageKit.setEnvironment(pmrem.fromScene(new RoomEnvironment(), 0.04).texture)
    pmrem.dispose()
  }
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
  const stage = garageKit ? new T.Group() : showroom(garageScene)
  if (garageKit) {
    stage.add(garageKit.root)
    garageScene.add(stage)
  }
  stage.position.set(0, 0, 0)
  // The shop page has its own room (src/shopRoom.ts); the garage hides then.
  const shopSet = shopRoom()
  shopSet.root.visible = false
  garageScene.add(shopSet.root)
  const garageBackground = (garageScene.background as T.Color).clone()
  let roomIsShop = false
  if (new URLSearchParams(location.search).has('debugGarage')) Object.assign(window, { __garageScene: garageScene })
  const viewport = new ViewportManager(ui, renderer.domElement)
  const viewer = new GarageViewer()
  // V4 garage: frame the whole turntable and some of the room around it.
  if (garageKit) viewer.base = 7.9
  const wireframe = new URLSearchParams(location.search).has('vehicleWire')
  function mountViewer(section: HTMLElement, label: string, interactive: boolean, subtitle?: string, preset: 'garage' | 'shop' = 'garage') {
    roomIsShop = preset === 'shop'
    if (roomIsShop) viewer.preset(7.4, 0.26, -0.5, 1.05) // aim fits the tallest car under the header
    else viewer.preset(garageKit ? 7.9 : 7.1, 0.25, 0.57)
    const region = document.createElement('aside')
    region.className = 'club-viewer'
    const plate = document.createElement('b')
    plate.textContent = label
    if (subtitle) {
      const small = document.createElement('small')
      small.textContent = subtitle
      plate.append(small)
    }
    region.append(plate)
    section.append(region)
    viewer.attach(region, renderer.domElement, interactive, display.lights ? () => {
      if (!display.lights) return false
      const on = !display.lights.visible
      // Pop-up lamp cars open and close their pods with the lights.
      if (display.setLamps) display.setLamps(on)
      else display.lights.visible = on
      return on
    } : undefined)
    if (interactive) previewKeys(section)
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
  /** The camera drawn last frame (capture tooling reads it). */
  let shownCamera: T.Camera | null = null
  let headBeam: T.SpotLight | undefined,
    beamDecal: T.Mesh | undefined
  // Underglow brightness on the course (the garage room always uses 1):
  // hotter under night skies, softer on sunlit asphalt.
  let raceGlow = 0.65
  if (world3d) {
    const { worldScenery } = await import('./world/scenery')
    const { site } = await import('./world/layout')
    worldScenery(scene, world)
    if (site.night) {
      raceGlow = 1.15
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
  } else setupFixtures(world)
  const testLab = setupLab(scene, world)
  testLab.visible = false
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
  const saveNotice = new SaveNotice(platform.storage)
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
  shadowFlags(shopSet.root)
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
  bootStage()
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
  // GP Grand Prix, TT time trial, EL elimination; CC / CP are hidden modes.
  // A course change reloads the page, so the mode rides along as ?mode=tt|el.
  const modeParam = new URLSearchParams(location.search).get('mode')
  let eventMode: 'GP' | 'CC' | 'CP' | 'TT' | 'EL' = modeParam === 'tt' ? 'TT' : modeParam === 'el' ? 'EL' : 'GP',
    elimination = new Elimination(8),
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
    hudElapsed = 0
  // Touch always accelerates by itself (2026-12-18, user: drop the manual
  // throttle setting); Brake still slows and backs up. Keyboards keep W / ↑.
  const autoGas = touch
  /**
   * On touch devices wait for an audio gesture before starting the clock.
   * After the gesture, allow a bounded wait for decoding and smooth frames.
   */
  let gridArmed = true,
    gridWait = 0,
    gridSmooth = 0
  let requestedSound = false
  function needsTap() {
    return !gridArmed && touch && !requestedSound && !platform.muted && (prefs.soundVolume > 0 || prefs.musicVolume > 0)
      && audio.state !== 'running'
  }
  function armCountdown(ms: number) {
    if (gridArmed || needsTap()) return
    gridWait += Math.min(ms, 150)
    gridSmooth = ms > 0 && ms < 50 ? gridSmooth + 1 : 0
    const musicReady = !touch || platform.muted || !prefs.musicVolume || audio.state === 'running'
    const ready = (gridSmooth >= 3 || gridWait >= 500) && feedback.countdownReady() && musicReady
    if (ready || gridWait > 2500) {
      gridArmed = true
      feedback.cue('grid')
    }
  }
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
    void audio.resume().catch(() => {})
  }
  let fellBehind = false,
    comeback = false,
    lastPlace = 8,
    overtakeCue = 0
  // Club award counters for the player's current event (src/achievements.ts).
  const run = { nitro: 0, passes: 0, pits: 0, meters: 0, led: true, wasLast: false, boosting: false }
  function place() {
    fellBehind = comeback = false
    Object.assign(run, { nitro: 0, passes: 0, pits: 0, meters: 0, led: true, wasLast: false, boosting: false })
    lastPlace = 8
    elimination = new Elimination(8)
    knockout = { name: '', at: -10 }
    tape = new GhostTape()
    finishShown = 0
    viewed = 0
    effects.clear()
    entries.forEach((e, i) => {
      e.grid = i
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
      // Bots spread over the level's pace band so the pack strings out.
      e.skill = i ? botSkill(profile.difficulty, i) : 1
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
      e.pits = eventMode === 'GP'
      e.endless = eventMode === 'EL'
      e.next = 1
      e.lastGate = 0
      e.lap = 1
      e.finish = 0
      e.lastDistance = 0
      e.stuck = e.overturned = 0
      e.index = nearby(p.x, p.z).index
    })
    bench()
  }
  function botKit() {
    const kit = stock()
    for (const slot of performanceSlots) {
      if (Math.random() >= levels[profile.difficulty].upgrades) continue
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
      feedback.chime(660, 0.07, 0.03)
      fn()
    }
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && !b.disabled) feedback.cue('hover')
    })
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
  // ===================================================================
  // Driftfizz V4 pages (docs/redesign-v4/UI_LAYOUT_SPEC.md). Home, garage
  // and parts use the shared Arcade Design System (src/ui/driftfizz.css);
  // every value shown comes from the profile, the car catalogue or parts.ts.
  // ===================================================================
  /** V4 page frame: an empty grid section plus the 3D stage behind it. */
  function dfShell(kind: string) {
    document.body.classList.remove('showcase')
    disposeSettings?.()
    ui.innerHTML = '<section class="df-shell ' + kind + '"><div class="stage"></div></section>'
    const section = ui.querySelector<HTMLElement>('section')!
    section.dataset.preview = previewSize
    return { section, stage: section.querySelector<HTMLElement>('.stage')! }
  }
  // V4.2 Game Shell (src/ui/gameShell.css): on phones and upright tablets the
  // shell is a fixed-height column (or grid, held sideways) that never scrolls.
  // Header, car preview, tabs, action bar and navigation keep their own rows
  // and one list takes the height that is left, so nothing can cover it.
  type PreviewSize = 'small' | 'normal' | 'large'
  const previewSizes: readonly PreviewSize[] = ['small', 'normal', 'large']
  /** Car preview height on upright screens; kept while the page is open. */
  let previewSize: PreviewSize = 'normal'
  /** Set while the settings sheet is mounted; leaving by any route unmounts it. */
  let disposeSettings: (() => void) | undefined
  /** Smaller / larger car preview keys (upright screens, CSS hides them elsewhere). */
  function previewKeys(stage: HTMLElement) {
    const controls = stage.querySelector('.viewer-controls')
    if (!controls) return
    const keys = ([['Smaller preview', 'up', -1], ['Larger preview', 'down', 1]] as const).map(([label, kind, step]) => {
      const b = button('', () => {
        previewSize = previewSizes[previewSizes.indexOf(previewSize) + step] ?? previewSize
        stage.closest<HTMLElement>('.df-shell')!.dataset.preview = previewSize
        sync()
      })
      b.className = 'preview-size preview-size--' + kind
      b.setAttribute('aria-label', t(label))
      b.title = t(label)
      controls.append(b)
      return { b, end: step < 0 ? 'small' : 'large' }
    })
    const sync = () => {
      for (const { b, end } of keys) b.disabled = previewSize === end
    }
    sync()
  }
  /** Scrolls a list just enough to show its picked item after a redraw. */
  function keepInView(list: HTMLElement, selector: string) {
    const item = list.querySelector<HTMLElement>(selector)
    if (!item || list.scrollHeight <= list.clientHeight) return
    const box = list.getBoundingClientRect(), r = item.getBoundingClientRect()
    if (r.bottom > box.bottom - 6) list.scrollTop += r.bottom - box.bottom + 6
    else if (r.top < box.top + 6) list.scrollTop -= box.top - r.top + 6
  }
  /**
   * Changed stats only, "now ▸ after (±d)": the phone action bars show these
   * and keep the full six-row comparison in a bottom sheet.
   */
  function dfChanges(before: { label: string; bar: number }[], after: { bar: number }[]) {
    const row = el('div', 'df-changes')
    before.forEach((stat, i) => {
      const a = statScore(stat.bar), b = statScore(after[i].bar)
      if (a === b) return
      const chip = el('span', b > a ? 'up' : 'down')
      chip.innerHTML = dfIcon(dfStatIcons[stat.label] ?? 'star')
      chip.append(el('i', '', t(stat.label)), el('span', 'df-num', a + '▸' + b), el('b', 'df-num', (b > a ? '+' : '') + (b - a)))
      row.append(chip)
    })
    if (!row.childElementCount) row.append(el('p', 'df-hint', t('No stat change')))
    return row
  }
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }
  /** Label in the player's language with an English caption (zh only). */
  function dfLabel(key: string, en = key) {
    const span = el('span', 'df-label')
    span.append(el('b', '', t(key)))
    if (lang() !== 'en') {
      const small = el('small', 'df-en', en.toUpperCase())
      small.setAttribute('aria-hidden', 'true')
      span.append(small)
    }
    return span
  }
  /** UI03 CurrencyChip: the real token balance (no second currency). */
  function dfChip() {
    const chip = el('span', 'df-chip df-num')
    chip.innerHTML = dfIcon('coin')
    chip.append(String(profile.tokens.toLocaleString('en-US')))
    chip.setAttribute('aria-label', t('Balance {n}', { n: profile.tokens }))
    chip.setAttribute('role', 'status')
    return chip
  }
  function dfIconButton(label: string, glyph: DfIconName, fn: () => void, round = false) {
    const b = button('', fn)
    b.className = 'df-iconbtn' + (round ? ' df-iconbtn--round' : '')
    b.innerHTML = dfIcon(glyph)
    b.setAttribute('aria-label', label)
    b.title = label
    return b
  }
  function dfTopRight(back: () => void) {
    const right = el('div', 'df-top-right')
    right.append(dfChip(), dfIconButton(t('Settings'), 'gear', () => settings(back)))
    return right
  }
  /** Sub-page top bar: back, compact logo, page title, tokens, settings. */
  function dfTop(section: HTMLElement, title: string, en: string, back: () => void) {
    const top = el('header', 'df-top')
    const brand = el('div', 'df-brand df-brand--compact')
    brand.innerHTML = logoSVG({ tagline: true })
    const heading = el('h1', 'df-pagetitle', t(title))
    if (lang() !== 'en') heading.append(el('small', '', en.toUpperCase()))
    else heading.append(el('small', '', en === title ? '' : en.toUpperCase()))
    top.append(dfIconButton(t('Back'), 'back', back, true), brand, heading, dfTopRight(back))
    section.prepend(top)
    return top
  }
  const clubClaimable = () => challenges.filter((c) => profile.completed.includes(c.id) && !profile.claimed.includes(c.id)).length
  /** UI10 MainNavigation: four separate arcade keys. */
  function dfNav(host: HTMLElement, current: 'garage' | 'events' | 'club' | 'shop' | null) {
    for (const [id, text, glyph, go] of [
      ['events', 'Events', 'trophy', events],
      ['garage', 'Garage', 'car', () => {
        previewKit = null
        previewPaint = null
        shopPick = null
        garageTab = 'stats'
        garageView = profile.vehicle
        garage()
      }],
      ['club', 'Club', 'club', records],
      ['shop', 'Shop', 'shop', () => shop()],
    ] as const) {
      // Leaving a page drops any unconfirmed preview on the display car.
      const link = button('', () => {
        previewKit = null
        go()
      })
      link.className = 'df-navbtn'
      link.innerHTML = dfIcon(glyph)
      link.append(dfLabel(text, text === 'Club' ? 'Motor club' : text))
      link.setAttribute('aria-label', t(text))
      if (id === current) link.setAttribute('aria-current', 'page')
      const claimable = id === 'club' ? clubClaimable() : 0
      if (claimable) {
        const dot = el('span', 'df-dot', String(claimable))
        dot.title = claimable + ' ' + t('awards to claim')
        link.append(dot)
      }
      host.append(link)
    }
    return host
  }
  const dfStatIcons: Record<string, DfIconName> = {
    'Top speed': 'speed',
    Acceleration: 'accel',
    Handling: 'handling',
    Braking: 'brake',
    'Off-road': 'offroad',
    Turbo: 'nitro',
  }
  const statScore = (bar: number) => Math.max(1, Math.min(99, Math.round(bar * 100)))
  /**
   * UI12 StatBar / UI13 StatDelta: gold bar on a navy track and the 1–99
   * score (same scale as before). With `next` the bar shows the previewed
   * change (green gain, red loss); `compare` prints "now ▸ after (±d)".
   */
  function dfStats(rows: { label: string; bar: number }[], next?: { bar: number }[], compare = false) {
    const list = el('dl', 'df-stats')
    rows.forEach((row, i) => {
      const now = statScore(row.bar),
        after = next ? statScore(next[i].bar) : now
      const item = el('div', 'df-stat' + (after > now ? ' gain' : after < now ? ' loss' : ''))
      item.insertAdjacentHTML('afterbegin', dfIcon(dfStatIcons[row.label] ?? 'star'))
      const dt = el('dt')
      dt.append(dfLabel(row.label, row.label === 'Turbo' ? 'Nitro' : row.label))
      const dd = el('dd'),
        meter = el('span', 'df-meter'),
        fill = el('i', 'fill'),
        value = el('b', 'df-value')
      meter.setAttribute('aria-hidden', 'true')
      fill.style.width = Math.min(now, after) + '%'
      meter.append(fill)
      if (after !== now) {
        const delta = el('i', after > now ? 'delta up' : 'delta down')
        // One unbroken bar: the change starts exactly where the gold ends
        // (a pixel of overlap hides any sub-pixel seam).
        const from = Math.min(now, after)
        delta.style.left = from ? `calc(${from}% - 1px)` : '0'
        delta.style.width = from ? `calc(${Math.abs(after - now)}% + 1px)` : Math.abs(after - now) + '%'
        if (!from) delta.style.borderRadius = '999px'
        meter.append(delta)
      }
      if (compare) {
        value.textContent = now + ' ▸ ' + after
        const d = after - now
        const chip = el('span', 'df-delta ' + (d > 0 ? 'up' : d < 0 ? 'down' : 'same'), d ? (d > 0 ? '+' : '') + d : '—')
        value.append(chip)
      } else value.textContent = String(after)
      dd.setAttribute('aria-label', t(row.label) + ' ' + (after !== now ? now + ' → ' : '') + after + ' / 100')
      dd.append(meter, value)
      item.append(dt, dd)
      list.append(item)
    })
    return list
  }
  /**
   * A4 car thumbnails: the real showroom model rendered with a fixed camera
   * and light into a small offscreen target (cached per car and paint), so
   * every card matches the car on the turntable.
   */
  const thumbs = new Map<string, string>()
  const thumbScene = new T.Scene()
  thumbScene.add(new T.HemisphereLight('#fff6e6', '#8a8070', 2.1))
  const thumbKey = new T.DirectionalLight('#fff1d2', 2.2)
  thumbKey.position.set(-3, 6, 5)
  thumbScene.add(thumbKey)
  const thumbCamera = new T.PerspectiveCamera(26, 1.6, 0.1, 60)
  function carThumb(id: VehicleId) {
    const paint = id === profile.vehicle ? profile.paint : (profile.paintBy[id] ?? 0)
    const key = id + ':' + paint
    const hit = thumbs.get(key)
    if (hit) return hit
    const car = showroomCar(id, paint)
    const parent = car.root.parent,
      { position, rotation, visible } = car.root,
      saved = { p: position.clone(), r: rotation.y, v: visible }
    car.applyKit(profile.kits[id] ?? stock())
    thumbScene.add(car.root)
    car.root.position.set(0, 0, 0)
    car.root.rotation.y = 0
    car.root.visible = true
    car.root.updateMatrixWorld(true)
    // The car's own box (before the three-quarter turn), so the corners
    // below hug the body instead of a looser world-aligned box.
    const local = new T.Box3().setFromObject(car.root)
    car.root.rotation.y = 0.62
    car.root.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(car.root),
      center = box.getCenter(new T.Vector3()),
      radius = box.getSize(new T.Vector3()).length() / 2
    const dir = new T.Vector3(0.18, 0.36, 1).normalize()
    // Fit the whole car in the frame: project the box corners, centre them
    // and step back until they sit inside the margin. The old fixed distance
    // cut the front bumper and wheels off longer cars.
    const corners = Array.from(
      { length: 8 },
      (_, i) =>
        new T.Vector3(
          i & 1 ? local.max.x : local.min.x,
          i & 2 ? local.max.y : local.min.y,
          i & 4 ? local.max.z : local.min.z,
        ).applyAxisAngle(new T.Vector3(0, 1, 0), 0.62),
    )
    const aim = center.clone(),
      half = Math.tan(T.MathUtils.degToRad(thumbCamera.fov / 2)),
      right = new T.Vector3(),
      up = new T.Vector3(),
      p = new T.Vector3()
    let distance = (radius / Math.tan(T.MathUtils.degToRad(13))) * 0.47
    for (let pass = 0; pass < 6; pass++) {
      thumbCamera.position.copy(aim).addScaledVector(dir, distance)
      thumbCamera.lookAt(aim)
      thumbCamera.updateMatrixWorld()
      let x0 = Infinity,
        x1 = -Infinity,
        y0 = Infinity,
        y1 = -Infinity
      for (const c of corners) {
        p.copy(c).project(thumbCamera)
        x0 = Math.min(x0, p.x)
        x1 = Math.max(x1, p.x)
        y0 = Math.min(y0, p.y)
        y1 = Math.max(y1, p.y)
      }
      right.setFromMatrixColumn(thumbCamera.matrixWorld, 0)
      up.setFromMatrixColumn(thumbCamera.matrixWorld, 1)
      const tall = distance * half
      aim.addScaledVector(right, ((x0 + x1) / 2) * tall * thumbCamera.aspect).addScaledVector(up, ((y0 + y1) / 2) * tall)
      distance *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / 0.9
    }
    thumbCamera.position.copy(aim).addScaledVector(dir, distance)
    thumbCamera.lookAt(aim)
    const w = 320,
      h = 200
    const target = new T.WebGLRenderTarget(w, h, { samples: 4 })
    const clear = renderer.getClearColor(new T.Color()),
      alpha = renderer.getClearAlpha()
    renderer.setRenderTarget(target)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    renderer.render(thumbScene, thumbCamera)
    const pixels = new Uint8Array(w * h * 4)
    renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels)
    renderer.setRenderTarget(null)
    renderer.setClearColor(clear, alpha)
    target.dispose()
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const image = new ImageData(w, h)
    for (let y = 0; y < h; y++) image.data.set(pixels.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4)
    canvas.getContext('2d')!.putImageData(image, 0, 0)
    const url = canvas.toDataURL('image/png')
    thumbs.set(key, url)
    parent?.add(car.root)
    car.root.position.copy(saved.p)
    car.root.rotation.y = saved.r
    // Newly built showroom cars start visible: only the displayed one stays.
    car.root.visible = saved.v && car === display
    return url
  }
  /** Race length as text; one lap reads in the singular. */
  const lapsLabel = (n: number) => (n === 1 ? t('1 lap') : t('{n} laps', { n }))
  function home() {
    if (touring && mode !== 'home') {
      const url = new URL(location.href)
      url.searchParams.delete('track')
      url.searchParams.delete('laps')
      url.searchParams.delete('mode')
      url.searchParams.set('menu', '1')
      location.assign(url)
      return
    }
    testing = false
    labView(false)
    place()
    resetInput()
    mode = 'home'
    previewKit = null
    comparing = false
    previewPaint = null
    viewer.reset()
    display.root.visible = false
    display = showroomCar(profile.vehicle, profile.paint)
    if (display.lights) display.lights.visible = true
    garageView = profile.vehicle
    const def = vehicle(profile.vehicle)
    const { section, stage } = dfShell('df-home')
    // Logo (UI01), tokens and settings (UI02/UI03).
    const bar = el('div', 'df-top-bar'),
      brand = el('div', 'df-brand')
    brand.innerHTML = logoSVG()
    bar.append(brand, dfTopRight(home))
    const left = el('div', 'df-home-left')
    // UI05 Quick race: the real course and lap count of the race it starts.
    const quick = button('', () => {
      eventMode = 'GP'
      start()
    })
    quick.className = 'df-btn df-btn--primary df-cta'
    quick.innerHTML = dfIcon('flag', 'df-icon df-flag')
    const label = el('span', 'df-label')
    label.append(el('b', '', t('Quick race')))
    if (lang() !== 'en') label.append(el('small', 'df-en', 'QUICK RACE'))
    label.append(el('small', '', t(tracks[trackId].name) + ' · ' + lapsLabel(raceLaps)))
    quick.append(label, el('span', 'df-chev', '»'))
    quick.setAttribute('aria-label', t('Quick race') + ' · ' + t(tracks[trackId].name) + ' · ' + lapsLabel(raceLaps))
    left.append(quick, dfNav(el('nav', 'df-mainnav'), null))
    // Current car card (small performance card of UI_ART_001), switchable.
    const card = el('article', 'df-featured df-panel')
    card.setAttribute('aria-label', t('Your car'))
    const tag = el('span', 'df-ribbon-tag', '★ ' + t('Your car'))
    const identity = el('div', 'df-identity')
    const heading = el('div')
    heading.append(el('h2', '', def.name), el('span', 'df-badge', lang() === 'en' ? def.role : t(def.role) + ' · ' + def.role))
    const owned = playableVehicles().filter((id) => profile.cars.includes(id))
    if (owned.length > 1) {
      const step = (d: number) => () => {
        const id = owned[(owned.indexOf(profile.vehicle) + d + owned.length) % owned.length]
        selectVehicle(profile, id)
        saveProfile(profile)
        applyPlayerCar()
        home()
      }
      identity.append(dfIconButton(t('Previous car'), 'prev', step(-1)), heading, dfIconButton(t('Next car'), 'next', step(1)))
    } else identity.append(el('span'), heading, el('span'))
    card.append(tag, identity, dfStats(carStats(profile.vehicle, kitFor(profile, profile.vehicle)).slice(0, 3)))
    // Settings and tutorial (controls) as small square keys (credits removed 2026-12-14).
    const minor = el('div', 'df-minor')
    for (const [key, glyph, go] of [
      ['Settings', 'gear', () => settings(home)],
      ['Tutorial', 'book', () => help()],
    ] as const) {
      const tile = button('', go)
      tile.className = 'df-tile'
      tile.innerHTML = dfIcon(glyph)
      tile.append(dfLabel(key))
      tile.setAttribute('aria-label', t(key))
      minor.append(tile)
    }
    section.append(bar, left, card, minor)
    mountViewer(stage, def.name, false, t(def.role))
  }
  let garageView: VehicleId = profile.vehicle
  let previewPaint: number | null = null
  let garageTab: 'stats' | 'paint' = 'stats'
  /**
   * V4.1: the garage manages what the player owns (four tabs: stats, paint,
   * parts, looks); buying lives in the shop page (shop()).
   */
  const garageTop = (section: HTMLElement) => dfTop(section, 'Garage', 'Car collection', home)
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
  /** UI11 tabs: performance, paint, then parts and looks (both open the parts page). */
  function garageTabs(active: 'stats' | 'paint' | 'parts' | 'looks') {
    const nav = el('nav', 'df-tabs')
    nav.setAttribute('role', 'tablist')
    for (const [id, label, glyph] of [
      ['stats', 'Stats', 'stats'],
      ['paint', 'Paint', 'paint'],
      ['parts', 'Parts', 'parts'],
      ['looks', 'Looks', 'looks'],
    ] as const) {
      const tab = button('', () => {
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
      })
      tab.className = 'df-tab'
      tab.innerHTML = dfIcon(glyph)
      tab.append(dfLabel(label))
      tab.setAttribute('role', 'tab')
      tab.setAttribute('aria-label', t(label))
      tab.setAttribute('aria-selected', String(id === active))
      nav.append(tab)
    }
    return nav
  }
  /** UI_ART_002 car collection strip: every car, real thumbnails and state. */
  function collection(current: VehicleId) {
    const box = el('section', 'df-collection df-panel')
    // V4.1: the garage lists owned cars only; the last card opens the shop.
    const order = playableVehicles().filter((id) => profile.cars.includes(id))
    const owned = order.length,
      total = playableVehicles().length
    const head = el('h2', 'df-collection-head')
    head.innerHTML = dfIcon('car')
    head.append(t('My cars'))
    head.append(el('small', 'df-num', (lang() !== 'en' ? 'MY CARS ' : '') + owned + ' / ' + total))
    const strip = el('div', 'df-strip')
    strip.setAttribute('role', 'listbox')
    strip.setAttribute('aria-label', t('My cars'))
    for (const id of order) {
      const def = vehicle(id),
        has = profile.cars.includes(id)
      const card = button('', () => {
        previewPaint = null
        garageView = id
        garage()
      })
      card.className = 'df-vcard' + (has ? '' : ' locked')
      card.setAttribute('role', 'option')
      card.setAttribute('aria-pressed', String(id === current))
      card.setAttribute('aria-selected', String(id === current))
      const img = el('img')
      img.alt = ''
      img.decoding = 'async'
      img.src = carThumb(id)
      card.append(img, el('b', '', def.name))
      if (has) card.append(el('small', '', id === profile.vehicle ? t('Driving') : t('Owned')))
      else {
        const lock = el('span', 'df-vcard-lock')
        lock.innerHTML = dfIcon('lock')
        const price = el('small', 'df-num')
        price.innerHTML = dfIcon('coin', 'df-icon df-coin-sm')
        price.append(' ' + vehiclePrices[id])
        card.append(lock, price)
      }
      card.setAttribute('aria-label', def.name + ' · ' + (has ? t('Owned') : t('Locked') + ' · ' + vehiclePrices[id]))
      strip.append(card)
    }
    if (owned < total) {
      const more = button('', () => shop('cars'))
      more.className = 'df-vcard df-vcard--shop'
      more.innerHTML = dfIcon('shop')
      more.append(el('b', '', t('More cars')), el('small', '', t('{count} in the shop', { count: total - owned })))
      more.setAttribute('aria-label', t('More cars') + ' · ' + t('{count} in the shop', { count: total - owned }))
      strip.append(more)
    }
    const scrollBy = (d: number) => () => strip.scrollBy({ left: d * strip.clientWidth * 0.8, behavior: calmMotion.matches ? 'auto' : 'smooth' })
    box.append(head, dfIconButton(t('Previous'), 'prev', scrollBy(-1)), strip, dfIconButton(t('Next'), 'next', scrollBy(1)))
    return box
  }
  let collectionScroll = -1
  function garage() {
    const id = garageView,
      def = vehicle(id),
      owned = profile.cars.includes(id),
      current = profile.vehicle === id
    if (!current) garageTab = 'stats'
    if (previewPaint !== null) garageTab = 'paint'
    // Keep the scroll only when the garage redraws itself (tab, car, paint).
    const scroll = ui.querySelector('.df-garage .df-scroll')?.scrollTop ?? 0
    const stripScroll = ui.querySelector('.df-garage .df-strip')?.scrollLeft
    const { section, stage } = dfShell('df-garage')
    garageTop(section)
    const side = dfNav(el('nav', 'df-sidenav'), 'garage')
    side.setAttribute('aria-label', t('Main menu'))
    const panel = el('article', 'df-main df-panel')
    const order = playableVehicles().filter((v) => profile.cars.includes(v) || v === id),
      step = (d: number) => () => {
        previewPaint = null
        garageView = order[(order.indexOf(id) + d + order.length) % order.length]
        garage()
      }
    // UI14 car identity: name, class badge, one-line description.
    const identity = el('div', 'df-identity'),
      heading = el('div')
    heading.append(el('h2', '', def.name), el('span', 'df-badge', lang() === 'en' ? def.role : t(def.role) + ' · ' + def.role))
    identity.append(dfIconButton(t('Previous car'), 'prev', step(-1)), heading, dfIconButton(t('Next car'), 'next', step(1)))
    // Tabs sit at the top of the panel, where the parts and looks tabs keep them.
    if (current) panel.append(garageTabs(garageTab))
    panel.append(identity, el('p', 'df-blurb', t(def.blurb)))
    const body = el('div', 'df-scroll'),
      actions = el('div', 'df-actions')
    panel.append(body, actions)
    // Showroom follows the car being browsed.
    display.root.visible = false
    display = showroomCar(id, current ? previewPaint ?? profile.paint : (profile.paintBy[id] ?? 0))
    mountViewer(stage, def.name + ' / ' + id, true)
    // Phones on their side (2026-12-17): the car is picked with arrows on
    // either side of the car instead of the name row (CSS shows one or other).
    if (order.length > 1) {
      const carNav = el('div', 'df-stage-cars')
      // These arrows switch the car you drive, so the tabs stay (2026-12-17).
      const pick = (d: number) => () => {
        const target = order[(order.indexOf(id) + d + order.length) % order.length]
        previewPaint = null
        garageView = target
        if (profile.cars.includes(target) && selectVehicle(profile, target)) {
          saveProfile(profile)
          applyPlayerCar()
        }
        garage()
      }
      const prev = dfIconButton(t('Previous car'), 'prev', pick(-1), true),
        next = dfIconButton(t('Next car'), 'next', pick(1), true)
      prev.classList.add('df-stage-car', 'df-stage-car--prev')
      next.classList.add('df-stage-car', 'df-stage-car--next')
      const name = el('b', 'df-stage-name', def.name)
      carNav.append(prev, name, next)
      stage.append(carNav)
    }
    if (garageTab === 'stats') body.append(dfStats(carStats(id, owned ? kitFor(profile, id) : stock())))
    section.append(side, panel, collection(id))
    const strip = section.querySelector<HTMLElement>('.df-strip')!
    if (stripScroll !== undefined) strip.scrollLeft = stripScroll
    else if (collectionScroll < 0) {
      // Scroll the strip only (scrollIntoView also moved the page on phones).
      const card = strip.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (card) strip.scrollLeft = Math.max(0, card.offsetLeft - strip.offsetLeft - 8)
    }
    collectionScroll = 0
    const drive = () => {
      const b = button('', testDrive)
      b.className = 'df-btn'
      b.innerHTML = dfIcon('flag')
      b.append(dfLabel('Test drive'))
      b.setAttribute('aria-label', t('Test drive'))
      return b
    }
    if (!owned) {
      const price = vehiclePrices[id]
      const buy = button('', () => {
        confirmPurchase(
          t('Spend {price} · balance after purchase {balance}', { price, balance: profile.tokens - price }),
          t('Buy · {price}', { price }),
          () => {
            if (!storePurchase((draft) => selectVehicle(draft, id))) return
            applyPlayerCar()
            garage()
          },
        )
      })
      buy.className = 'df-btn df-btn--primary'
      buy.innerHTML = dfIcon('coin')
      buy.append(t('Buy · {price}', { price }))
      buy.disabled = profile.tokens < price
      if (buy.disabled) buy.title = t('Not enough tokens')
      actions.append(buy)
      return
    }
    if (!current) {
      const pick = button('', () => {
        selectVehicle(profile, id)
        const saved = saveProfile(profile)
        applyPlayerCar()
        garage()
        if (!saved) ui.querySelector('.df-actions')!.append(t('Storage unavailable'))
      })
      pick.className = 'df-btn df-btn--primary'
      pick.innerHTML = dfIcon('check')
      pick.append(t('Race this car'))
      actions.append(pick)
      return
    }
    if (garageTab === 'paint') {
      // Finish 0 is the car's own factory colour (no paint override).
      const swatch = (i: number) => paints[i] ?? def.paintMaterials[1]
      body.append(el('p', 'df-hint', t('Tap a colour to preview it on the car, then confirm.')))
      const grid = el('div', 'df-swatches')
      finishes.forEach((name, i) => {
        const unlocked = profile.unlocked.includes(i)
        // V4.1: the garage shows owned finishes; the shop sells the rest.
        if (!unlocked) return
        const control = button('', () => {
          previewPaint = i === profile.paint ? null : i
          garage()
        })
        control.className = 'df-swatch' + (unlocked ? '' : ' locked')
        const state = i === profile.paint ? t('Fitted') : unlocked ? t('Owned') : '30'
        const chip = el('i')
        chip.style.setProperty('--swatch', swatch(i))
        control.append(chip, el('b', '', t(name)), el('small', '', state))
        control.setAttribute('aria-label', t(name) + ' · ' + state)
        control.title = t(name) + ' · ' + state
        control.setAttribute('aria-pressed', String(i === (previewPaint ?? profile.paint)))
        grid.append(control)
      })
      const lockedPaints = finishes.length - profile.unlocked.length
      if (lockedPaints > 0) grid.append(shopLink(t('{count} more finishes', { count: lockedPaints }), () => shop('paint')))
      body.append(grid)
      if (def.art && def.art.paint2 !== def.art.paint) {
        // Two-tone cars (V05, V06, V12): second colour from the owned finishes, free.
        body.append(el('h3', 'df-subhead', t('Second colour')))
        const second = el('div', 'df-swatches')
        for (const i of profile.unlocked) {
          const chosen = (profile.paint2By[id] ?? 0) === i
          const control = button('', () => {
            if (!storePurchase((draft) => equip2(draft, i))) return
            applyPlayerCar()
            garage()
          })
          control.className = 'df-swatch'
          const chip = el('i')
          chip.style.setProperty('--swatch', i ? paints[i]! : def.art.paint2)
          control.append(chip, el('b', '', i ? t(finishes[i]) : t('Factory')))
          control.setAttribute('aria-pressed', String(chosen))
          second.append(control)
        }
        body.append(second)
      }
      if (previewPaint !== null && previewPaint !== profile.paint) {
        const paint = previewPaint,
          price = 0
        const label = t('Fit paint')
        const buy = button('', () => {
          if (!storePurchase((draft) => paintCar(draft, id, paint))) return
          previewPaint = null
          applyPlayerCar()
          garage()
        })
        buy.className = 'df-btn df-btn--primary'
        buy.innerHTML = dfIcon(price ? 'coin' : 'paint')
        buy.append(label)
        buy.disabled = profile.tokens < price
        const cancel = button(t('Cancel preview'), () => {
          previewPaint = null
          garage()
        })
        cancel.className = 'df-btn'
        actions.append(buy, cancel)
      }
    }
    // No quick race here (2026-12-10): racing starts from Events or the home
    // card; the garage keeps the test drive and opens the parts page.
    actions.append(drive())
    if (garageTab === 'stats') {
      const tune = button('', () => openShop())
      tune.className = 'df-btn df-btn--primary'
      tune.innerHTML = dfIcon('wrench')
      tune.append(dfLabel('Upgrade & tune'))
      tune.setAttribute('aria-label', t('Upgrade & tune'))
      actions.append(tune)
    }
    body.scrollTop = scroll
  }
  function storePurchase(update: (draft: typeof profile) => boolean) {
    const draft = structuredClone(profile)
    if (!update(draft)) return false
    if (!saveProfile(draft)) {
      const footer = ui.querySelector('footer, .df-buybox, .df-detail, .df-actions') ?? ui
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
  const slotIcons: Partial<Record<Slot, DfIconName>> = {
    engine: 'parts',
    intake: 'accel',
    exhaust: 'wrench',
    gearbox: 'gear',
    nitro: 'nitro',
    tires: 'handling',
    suspension: 'offroad',
    brakes: 'brake',
    rear: 'carSide',
    weight: 'stats',
    rims: 'looks',
    tireLook: 'handling',
    neon: 'star',
    decal: 'paint',
    spoiler: 'carSide',
    tips: 'wrench',
    hood: 'car',
    roof: 'car',
    bodykit: 'car',
  }
  function workbench() {
    const def = vehicle(profile.vehicle),
      fitted = practiceKit,
      pick = shopPick && parts[shopPick].slot === shopSlot ? shopPick : fitted[shopSlot]
    previewKit = { ...fitted, [shopSlot]: pick }
    comparing = false
    // Keep the scroll only when the shop redraws itself, not from the garage.
    const scroll = ui.querySelector('.df-parts .df-plist')?.scrollTop ?? 0
    const active = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.shopFocus : undefined
    const looks = styleGroup.includes(shopSlot)
    const { section, stage } = dfShell('df-parts')
    garageTop(section)
    const side = dfNav(el('nav', 'df-sidenav'), 'garage')
    side.setAttribute('aria-label', t('Main menu'))
    mountViewer(stage, def.name + ' / ' + def.id, true)
    const panel = el('article', 'df-main df-panel')
    panel.append(garageTabs(looks ? 'looks' : 'parts'))
    // UI17 category chips (Power / Grip / Body / Looks / Add-ons).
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
    const chips = el('div', 'df-chips')
    chips.setAttribute('role', 'group')
    chips.setAttribute('aria-label', t('Part groups'))
    for (const [group, list] of categories) {
      const chip = button(t(group), () => {
        if (activeGroup === group) return
        shopSlot = list[0]
        shopPick = null
        workbench()
      })
      chip.className = 'df-chipbtn'
      chip.setAttribute('aria-pressed', String(group === activeGroup))
      chips.append(chip)
    }
    panel.append(chips)
    // Phones: one key names the system and part type; a bottom sheet holds both
    // levels, so only the four garage tabs stay on screen (V4.2).
    const picker = button('', () => {
      const sheet = bottomSheet(t('Choose a part type'))
      for (const [group, list] of categories) {
        if (list.some((slot) => styleGroup.includes(slot)) !== looks) continue
        const keys = el('div', 'df-slotgrid')
        for (const slot of list) {
          const owned = partsIn(slot).filter((part) => profile.parts.includes(part) && fits(part, profile.vehicle, fitted)).length
          const key = button('', () => {
            sheet.close()
            shopSlot = slot
            shopPick = null
            workbench()
          })
          key.className = 'df-slotkey'
          key.innerHTML = dfIcon(slotIcons[slot] ?? 'wrench')
          key.append(el('b', '', t(slotLabels[slot] ?? slot)), el('small', '', t(parts[fitted[slot]].name)))
          if (owned) key.append(el('em', 'df-num', t('{n} owned', { n: owned })))
          key.setAttribute('aria-pressed', String(slot === shopSlot))
          keys.append(key)
        }
        sheet.body.append(el('h3', 'df-subhead', t(group)), keys)
      }
    })
    picker.className = 'df-slotpicker'
    picker.innerHTML = dfIcon(slotIcons[shopSlot] ?? 'wrench')
    picker.append(el('small', '', t(activeGroup)), el('b', '', t(slotLabels[shopSlot] ?? shopSlot)), el('span', '', t('Change')))
    picker.setAttribute('aria-haspopup', 'dialog')
    picker.setAttribute('aria-label', t('Choose a part type') + ' · ' + t(activeGroup) + ' · ' + t(slotLabels[shopSlot] ?? shopSlot))
    panel.append(picker)
    const bodyGrid = el('div', 'df-parts-body'),
      slotNav = el('nav', 'df-slotnav'),
      list = el('div', 'df-plist')
    slotNav.setAttribute('aria-label', t('Part slots'))
    for (const slot of categories.find(([group]) => group === activeGroup)![1]) {
      // The view stays where the player left it (2026-12-11).
      const tab = button('', () => {
        shopSlot = slot
        shopPick = null
        workbench()
      })
      tab.className = 'df-tab' + (fitted[slot].endsWith('01') ? '' : ' modded')
      tab.innerHTML = dfIcon(slotIcons[slot] ?? 'wrench')
      tab.append(dfLabel(slotLabels[slot] ?? slot))
      tab.dataset.shopFocus = slot
      tab.setAttribute('aria-pressed', String(slot === shopSlot))
      tab.setAttribute('aria-label', t(slotLabels[slot] ?? slot))
      slotNav.append(tab)
    }
    // UI16 part rows: real thumbnail, name, note and state or price.
    // V4.1: the garage lists parts the player owns; the rest sit in the shop.
    const fitting = partsIn(shopSlot).filter((part) => fits(part, profile.vehicle, fitted))
    const inShop = fitting.filter((part) => !part.endsWith('01') && !profile.parts.includes(part)).length
    for (const id of fitting.filter((part) => part.endsWith('01') || profile.parts.includes(part))) {
      const info = parts[id],
        owned = id.endsWith('01') || profile.parts.includes(id),
        isFitted = id === fitted[shopSlot]
      const row = button('', () => {
        shopPick = id
        workbench()
      })
      row.className = 'df-prow' + (id === pick ? ' picked' : '') + (isFitted ? ' fitted' : '')
      row.dataset.shopFocus = id
      row.setAttribute('aria-pressed', String(id === pick))
      const symbol = () => {
        const element = el('span', 'part-symbol')
        element.innerHTML = dfIcon(slotIcons[shopSlot] ?? 'wrench')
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
      const text = el('div')
      // Every catalogue part fits every car it is listed for (partsV2 fits()).
      text.append(el('b', '', t(info.name)), el('span', '', t(info.note)))
      const tag = el('em')
      if (isFitted) {
        const badge = el('span', 'df-badge df-badge--ok')
        badge.innerHTML = dfIcon('check')
        badge.append(t('Fitted'))
        tag.append(badge)
      } else if (owned) tag.append(el('span', 'df-badge', t('Owned')))
      else {
        const price = el('span', 'df-price df-num')
        price.innerHTML = dfIcon('coin')
        price.append(String(partPrice(id)))
        tag.append(price)
        if (profile.tokens < partPrice(id)) row.classList.add('short')
      }
      row.setAttribute(
        'aria-label',
        t(info.name) + ' · ' + (isFitted ? t('Fitted') : owned ? t('Owned') : partPrice(id)) + ' · ' + t('Fits {car}', { car: def.name }),
      )
      row.append(thumbnail, text, tag)
      list.append(row)
    }
    if (inShop) {
      const slot = shopSlot
      list.append(shopLink(t('{count} more in the shop', { count: inShop }), () => shop(looks ? 'looks' : 'parts', slot)))
    }
    bodyGrid.append(slotNav, list)
    panel.append(bodyGrid)
    // UI13 performance comparison: all six rows, now ▸ after (±d).
    const before = carStats(profile.vehicle, fitted),
      after = carStats(profile.vehicle, previewKit)
    const compare = el('section', 'df-compare df-panel')
    const head = el('header', 'df-panel-head')
    head.append(el('h2', '', t('Performance comparison')))
    const legend = el('span', 'df-legend')
    legend.innerHTML = '<span><i style="background:#3c5068"></i></span><span><i style="background:#ffc53d"></i></span>'
    legend.children[0].append(t('Current'))
    legend.children[1].append(t('Preview'))
    head.append(legend)
    compare.append(head, dfStats(before, pick === fitted[shopSlot] ? undefined : after, true))
    // UI33 purchase summary: changed stats, price, balance check, confirm.
    const previewing = pick !== fitted[shopSlot]
    const buybox = el('section', 'df-buybox df-panel df-panel--cream' + (previewing ? ' previewing' : ''))
    if (previewing) {
      // Phone action bar: the part, its changed stats and the two tools.
      const brief = el('div', 'df-brief'),
        title = el('b', 'df-brief-title', t(parts[pick].name))
      const eye = button('', () => {
        comparing = !comparing
        eye.setAttribute('aria-pressed', String(comparing))
        title.textContent = comparing ? t('Fitted setup') : t(parts[pick].name)
      })
      eye.className = 'df-iconbtn'
      eye.innerHTML = dfIcon('car')
      eye.setAttribute('aria-label', t('Show fitted setup'))
      eye.setAttribute('aria-pressed', 'false')
      eye.title = t('Show fitted setup')
      const all = dfIconButton(t('All stats'), 'stats', () => {
        bottomSheet(t('Performance comparison')).body.append(dfStats(before, after, true))
      })
      brief.append(title, dfChanges(before, after), eye, all)
      buybox.append(brief)
    }
    const resultTitle = el('h3', 'df-result-title', t('Upgrade result'))
    const result = el('div', 'df-result')
    before.forEach((row, k) => {
      const a = statScore(row.bar),
        b = statScore(after[k].bar),
        d = b - a
      if (pick === fitted[shopSlot] || !d) return
      const cell = el('span', d > 0 ? 'up' : 'down')
      cell.innerHTML = dfIcon(dfStatIcons[row.label] ?? 'star')
      cell.append(t(row.label), el('b', 'df-num', (d > 0 ? '+' : '') + d))
      result.append(cell)
    })
    // The hint names the part in view; the stat chips repeat the comparison
    // panel, so the wide desktop layout hides them (CSS) and keeps the hint.
    const changed = result.childElementCount > 0
    result.prepend(
      el(
        'p',
        'df-hint' + (changed ? ' df-hint--label' : ''),
        (pick === fitted[shopSlot] ? t('Fitted setup') + ' · ' + t(slotLabels[shopSlot] ?? shopSlot) : t('Preview')) +
          ' · ' +
          t(parts[pick].name),
      ),
    )
    if (!changed && pick !== fitted[shopSlot]) result.append(el('p', 'df-hint', t('No stat change')))
    const owned = pick.endsWith('01') || profile.parts.includes(pick),
      price = partPrice(pick)
    const buy = el('div', 'df-buy')
    if (!owned && pick !== fitted[shopSlot]) {
      const tagPrice = el('span', 'df-price df-num')
      tagPrice.innerHTML = dfIcon('coin')
      tagPrice.append(String(price))
      buy.append(tagPrice)
    }
    const confirm = button('', () => {
      const commit = () => {
        if (!storePurchase((draft) => installPart(draft, draft.vehicle, pick))) return
        practiceKit = kitFor(profile, profile.vehicle)
        shopPick = null
        feedback.tone(520, 780, 0.09, 0.03)
        workbench()
      }
      if (owned) commit()
      else
        confirmPurchase(
          t('Spend {price} · balance after purchase {balance}', { price, balance: profile.tokens - price }),
          t('Buy · {price}', { price }),
          commit,
        )
    })
    confirm.className = 'df-btn df-btn--primary'
    confirm.innerHTML = dfIcon('wrench')
    confirm.append(
      el(
        'span',
        'df-long',
        pick === fitted[shopSlot]
          ? t('Fitted')
          : owned
            ? t('Confirm · fit {part}', { part: t(parts[pick].name) })
            : t('Confirm · buy for {price}', { price }),
      ),
      // The phone bar names the part above the key, so the key itself is short.
      el('span', 'df-short', owned ? t('Install') : t('Buy · {price}', { price })),
    )
    confirm.disabled = pick === fitted[shopSlot] || (!owned && profile.tokens < price)
    if (!owned && profile.tokens < price && pick !== fitted[shopSlot]) confirm.title = t('Not enough tokens')
    buy.append(confirm)
    const sub = el('div', 'df-subactions')
    const small = (label: string, fn: () => void) => {
      const b = button(label, fn)
      b.className = 'df-btn'
      return b
    }
    if (pick !== fitted[shopSlot]) {
      const cancel = small(t('Cancel preview'), () => {
        shopPick = null
        workbench()
      })
      const toggle = small(t('Show fitted setup'), () => {
        comparing = !comparing
        toggle.textContent = t(comparing ? 'Show preview' : 'Show fitted setup')
        toggle.setAttribute('aria-pressed', String(comparing))
      })
      toggle.setAttribute('data-compare', '')
      sub.append(cancel, toggle)
    }
    sub.append(
      small(t('Stock setup'), () => {
        if (
          !storePurchase((draft) => {
            for (const part of Object.values(stock())) fitPart(draft, part)
            return true
          })
        )
          return
        practiceKit = kitFor(profile, profile.vehicle)
        shopPick = null
        workbench()
      }),
      small(t('Test drive'), testDrive),
    )
    buybox.append(resultTitle, result, buy, sub)
    section.append(side, panel, compare, buybox)
    list.scrollTop = scroll
    keepInView(list, '[aria-pressed="true"]')
    if (active) section.querySelector<HTMLElement>('[data-shop-focus="' + active + '"]')?.focus({ preventScroll: true })
  }
  /** Garage → shop entry ("N more in the shop"). */
  function shopLink(label: string, go: () => void) {
    const b = button('', go)
    b.className = 'df-shoplink'
    b.innerHTML = dfIcon('shop')
    b.append(el('span', '', label), el('b', '', t('Go to shop')))
    return b
  }
  /**
   * V4.1 Shop: the store for every car, part, finish and accessory. It reads
   * the same catalogues, inventory and purchase path as the garage
   * (storePurchase + buy* in profile.ts); previews only touch the display car
   * (previewKit / showroomCar), never the save.
   */
  type ShopCat = 'featured' | 'cars' | 'parts' | 'paint' | 'looks'
  type ShopItem = { kind: 'car'; id: VehicleId } | { kind: 'part'; id: Part } | { kind: 'paint'; id: number }
  let shopCat: ShopCat = 'featured',
    shopCar: VehicleId = profile.vehicle,
    shopFilter: Slot | 'all' = 'all',
    shopOwnedToo = true,
    shopItem: ShopItem | null = null
  const shopCats: readonly (readonly [ShopCat, string, DfIconName])[] = [
    ['featured', 'Featured', 'star'],
    ['cars', 'Cars', 'car'],
    ['parts', 'Parts', 'parts'],
    ['paint', 'Paint', 'paint'],
    ['looks', 'Accessories', 'looks'],
  ]
  const sameItem = (a: ShopItem | null, b: ShopItem) => !!a && a.kind === b.kind && a.id === b.id
  function itemInfo(item: ShopItem) {
    if (item.kind === 'car') {
      const def = vehicle(item.id)
      return {
        name: def.name,
        note: t(def.blurb),
        price: vehiclePrices[item.id],
        owned: profile.cars.includes(item.id),
        installed: profile.vehicle === item.id,
        badge: lang() === 'en' ? def.role : t(def.role),
      }
    }
    if (item.kind === 'paint')
      return {
        name: t(finishes[item.id]),
        note: t('Body paint for any car you own.'),
        price: 30,
        owned: profile.unlocked.includes(item.id),
        installed: (shopCar === profile.vehicle ? profile.paint : (profile.paintBy[shopCar] ?? 0)) === item.id,
        badge: t('Paint'),
      }
    const info = parts[item.id]
    return {
      name: t(info.name),
      note: t(info.note),
      price: partPrice(item.id),
      owned: profile.parts.includes(item.id),
      installed: kitFor(profile, shopCar)[info.slot] === item.id,
      badge: t(slotLabels[info.slot] ?? info.slot),
    }
  }
  /** Cars a part can be fitted to (body kits and mounts limit some). */
  const fitCars = (part: Part) => playableVehicles().filter((v) => fits(part, v))
  function shopItems(cat: ShopCat): ShopItem[] {
    const sellable = (slot: Slot) => partsIn(slot).filter((id) => !id.endsWith('01'))
    const kit = kitFor(profile, shopCar)
    if (cat === 'cars') return playableVehicles().map((id) => ({ kind: 'car', id }))
    if (cat === 'paint') return finishes.map((_, id) => ({ kind: 'paint' as const, id })).filter((p) => p.id > 0)
    if (cat === 'parts' || cat === 'looks') {
      const group = cat === 'parts' ? performanceSlots : styleGroup
      return group
        .filter((slot) => shopFilter === 'all' || slot === shopFilter)
        .flatMap((slot) => sellable(slot))
        .filter((id) => fits(id, shopCar, kit) && (shopOwnedToo || !profile.parts.includes(id)))
        .map((id) => ({ kind: 'part', id }))
    }
    // Featured, from real catalogue data: the cheapest cars still to buy,
    // the performance parts with the biggest stat gain per token for the
    // car in view, one finish and one accessory the player lacks.
    const score = (id: Part) => {
      const now = carStats(shopCar, kit),
        next = carStats(shopCar, { ...kit, [parts[id].slot]: id })
      return next.reduce((sum, row, i) => sum + statScore(row.bar) - statScore(now[i].bar), 0) / partPrice(id)
    }
    const cars = playableVehicles()
      .filter((id) => !profile.cars.includes(id))
      .sort((a, b) => vehiclePrices[a] - vehiclePrices[b])
      .slice(0, 2)
      .map((id) => ({ kind: 'car' as const, id }))
    const perf = performanceSlots
      .flatMap((slot) => sellable(slot))
      .filter((id) => !profile.parts.includes(id) && fits(id, shopCar, kit))
      .sort((a, b) => score(b) - score(a))
      .slice(0, 3)
      .map((id) => ({ kind: 'part' as const, id }))
    const paint = finishes
      .map((_, id) => id)
      .filter((id) => id > 0 && !profile.unlocked.includes(id))
      .slice(0, 1)
      .map((id) => ({ kind: 'paint' as const, id }))
    const look = styleGroup
      .flatMap((slot) => sellable(slot))
      .filter((id) => !profile.parts.includes(id) && fits(id, shopCar, kit))
      .slice(0, 2)
      .map((id) => ({ kind: 'part' as const, id }))
    return [...cars, ...perf, ...paint, ...look]
  }
  function partThumb(car: VehicleId, id: Part) {
    const symbol = () => {
      const element = el('span', 'part-symbol')
      element.innerHTML = dfIcon(slotIcons[parts[id].slot] ?? 'wrench')
      return element
    }
    if (!(partThumbnails as Partial<Record<VehicleId, string[]>>)[car]?.includes(id)) return symbol()
    const key = car + '-' + id
    let image = partImages.get(key)
    if (!image) {
      image = document.createElement('img')
      image.alt = ''
      image.decoding = 'async'
      image.src = import.meta.env.BASE_URL + 'assets/parts/' + key + '.webp'
      const fresh = image
      fresh.onerror = () => {
        partImages.delete(key)
        fresh.replaceWith(symbol())
      }
      partImages.set(key, image)
    }
    return image.cloneNode() as HTMLImageElement
  }
  function itemThumb(item: ShopItem) {
    if (item.kind === 'car') {
      const img = el('img')
      img.alt = ''
      img.decoding = 'async'
      img.src = carThumb(item.id)
      return img
    }
    if (item.kind === 'paint') {
      const chip = el('i', 'df-pcard-swatch')
      chip.style.setProperty('--swatch', paints[item.id] ?? '#c0392b')
      return chip
    }
    return partThumb(shopCar, item.id)
  }
  /** Shows the item on the display car; the save is untouched. */
  function previewItem(item: ShopItem | null) {
    previewKit = null
    previewPaint = null
    const paintOf = (v: VehicleId) => (v === profile.vehicle ? profile.paint : (profile.paintBy[v] ?? 0))
    let car = shopCar,
      paint = paintOf(shopCar)
    if (item?.kind === 'car') {
      car = item.id
      paint = paintOf(item.id)
    } else if (item?.kind === 'paint') paint = item.id
    else if (item?.kind === 'part') previewKit = { ...kitFor(profile, shopCar), [parts[item.id].slot]: item.id }
    display.root.visible = false
    display = showroomCar(car, paint)
    return car
  }
  function shop(cat?: ShopCat, slot?: Slot) {
    if (cat) {
      shopCat = cat
      shopItem = null
      shopFilter = slot ?? 'all'
    }
    if (!profile.cars.includes(shopCar)) shopCar = profile.vehicle
    shopPick = null
    const gridScroll = cat ? 0 : ui.querySelector('.df-shop .df-pgrid')?.scrollTop ?? 0
    const filterScroll = cat ? [0, 0] : ['.df-shopfilters', '.df-typepills'].map((c) => ui.querySelector('.df-shop ' + c)?.scrollLeft ?? 0)
    const { section, stage } = dfShell('df-shop')
    dfTop(section, 'Shop', 'Shop', home)
    const side = dfNav(el('nav', 'df-sidenav'), 'shop')
    side.setAttribute('aria-label', t('Main menu'))
    const items = shopItems(shopCat)
    if (shopItem && !items.some((i) => sameItem(shopItem, i))) shopItem = null
    const shown = previewItem(shopItem)
    mountViewer(stage, vehicle(shown).name, true, undefined, 'shop')
    // Catalogue panel: categories, filters, product grid.
    const panel = el('article', 'df-catalog df-panel')
    const catNav = el('nav', 'df-shopcats')
    catNav.setAttribute('role', 'tablist')
    for (const [id, label, glyph] of shopCats) {
      const tab = button('', () => {
        if (id === shopCat) return
        shop(id)
      })
      tab.className = 'df-shopcat'
      tab.innerHTML = dfIcon(glyph)
      tab.append(el('span', '', t(label)))
      tab.setAttribute('role', 'tab')
      tab.setAttribute('aria-selected', String(id === shopCat))
      catNav.append(tab)
    }
    panel.append(catNav)
    panel.classList.add('df-catalog--' + shopCat)
    if (shopCat === 'featured') {
      // Phone portrait banner over the picks (hidden on wider layouts).
      const banner = el('header', 'df-shop-banner')
      banner.append(el('b', '', t('Recommended')), el('small', '', t('Popular cars and upgrades, picked for you')))
      panel.append(banner)
    }
    // Filters: car in view (compatibility and preview) and part slot.
    if (shopCat !== 'cars') {
      const filters = el('div', 'df-shopfilters')
      const owned = playableVehicles().filter((v) => profile.cars.includes(v))
      const carBox = el('label', 'df-select')
      carBox.append(el('span', '', t('For')))
      const select = el('select')
      for (const v of owned) {
        const option = el('option', '', vehicle(v).name)
        option.value = v
        option.selected = v === shopCar
        select.append(option)
      }
      select.disabled = owned.length < 2
      select.onchange = () => {
        shopCar = select.value as VehicleId
        shopFilter = 'all'
        shop()
      }
      carBox.append(select)
      filters.append(carBox)
      if (shopCat === 'parts' || shopCat === 'looks') {
        const kit = kitFor(profile, shopCar)
        // Round 6: the type is a row of small pills (no dropdown).
        const slotBox = el('div', 'df-typepills')
        slotBox.setAttribute('role', 'radiogroup')
        slotBox.setAttribute('aria-label', t('Type'))
        slotBox.append(el('span', 'df-typepills-label', t('Type')))
        const slots: (Slot | 'all')[] = ['all']
        for (const s of shopCat === 'parts' ? performanceSlots : styleGroup) {
          if (partsIn(s).some((id) => !id.endsWith('01') && fits(id, shopCar, kit))) slots.push(s)
        }
        for (const s of slots) {
          const pill = button(s === 'all' ? t('All') : t(slotLabels[s] ?? s), () => {
            if (shopFilter === s) return
            shopFilter = s
            shopItem = null
            shop()
          })
          pill.className = 'df-typepill'
          pill.setAttribute('role', 'radio')
          pill.setAttribute('aria-checked', String(s === shopFilter))
          slotBox.append(pill)
        }
        const toggle = el('label', 'df-check')
        const box = el('input')
        box.type = 'checkbox'
        box.checked = !shopOwnedToo
        box.onchange = () => {
          shopOwnedToo = !box.checked
          shop()
        }
        toggle.append(box, el('span', '', t('Not owned only')))
        filters.append(slotBox, toggle)
      }
      panel.append(filters)
    }
    const grid = el('div', 'df-pgrid')
    grid.setAttribute('role', 'listbox')
    grid.setAttribute('aria-label', t(shopCats.find(([id]) => id === shopCat)![1]))
    let heading: Slot | null = null
    for (const item of items) {
      const info = itemInfo(item)
      const slot = item.kind === 'part' ? parts[item.id].slot : null
      if (slot && slot !== heading && shopCat !== 'featured' && shopFilter === 'all') {
        // Phones: one heading per type instead of the same badge on each card.
        const h = el('h3', 'df-pgrid-head', t(slotLabels[slot] ?? slot))
        h.setAttribute('role', 'presentation')
        grid.append(h)
        heading = slot
      }
      const card = button('', () => {
        shopItem = sameItem(shopItem, item) ? null : item
        shop()
      })
      card.className = 'df-pcard df-pcard--' + item.kind + (info.owned ? ' owned' : '') + (info.installed ? ' installed' : '')
      // Grid size per product type (gameShell.css): decal = livery, rims and tyres = wheels.
      if (slot) card.dataset.slot = slot
      card.setAttribute('role', 'option')
      card.setAttribute('aria-selected', String(sameItem(shopItem, item)))
      const thumb = el('span', 'df-pcard-thumb')
      thumb.append(itemThumb(item))
      const state = el('span', 'df-pcard-state')
      if (info.installed) {
        state.className += ' ok'
        state.innerHTML = dfIcon('check')
        state.append(t(item.kind === 'car' ? 'Racing' : 'Fitted'))
      } else if (info.owned) state.append(t('Owned'))
      else {
        state.className += ' price df-num'
        state.innerHTML = dfIcon('coin')
        state.append(String(info.price))
      }
      const text = el('span', 'df-pcard-text')
      text.append(el('small', '', info.badge), el('b', '', info.name), el('span', '', info.note))
      card.append(thumb, text, state)
      card.setAttribute('aria-label', info.name + ' · ' + (info.installed ? t('Fitted') : info.owned ? t('Owned') : info.price))
      grid.append(card)
    }
    if (!items.length) grid.append(el('p', 'df-hint', shopCat === 'featured' ? t('You own everything in the featured list.') : t('Nothing to show with these filters.')))
    panel.append(grid)
    section.classList.toggle('df-sheet-open', shopItem !== null)
    const detail = shopDetail(shopItem)
    section.append(side, panel, detail)
    grid.scrollTop = gridScroll
    const pills = section.querySelector('.df-shopfilters')
    if (pills) pills.scrollLeft = filterScroll[0]
    const types = section.querySelector('.df-typepills')
    if (types) types.scrollLeft = filterScroll[1]
    keepInView(grid, '[aria-selected="true"]')
  }
  /** Product detail: facts, stat preview and the purchase / use actions. */
  function shopDetail(item: ShopItem | null) {
    const box = el('aside', 'df-detail df-panel df-panel--cream')
    if (!item) {
      box.classList.add('empty')
      box.append(
        el('h3', 'df-detail-title', t('Pick an item')),
        el('p', 'df-hint', t('Tap any card to preview it on the car. Previews never change your garage until you buy and fit.')),
      )
      const wallet = el('p', 'df-detail-wallet df-num')
      wallet.innerHTML = dfIcon('coin')
      wallet.append(t('Balance') + ' ' + profile.tokens)
      box.append(wallet)
      return box
    }
    const info = itemInfo(item)
    const head = el('header')
    const close = button('×', () => {
      shopItem = null
      shop()
    })
    close.className = 'df-detail-close'
    close.setAttribute('aria-label', t('Close'))
    head.append(close, el('small', 'df-badge', info.badge), el('h3', 'df-detail-title', info.name))
    box.append(head, el('p', 'df-detail-note', info.note))
    // Phone purchase bar: name, what changes, and the full facts in a sheet.
    const brief = el('div', 'df-brief')
    const statPart = item.kind === 'part' && performanceSlots.includes(parts[item.id].slot) ? item.id : null
    const kitNow = kitFor(profile, shopCar)
    const details = dfIconButton(t('Details'), 'stats', () => {
      const sheet = bottomSheet(info.name)
      for (const node of box.querySelectorAll('.df-detail-note, .df-detail-facts, .df-detail-sub, .df-stats, .df-detail-look')) sheet.body.append(node.cloneNode(true))
    })
    brief.append(
      el('b', 'df-brief-title', info.name),
      statPart
        ? dfChanges(carStats(shopCar, kitNow), carStats(shopCar, { ...kitNow, [parts[statPart].slot]: statPart }))
        : el('p', 'df-hint', item.kind === 'car' ? info.badge : t('Looks only')),
      details,
    )
    box.append(brief)
    const facts = el('dl', 'df-detail-facts')
    const fact = (k: string, v: string) => {
      const row = el('div')
      row.append(el('dt', '', t(k)), el('dd', '', v))
      facts.append(row)
    }
    fact('Price', info.price + ' · ' + t('Balance') + ' ' + profile.tokens)
    fact('Status', info.installed ? t(item.kind === 'car' ? 'Racing' : 'Fitted') : info.owned ? t('Owned') : t('Not owned'))
    if (item.kind === 'part') {
      const list = fitCars(item.id)
      fact('Fits', list.length === playableVehicles().length ? t('Every car') : list.map((v) => vehicle(v).name).join(' · '))
    } else if (item.kind === 'paint') fact('Fits', t('Every car'))
    box.append(facts)
    if (item.kind === 'car') box.append(dfStats(carStats(item.id, profile.kits[item.id] ?? stock())))
    else if (item.kind === 'part' && performanceSlots.includes(parts[item.id].slot)) {
      const kit = kitFor(profile, shopCar)
      box.append(
        el('p', 'df-detail-sub', t('On {car}: now ▸ with this part', { car: vehicle(shopCar).name })),
        dfStats(carStats(shopCar, kit), carStats(shopCar, { ...kit, [parts[item.id].slot]: item.id }), true),
      )
    } else box.append(el('p', 'df-hint df-detail-look', t('Looks only: no change to performance. Shown on {car}.', { car: vehicle(shopCar).name })))
    const actions = el('div', 'df-detail-actions')
    if (!info.owned) {
      const buy = button('', () => buyItem(item))
      buy.className = 'df-btn df-btn--primary'
      buy.innerHTML = dfIcon('coin')
      buy.append(t('Buy · {price}', { price: info.price }))
      buy.disabled = profile.tokens < info.price
      if (buy.disabled) buy.title = t('Not enough tokens')
      actions.append(buy)
      if (buy.disabled) actions.append(el('p', 'df-hint', t('Not enough tokens')))
    } else {
      for (const [label, fn] of afterBuy(item)) {
        const b = button(label, fn)
        b.className = 'df-btn'
        actions.append(b)
      }
    }
    box.append(actions)
    return box
  }
  /** Use-it actions for an owned item (also offered right after buying). */
  function afterBuy(item: ShopItem): [string, () => void][] {
    const toGarage: [string, () => void] = [
      t('Go to garage'),
      () => {
        previewKit = null
        garageTab = 'stats'
        garageView = item.kind === 'car' ? item.id : shopCar
        garage()
      },
    ]
    if (item.kind === 'car')
      return profile.vehicle === item.id
        ? [toGarage]
        : [
            [
              t('Race this car'),
              () => {
                if (!storePurchase((draft) => selectVehicle(draft, item.id))) return
                applyPlayerCar()
                shop()
              },
            ],
            toGarage,
          ]
    const info = itemInfo(item)
    if (info.installed) return [toGarage]
    const car = vehicle(shopCar).name
    if (item.kind === 'paint')
      return [
        [
          t('Paint {car} now', { car }),
          () => {
            if (!storePurchase((draft) => paintCar(draft, shopCar, item.id))) return
            applyPlayerCar()
            shop()
          },
        ],
        toGarage,
      ]
    return [
      [
        t('Fit to {car} now', { car }),
        () => {
          if (!storePurchase((draft) => installPart(draft, shopCar, item.id))) return
          applyPlayerCar()
          shop()
        },
      ],
      toGarage,
    ]
  }
  let buying = false
  function buyItem(item: ShopItem) {
    const info = itemInfo(item)
    if (info.owned || buying) return
    confirmPurchase(
      t('Spend {price} · balance after purchase {balance}', { price: info.price, balance: profile.tokens - info.price }),
      t('Buy · {price}', { price: info.price }),
      () => {
        // One purchase at a time; buy* charge only when not owned yet.
        if (buying) return
        buying = true
        const ok = storePurchase((draft) =>
          item.kind === 'car' ? buyVehicle(draft, item.id) : item.kind === 'part' ? buyPart(draft, item.id) : unlockPaint(draft, item.id),
        )
        buying = false
        if (!ok) return
        feedback.tone(520, 780, 0.09, 0.03)
        shop()
        purchaseDone(info.name, [...afterBuy(item), [t('Keep shopping'), () => {}]])
      },
    )
  }
  /** Bought: use it now, go to the garage, or keep shopping. */
  function purchaseDone(name: string, choices: [string, () => void][]) {
    const modal = document.createElement('dialog')
    modal.className = 'purchase-dialog df-skin df-bought'
    const title = el('h2', '', t('Purchased'))
    const p = el('p', '', t('{item} is now in your garage.', { item: name }))
    const row = el('div', 'choices')
    choices.forEach(([label, fn], i) => {
      const b = el('button', i === 0 ? 'primary' : '', label)
      b.type = 'button'
      b.onclick = () => {
        modal.close()
        modal.remove()
        fn()
      }
      row.append(b)
    })
    modal.append(title, p, row)
    modal.addEventListener('cancel', () => modal.remove())
    document.body.append(modal)
    modal.showModal()
  }
  let selectedCourse: (typeof visibleTrackIds)[number] = 'motorville'
  let selectedLaps = lapOptions(selectedCourse)[0]
  let selectedMode: 'GP' | 'TT' | 'EL' = eventMode === 'TT' || eventMode === 'EL' ? eventMode : 'GP'
  const modeNames = { GP: 'Grand Prix', TT: 'Time Trial', EL: 'Elimination' } as const
  /** Start an event; another course or length reloads the page with it. */
  function raceAt(id: TrackId, laps: number, kind: 'GP' | 'TT' | 'EL' = 'GP') {
    if (id === trackId && laps === raceLaps) {
      eventMode = kind
      start()
      return
    }
    const url = new URL(location.href)
    url.searchParams.set('track', id)
    url.searchParams.set('laps', String(laps))
    if (kind === 'GP') url.searchParams.delete('mode')
    else url.searchParams.set('mode', kind.toLowerCase())
    url.searchParams.delete('menu')
    location.assign(url)
  }
  /** Open a menu page from a race; the touring courses go back to M01 first. */
  function toMenu(menu: 'awards' | 'car', car?: VehicleId) {
    if (touring) {
      const url = new URL(location.href)
      url.searchParams.delete('track')
      url.searchParams.delete('laps')
      url.searchParams.delete('mode')
      url.searchParams.set('menu', menu)
      if (car) url.searchParams.set('car', car)
      location.assign(url)
      return
    }
    home()
    if (menu === 'awards') challengeList()
    else if (car) shopCarPage(car)
  }
  function shopCarPage(id: VehicleId) {
    shop('cars')
    shopItem = { kind: 'car', id }
    shop()
  }
  /** Best time of a race; M01 keeps its own field in the save. */
  const bestOf = (id: TrackId, laps: number) =>
    id === 'motorville' ? profile.best : (profile.bests[raceKey(id, laps)] ?? 0)
  /** Keep the course preview intact while switching between events. */
  function events() {
    // V4 events: course list panel + detail panel in the Driftfizz shell.
    const { section } = dfShell('df-events')
    dfTop(section, 'Events', 'Choose an event', home)
    const side = dfNav(el('nav', 'df-sidenav'), 'events')
    side.setAttribute('aria-label', t('Main menu'))
    section.insertAdjacentHTML('beforeend', '<aside class="df-panel df-course-side"><h2 class="df-panel-head"></h2><div class="df-course-list df-scroll"></div></aside><article class="df-panel df-course-detail"><header><small class="df-badge"></small><h2></h2></header><figure></figure><div class="df-course-facts"></div><footer class="df-actions"></footer></article>')
    const sideHead = section.querySelector('.df-course-side h2')!
    sideHead.innerHTML = dfIcon('flag')
    sideHead.append(dfLabel('Courses'))
    section.insertBefore(side, section.querySelector('.df-course-side'))
    const list = section.querySelector('.df-course-list')!
    // Event type tabs over the course list (2026-12-17): race, time trial, elimination.
    const modeTabs = el('div', 'df-modes')
    modeTabs.setAttribute('role', 'group')
    modeTabs.setAttribute('aria-label', t('Event type'))
    for (const kind of ['GP', 'TT', 'EL'] as const) {
      const tab = button(t(modeNames[kind]), () => {
        if (selectedMode === kind) return
        selectedMode = kind
        if (kind !== 'GP') selectedLaps = lapOptions(selectedCourse)[0]
        refresh()
      })
      tab.dataset.kind = kind
      modeTabs.append(tab)
    }
    list.before(modeTabs)
    const cards: { id: TrackId, card: HTMLButtonElement, best: HTMLElement }[] = []
    for (const id of visibleTrackIds) {
      const card = button('', () => {
        if (selectedCourse === id) return
        selectedCourse = id
        selectedLaps = lapOptions(id)[0]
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
    const facts = section.querySelector('.df-course-facts')!
    const footer = section.querySelector('footer')!
    // Race length and what a win pays; the long circuits offer two lengths.
    const lengths = el('div', 'df-laps')
    lengths.setAttribute('role', 'group')
    lengths.setAttribute('aria-label', t('Race length'))
    // Opponent level: one key that steps Easy → Normal → Hard (saved).
    const level = button('', () => {
      profile.difficulty = difficulties[(difficulties.indexOf(profile.difficulty) + 1) % difficulties.length]
      saveProfile(profile)
      refresh()
      level.focus()
    })
    level.className = 'df-level'
    const go = button('', () => raceAt(selectedCourse, selectedLaps, selectedMode), true)
    go.className = 'df-btn df-btn--primary df-go'
    go.innerHTML = dfIcon('flag')
    go.append(dfLabel('Start race'))
    footer.append(level, lengths, go)
    function refresh() {
      const tt = selectedMode === 'TT',
        el_ = selectedMode === 'EL'
      for (const tab of modeTabs.children) tab.setAttribute('aria-pressed', String((tab as HTMLElement).dataset.kind === selectedMode))
      const trialBest = (id: TrackId) => profile.trials[raceKey(id, lapOptions(id)[0])]?.[0] ?? 0
      for (const { id, card, best } of cards) {
        card.setAttribute('aria-pressed', String(id === selectedCourse))
        const courseBest = tt ? trialBest(id) : bestOf(id, id === selectedCourse ? selectedLaps : lapOptions(id)[0])
        const medal = tt ? (profile.medals[raceKey(id, lapOptions(id)[0])] ?? 0) : 0
        best.textContent = el_ ? '' : courseBest ? raceTime(courseBest) + (medal ? ' · ' + t(medals[medal - 1]) : '') : t('Not raced')
        best.className = !courseBest ? 'none' : ''
      }
      const track = tracks[selectedCourse], map = coursePreview(selectedCourse)
      const best = tt ? trialBest(selectedCourse) : bestOf(selectedCourse, selectedLaps)
      const key = raceKey(selectedCourse, selectedLaps)
      section.querySelector('.df-course-detail small')!.textContent = track.code
      section.querySelector('.df-course-detail h2')!.textContent =
        selectedMode === 'GP' ? t(track.event) : t(modeNames[selectedMode]) + ' · ' + t(track.name)
      const image = detailImage(selectedCourse)
      if (figure.firstElementChild !== image) figure.replaceChildren(image)
      // Mode ribbon across the picture corner.
      const downhill = selectedCourse === 'fjord'
      figure.dataset.mode = t(selectedMode !== 'GP' ? modeNames[selectedMode] : downhill ? 'Downhill' : 'Grand Prix')
      for (const index of [-1, 1]) {
        const adjacent = visibleTrackIds[visibleTrackIds.indexOf(selectedCourse) + index]
        if (adjacent) detailImage(adjacent)
      }
      // Fact tiles: icon, value and label (American club UI, 2026-12-09).
      const data = document.createElement('dl')
      data.className = 'df-facts'
      for (const [glyph, label, value] of el_
        ? [
            ['car', 'Cars', '8'] as const,
            ['flag', 'Knockout', t('every {n} s', { n: eliminationEvery })] as const,
            ['trophy', 'Length', (map.length / 1000).toFixed(2) + ' km'] as const,
          ]
        : [
            ['rotate', 'Laps', String(selectedLaps)] as const,
            tt
              ? (['star', 'Gold', raceTime(medalTimes(key)[2])] as const)
              : (['flag', 'Length', (map.length / 1000).toFixed(2) + ' km'] as const),
            ['trophy', 'Personal best', best ? raceTime(best) : '—'] as const,
          ]) {
        const tile = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd')
        dt.innerHTML = dfIcon(glyph) + '<span></span>'
        dt.querySelector('span')!.textContent = t(label)
        dd.textContent = value
        tile.append(dt, dd)
        data.append(tile)
      }
      const description = document.createElement('p')
      description.textContent = t(
        downhill
          ? 'Descend 230 m to the lighthouse. No pit stops.'
          : selectedLaps === 1
            ? 'Sprint · One lap, no pit stops.'
            : lapOptions(selectedCourse).length > 1
              ? 'Endurance · Three laps, two pit upgrades.'
              : 'Grand Prix · Three laps, two pit upgrades.',
      )
      if (tt) description.textContent = t('Time Trial · Alone on the road against your best run, shown as a ghost car. Medals pay once.')
      else if (el_) description.textContent = t('Elimination · The last car is out at {first} s, then every {n} s. Be the last one running.', { first: eliminationStart, n: eliminationEvery })
      else if (!profile.podiums.includes(key))
        description.textContent += ' ' + t('First podium here pays {n} extra.', { n: firstPodiumBonus })
      level.hidden = tt
      level.replaceChildren(el('small', '', t('Opponents')), el('b', '', t(levels[profile.difficulty].label)))
      level.dataset.level = profile.difficulty
      level.setAttribute('aria-label', t('Opponents') + ': ' + t(levels[profile.difficulty].label))
      // Time trial: the three medal targets, won ones lit. Elimination: what a win pays.
      const chip = (label: string, line: string, on = false, extra = '', tail = '') => {
        const c = el('div', 'df-chip' + extra)
        const small = el('small')
        small.innerHTML = dfIcon('coin')
        small.append(line)
        if (tail) small.append(el('span', 'df-chip-tail', tail))
        c.append(el('b', '', label), small)
        c.setAttribute('aria-current', String(on))
        return c
      }
      if (tt) {
        const won = profile.medals[key] ?? 0
        const steps = payout(key, 'normal').podium.slice().reverse()
        lengths.replaceChildren(...medalTimes(key).map((target, m) =>
          chip(raceTime(target), m < won ? '✓' : '+' + steps[m], m < won, ' medal-' + m, ' · ' + t(medals[m]))))
      } else if (el_) {
        const pay = payout('elimination', profile.difficulty)
        lengths.replaceChildren(chip(t('Last one running'), t('Win +{n}', { n: pay.finish + pay.podium[0] }), true))
      } else lengths.replaceChildren(
        ...lapOptions(selectedCourse).map((laps) => {
          const pay = payout(raceKey(selectedCourse, laps), profile.difficulty)
          const option = button('', () => {
            if (selectedLaps === laps) return
            selectedLaps = laps
            refresh()
            lengths.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
          })
          const win = el('small')
          win.innerHTML = dfIcon('coin')
          win.append(t('Win +{n}', { n: pay.finish + pay.podium[0] }))
          option.append(el('b', '', lapsLabel(laps)), win)
          option.setAttribute('aria-pressed', String(laps === selectedLaps))
          return option
        }),
      )
      facts.replaceChildren(courseMap(map), data, description)
      // M14 is not listed. If it returns, credit its map data here and in the
      // package (public/licenses/map-data.txt: ODbL / GSI terms).
    }
    refresh()
    const selected = list.querySelector('[aria-pressed="true"]')
    if (selected) {
      const card = selected.getBoundingClientRect()
      const rail = list.getBoundingClientRect()
      list.scrollBy({ left: card.left - rail.left, top: card.top - rail.top })
    }
  }
  /**
   * Club pages share one shell (American club UI, 2026-12-09): the player's
   * car stays on the turntable, the sheet holds enamel-sign sections.
   */
  function clubShell(kind: string, title: string, back: () => void, en = title) {
    display.root.visible = false
    display = showroomCar(profile.vehicle, profile.paint)
    const { section, stage } = dfShell('df-club df-' + kind)
    dfTop(section, title, en, back)
    const side = dfNav(el('nav', 'df-sidenav'), 'club')
    side.setAttribute('aria-label', t('Main menu'))
    const panel = el('article', 'df-main df-panel'),
      sheet = el('div', 'df-scroll df-clubsheet')
    panel.append(sheet)
    section.append(side, panel)
    mountViewer(stage, vehicle(profile.vehicle).name, false, t(vehicle(profile.vehicle).role))
    // Kept for callers that used to fill a footer: the V4 club pages have none.
    return { section, sheet, actions: el('div') }
  }
  /** Section heading as a red ribbon with an icon (UI06 SectionTitle). */
  function sectionBanner(name: DfIconName, key: string) {
    const h = el('h3', 'df-sectionhead')
    const ribbon = el('span', 'df-ribbon', t(key))
    if (lang() !== 'en') ribbon.append(el('span', 'df-en', key.toUpperCase()))
    h.innerHTML = dfIcon(name)
    h.append(ribbon)
    return h
  }
  function records() {
    const { sheet, actions } = clubShell('club-records', 'Club', home, 'Motor club')
    const secs = (n: number) => (n ? t('{n} s', { n: n.toFixed(2) }) : '—')
    // Member card: club plate, the player's car and a race tally.
    const card = document.createElement('article')
    card.className = 'member-card'
    card.innerHTML = '<span class="plate" aria-hidden="true">DFZ</span><div><small></small><b></b><em></em></div><strong></strong>'
    card.querySelector('small')!.textContent = BRAND.club.toUpperCase()
    card.querySelector('b')!.textContent = t('Member card') + ' · ' + vehicle(profile.vehicle).name
    card.querySelector('em')!.textContent = t('Club member since day one')
    card.querySelector('strong')!.textContent = '#' + String(profile.races).padStart(3, '0')
    // Stat plaques.
    const plaques = document.createElement('div')
    plaques.className = 'plaques'
    const rate = profile.races ? Math.round((profile.wins / profile.races) * 100) + '%' : '—'
    for (const [glyph, key, value] of [
      ['flag', 'Events entered', String(profile.races)],
      ['trophy', 'Wins', String(profile.wins)],
      ['star', 'Win rate', rate],
      ['speed', 'GP best', profile.best ? raceTime(profile.best) : '—'],
      ['rotate', 'Fastest lap', secs(profile.lapBest)],
      ['club', 'Drift time', profile.driftSeconds ? t('{n} s', { n: profile.driftSeconds.toFixed(0) }) : '—'],
    ] as const) {
      const plaque = document.createElement('div')
      plaque.className = 'plaque'
      plaque.innerHTML = dfIcon(glyph) + '<b></b>'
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
      ['Awards', profile.completed.filter((id) => !challenges.find((c) => c.id === id)?.hidden).length, challenges.filter((c) => !c.hidden).length],
    ] as const) {
      const row = document.createElement('div')
      row.className = 'meter'
      row.innerHTML = '<span></span><i><u></u></i><b></b>'
      row.querySelector('span')!.textContent = t(key)
      ;(row.querySelector('u') as HTMLElement).style.width = Math.round((n / total) * 100) + '%'
      row.querySelector('b')!.textContent = n + ' / ' + total
      collection.append(row)
    }
    // Course records: one row per course with its race and time trial bests.
    const board = document.createElement('ol')
    board.className = 'record-board'
    for (const id of visibleTrackIds) {
      const options = lapOptions(id),
        key = raceKey(id, options[0]),
        trial = profile.trials[key]?.[0] ?? 0,
        won = profile.medals[key] ?? 0
      const bests = [
        ...options.map((laps) => [options.length > 1 ? lapsLabel(laps) : t('Race'), bestOf(id, laps)] as const),
        [t('Time Trial') + (won ? ' (' + t(medals[won - 1]) + ')' : ''), trial] as const,
      ].filter(([, best]) => best)
      const row = document.createElement('li')
      row.innerHTML = '<span class="code"></span><b></b><em></em>'
      row.querySelector('.code')!.textContent = tracks[id].code
      row.querySelector('b')!.textContent = t(tracks[id].name)
      const cell = row.querySelector('em')!
      if (bests.length)
        for (const [label, best] of bests) {
          const line = document.createElement('span')
          line.append(Object.assign(document.createElement('small'), { textContent: label }), raceTime(best))
          cell.append(line)
        }
      else {
        cell.textContent = t('Not raced')
        cell.className = 'none'
      }
      board.append(row)
    }
    // Link cards.
    const links = document.createElement('nav')
    links.className = 'club-links link-cards'
    const claimable = challenges.filter((c) => profile.completed.includes(c.id) && !profile.claimed.includes(c.id)).length
    for (const [glyph, key, go] of [
      ['star', 'Challenges', challengeList],
      ['book', 'Controls', () => help(records)],
    ] as const) {
      const link = button('', go)
      link.className = 'df-tile'
      link.innerHTML = dfIcon(glyph)
      link.append(dfLabel(key))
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
  }
  let closeSettings: (() => void) | undefined
  function settings(back: () => void) {
    // V4 settings (UI_ART_006): cream sheet on the left, garage on the right.
    if (mode === 'home') {
      display.root.visible = false
      display = showroomCar(profile.vehicle, profile.paint)
    }
    const { section, stage } = dfShell('df-settings')
    const top = el('header', 'df-top')
    const brand = el('div', 'df-brand df-brand--compact')
    brand.innerHTML = logoSVG()
    top.append(dfIconButton(t('Back'), 'back', () => closeSettings?.(), true), brand, el('h1', 'df-pagetitle', t('Settings')))
    // From the menu the main navigation stays in reach; a paused race has none.
    if (mode === 'home') {
      const side = dfNav(el('nav', 'df-sidenav'), null)
      side.setAttribute('aria-label', t('Main menu'))
      section.append(side)
    } else section.classList.add('df-nonav')
    const mount = el('div', 'df-sheet df-panel df-panel--cream')
    section.append(top, mount)
    if (mode === 'home') mountViewer(stage, vehicle(profile.vehicle).name, false, t(vehicle(profile.vehicle).role))
    const unmount = settingsPanel(
      mount,
      prefs,
      (value) => {
        const languageChanged = value.language !== prefs.language
        Object.assign(prefs, value)
        applyLanguage()
        applyArtStyle()
        applyControlPrefs()
        syncViewport()
        resize()
        // The navigation and header were built in the old language; rebuild this
        // page after the React panel finishes its update (it unmounts on rebuild).
        if (languageChanged)
          setTimeout(() => {
            if (ui.querySelector('.df-settings')) settings(back)
          })
        return storePrefs(prefs)
      },
      () => closeSettings?.(),
    )
    disposeSettings = () => {
      disposeSettings = closeSettings = undefined
      unmount()
    }
    closeSettings = () => {
      disposeSettings?.()
      back()
    }
  }
  function challengeList() {
    const { sheet, actions } = clubShell('club-awards', 'Club awards', records, 'Challenges')
    actions.remove()
    // Summary: awards earned and a meter, then one list per category.
    const listed = challenges.filter((ch) => !ch.hidden || profile.completed.includes(ch.id)),
      earned = listed.filter((ch) => profile.completed.includes(ch.id)).length
    const summary = el('div', 'meters award-summary')
    const meter = el('div', 'meter')
    meter.innerHTML = '<span></span><i><u></u></i><b></b>'
    meter.querySelector('span')!.textContent = t('Awards earned')
    ;(meter.querySelector('u') as HTMLElement).style.width = Math.round((earned / listed.length) * 100) + '%'
    meter.querySelector('b')!.textContent = earned + ' / ' + listed.length
    summary.append(meter)
    sheet.append(sectionBanner('star', 'Club awards'), summary)
    for (const category of awardCategories) {
      const list = document.createElement('div')
      list.className = 'award-list'
      for (const ch of listed.filter((a) => a.category === category.id)) {
        const done = profile.completed.includes(ch.id),
          masked = ch.secret && !done
        const row = document.createElement('article'),
          name = document.createElement('b'),
          text = document.createElement('p'),
          state = document.createElement('div')
        row.className = 'award'
        row.insertAdjacentHTML('afterbegin', dfIcon(masked ? 'lock' : 'trophy'))
        name.textContent = masked ? t('Secret award') : t(ch.title)
        text.textContent = masked ? t('Keep racing to find out.') : t(ch.text)
        state.className = 'award-state'
        if (profile.claimed.includes(ch.id)) {
          row.classList.add('done')
          state.innerHTML = '<span class="stamp"></span>'
          state.querySelector('span')!.textContent = t('Collected')
        } else if (done) {
          row.classList.add('ready')
          state.append(
            button(t('Claim {n}', { n: ch.tokens }), () => {
              if (claim(profile, ch.id)) {
                feedback.cue('coin')
                const ok = saveProfile(profile)
                // Keep the list where it was: the page rebuild would jump
                // back to the top (user 2026-12-21). Portrait phones scroll
                // the shell, wider screens the sheet; restore both.
                const scrolled = ['.df-shell', '.df-clubsheet'].map((s) => ui.querySelector(s)?.scrollTop ?? 0)
                challengeList()
                ;['.df-shell', '.df-clubsheet'].forEach((s, k) => {
                  const box = ui.querySelector(s)
                  if (box) box.scrollTop = scrolled[k]
                })
                if (!ok) ui.querySelector('.df-clubsheet')!.append(t('Storage unavailable'))
              }
            }, true),
          )
        } else {
          state.innerHTML = '<span class="df-price">' + dfIcon('coin') + '<b></b></span>'
          state.querySelector('b')!.textContent = String(ch.tokens)
        }
        const body = document.createElement('div')
        body.append(name, text)
        // Counting awards show how far along the player is.
        const goal = !done && !masked ? ch.progress?.(profile) : undefined
        if (goal && goal[1] > 1) {
          const bar = el('div', 'award-progress')
          bar.innerHTML = '<i><u></u></i><small></small>'
          ;(bar.querySelector('u') as HTMLElement).style.width = Math.round((goal[0] / goal[1]) * 100) + '%'
          bar.querySelector('small')!.textContent = goal[0].toLocaleString() + ' / ' + goal[1].toLocaleString()
          body.append(bar)
        }
        row.append(body, state)
        list.append(row)
      }
      const glyph = ({ career: 'trophy', skill: 'nitro', courses: 'flag', trial: 'speed', elimination: 'car', garage: 'wrench' } as const)[category.id]
      if (list.childElementCount) sheet.append(sectionBanner(glyph, category.title), list)
    }
  }
  function help(back: () => void = home) {
    const { sheet, actions } = clubShell('club-help', 'Controls', back, 'Tutorial')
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
      [['R'], 'Back to last checkpoint'],
      [['Esc'], 'Pause'],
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
    // Touch devices read their own controls first; the keyboard list follows.
    const touchKeys = el('dl', 'touchkeys')
    for (const [glyph, key, text] of [
      ['handling', 'Steer', 'Left thumb: slide the stick left or right.'],
      ['accel', 'Accelerate', 'Automatic by default; switch to a pedal in Settings.'],
      ['brake', 'Brake / reverse', 'Right thumb: the big pedal.'],
      ['rotate', 'Drift', 'Right thumb: hold it while you steer.'],
      ['nitro', 'Turbo', 'Right thumb: the key above the pedals.'],
    ] as const) {
      const row = el('div')
      row.innerHTML = dfIcon(glyph)
      row.append(el('dt', '', t(key)), el('dd', '', t(text)))
      touchKeys.append(row)
    }
    const touchPart = [sectionBanner('gamepad', 'Touch controls'), touchKeys],
      keyPart = [sectionBanner('book', 'Keyboard'), keys]
    sheet.append(...(touch ? [...touchPart, ...keyPart] : [...keyPart, ...touchPart]))
  }
  const recording = new LabRecording()
  let returnFromDrive = garage
  /**
   * Test drives show only the lab: every course object in the scene is
   * hidden (lights and car bodies stay) and restored when the drive ends.
   */
  let labHidden: T.Object3D[] = []
  function labView(on: boolean) {
    if (!on) {
      for (const o of labHidden) o.visible = true
      labHidden = []
      testLab.visible = false
      return
    }
    if (labHidden.length) return
    const cars = new Set<T.Object3D>(models.map((m) => m.root))
    for (const o of scene.children)
      if (o !== testLab && o.visible && !(o instanceof T.Light) && !cars.has(o) && o !== sun.target && o !== headBeam?.target) {
        o.visible = false
        labHidden.push(o)
      }
    testLab.visible = true
  }
  function testDrive() {
    if (mode === 'home') returnFromDrive = ui.querySelector('.shop, .df-parts') ? workbench : garage
    previewPaint = null
    previewKit = null
    recording.reset()
    sound()
    place()
    testing = true
    labView(true)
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
  const guideSteps = ['accelerate', 'steer', 'drift', 'boost'] as const
  type GuideStep = (typeof guideSteps)[number]
  let guideStep: GuideStep | 'done' = 'done',
    guideShown = 0
  const guideDone = new Set<GuideStep>()
  function start(intro = false) {
    if (!intro && !landscapeAsked && mode === 'home') return suggestLandscape(start)
    guideStep = intro ? (autoGas ? 'steer' : 'accelerate') : 'done'
    guideShown = 0
    guideDone.clear()
    testing = false
    labView(false)
    eventId = crypto.randomUUID()
    firstFinish = 0
    sound()
    if (prefs.soundVolume > 0 && !platform.muted) void feedback.prepareRace()
    if (prefs.musicVolume > 0 && !platform.muted) feedback.prepareMusic(['race'])
    requestedSound = false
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
    bench()
    ghost = eventMode === 'TT' ? loadGhost(raceKey(trackId, raceLaps)) : null
    if (ghost) ghostCar(ghost)
    else if (ghostModel) ghostModel.root.visible = false
    count = 3
    // The "3" sounds once the grid is on screen and the audio is ready (see
    // armCountdown), not here: the race scene's first frames hitch and the
    // audio context may still be resuming, which swallowed the 3.
    gridArmed = false
    gridWait = 0
    gridSmooth = 0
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
      '<div class="hud"></div><div class="mode-line" hidden></div><div class="controls"></div><div class="pit"></div><div class="turn-guide" hidden></div><div class="reverse-hint" hidden></div><div class="pit-cards" hidden></div><div class="count"></div><div class="dash" hidden><span id="dial"></span><span id="rpm"></span></div><div class="speed"><small class="lap"></small><span><b>0</b> km/h <small class="drive-gear"></small></span><i class="turbo"><s></s></i><small class="turbo-n"></small><small class="note" hidden></small></div><div class="diag" hidden></div>'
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
        // The tuning sliders and the telemetry file are for development.
        ...(platform.crazyGamesBuild
          ? [button(t('Leave test drive'), () => { home(); returnFromDrive() })]
          : [button(t('Tune'), tune), button(t('Export'), () => recording.download(player.car, clock.dropped))]),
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
    } else if (guideStep === 'done') {
      const hint = document.createElement('div')
      hint.className = 'hint'
      hint.textContent = t('WASD  Drive    /    SPACE  Drift    /    SHIFT  Turbo    /    R  Recover')
      ui.append(hint)
    }
    if (guideStep !== 'done') {
      const guide = document.createElement('aside')
      guide.className = 'race-guide'
      guide.setAttribute('aria-live', 'polite')
      guide.innerHTML = '<small></small><span></span>'
      ui.append(guide)
    }
    refresh()
  }
  /**
   * First race hints, one at a time: accelerate, steer, drift, nitro. Each stays
   * until the player has done it (at least a second, so it can be read) and
   * never blocks the controls; a move made early skips its hint.
   */
  function refreshFirstRaceGuide() {
    const guide = ui.querySelector<HTMLElement>('.race-guide')
    if (!guide) return
    const racing = mode === 'race' && !player.finish,
      car = player.car
    if (racing) {
      if ((lastInput.gas > 0 && car.speed > 4) || autoGas) guideDone.add('accelerate')
      if (Math.abs(lastInput.turn) > 0.2) guideDone.add('steer')
      if (car.drift > 0.5 && car.energy >= 25 && lastInput.drift) guideDone.add('drift')
      if (car.boosting) guideDone.add('boost')
    }
    if (guideStep !== 'done' && guideDone.has(guideStep) && time - guideShown >= 1.2) {
      guideStep = guideSteps.find((step) => !guideDone.has(step)) ?? 'done'
      guideShown = time
    }
    if (guideStep === 'done' || player.finish) {
      guideStep = 'done'
      guide.remove()
      return
    }
    if (guide.dataset.step === guideStep) return
    guide.dataset.step = guideStep
    const [title, control] = {
      accelerate: ['Accelerate', touch ? 'Hold the gas pedal' : 'Hold W or ↑'],
      steer: ['Steer', touch ? 'Steer with the left control' : 'A D or ← →'],
      drift: ['Drift to charge nitro', touch ? 'Steer and hold Drift' : 'Steer and hold SPACE'],
      boost: ['Nitro ready', touch ? 'Tap ⚡' : 'Press SHIFT'],
    }[guideStep]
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
    // Once the player has crossed the line only the finish card's own buttons
    // work: the pause card would offer Restart / Home and warn about losing a
    // race that is already over (2026-12-19, user).
    if (mode === 'race' && player.finish > 0) return
    previous = mode
    mode = 'pause'
    feedback.update(player.car, false, false)
    // Background tabs can suspend the animation loop before the next frame.
    platform.play(false)
    resetInput()
    clock.remainder = 0
    ui.innerHTML =
      '<section class="poster center modal df-skin" role="dialog" aria-modal="true"><small>' +
      t('DRIFTFIZZ MOTOR CLUB') +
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
      button(t('Restart'), () => confirmExit(testing ? testDrive : start, true)),
      button(t('Home'), () => confirmExit(home)),
    )
    const settingsButton = button(t('Settings'), () => settings(resume))
    actions.append(touch ? settingsButton : wide(settingsButton))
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
  function confirmExit(action: () => void, restart = false) {
    ui.innerHTML =
      '<section class="poster center modal" role="dialog" aria-modal="true"><small>' +
      t('RACE CONTROL') +
      '</small><h2>' +
      t(restart ? 'Restart from the grid?' : 'Leave this race?') +
      '</h2><p>' +
      t('Your current lap and race time will be lost.') +
      '</p><div class="modal-actions"></div></section>'
    ui.querySelector('.modal-actions')!.append(button(t('Keep racing'), resume, true), button(t(restart ? 'Restart' : 'Leave'), action))
  }
  function resume() {
    mode = previous
    feedback.cue('resume')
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
  /** Takes the HUD pause key away once the player has finished (see pause). */
  function lockPause() {
    ui.querySelector('.pause-button')?.remove()
  }
  function finishBanner() {
    finishShown = time
    lockPause()
    feedback.tone(660, 880, 0.3)
    const place = standing(player)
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
    const order = raceOrder(entries)
    const cp = eventMode === 'CP',
      cpOrder = checkpoint.order(entries),
      cc = eventMode === 'CC',
      tt = eventMode === 'TT',
      el = eventMode === 'EL',
      elOrder = el ? [...runningOrder(), ...[...elimination.order].reverse()] : [],
      rank = cp ? cpOrder.indexOf(0) + 1 : cc ? crown.rank(0) : el ? elOrder.indexOf(0) + 1 : tt ? 0 : order.indexOf(player) + 1,
      completed = cp || cc || el || player.finish > 0
    // Time trial: this run on the personal board, medals paid once per step up.
    const key = raceKey(trackId, raceLaps),
      targets = medalTimes(key),
      medal = tt && completed ? medalFor(key, player.finish) : 0,
      medalBefore = profile.medals[key] ?? 0,
      boardBefore = profile.trials[key] ?? [],
      fastest = tt && completed && (!boardBefore.length || player.finish < boardBefore[0])
    const medalLines: { label: string; tokens: number }[] = []
    if (tt && completed) {
      const steps = payout(key, 'normal').podium.slice().reverse()
      for (let m = medalBefore + 1; m <= medal; m++)
        medalLines.push({ label: medals[m - 1] + ' medal', tokens: steps[m - 1] })
      profile.trials[key] = addRun(boardBefore, player.finish)
      if (medal > medalBefore) profile.medals[key] = medal
      // The fastest run becomes the ghost (stored apart from the profile).
      if (fastest)
        try {
          platform.storage.setItem(
            'pmm.ghost.' + key,
            JSON.stringify({ vehicle: profile.vehicle, paint: profile.paint, seconds: player.finish, data: tape.encode() }),
          )
        } catch {
          /* The ghost is optional: a full store keeps the times. */
        }
    }
    const survived = el ? (elimination.out[0] || time) : 0
    // With music on, the results track (win or lose) replaces the old victory sting.
    const playedVictory = prefs.musicVolume > 0
    if (!playedVictory) {
      feedback.tone(440, 550, 0.18)
      feedback.tone(554, 660, 0.2, 0.06, 0.16)
      feedback.tone(660, 880, 0.4, 0.06, 0.34)
    }
    // Touring courses keep their bests in the per-course map.
    const best = () => bestOf(trackId, raceLaps)
    const previousBest = best()
    const reward = award(profile, eventId, rank, cp || cc || touring || tt || el ? 0 : player.finish, completed, {
      driftSeconds: player.car.scoredDrift,
      comeback: eventMode === 'GP' && comeback,
      shortcut: eventMode === 'GP' && player.branchCount > 0,
      clean: eventMode === 'GP' && player.resets === 0,
      crownSeconds: cc ? crown.scores[0] : 0,
      bestLap: cp || cc || touring || el ? 0 : player.bestLap,
      mode: eventMode,
      key,
      perfectStart,
      nitro: run.nitro,
      passes: run.passes,
      pits: run.pits,
      meters: run.meters,
      led: run.led,
      wasLast: run.wasLast,
      improved: tt && completed && boardBefore.length > 0 && player.finish < boardBefore[0],
      survived: el ? survived : 0,
    }, cp ? 'checkpoint' : cc ? 'crown' : el ? 'elimination' : key,
    tt ? { lines: medalLines, level: 'normal' } : el ? { share: survived / eliminationSeconds() } : {})
    const report = lastAward
    if (reward > 0) window.setTimeout(() => feedback.cue('coin'), playedVictory ? 900 : 650)
    if (eventMode === 'GP' && touring && player.finish && (!best() || player.finish < best())) {
      profile.bests[raceKey(trackId, raceLaps)] = player.finish
    }
    const newBest =
      eventMode === 'GP' && player.finish > 0 && (!previousBest || player.finish < previousBest)
    const saved = saveProfile(profile)
    const secs = raceTime
    const section = document.createElement('section')
    section.className = 'poster center results club-results df-skin'
    const add = (tag: string, text: string, className = '') => {
      const el = document.createElement(tag)
      el.textContent = text
      if (className) el.className = className
      section.append(el)
      return el
    }
    section.append(clubMark())
    add('small', t(
      !completed ? 'DNF'
        : tt ? (medal ? medals[medal - 1] + ' medal' : 'Finished')
          : el && rank > 1 ? 'Eliminated'
            : rank === 1 ? 'Winner' : rank <= 3 ? 'Podium' : 'Finished',
    ), 'result-status')
    section.dataset.rank = String(tt ? (medal === 3 ? 1 : 4) : rank)
    add('h2', cp ? t('Checkpoint Rush') : cc ? t('Crown Chase')
      : tt ? t('Time Trial') + ' · ' + t(tracks[trackId].name)
        : el ? t('Elimination') + ' · ' + t(tracks[trackId].name)
          : t(tracks[trackId].event))
    if (tt)
      add('p', completed
        ? t('Time {time}', { time: secs(player.finish) }) + (fastest ? ' · ' + t('New best time!') : '')
        : t('Run not finished'), 'place')
    else if (el)
      add('p', t('Place {rank} / 8 · {result}', {
        rank,
        result: rank === 1 ? t('Last car running') : t('Out at {time}', { time: secs(survived) }),
      }) + ' · ' + t(levels[profile.difficulty].label), 'place')
    else add(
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
      }) + ' · ' + t(levels[profile.difficulty].label),
      'place',
    )
    if (tt)
      add('p', vehicle(profile.vehicle).name + ' · ' + t('Gold {gold} · Silver {silver} · Bronze {bronze}', {
        gold: secs(targets[2]), silver: secs(targets[1]), bronze: secs(targets[0]),
      }) + (saved ? '' : t(' · storage unavailable')))
    else if (!el) add(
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
    if (report.unlocked.length) {
      // One line however many there are: a first win completes five at once and
      // the list pushed the next step off the page.
      const won = report.unlocked.map((id) => challenges.find((c) => c.id === id)!)
      const n = won.reduce((sum, ch) => sum + ch.tokens, 0)
      const note = document.createElement('p')
      note.className = 'unlock'
      note.textContent =
        won.length === 1
          ? t('Challenge complete · {title} · claim {n} in Challenges', { title: t(won[0].title), n })
          : t('{count} challenges complete · claim {n} in Challenges', { count: won.length, n })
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
      const usual = report.lines
        .filter((line) => !/^First/.test(line.label))
        .reduce((sum, line) => sum + line.tokens, 0)
      const goal = goals.find((g) => g.price > profile.tokens) ?? goals[0]
      const next = document.createElement('p')
      next.className = 'goal'
      next.textContent =
        goal.price <= profile.tokens
          ? t('You can afford {item} in the Garage', { item: goal.name })
          : t('Next: {item} · {need} more', { item: goal.name, need: goal.price - profile.tokens }) +
            // What a race here pays without its one-time bonuses.
            ' · ' +
            (goal.price - profile.tokens <= usual
              ? t('about one more race')
              : t('about {n} more races', { n: Math.ceil((goal.price - profile.tokens) / Math.max(5, usual)) }))
      reward_.append(next)
    }
    const body = document.createElement('div')
    body.className = 'result-body'
    section.append(body)
    ui.replaceChildren(section)
    const standings = document.createElement('ol')
    standings.className = 'standings'
    const classified = tt
      ? []
      : el
        ? elOrder.map((i) => entries[i])
        : cp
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
      if (el) {
        const out = elimination.out[entries.indexOf(e)]
        clock.textContent = out ? secs(out) : '—'
        status.textContent = t(out ? 'Out' : 'Running')
      }
      // A time already says the car finished: phones held sideways hide the word.
      if (/\d/.test(clock.textContent ?? '') && !cp && !cc) row.dataset.done = ''
      row.append(racer, clock, status)
      standings.append(row)
    })
    // Time trial: the personal board, the medal times slotted in between.
    if (tt) {
      const runs = profile.trials[key] ?? []
      const rows = [
        ...runs.map((s, k) => ({ s, label: t('Run {n}', { n: k + 1 }), you: completed && s === player.finish, medal: -1 })),
        ...targets.map((s, m) => ({ s, label: t(medals[m] + ' medal'), you: false, medal: m })),
      ].sort((a, b) => a.s - b.s || a.medal - b.medal)
      // Equal times: this run is the later of them (the board sorts stably).
      const mineAt = completed ? rows.map((r) => r.you).lastIndexOf(true) : -1
      let marked = false
      for (const [k, r] of rows.entries()) {
        const row = document.createElement('li')
        const mine = k === mineAt && !marked
        if (mine) {
          row.className = 'you'
          marked = true
        }
        if (r.medal >= 0) row.classList.add('medal-line', 'medal-' + r.medal)
        const label = document.createElement('span')
        label.textContent = r.label
        const clock = document.createElement('b')
        clock.textContent = secs(r.s)
        const status = document.createElement('span')
        status.className = 'finish-status'
        status.textContent = r.medal >= 0 ? ((profile.medals[key] ?? 0) > r.medal ? '✓' : '') : mine ? t('This run') : ''
        row.append(label, clock, status)
        standings.append(row)
      }
    }
    const classification = document.createElement('div')
    classification.className = 'classification'
    const standingsTitle = document.createElement('b')
    standingsTitle.textContent = t(tt ? 'Your best runs' : 'Standings')
    classification.append(standingsTitle, standings)
    if ((eventMode === 'GP' || tt) && player.bestLap > 0 && raceLaps > 1) {
      const stat = document.createElement('p')
      stat.textContent = t('Fastest lap') + ' · ' + raceTime(player.bestLap)
      reward_.append(stat)
    }
    body.append(classification, reward_)
    const actions = document.createElement('footer')
    section.append(actions)
    // One clear next step as the main button (plan B4); Rematch stays beside it.
    const goal = nextGoal(profile, cp ? 'checkpoint' : cc ? 'crown' : tt || el ? undefined : raceKey(trackId, raceLaps), rank, completed)
    // Time trial: the next medal; elimination lost: straight back in.
    const chase = (goal.kind !== 'claim' && goal.kind !== 'buy') &&
      ((tt && (profile.medals[key] ?? 0) < 3) || (el && rank > 1))
    const nextMedal = profile.medals[key] ?? 0
    const goalButton = chase
      ? button(tt
          ? t('Try again · {medal} at {time}', { medal: t(medals[nextMedal] + ' medal'), time: secs(targets[nextMedal]) })
          : t('Try again'), start, true)
      : goal.kind === 'claim'
        ? button(t('Collect {n} in Club awards', { n: goal.tokens }), () => toMenu('awards'), true)
        : goal.kind === 'buy'
          ? button(t('Get {item} · {n}', { item: vehicle(goal.car).name, n: goal.price }), () => toMenu('car', goal.car), true)
          : goal.kind === 'podium'
            ? button(t('Rematch · top 3 pays +{n}', { n: goal.bonus }), start, true)
            : goal.kind === 'harder'
              ? button(t('Try {level} · pays more', { level: t(levels[goal.level].label) }), () => {
                  profile.difficulty = goal.level
                  saveProfile(profile)
                  start()
                }, true)
              : goal.kind === 'event'
                ? button(t('Next: {course} · {laps}', { course: t(tracks[goal.track].name), laps: lapsLabel(goal.laps) }), () => raceAt(goal.track, goal.laps), true)
                : button(t('Rematch'), start, true)
    goalButton.classList.add('goal-next')
    actions.append(goalButton)
    if (!chase && goal.kind !== 'rematch' && goal.kind !== 'podium') actions.append(button(t(tt || el ? 'Try again' : 'Rematch'), start))
    actions.append(
      button(t('Garage'), () => {
        if (touring) {
          const url = new URL(location.href)
          url.searchParams.delete('track')
          url.searchParams.delete('laps')
          url.searchParams.delete('mode')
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
          feedback.cue('coin')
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
      rank = standing(player)
    const lap = ui.querySelector<HTMLElement>('.speed .lap')!
    lap.hidden = testing || (eventMode !== 'GP' && eventMode !== 'TT')
    lap.textContent = t('LAP {lap}/{n}', { lap: Math.min(raceLaps, player.lap), n: raceLaps })
    h.classList.toggle('rank', !testing && (eventMode === 'GP' || eventMode === 'EL'))
    if (testing) h.textContent = t('TEST DRIVE · {car}', { car: player.car.vehicleId })
    else {
      h.innerHTML = '<small></small><b></b><span>/8</span>'
      h.querySelector('small')!.textContent = t('POS')
      h.querySelector('b')!.textContent = String(rank)
      if (eventMode === 'EL') h.querySelector('span')!.textContent = '/' + elimination.running
      if (eventMode === 'TT') h.textContent = t('TIME TRIAL')
    }
    // Mode line under the position: the live gap to the ghost, or the next knockout.
    const modeLine = ui.querySelector<HTMLElement>('.mode-line')!
    modeLine.hidden = testing || (eventMode !== 'TT' && eventMode !== 'EL') || mode === 'grid'
    modeLine.classList.remove('ahead', 'behind', 'danger')
    if (!modeLine.hidden && eventMode === 'TT') {
      const at = ghost && !player.finish ? ghostTimeAt(ghost.poses, player.progress) : null
      const clock = raceTime(player.finish || time)
      if (at === null) modeLine.textContent = clock
      else {
        const gap = time - at
        modeLine.textContent = clock + '  ' + (gap <= 0 ? '−' : '+') + Math.abs(gap).toFixed(2)
        modeLine.classList.add(gap <= 0 ? 'ahead' : 'behind')
      }
    }
    if (!modeLine.hidden && eventMode === 'EL') {
      const last = rank === elimination.running
      modeLine.textContent =
        time - knockout.at < 2.2
          ? t('{name} is out!', { name: t(knockout.name) })
          : t(last ? 'Last place · out in {n} s' : 'Next out in {n} s', { n: Math.max(0, Math.ceil(elimination.next - time)) })
      modeLine.classList.toggle('danger', last && time - knockout.at >= 2.2)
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
    // The brake pedal is also reverse: once the car is stopped (or already
    // backing up) the touch pedal says so, so players know holding it backs out.
    const pedal = ui.querySelector<HTMLElement>('.pedals .brake')
    if (pedal) {
      const backing = mode === 'race' && (c.gear === 0 || Math.abs(c.speed) < 1)
      if (pedal.classList.contains('reverse') !== backing || !pedal.dataset.v) {
        pedal.dataset.v = '1'
        pedal.classList.toggle('reverse', backing)
        const label = t(backing ? 'Back up' : 'Brake')
        pedal.querySelector('span')!.textContent = label
        pedal.setAttribute('aria-label', label)
      }
    }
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
      player.lap >= raceLaps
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
    // Held against something with the throttle down: say how to reverse. A car
    // that merely stands (after a reset, or hands off) gets no hint.
    const hint = ui.querySelector<HTMLElement>('.reverse-hint')!
    const stopped = mode === 'race' && !testing && !player.finish && time > 3 && Math.abs(c.speed) < 1 && c.gear !== 0 && lastInput.gas > 0 && !lastInput.brake
    if (!stopped) stoppedSince = -1
    else if (stoppedSince < 0) stoppedSince = time
    hint.hidden = !stopped || time - stoppedSince < 1.2 || !pit.hidden
    if (!hint.hidden) hint.textContent = t(touch ? 'Hold Brake to back up' : 'Hold S / ↓ to back up')
    // The start plate (GO!) uses the same place for its first second or so.
    turnGuide(c, !pit.hidden || !hint.hidden || time < 1.5)
    const countEl = ui.querySelector<HTMLElement>('.count')!
    const countText =
      mode === 'grid'
        ? needsTap() ? t('Tap to start') : gridArmed ? String(Math.ceil(count)) : ''
        : !testing && perfectStart && time < 1.4
          ? t('PERFECT START!')
          : !testing && time < 0.7
            ? t('GO!')
            : ''
    // Countdown plate in the HUD style (gold tag over a big italic numeral);
    // rebuilt and re-punched only when the value changes.
    if (countEl.dataset.v !== countText) {
      countEl.dataset.v = countText
      countEl.classList.toggle('long', (mode === 'grid' && needsTap()) || (mode !== 'grid' && countText !== '' && perfectStart && time < 1.4))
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
    // Through the countdown, re-place the plate where it hides the fewest
    // cars (the grid camera stands still, so it settles after one frame);
    // GO keeps the last spot.
    if (countText && mode === 'grid') placeCount(countEl)
    // The 3D cabin already carries the dashboard; the speed box covers readouts.
    ui.querySelector<HTMLElement>('.dash')!.hidden = true
    ui.querySelector('#dial')!.textContent = speed + ' kph'
    ui.querySelector('#rpm')!.textContent = Math.round(c.rpm) + ' rpm'
    const map = ui.querySelector<HTMLCanvasElement>('canvas.minimap')
    if (map)
      drawMinimap(map, line, {
        skip: sprint ? hidden : undefined,
        cars: entries.filter((_, i) => !benched(i)).map((e) => e.car.body.translation()),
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
  /** Lap-counted races: Grand Prix, time trial and elimination. */
  function lapRace() {
    return eventMode === 'GP' || eventMode === 'TT' || eventMode === 'EL'
  }
  /** Cars not in this race: every bot in a time trial, knocked-out cars in an elimination. */
  function benched(i: number) {
    if (i === 0 || testing || mode === 'home') return false
    return eventMode === 'TT' || (eventMode === 'EL' && elimination.out[i] > 0)
  }
  /** Takes benched cars off the road (no collisions) and wakes the rest. */
  function bench() {
    entries.forEach((e, i) => e.car.body.setEnabled(!benched(i)))
  }
  /** Running elimination cars, leader first. */
  function runningOrder() {
    return raceOrder(entries)
      .map((e) => entries.indexOf(e))
      .filter((i) => !elimination.out[i])
  }
  /**
   * Places of all cars, worked out once per physics step (`time` and the mode
   * change with it): the HUD and the name tags read the same list.
   */
  let places: number[] = [],
    placesAt = ''
  function standing(e: Entry) {
    // Countdown: the grid slots (the start line runs through a bend, so metres
    // along the road would shuffle the rows).
    if (mode === 'grid') return e.grid + 1
    const at = mode + time + eventId + elimination.order.length
    if (at !== placesAt) {
      placesAt = at
      const running = runningOrder(),
        order = raceOrder(entries)
      places = entries.map((x, i) => (eventMode === 'EL' ? elimination.place(i, running) : order.indexOf(x) + 1))
    }
    return places[entries.indexOf(e)]
  }
  let knockout = { name: '', at: -10 }
  // Time trial ghost: the best run so far (saved per race), and this run's tape.
  let tape = new GhostTape(),
    ghost: Ghost | null = null,
    ghostModel: CarModel | null = null
  const ghostKey = (key: string) => 'pmm.ghost.' + key
  function loadGhost(key: string): Ghost | null {
    try {
      const saved = JSON.parse(platform.storage.getItem(ghostKey(key)) ?? 'null')
      const poses = saved && typeof saved.data === 'string' ? decodeGhost(saved.data) : null
      if (!poses || !playableVehicles().includes(saved.vehicle)) return null
      return { vehicle: saved.vehicle, paint: Number(saved.paint) || 0, seconds: Number(saved.seconds) || 0, poses }
    } catch {
      return null
    }
  }
  /** A see-through copy of the ghost's car: no outline, no shadow, never in the way. */
  function ghostCar(g: Ghost) {
    if (ghostModel) scene.remove(ghostModel.root)
    const m = model(paints[g.paint] ?? paints[0], g.vehicle as VehicleId, 0)
    m.root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      o.castShadow = o.receiveShadow = false
      const fade = (mat: T.Material) => {
        const c = mat.clone()
        c.transparent = true
        c.opacity = 0.38
        c.depthWrite = false
        return c
      }
      o.material = Array.isArray(o.material) ? o.material.map(fade) : fade(o.material)
    })
    m.root.visible = false
    scene.add(m.root)
    ghostModel = m
  }
  function recover(i: number) {
    const entry = entries[i]
    // The car jumps back to the road: end its tyre marks and its flame.
    effects.vfx.respawn(i)
    if (testing) return entry.reset(entries, { ...labOrigin, yaw: 0 })
    if (i === 0) feedback.cue('reset')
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
              ...player.drive(entries),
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
      benched(i) ||
      e.car.step(
        active && (!e.finish || lapRace())
          ? i
            ? eventMode === 'CC'
              ? crown.drive(entries, i)
              : eventMode === 'CP'
                ? checkpoint.drive(e)
                : e.drive(entries)
            : // Finished: the bot driver takes the player's car round (cool-down lap).
              e.finish
              ? e.drive(entries)
              : input
          : idle(),
      ),
    )
    world.step()
    // Sparks from this step's real contacts (points, normal, impulse).
    vfxSim += dt
    if (prefs.effects) effects.vfx.collect(world, entries.map((e) => e.car.body), vfxSim)
    if (mode === 'grid' && !gridArmed) gasFrom = -1
    else if (mode === 'grid') {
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
        feedback.cue('go')
        if (perfectStart) feedback.tone(880, 1320, 0.2)
      } else if (Math.ceil(count) !== last) {
        feedback.cue('tick')
      }
    }
    if (!active) return
    time += dt
    updateDraft(cars.filter((_, i) => !benched(i)))
    if (eventMode === 'TT' && Math.round(time / dt) % (60 / ghostRate) === 0 && !player.finish) {
      const p = player.car.body.translation()
      tape.push({ x: p.x, y: p.y - player.car.config.com, z: p.z }, player.car.body.rotation(), player.progress)
    }
    const previousLap = player.lap,
      previousPit = player.pitLap
    entries.forEach((e, i) => {
      if (benched(i)) return
      const p = e.car.body.translation()
      const outside =
        p.y < -3 ||
        Math.abs(p.x) > bounds.x ||
        Math.abs(p.z) > bounds.z
      const bot = i > 0 || e.finish > 0
      // Holding the brake to back out counts as trying to move too: a car
      // wedged so it cannot reverse is put back after the same 4 s.
      if (e.needsRecovery(bot || input.gas > 0 || input.brake > 0, outside, bot && lapRace())) {
        recover(i)
        return
      }
      if (lapRace()) e.update(time)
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
      for (const [i, hz] of [659, 784, 988].entries()) feedback.chime(hz, 0.3, 0.06, i * 0.11)
    else if (player.lap > previousLap && player.lap < raceLaps) feedback.cue('lap')
    if (player.pitLap && player.pitLap !== previousPit) feedback.cue('pit')
    const position = standing(player)
    if (!player.finish) {
      if (player.car.boosting && !run.boosting) run.nitro++
      run.boosting = player.car.boosting
      run.meters += Math.abs(player.car.speed) * dt
      if (player.pitLap && player.pitLap !== previousPit) run.pits++
      if (time > 3 && position < lastPlace) run.passes += lastPlace - position
      if (time > 10 && position > 1) run.led = false
      if (time > 3 && position >= entries.length) run.wasLast = true
    }
    // Gaining a place: a short ping, not more than one a second and a half.
    if (position < lastPlace && time > 3 && !player.finish && time - overtakeCue > 1.5) {
      feedback.cue('overtake')
      overtakeCue = time
    }
    lastPlace = position
    if (position >= 7) fellBehind = true
    if (fellBehind && position <= 3) comeback = true
    if (eventMode === 'EL') {
      const out = elimination.tick(time, runningOrder())
      if (out > 0) {
        bench()
        knockout = { name: entries[out].name, at: time }
        feedback.cue('reset')
      }
      if (out === 0 || elimination.done) {
        if (out === 0) feedback.tone(330, 160, 0.5, 0.07)
        finish()
      }
      return
    }
    if (eventMode === 'TT') {
      if (player.finish && !finishShown) {
        finishShown = time
        lockPause()
        feedback.tone(660, 880, 0.3)
      }
      if (player.finish && time - player.finish > 1.2) finish()
      return
    }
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
  // Corner guide: names the next bend (side, sharpness, distance) before
  // the player gets there. Built once per course from the centreline.
  const corners = findCorners(
    line.map((_, i) => heading(i)),
    spacing,
    sprint ? hidden : undefined,
  )
  let turnGuideKey = '',
    stoppedSince = -1
  // Road-sign arrow bending right; the left sign mirrors it in CSS.
  const turnArrow =
    '<svg viewBox="0 0 32 32"><path d="M9 29V17c0-5 3-8 8-8h4" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="square"/><path d="M19 2l10 7-10 7z" fill="currentColor"/></svg>'
  function turnGuide(c: Car, covered: boolean) {
    const el = ui.querySelector<HTMLElement>('.turn-guide')
    if (!el) return
    const call =
      mode === 'race' && !testing && !player.finish && !player.onBranch && !covered && c.gear !== 0 && prefs.cornerGuide
        ? nextCorner(corners, line.length, spacing, player.index, lookaheadFor(c.speed))
        : null
    if (!call) {
      el.hidden = true
      turnGuideKey = ''
      return
    }
    const { corner, distance } = call
    // Round the distance to 10 m so the plate does not flicker every refresh.
    const metres = distance > 0 ? Math.max(10, Math.round(distance / 10) * 10) : 0
    const key = corner.side + corner.level + ':' + metres
    el.hidden = false
    if (key === turnGuideKey) return
    const fresh = !turnGuideKey.startsWith(corner.side + corner.level)
    turnGuideKey = key
    const right = corner.side === 'right'
    const label = t(
      corner.level === 3
        ? right ? 'Sharp right' : 'Sharp left'
        : corner.level === 2
          ? right ? 'Right turn' : 'Left turn'
          : right ? 'Easy right' : 'Easy left',
    )
    el.className = 'turn-guide ' + corner.side + ' level-' + corner.level + (metres === 0 ? ' now' : '')
    el.setAttribute('role', 'status')
    el.setAttribute('aria-label', metres ? label + ' ' + metres + ' m' : label)
    el.innerHTML =
      '<i aria-hidden="true">' + turnArrow + '</i><span><b></b><small></small></span><em aria-hidden="true">' +
      (right ? '›' : '‹').repeat(corner.level) +
      '</em>'
    el.querySelector('b')!.textContent = label
    el.querySelector('small')!.textContent = metres ? metres + ' m' : t('Now')
    if (fresh) {
      el.classList.remove('pop')
      void el.offsetWidth
      el.classList.add('pop')
    }
  }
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
    const show = (mode === 'race' || mode === 'grid') && !testing && (eventMode === 'GP' || eventMode === 'EL')
    tagLayer.hidden = !show
    // The player no longer drives after the finish: hide the touch controls.
    document.body.classList.toggle('spectating', spectating())
    if (!show) return
    const box = renderer.domElement.getBoundingClientRect()
    // The HUD panel refreshes every 90 ms; its place must match the tags now.
    const shown = ui.querySelector('.hud.rank b')
    if (shown && shown.textContent !== String(standing(player))) shown.textContent = String(standing(player))
    // The countdown / GO plate sits over the front of the grid: tags that
    // would land on it hide until it clears (2026-12-18, user).
    const plate = ui.querySelector<HTMLElement>('.count b')?.getBoundingClientRect()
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
      // The followed player car keeps a plain YOU arrow, except from its own seat.
      const own = i === 0 && viewed === 0
      tag.classList.toggle('own', own)
      const visible = (own ? cam !== View.Cockpit && !player.finish : i !== viewed && distance > 7) && !benched(i) && distance < 90 && tagAt.z < 1 && Math.abs(tagAt.x) < 1.05 && Math.abs(tagAt.y) < 1.05
      tag.style.visibility = visible ? 'visible' : 'hidden'
      if (!visible) return
      tag.querySelector('i')!.textContent = String(standing(e))
      tag.querySelector('b')!.textContent = i ? e.name : t('You')
      const x = box.left + ((tagAt.x + 1) / 2) * box.width,
        y = box.top + ((1 - tagAt.y) / 2) * box.height
      if (plate && !own) {
        const half = tag.offsetWidth / 2 + 6,
          h = tag.offsetHeight + 6
        if (x + half > plate.left && x - half < plate.right && y > plate.top - 6 && y - h < plate.bottom) {
          tag.style.visibility = 'hidden'
          return
        }
      }
      tag.style.opacity = own ? '1' : String(Math.min(1, (90 - distance) / 30))
      tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
    })
  }
  // A rival between the lens and the followed car turns to glass while it is
  // in the way, so the player's own car always shows (2026-12-26). Nothing
  // disappears: the rival, its shadow and its name tag stay.
  const glass = models.map(() => ({ level: 1, meshes: null as { mesh: T.Mesh; solid: T.Material | T.Material[]; clear: T.Material | T.Material[] }[] | null }))
  function seeThrough(camera: T.Camera, on: boolean) {
    const eye = camera.position,
      goal = models[viewed].root.position,
      dx = goal.x - eye.x,
      dz = goal.z - eye.z,
      length = Math.hypot(dx, dz) || 1
    models.forEach((m, i) => {
      const p = m.root.position,
        along = ((p.x - eye.x) * dx + (p.z - eye.z) * dz) / length,
        across = Math.abs((p.x - eye.x) * dz - (p.z - eye.z) * dx) / length
      const blocks = on && i !== viewed && !benched(i) && along > -2.5 && along < length - 1.6 && across < 2 && Math.abs(p.y - goal.y) < 4,
        g = glass[i],
        before = g.level
      g.level += ((blocks ? 0.22 : 1) - g.level) * (1 - Math.exp(-Math.min(frameMs, 100) / 70))
      if (g.level > 0.97) g.level = 1
      if (g.level === before && g.level === 1) return
      if (!g.meshes) {
        const made = new Map<T.Material, T.Material>()
        const clear = (material: T.Material) => {
          let c = made.get(material)
          if (!c) {
            c = material.clone()
            c.transparent = true
            c.depthWrite = false
            c.userData.solid = material.opacity
            made.set(material, c)
          }
          return c
        }
        g.meshes = []
        m.root.traverse((o) => {
          if (o instanceof T.Mesh) g.meshes!.push({ mesh: o, solid: o.material, clear: Array.isArray(o.material) ? o.material.map(clear) : clear(o.material) })
        })
      }
      for (const { mesh, solid, clear } of g.meshes) {
        mesh.material = g.level === 1 ? solid : clear
        for (const c of Array.isArray(clear) ? clear : [clear]) c.opacity = c.userData.solid * g.level
      }
      if (g.level === 1) g.meshes = null
    })
  }
  function watch(snap = false) {
    if (snap) rig.reset()
    const homeView = mode === 'home'
    if (homeView) {
      const kit = comparing ? practiceKit : previewKit ?? profile.kits[display.id] ?? factoryKit
      display.applyKit(kit)
      viewer.kitKey = JSON.stringify(kit)
      // Soft floor shadow, redrawn only when the fitted parts change.
      if (studioLook()) contactShadow(renderer, display.root, JSON.stringify(kit))
      useContactShadow(display.root, studioLook())
    }
    display.root.visible = homeView
    // Only the shop page keeps the shop room; every other page is the garage.
    const inShop = homeView && roomIsShop && !!ui.querySelector('.df-shop')
    stage.visible = homeView && !inShop
    shopSet.root.visible = inShop
    garageScene.background = inShop ? shopSet.background : garageBackground
    if (homeView) {
      const camera = viewer.frame(stage, display.root, frameMs, calmMotion.matches)
      // The V4 turntable deck and lamp ring turn with the car.
      if (garageKit) for (const t of garageKit.turntable) t.rotation.y = display.root.rotation.y
      shopSet.turntable.rotation.y = display.root.rotation.y
      return camera
    }
    if (viewed && !spectating()) viewed = 0
    const followed = entries[viewed] ?? player,
      // Only the player's car has a cockpit interior: other cars use the chase view.
      view = viewed && cam === View.Cockpit ? View.Chase : cam,
      // Wide grid framing through the countdown, easing in after GO, so the
      // whole field is visible before the start (no rivals popping in).
      grid = gridCameraBlend(mode === 'grid', time)
    let rear = 0
    if (view === View.Chase && !testing) {
      const root = models[viewed].root
      const forward = new T.Vector3(0, 0, 1).applyQuaternion(root.quaternion)
      for (let i = 0; i < models.length; i++)
        if (i !== viewed && !benched(i))
          rear = Math.max(rear, rearApproach(root.position, forward, models[i].root.position))
    }
    const used = rig.update({
      rear,
      root: models[viewed].root,
      car: followed.car,
      view,
      home: false,
      frameMs,
      snap,
      effects: prefs.effects,
      cockpit: vehicle(followed.car.vehicleId).cockpit,
      grid,
    })
    seeThrough(used, view === View.Chase && !testing)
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
    if (backdrop.group.userData.hidden || testing) backdrop.group.visible = false
    if (nightRig) nightRig.update(models[0].root)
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
    // Keep the entire body visible as a rival enters from the bottom edge.
    if (!testing) models.forEach((m, i) => { m.root.visible = !benched(i) })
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
        if (e.code === 'F3' && !platform.crazyGamesBuild) {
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
    // Called on start, on a viewport change and on a quality change only.
    const tier = currentTier(),
      w = viewport.state.canvasWidth,
      h = viewport.state.canvasHeight,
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
  // Phone browsers change the visible height as the address bar and toolbar
  // slide, and on rotation; keep the canvas and --app-height in step.
  // The renderer is resized, never rebuilt, so selections survive rotation.
  // Density (comfortable / compact / ultra) follows the usable size,
  // orientation and safe area; see src/uiDensity.ts.
  // Fill the notch side in landscape where CSS cannot (src/fullBleed.ts).
  installFullBleed()
  const syncViewport = () => applyDensity(viewport.state, prefs.uiScale, prefs.hudScale)
  const onViewport = () => {
    syncViewport()
    resize()
  }
  onViewport()
  viewport.subscribe(onViewport)
  if (new URLSearchParams(location.search).get('debugViewport') === '1')
    void import('./ui/viewportDebug').then((m) =>
      m.mountViewportDebug(viewport, () => ({
        buffer: [renderer.domElement.width, renderer.domElement.height],
        renderScale: renderer.domElement.width / viewport.state.canvasWidth,
        raceAspect: rig.camera.aspect,
        viewAspect: viewer.camera.aspect,
        view: viewer.camera.position.toArray().map((n) => n.toFixed(3)).join(', ') + ' fov ' + viewer.camera.fov.toFixed(3),
      })),
    )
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
    if (requestedMenu === 'paint') {
      garageTab = 'paint'
      garage()
    }
    if (requestedMenu === 'looks') openShop(true)
    if (requestedMenu === 'shop') shop()
    if (requestedMenu === 'settings') settings(home)
    if (requestedMenu === 'club') records()
    if (requestedMenu === 'awards') challengeList()
    const requestedCar = new URLSearchParams(location.search).get('car') as VehicleId
    if (requestedMenu === 'car' && playableVehicles().includes(requestedCar)) shopCarPage(requestedCar)
    if (requestedMenu === 'help') help()
  }
  platform.loaded()
  // Signing in or out on the platform swaps the save underneath: take the
  // stored profile over instead of overwriting it with this session's.
  platform.onAccountChange(() => {
    const stored = platform.peek(profileKey)
    if (stored === platform.storage.getItem(profileKey)) return
    if (stored === null) {
      platform.storage.retry()
      return
    }
    platform.storage.forget()
    Object.assign(profile, readProfile())
    if (mode !== 'home') return
    applyPlayerCar()
    home()
  })
  // iOS may only resume Web Audio inside touchend / click handlers. Keep
  // listening on every gesture until the context is actually running.
  const unlockEvents = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const
  let primed = false
  const unlockSound = (event: Event) => {
    if (audio.state === 'running') {
      if (primed) return
      primed = true
      // Fetch the short clips now, so the first grid sting and hover play.
      if (!platform.muted && prefs.soundVolume > 0) void feedback.prepareRace()
    } else {
      if (mode === 'grid' && event.isTrusted && event.type !== 'pointerdown') requestedSound = true
      sound()
    }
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
    if (mode === 'grid') armCountdown(frameMs)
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
    if (ghostModel) {
      const pose = ghost && eventMode === 'TT' && (mode === 'race' || mode === 'pause' || mode === 'grid') ? ghostPose(ghost.poses, time) : null
      ghostModel.root.visible = !!pose
      if (pose) {
        ghostModel.root.position.set(pose.x, pose.y, pose.z)
        ghostModel.root.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw).normalize()
      }
    }
    platform.play(mode === 'race')
    saveNotice.update(mode === 'home' || mode === 'results')
    feedback.musicVolume = prefs.musicVolume
    feedback.soundVolume = prefs.soundVolume
    feedback.muted = platform.muted
    feedback.enabled = prefs.soundVolume > 0 && !platform.muted
    const musicScene = mode === 'race' ? 'race' : mode === 'results' ? 'results'
      // Every menu page sits in the garage (or shop) room: they all play the
      // lofi loop; the synth shuffle is left for screens outside the shell.
      : panel?.matches('.df-shell') ? 'garage' : 'menu'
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
    shownCamera = camera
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
    // fxSeconds is 0 outside the race, which froze the lines on screen when
    // the race was left mid-nitro: off the track (home, results) they clear
    // at once; a pause still holds them.
    const fxFade = running || mode === 'pause' ? fxSeconds : 1
    post.rush += ((boosting && !touch ? 1 : 0) - post.rush) * Math.min(1, fxFade * 6)
    // Nitro dash: the canvas speed lines (with their punch) where the post
    // pass draws none. No text, no edge glow.
    dash.update(
      running && prefs.effects && !calmMotion.matches && player.car.boosting,
      touch || !(post.enabled && prefs.comic),
      fxFade,
    )
    if (world3d && mode !== 'home') worldFrame(camera, fxSeconds)
    if (fairScatter && mode !== 'home') fairScatter.update(camera.position)
    if (motorville && mode !== 'home') carnivalFrame(fxSeconds)
    renderer.info.reset()
    setUnderglowLevel(mode === 'home' ? 1 : raceGlow)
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
  /**
   * Countdown plate placement (2026-12-18, user: keep it off the front row).
   * The grid framing differs with the screen shape: wide screens leave sky
   * above the front row, short phones only a strip, upright screens have
   * cars up to the top edge. Try heights down the upper part of the screen
   * at a few sizes, never over a HUD piece, and keep the one that covers the
   * least of any car (then the largest, then the highest).
   */
  function placeCount(el: HTMLElement) {
    const boxes = carsOnScreen()
    if (!boxes.length) return
    el.style.setProperty('--count-scale', '1')
    el.style.top = '0px'
    const base = el.getBoundingClientRect()
    if (!base.height) return
    const W = innerWidth,
      H = innerHeight,
      cx = (base.left + base.right) / 2
    // HUD pieces: the direct children of #ui and, for full-screen hosts
    // (touch controls), their own children.
    const hud: DOMRect[] = []
    const visible = (e: Element) => {
      const style = getComputedStyle(e)
      return style.display !== 'none' && style.visibility !== 'hidden' && !(e as HTMLElement).hidden
    }
    for (const child of ui.children) {
      if (child === el || !visible(child)) continue
      const r = child.getBoundingClientRect()
      if (r.width * r.height > W * H * 0.3) {
        for (const inner of child.children) {
          const q = inner.getBoundingClientRect()
          if (visible(inner) && q.width && q.height && q.width * q.height < W * H * 0.3) hud.push(q)
        }
      } else if (r.width && r.height) hud.push(r)
    }
    const cars = boxes
      .filter((b): b is number[] => !!b)
      .map(([l, t, r, b]) => [Math.max(0, l), Math.max(0, t), Math.min(W, r), Math.min(H, b)])
      .filter(([l, t, r, b]) => r - l > 2 && b - t > 2)
    const overlap = (a: number[], b: number[]) =>
      Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
    const pad = 6
    let best = { cost: Infinity, top: base.top, scale: 1 }
    for (const scale of [1, 0.85, 0.7, 0.55, 0.45]) {
      const w = base.width * scale,
        h = base.height * scale
      for (let top = pad; top + h <= H * 0.62; top += 4) {
        const box = [cx - w / 2, top, cx + w / 2, top + h]
        const padded = [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad]
        if (hud.some((r) => overlap(padded, [r.left, r.top, r.right, r.bottom]) > 0)) continue
        const cover = Math.max(0, ...cars.map((c) => overlap(box, c) / ((c[2] - c[0]) * (c[3] - c[1]))))
        // Sitting between the rows reads worse than grazing a roof up top.
        const cost = cover + (1 - scale) * 0.25 + (top / H) * 0.35
        if (cost < best.cost) best = { cost, top, scale }
      }
    }
    el.style.top = Math.round(best.top) + 'px'
    el.style.setProperty('--count-scale', String(best.scale))
  }
  /** Capture tooling: each car's on-screen box in CSS px (left, top, right,
   *  bottom), null when behind the camera; checks HUD plates against cars. */
  function carsOnScreen() {
    if (!shownCamera) return []
    const screenBox = new T.Box3(),
      corner = new T.Vector3()
    const view = renderer.domElement.getBoundingClientRect()
    return models.map((m) => {
      screenBox.setFromObject(m.root)
      let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity
      for (let k = 0; k < 8; k++) {
        corner.set(k & 1 ? screenBox.max.x : screenBox.min.x, k & 2 ? screenBox.max.y : screenBox.min.y, k & 4 ? screenBox.max.z : screenBox.min.z).project(shownCamera!)
        if (corner.z > 1) return null
        const x = view.left + ((corner.x + 1) / 2) * view.width, y = view.top + ((1 - corner.y) / 2) * view.height
        l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y)
      }
      return [Math.round(l), Math.round(t), Math.round(r), Math.round(b)]
    })
  }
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
        carsOnScreen: carsOnScreen(),
      }),
    })
  if (new URLSearchParams(location.search).has('telemetry'))
    // QA (tools/qa): every car's place, pose and picture this frame. Reads only.
    Object.defineProperty(window, 'raceField', {
      get: () => {
        const boxes = carsOnScreen()
        return {
          mode,
          time,
          cam,
          count,
          hud: ui.querySelector('.hud.rank b')?.textContent ?? null,
          hint: ui.querySelector<HTMLElement>('.reverse-hint')?.hidden === false,
          cars: entries.map((e, i) => {
            const p = e.car.body.translation(),
              near = nearby(p.x, p.z),
              tag = tags[i]
            return {
              place: standing(e), name: e.name, car: e.car.vehicleId, x: p.x, y: p.y - roadHeight(p.z, p.x), z: p.z,
              index: near.index, side: offsetAt(p.x, p.z, near.index), speed: e.car.speed, lap: e.lap, finish: e.finish,
              resets: e.resets, benched: benched(i), box: boxes[i] ?? null, far: shownCamera ? models[i].root.position.distanceTo(shownCamera.position) : 0,
              tag: tag?.style.visibility === 'visible' ? tag.querySelector('i')!.textContent : null,
            }
          }),
        }
      },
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

