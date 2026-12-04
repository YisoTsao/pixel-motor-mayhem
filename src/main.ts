import './style.css'
import { settingsPanel } from './settings'
import { icon, type IconName } from './icons'
import { Backdrop } from './backdrop'
import { t, setLang, detectLang } from './i18n'
import { LabRecording } from './telemetry'
import {
  readProfile,
  saveProfile,
  award,
  lastAward,
  equip,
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
import { chassisOf, gridVehicle, playableVehicles, vehicle, type VehicleId } from './vehicles'
import { mountTouchPad, readInput } from './input'
import { CameraRig, View } from './camera'
import { drawMinimap } from './hud'
import {
  mountain,
  motorville,
  seabreeze,
  touring,
  trackId,
  tracks,
  roadHeight,
  bounds,
  inWater,
  crossing,
  route,
  line,
  heading,
  nearby,
  trackSurface,
  pitEntry,
  pitExit,
} from './track'
import { drawParts, parts, stock, modifiers, slots, type Part } from './parts'
import { Entry } from './race'
import { updateDraft } from './drafting'
import { platform } from './platform'
import { Feedback } from './feedback'
import { DrivingEffects } from './effects'
import { PixelPost } from './post'
import { AutoQuality, tier as tierNamed, type Tier } from './quality'
import { readPrefs, storePrefs } from './preferences'
import { CheckpointRush } from './checkpoints'
import { Crown, crownStart, crownGrid } from './crown'
import { labOrigin, setupFixtures } from './fixtures'
import { showroom } from './showroom'
import { loadFairgrounds } from './baked'
import { activeCrossing } from './crossing'
import { loadModel, cockpit, type CarModel } from './model'

const ui = document.querySelector<HTMLElement>('#ui')!
async function boot() {
  await platform.init()
  const [, model, fairgrounds] = await Promise.all([
    R.init(),
    loadModel(),
    motorville ? loadFairgrounds() : Promise.resolve(new T.Group()),
  ])
  const renderer = new T.WebGLRenderer({
    canvas: document.querySelector('canvas')!,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  })
  // Draw calls are summed over the scene and the post pass each frame.
  renderer.info.autoReset = false
  const post = new PixelPost(renderer)
  const scene = new T.Scene()
  scene.background = new T.Color('#a8d7dd')
  scene.fog = new T.FogExp2('#c0d6c5', 0.0037)
  scene.add(new T.HemisphereLight('#fff2d7', '#a9aa93', 2.05))
  const sun = new T.DirectionalLight('#ffe5bd', 2.05)
  const sunOffset = new T.Vector3(-40, 72, 36).normalize().multiplyScalar(90)
  sun.position.copy(sunOffset)
  scene.add(sun, sun.target)
  // Crisp pixel shadows around the camera focus; see quality.ts for sizes.
  renderer.shadowMap.type = T.BasicShadowMap
  const span = 34
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 200 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.04
  scene.add(fairgrounds)
  const stage = showroom(scene)
  const world = createWorld()
  const rig = new CameraRig(world)
  if (mountain) {
    const { mountainScenery } = await import('./mountain')
    mountainScenery(scene, world)
  } else if (seabreeze) {
    const { seabreezeScenery } = await import('./seabreeze')
    seabreezeScenery(scene, world)
  } else setupFixtures(scene, world)
  const backdrop = new Backdrop(trackId)
  scene.add(backdrop.group)
  const profile = readProfile()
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
  const models = colors.map((color, i) => {
    const m = model(color, gridVehicle(i, profile.vehicle))
    scene.add(m.root)
    return m
  })
  // Player and showroom bodies are cached per car and paint.
  const displayCars = new Map<string, CarModel>()
  const showroomCar = (id: VehicleId, paint: number) => {
    const key = id + ':' + paint
    let m = displayCars.get(key)
    if (!m) {
      m = model(paints[paint], id)
      displayCars.set(key, m)
      scene.add(m.root)
      shadowFlags(m.root)
    }
    return m
  }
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
        ? detectLang(navigator.languages ?? [navigator.language], platform.countryCode)
        : prefs.language,
    )
  applyLanguage()
  const player = entries[0],
    keys = new Set<string>(),
    clock = new Clock(),
    touch = platform.touchControls
  document.body.classList.toggle('touch-ui', touch)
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
  function sound() {
    void audio.resume()
  }
  let fellBehind = false,
    comeback = false
  function place() {
    fellBehind = comeback = false
    finishShown = 0
    effects.clear()
    activeCrossing?.reset()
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
        roadHeight(p.z - off * Math.sin(a)),
      )
      e.car.modeSpeed = 1
      Object.assign(e.car.config, chassisOf(e.car.vehicleId))
      e.car.energy = 50
      e.onBranch = false
      e.onBypass = false
      e.bypassCount = 0
      e.savedBranch = -1
      e.branchCount = 0
      e.branchProgress = 0
      e.branchDistance = 0
      e.lastLapStart = e.bestLap = e.resets = e.car.scoredDrift = 0
      e.pitLap = 0
      e.pitChoice = null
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
    for (const slot of slots) {
      const pick = Math.random()
      if (pick < 0.5) continue
      kit[slot] = ((slot === 'engine'
        ? 'E'
        : slot === 'tires'
          ? 'T'
          : slot === 'suspension'
            ? 'S'
            : 'R') + (pick < 0.75 ? '02' : '03')) as Part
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
    const key = profile.vehicle + ':' + profile.paint,
      old = models[0],
      cached = playerModels.get(key),
      next = cached?.body ?? model(paints[profile.paint], profile.vehicle)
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
    b.onclick = () => {
      feedback.tone(340, 440, 0.055, 0.024)
      fn()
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
    keys.clear()
    mode = 'home'
    ui.innerHTML =
      '<section class="poster"><small>' +
      t('MOTORVILLE MOTOR CLUB') +
      '</small><h1>Pixel Motor<br>Mayhem</h1><p>' +
      t('Motorville Fairgrounds · Grand Prix') +
      '</p><div></div><p><small></small></p></section>'
    ui.querySelector('.poster p small')!.textContent =
      vehicle(profile.vehicle).name.toUpperCase() + '  /  ' + profile.vehicle
    display.root.visible = false
    display = showroomCar(profile.vehicle, profile.paint)
    garageView = profile.vehicle
    ui.querySelector('.poster div')!.append(
      button(
        t('Quick race'),
        () => {
          eventMode = 'GP'
          start()
        },
        true,
      ),
      button(t('Events'), events),
      button(t('Garage'), garage),
      button(t('Club log'), records),
      button(t('Challenges'), challengeList),
      button(t('Settings'), () => settings(home)),
      button(t('Controls'), help),
      button(t('Credits'), credits),
    )
  }
  let garageView: VehicleId = profile.vehicle
  function stat(label: string, value: number) {
    const row = document.createElement('div')
    row.className = 'stat'
    row.innerHTML = '<span></span><i><b></b></i>'
    row.querySelector('span')!.textContent = t(label)
    row.querySelector<HTMLElement>('b')!.style.width = Math.round(value * 100) + '%'
    return row
  }
  function garage() {
    const id = garageView,
      def = vehicle(id),
      owned = profile.cars.includes(id),
      current = profile.vehicle === id
    ui.innerHTML =
      '<section class="poster garage"><small>' +
      t('MOTORVILLE CUSTOM SHOP') +
      '</small><nav class="picker"></nav><p class="blurb"></p><div class="stats"></div><p class="wallet"></p><div class="finishes"></div><footer></footer></section>'
    const section = ui.querySelector('section')!
    const order = playableVehicles(),
      step = (d: number) => () => {
        garageView = order[(order.indexOf(id) + d + order.length) % order.length]
        garage()
      }
    const title = document.createElement('h2')
    title.textContent = def.name
    section.querySelector('.picker')!.append(button('◀', step(-1)), title, button('▶', step(1)))
    section.querySelector('.blurb')!.textContent = t(def.role) + ' · ' + t(def.blurb)
    const c = def.chassis
    section
      .querySelector('.stats')!
      .append(
        stat('Top speed', (c.target - 22) / 8),
        stat('Acceleration', (c.accel - 7) / 4),
        stat('Handling', (c.steering * c.grip - 0.7) / 0.65),
        stat('Off-road', (c.offroad - 0.8) / 0.5),
        stat('Weight', c.mass / 1300),
      )
    section.querySelector('.wallet')!.textContent = t('{tokens} tokens · {races} events · {wins} wins', {
      tokens: profile.tokens,
      races: profile.races,
      wins: profile.wins,
    })
    // Showroom follows the car being browsed.
    display.root.visible = false
    display = showroomCar(id, current ? profile.paint : (profile.paintBy[id] ?? 0))
    const footer = section.querySelector('footer')!
    if (!owned) {
      const buy = button(
        t('Buy · {price} tokens', { price: vehiclePrices[id] }),
        () => {
          if (!selectVehicle(profile, id)) return
          const saved = saveProfile(profile)
          applyPlayerCar()
          garage()
          if (!saved) ui.querySelector('footer')!.append(t('Storage unavailable'))
        },
        true,
      )
      buy.disabled = profile.tokens < vehiclePrices[id]
      footer.append(buy, button(t('Home'), home))
      return
    }
    if (!current) {
      footer.append(
        button(
          t('Race this car'),
          () => {
            selectVehicle(profile, id)
            const saved = saveProfile(profile)
            applyPlayerCar()
            garage()
            if (!saved) ui.querySelector('footer')!.append(t('Storage unavailable'))
          },
          true,
        ),
        button(t('Home'), home),
      )
      return
    }
    finishes.forEach((name, i) => {
      const unlocked = profile.unlocked.includes(i),
        control = button(t(name) + (i === profile.paint ? ' ✓' : unlocked ? '' : ' · 30'), () => {
          if (!equip(profile, i)) return
          const saved = saveProfile(profile)
          applyPlayerCar()
          garage()
          if (!saved) ui.querySelector('footer')!.append(t('Storage unavailable'))
        })
      control.disabled = i === profile.paint || (!unlocked && profile.tokens < 30)
      ui.querySelector('.finishes')!.append(control)
    })
    footer.append(
      button(t('Test drive'), testDrive, true),
      button(t('Performance'), workbench),
      button(t('Home'), home),
    )
  }
  function workbench() {
    const def = vehicle(profile.vehicle)
    ui.innerHTML =
      '<section class="poster settings"><small>' +
      t('MOTORVILLE CUSTOM SHOP') +
      '</small><h2>' +
      t('Performance') +
      '</h2><p></p><div class="slots"></div><output></output><footer></footer></section>'
    ui.querySelector('section p')!.textContent = t(
      '{car} · {tokens} tokens. Bought parts fit every car and race with you; pit lanes can still swap them.',
      { car: def.name, tokens: profile.tokens },
    )
    for (const slot of def.sockets) {
      const row = document.createElement('label'),
        select = document.createElement('select')
      select.setAttribute('aria-label', slot)
      row.textContent = t(slot) + ' '
      for (const [key, value] of Object.entries(parts)) {
        if (value.slot !== slot) continue
        const option = document.createElement('option'),
          owned = key.endsWith('01') || profile.parts.includes(key as Part)
        option.textContent = t(value.name) + (owned ? '' : t(' · {price} tokens', { price: partPrice(key as Part) }))
        option.value = key
        option.disabled = !owned && profile.tokens < partPrice(key as Part)
        select.append(option)
      }
      select.value = practiceKit[slot]
      select.onchange = () => {
        if (fitPart(profile, select.value as Part)) {
          saveProfile(profile)
          practiceKit = kitFor(profile, profile.vehicle)
        }
        workbench()
      }
      row.append(select)
      ui.querySelector('.slots')!.append(row)
    }
    const m = modifiers(practiceKit),
      c = def.chassis
    display.applyKit(practiceKit)
    ui.querySelector('output')!.textContent = t('Asphalt {speed} km/h · Accel {accel} m/s² · Boost ×{boost}', {
      speed: (c.target * m.speed * m.asphalt * 3.6).toFixed(0),
      accel: (c.accel * m.accel).toFixed(1),
      boost: (1 + m.boost).toFixed(2),
    })
    ui.querySelector('footer')!.append(
      button(t('Test drive'), testDrive, true),
      button(t('Stock setup'), () => {
        for (const part of Object.values(stock())) fitPart(profile, part)
        saveProfile(profile)
        practiceKit = kitFor(profile, profile.vehicle)
        workbench()
      }),
      button(t('Back'), garage),
    )
  }
  function events() {
    ui.innerHTML =
      '<section class="poster"><small>' +
      t('MOTORVILLE FAIRGROUNDS') +
      '</small><h2>' +
      t('Choose an event') +
      '</h2><p>' +
      t('Grand Prix · Three laps, two pit upgrades.') +
      '</p><p>' +
      t('Crown Chase · Claim the crown and hold it for the longest time.') +
      '</p><p>' +
      t('Checkpoint Rush · First three through each gate score 5, 3 and 1.') +
      '</p></section>'
    ui.querySelector('section')!.append(
      button(t('Grand Prix'), () => {
        eventMode = 'GP'
        start()
      }),
      button(t('Cactus County · Mountain GP'), () => {
        const url = new URL(location.href)
        url.searchParams.set('track', 'cactus')
        url.searchParams.delete('menu')
        location.assign(url)
      }),
      button(t('Seabreeze Boardwalk · GP'), () => {
        const url = new URL(location.href)
        url.searchParams.set('track', 'seabreeze')
        url.searchParams.delete('menu')
        location.assign(url)
      }),
      button(t('Checkpoint Rush'), () => {
        eventMode = 'CP'
        start()
      }),
      button(t('Crown Chase'), () => {
        eventMode = 'CC'
        start()
      }),
      button(t('Back'), home),
    )
  }
  function records() {
    ui.innerHTML =
      '<section class="poster"><small>' +
      t('LOCAL MOTOR CLUB') +
      '</small><h2>' +
      t('Club log') +
      '</h2><p>' +
      t('{races} events · {wins} wins', { races: profile.races, wins: profile.wins }) +
      '</p><p>' +
      t('Grand Prix best · {time}', {
        time: profile.best ? t('{n} s', { n: profile.best.toFixed(2) }) : t('No finish yet'),
      }) +
      '</p><p>' +
      t('{n} / {total} paints collected', { n: profile.unlocked.length, total: finishes.length }) +
      '</p></section>'
    const details = document.createElement('p')
    const secs = (n: number) => (n ? t('{n} s', { n: n.toFixed(2) }) : '—')
    details.textContent = t(
      'Fastest lap · {lap} / Mountain GP · {mountain} / Seabreeze GP · {sea} / Crown hold · {crown} s',
      {
        lap: secs(profile.lapBest),
        mountain: secs(profile.mountainBest),
        sea: secs(profile.seabreezeBest),
        crown: profile.crownBest.toFixed(1),
      },
    )
    ui.querySelector('section')!.append(details, button(t('Back'), home))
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
        autoGas = touch && prefs.autoThrottle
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
    ui.innerHTML =
      '<section class="poster ledger"><small>' +
      t('DRIVER CHALLENGES') +
      '</small><h2>' +
      t('Club awards') +
      '</h2><div></div></section>'
    const panel = ui.querySelector('section')!
    for (const ch of challenges) {
      const row = document.createElement('article'),
        name = document.createElement('b'),
        text = document.createElement('p')
      name.textContent = t(ch.title)
      text.textContent = t(ch.text)
      row.append(name, text)
      if (profile.claimed.includes(ch.id)) row.append(t('Collected'))
      else if (profile.completed.includes(ch.id))
        row.append(
          button(t('Claim {n} tokens', { n: ch.tokens }), () => {
            if (claim(profile, ch.id)) {
              const ok = saveProfile(profile)
              challengeList()
              if (!ok) ui.querySelector('section')!.append(t('Storage unavailable'))
            }
          }),
        )
      else row.append(t('{n} tokens', { n: ch.tokens }))
      panel.querySelector('div')!.append(row)
    }
    panel.append(button(t('Back'), home))
  }
  function credits() {
    ui.innerHTML =
      '<section class="poster"><small>' +
      t('MOTORVILLE MOTOR CLUB') +
      '</small><h2>' +
      t('Motor club credits') +
      '</h2><p>' +
      t('Original vehicle, fairgrounds, music and sound design produced for Pixel Motor Mayhem.') +
      '</p><p>' +
      t('Open source libraries') +
      '</p><nav></nav></section>'
    const nav = ui.querySelector('nav')!
    for (const [id, label] of [
      ['three', 'Three.js'],
      ['rapier', 'Rapier'],
      ['react', 'React'],
      ['react-dom', 'React DOM'],
    ]) {
      const link = document.createElement('a')
      link.textContent = label
      link.href = import.meta.env.BASE_URL + 'licenses/' + id + '.txt'
      link.target = '_blank'
      link.rel = 'noopener'
      nav.append(link, ' ')
    }
    ui.querySelector('section')!.append(button(t('Back'), home))
  }
  function help() {
    ui.innerHTML =
      '<section class="poster"><small>' +
      t('DRIVER BRIEFING') +
      '</small><h2>' +
      t('Driving controls') +
      '</h2><p>' +
      t('W / ↑ to accelerate. S / ↓ to brake or reverse.') +
      '<br>' +
      t('A and D to steer. Space to drift. Shift for turbo.') +
      '</p><p>' +
      t('C changes view. R returns to your last gate.') +
      '<br>' +
      t('Esc pauses. F3 shows wheel telemetry.') +
      '</p></section>'
    ui.querySelector('section')!.append(button(t('Back'), home))
  }
  const recording = new LabRecording()
  function testDrive() {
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
    keys.clear()
    clock.remainder = 0
    hud()
    watch(true)
  }
  function start() {
    try {
      platform.storage.setItem('pmm.hasDriven', '1')
    } catch {
      /* Session-only mode */
    }
    testing = false
    eventId = crypto.randomUUID()
    firstFinish = 0
    sound()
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
    keys.clear()
    mode = 'grid'
    count = 3
    gasFrom = -1
    perfectStart = false
    time = 0
    clock.remainder = 0
    hud()
    watch(true)
  }
  function hud() {
    ui.innerHTML =
      '<div class="hud"></div><div class="controls"></div><div class="pit"></div><div class="count"></div><div class="dash" hidden><span id="dial"></span><span id="rpm"></span></div><div class="speed"><small class="lap"></small><span><b>0</b> km/h</span><i class="turbo"><s></s></i><small class="turbo-n"></small><small class="note" hidden></small></div><div class="diag" hidden></div>'
    ui.querySelector('.controls')!.append(
      iconButton(t('View · C'), 'camera', cycle),
      iconButton(t('Pause'), 'pause', pause),
    )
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
      mountTouchPad(ui, keys, autoGas, button)
    } else {
      const hint = document.createElement('div')
      hint.className = 'hint'
      hint.textContent = t('WASD  Drive    /    SPACE  Drift    /    SHIFT  Turbo    /    R  Recover')
      ui.append(hint)
    }
    refresh()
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
    keys.clear()
    clock.remainder = 0
    ui.innerHTML =
      '<section class="poster center"><small>' +
      t('MOTORVILLE MOTOR CLUB') +
      '</small><h2>' +
      t('Race paused') +
      '</h2></section>'
    const panel = ui.querySelector('section')!
    panel.append(
      button(t('Resume'), resume, true),
      button(t('Restart'), () => confirmExit(testing ? testDrive : start)),
      button(t('Home'), () => confirmExit(home)),
    )
    panel.append(button(t('Settings'), () => settings(resume)))
    if (touch)
      panel.append(
        button(t(autoGas ? 'Auto throttle · On' : 'Auto throttle · Off'), () => {
          autoGas = !autoGas
          resume()
        }),
      )
  }
  function tune() {
    pause()
    ui.innerHTML =
      '<section class="poster center"><small>' +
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
      button(t('Leave test drive'), home),
    )
  }
  function confirmExit(action: () => void) {
    ui.innerHTML =
      '<section class="poster center"><small>' +
      t('RACE CONTROL') +
      '</small><h2>' +
      t('Discard this race?') +
      '</h2><p>' +
      t('Your current lap and race time will be lost.') +
      '</p></section>'
    ui.querySelector('section')!.append(button(t('Keep racing'), resume), button(t('Discard'), action))
  }
  function resume() {
    mode = previous
    clock.remainder = 0
    keys.clear()
    hud()
  }
  /** Banner shown the moment the player crosses the line in a Grand Prix. */
  let finishShown = 0
  function finishBanner() {
    finishShown = time
    feedback.tone(660, 880, 0.3)
    const place = entries.filter((e) => e.finish && e.finish <= player.finish).length
    const banner = document.createElement('section')
    banner.className = 'poster center finish-banner'
    const title = document.createElement('h2')
    title.textContent = t('FINISHED')
    const line = document.createElement('p')
    line.textContent = t('Place {rank} / 8 · {time} s', { rank: place, time: player.finish.toFixed(2) })
    const timer = document.createElement('small')
    timer.className = 'finish-timer'
    banner.append(title, line, button(t('Results'), finish, true), timer)
    ui.append(banner)
  }
  const resultsDelay = 6
  function finish() {
    if (mode === 'results') return
    mode = 'results'
    finishShown = 0
    feedback.tone(440, 550, 0.18)
    feedback.tone(554, 660, 0.2, 0.06, 0.16)
    feedback.tone(660, 880, 0.4, 0.06, 0.34)
    const order = entries
      .slice()
      .sort((a, b) =>
        a.finish && b.finish
          ? a.finish - b.finish
          : a.finish
            ? -1
            : b.finish
              ? 1
              : b.progress - a.progress,
      )
    const cp = eventMode === 'CP',
      cpOrder = checkpoint.order(entries),
      cc = eventMode === 'CC',
      rank = cp ? cpOrder.indexOf(0) + 1 : cc ? crown.rank(0) : order.indexOf(player) + 1,
      completed = cp || cc || player.finish > 0
    const bestKey = mountain ? 'mountainBest' : seabreeze ? 'seabreezeBest' : 'best'
    const previousBest = profile[bestKey]
    const reward = award(profile, eventId, rank, cp || cc || touring ? 0 : player.finish, completed, {
      driftSeconds: player.car.scoredDrift,
      comeback: eventMode === 'GP' && comeback,
      shortcut: eventMode === 'GP' && (player.branchCount > 0 || player.bypassCount > 0),
      clean: eventMode === 'GP' && player.resets === 0,
      crownSeconds: cc ? crown.scores[0] : 0,
      bestLap: cp || cc || touring ? 0 : player.bestLap,
    })
    const report = lastAward
    if (touring && player.finish && (!profile[bestKey] || player.finish < profile[bestKey]))
      profile[bestKey] = player.finish
    const newBest =
      eventMode === 'GP' && player.finish > 0 && (!previousBest || player.finish < previousBest)
    const saved = saveProfile(profile)
    const secs = (n: number) => t('{n} s', { n: n.toFixed(2) })
    const section = document.createElement('section')
    section.className = 'poster center results'
    const add = (tag: string, text: string, className = '') => {
      const el = document.createElement(tag)
      el.textContent = text
      if (className) el.className = className
      section.append(el)
      return el
    }
    add('small', t('CHEQUERED FLAG'))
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
      (cp
        ? t('{n} checkpoint windows', { n: checkpoint.cycle })
        : cc
          ? t('Best crown hold {n} s', { n: profile.crownBest.toFixed(1) })
          : touring
            ? t('{track} best {time}', {
                track: t(tracks[trackId].name),
                time: profile[bestKey] ? secs(profile[bestKey]) : '—',
              })
            : t('Local GP best {time}', { time: profile.best ? secs(profile.best) : '—' })) +
        (newBest ? ' · ' + t('New best time!') : '') +
        (saved ? '' : t(' · storage unavailable')),
    )
    // Reward breakdown: every token line, challenges and the next garage goal.
    const reward_ = document.createElement('div')
    reward_.className = 'reward'
    const head = document.createElement('b')
    head.textContent = t('Garage tokens')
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
        : t('No tokens: the race was not finished.')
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
      note.textContent = t('Challenge complete · {title} · claim {n} tokens in Challenges', {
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
          : t('Next: {item} · {need} more tokens', { item: goal.name, need: goal.price - profile.tokens })
      reward_.append(next)
    }
    section.append(reward_)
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
      row.textContent =
        t(e.name) +
        ' · ' +
        (cp
          ? t('{n} pts', { n: checkpoint.scores[entries.indexOf(e)] })
          : cc
            ? t('{n} s held', { n: crown.scores[entries.indexOf(e)].toFixed(1) })
            : e.finish
              ? secs(e.finish)
              : player.finish
                ? t('Still racing')
                : t('DNF'))
      standings.append(row)
    })
    section.append(standings)
    section.append(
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
      const bonus = button(t('Watch ad · +10 garage tokens'), async () => {
        const controls = ui.querySelectorAll('button')
        controls.forEach((b) => (b.disabled = true))
        const ok = await platform.reward()
        controls.forEach((b) => (b.disabled = false))
        if (ok) {
          profile.tokens += 10
          const stored = saveProfile(profile)
          bonus.textContent = stored
            ? t('Bonus claimed · {n} tokens', { n: profile.tokens })
            : t('Bonus claimed · save unavailable')
          bonus.disabled = true
          total.textContent = t('Total +{n} · Balance {balance}', { n: reward + 10, balance: profile.tokens })
        } else bonus.textContent = t('Ad unavailable · Try again')
      })
      section.append(bonus)
    }
  }
  function refresh() {
    const h = ui.querySelector('.hud')
    if (!h) return
    const c = player.car,
      rank = 1 + entries.slice(1).filter((e) => e.progress > player.progress).length
    const lap = ui.querySelector<HTMLElement>('.speed .lap')!
    lap.hidden = testing || eventMode !== 'GP'
    lap.textContent = t('LAP {lap}/3', { lap: Math.min(3, player.lap) })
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
    const ahead = crossing ? (crossing.span[0] - player.index + line.length) % line.length : 999
    if (pit.hidden && activeCrossing && !testing && ahead < 45 && ahead > 0) {
      const c = activeCrossing
      if (c.phase !== 'open' || c.warningIn < 2) {
        pit.hidden = false
        const [what, shut, detour] = mountain
          ? ['Train crossing', 'Train passing', 'canyon cut straight ahead']
          : ['Bridge lifting', 'Bridge up', 'beach route on the left']
        pit.textContent =
          c.phase === 'warning'
            ? t('{what} in {n} · {detour}', {
                what: t(what),
                n: Math.max(1, Math.ceil(c.timing.warning - c.t)),
                detour: t(detour),
              })
            : c.phase === 'closed'
              ? t('{what} · {detour}', { what: t(shut), detour: t(detour) })
              : t('Bells ringing · {detour}', { detour: t(detour) })
      }
    } else if (!pit.hidden)
      pit.textContent =
        player.pitChoice && player.pitLap === player.lap
          ? t('Fitted · {part}', { part: t(parts[player.pitChoice].name) })
          : drawParts(player.seed, player.lap)
              .map((id, i) => ['A', 'B', 'C'][i] + ' · ' + t(parts[id].name))
              .join('   /   ')
    const countEl = ui.querySelector<HTMLElement>('.count')!
    countEl.classList.toggle('long', mode !== 'grid' && perfectStart && time < 1.4)
    countEl.textContent =
      mode === 'grid'
        ? String(Math.ceil(count))
        : !testing && perfectStart && time < 1.4
          ? t('PERFECT START!')
          : !testing && time < 0.7
            ? t('GO!')
            : ''
    // The 3D cabin already carries the dashboard; the speed box covers readouts.
    ui.querySelector<HTMLElement>('.dash')!.hidden = true
    ui.querySelector('#dial')!.textContent = speed + ' kph'
    ui.querySelector('#rpm')!.textContent =
      Math.round(900 + 6500 * Math.min(1, Math.abs(c.speed) / c.config.target)) + ' rpm'
    const map = ui.querySelector<HTMLCanvasElement>('canvas.minimap')
    if (map)
      drawMinimap(map, line, {
        cars: entries.map((e) => e.car.body.translation()),
        highlight: eventMode === 'CC' ? crown.holder : -1,
        gates: eventMode === 'CP' ? [checkpoint.next, checkpoint.index] : [],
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
    if (testing) return entry.reset(entries, { ...labOrigin, yaw: 0 })
    if (eventMode === 'CC') {
      const restored = entry.reset(entries, crownGrid(i))
      if (restored) crown.drop(entries, i)
      return restored
    }
    return entry.reset(entries)
  }
  function tick() {
    if (mode !== 'grid' && mode !== 'race') return
    cars.forEach((c, i) => {
      priorPos[i].copy(c.body.translation())
      priorRot[i].copy(c.body.rotation())
    })
    const active = mode === 'race',
      input = readInput(keys, autoGas)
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
        active && !e.finish
          ? i
            ? eventMode === 'CC'
              ? crown.drive(entries, i)
              : eventMode === 'CP'
                ? checkpoint.drive(e)
                : e.drive()
            : input
          : idle(),
      ),
    )
    world.step()
    if (mode === 'grid') {
      const last = Math.ceil(count)
      // Perfect start: press gas in the last half second of the countdown.
      gasFrom = input.gas > 0 ? (gasFrom < 0 ? count : gasFrom) : -1
      count -= dt
      if (count <= 0) {
        mode = 'race'
        time = 0
        perfectStart = !autoGas && gasFrom >= 0 && gasFrom <= perfectWindow
        if (perfectStart) player.car.launch = 1.2
        feedback.tone(660, 880, 0.28)
        if (perfectStart) feedback.tone(880, 1320, 0.2)
      } else if (Math.ceil(count) !== last) feedback.tone(365, 365, 0.15)
    }
    if (!active) return
    time += dt
    activeCrossing?.update(
      dt,
      cars.map((c) => c.body.translation()),
    )
    updateDraft(cars)
    entries.forEach((e, i) => {
      const p = e.car.body.translation()
      const outside =
        p.y < -3 ||
        Math.abs(p.x) > bounds.x ||
        Math.abs(p.z) > bounds.z ||
        inWater(p.x, p.z, activeCrossing?.deckDown ?? true)
      if (e.needsRecovery(i > 0 || (input.gas > 0 && !input.brake), outside)) {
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
    const position = 1 + entries.slice(1).filter((e) => e.progress > player.progress).length
    if (position >= 7) fellBehind = true
    if (fellBehind && position <= 3) comeback = true
    if (!firstFinish && entries.some((e) => e.finish)) firstFinish = time
    if (player.finish && !finishShown) finishBanner()
    const timer = ui.querySelector('.finish-timer')
    if (timer && finishShown)
      timer.textContent = t('Results in {n}', { n: Math.max(1, Math.ceil(resultsDelay - (time - finishShown))) })
    if (
      entries.every((e) => e.finish) ||
      (firstFinish && time - firstFinish >= 30) ||
      (finishShown && time - finishShown >= resultsDelay)
    )
      finish()
  }
  function watch(snap = false) {
    const homeView = mode === 'home'
    display.applyKit(practiceKit)
    display.root.visible = homeView
    stage.visible = homeView
    if (homeView) {
      display.root.position.copy(stage.position).add(new T.Vector3(0, 0.38, 0.35))
      display.root.rotation.y = 0.7 + Math.sin(performance.now() / 6800) * 0.22
    }
    const used = rig.update({
      root: homeView ? display.root : models[0].root,
      car: player.car,
      view: cam,
      home: homeView,
      frameMs,
      snap,
      effects: prefs.effects,
      cockpit: vehicle(player.car.vehicleId).cockpit,
    })
    backdrop.update(used)
    interior.cabin.visible = !homeView && cam === View.Cockpit
    interior.steering.rotation.z = player.car.angle * 2.5
    models[0].shell.visible = homeView || cam !== View.Cockpit
    return used
  }
  document.addEventListener('keydown', (e) => {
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
      if (mode === 'race' || mode === 'grid') {
        if (e.code === 'KeyC') cycle()
        if (e.code === 'KeyR' && mode === 'race') recover(0)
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
  const auto = new AutoQuality(touch ? 'low' : 'standard', budget)
  function currentTier(): Tier {
    return prefs.quality === 'auto' ? auto.current : tierNamed(prefs.quality)
  }
  /** Every mesh casts and receives except effects and blob shadows. */
  function shadowFlags(root: T.Object3D) {
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || o.userData.noShadow) return
      o.castShadow = o.receiveShadow = true
    })
  }
  function applyShadows() {
    const size = currentTier().shadow,
      on = size > 0
    if (renderer.shadowMap.enabled !== on) {
      renderer.shadowMap.enabled = on
      scene.traverse((o) => {
        if (o instanceof T.Mesh)
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true
      })
    }
    sun.castShadow = on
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
    const w = innerWidth,
      h = innerHeight,
      height = currentTier().height,
      s = Math.min(1, (height * 16) / 9 / w, height / h)
    renderer.setSize(Math.round(w * s), Math.round(h * s), false)
    post.resize(Math.round(w * s), Math.round(h * s))
    applyShadows()
    rig.resize(w, h)
  }
  shadowFlags(scene)
  resize()
  window.addEventListener('resize', resize)
  place()
  home()
  if (!touring && new URLSearchParams(location.search).get('menu') === 'garage') garage()
  platform.loaded()
  let firstVisit = true
  try {
    firstVisit = !platform.storage.getItem('pmm.hasDriven')
  } catch {
    /* Session-only mode */
  }
  if (touring || (firstVisit && !new URLSearchParams(location.search).has('menu'))) start()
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
    fxClock = 0
  renderer.setAnimationLoop((now) => {
    frameMs = Math.max(0, now - last)
    last = now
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
      m.wheels.forEach((w, j) => {
        w.rotation.y = j < 2 ? c.angle : 0
        w.rotation.x += running ? (c.speed / c.config.radius) * Math.min(0.1, frameMs / 1000) : 0
        w.position.y = c.config.radius + c.compression[j] - 0.024
      })
    }
    platform.play(mode === 'race')
    feedback.music = prefs.music
    feedback.enabled = prefs.sound && !platform.muted
    feedback.update(player.car, mode === 'race', mode !== 'pause' && !document.hidden)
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
    effects.update(
      entries.map((e) => e.car),
      camera.position,
      fxClock,
      fxSeconds,
      prefs.effects && mode !== 'home',
    )
    post.enabled = prefs.outlines && currentTier().outlines
    renderer.info.reset()
    post.render(scene, camera)
    hudElapsed += frameMs
    if (running && hudElapsed >= 90) {
      refresh()
      hudElapsed = 0
    }
  })
  window.addEventListener('pagehide', (event) => {
    keys.clear()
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
        tier: currentTier().name,
        autoQuality: auto.log,
        shadows: renderer.shadowMap.enabled,
        triangles: renderer.info.render.triangles,
        position: player.car.body.translation(),
        speed: player.car.speed,
        energy: player.car.energy,
        contacts: player.car.contacts,
      }),
    })
}
boot().catch((error) => {
  ui.innerHTML =
    '<section class="poster"><h2>The fairgrounds could not open</h2><p></p><button>Retry</button></section>'
  ui.querySelector('p')!.textContent = String(error)
  ui.querySelector('button')!.onclick = () => location.reload()
})
