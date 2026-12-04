import './style.css'
import { settingsPanel } from './settings'
import { LabRecording } from './telemetry'
import {
  readProfile,
  saveProfile,
  award,
  equip,
  finishes,
  paints,
  challenges,
  claim,
} from './profile'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Clock, Car, createWorld, dt, idle, tuning } from './physics'
import {
  mountain,
  roadHeight,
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
import { readPrefs, storePrefs } from './preferences'
import { CheckpointRush } from './checkpoints'
import { Crown, crownStart, crownGrid } from './crown'
import { labOrigin, setupFixtures } from './fixtures'
import { showroom } from './showroom'
import { loadFairgrounds } from './baked'
import { loadModel, cockpit } from './model'

const ui = document.querySelector<HTMLElement>('#ui')!
async function boot() {
  await platform.init()
  const [, model, fairgrounds] = await Promise.all([
    R.init(),
    loadModel(),
    mountain ? Promise.resolve(new T.Group()) : loadFairgrounds(),
  ])
  const renderer = new T.WebGLRenderer({
    canvas: document.querySelector('canvas')!,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene()
  scene.background = new T.Color('#a8d7dd')
  scene.fog = new T.FogExp2('#c0d6c5', 0.0037)
  scene.add(new T.HemisphereLight('#fff2d7', '#a9aa93', 2.05))
  const sun = new T.DirectionalLight('#ffe5bd', 2.05)
  sun.position.set(-40, 72, 36)
  scene.add(sun)
  scene.add(fairgrounds)
  const stage = showroom(scene)
  const camera = new T.PerspectiveCamera(53, 1, 0.06, 480),
    iso = new T.OrthographicCamera(-20, 20, 14, -14, 0.1, 480)
  const world = createWorld()
  if (mountain) {
    const { mountainScenery } = await import('./mountain')
    mountainScenery(scene, world)
  } else setupFixtures(scene, world)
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
  const models = colors.map((color) => {
    const m = model(color)
    scene.add(m.root)
    return m
  })
  const displayCars = new Map<number, ReturnType<typeof model>>()
  let display = model(paints[profile.paint])
  displayCars.set(profile.paint, display)
  scene.add(display.root)
  let interior = cockpit(models[0].root, models[0].shell)
  const playerModels = new Map([[profile.paint, { body: models[0], interior }]])
  const entries = names.map(
    (name, i) =>
      new Entry(new Car(world, 0, 0, 0, trackSurface), name, (i % 2 ? 1 : -1) * (1.4 + i * 0.12)),
  )
  const cars = entries.map((e) => e.car)
  const priorPos = cars.map((c) => new T.Vector3().copy(c.body.translation())),
    priorRot = cars.map((c) => new T.Quaternion().copy(c.body.rotation()))
  const practiceKit = stock()
  const prefs = readPrefs()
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
  let mode: 'home' | 'grid' | 'race' | 'pause' | 'results' = 'home',
    previous: 'race' | 'grid' = 'race',
    cam = 0,
    count = 3,
    time = 0,
    debug = false,
    frameMs = 0,
    stepMs = 0,
    physicsMs = 0,
    autoGas = touch && prefs.autoThrottle,
    hudElapsed = 0
  const audio = new AudioContext(),
    feedback = new Feedback(scene, audio)
  function sound() {
    void audio.resume()
  }
  let fellBehind = false,
    comeback = false
  function place() {
    fellBehind = comeback = false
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
      Object.assign(e.car.config, tuning)
      e.car.energy = 50
      e.onBranch = false
      e.savedBranch = -1
      e.branchCount = 0
      e.branchProgress = 0
      e.branchDistance = 0
      e.lastLapStart = e.bestLap = e.resets = e.car.scoredDrift = 0
      e.pitLap = 0
      e.pitChoice = null
      e.car.kit = stock()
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
  function home() {
    if (mountain && mode !== 'home') {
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
      '<section class="poster"><small>MOTORVILLE MOTOR CLUB</small><h1>Pixel Motor<br>Mayhem</h1><p>Motorville Fairgrounds · Grand Prix</p><div></div><p><small>CHERRY BOMB &nbsp; / &nbsp; V01</small></p></section>'
    ui.querySelector('.poster div')!.append(
      button(
        'Quick race',
        () => {
          eventMode = 'GP'
          start()
        },
        true,
      ),
      button('Events', events),
      button('Garage', garage),
      button('Club log', records),
      button('Challenges', challengeList),
      button('Settings', () => settings(home)),
      button('Controls', help),
      button('Credits', credits),
    )
  }
  function garage() {
    ui.innerHTML =
      '<section class="poster"><small>MOTORVILLE CUSTOM SHOP</small><h2>Cherry Bomb</h2><p></p><div class="finishes"></div><footer></footer></section>'
    ui.querySelector('.poster p')!.textContent =
      profile.tokens + ' tokens · ' + profile.races + ' events · ' + profile.wins + ' wins'
    finishes.forEach((name, i) => {
      const owned = profile.unlocked.includes(i),
        control = button(name + (i === profile.paint ? ' ✓' : owned ? '' : ' · 30'), () => {
          if (!equip(profile, i)) return
          const saved = saveProfile(profile),
            old = models[0],
            next = playerModels.get(i)?.body ?? model(paints[i])
          display.root.visible = false
          display = displayCars.get(i) ?? model(paints[i])
          displayCars.set(i, display)
          scene.add(display.root)
          next.root.position.copy(old.root.position)
          next.root.quaternion.copy(old.root.quaternion)
          scene.remove(old.root)
          scene.add(next.root)
          models[0] = next
          interior = playerModels.get(i)?.interior ?? cockpit(next.root, next.shell)
          playerModels.set(i, { body: next, interior })
          garage()
          if (!saved) ui.querySelector('footer')!.append('Storage unavailable')
        })
      control.disabled = i === profile.paint || (!owned && profile.tokens < 30)
      ui.querySelector('.finishes')!.append(control)
    })
    ui.querySelector('footer')!.append(
      button('Test drive', testDrive, true),
      button('Workbench', workbench),
      button('Home', home),
    )
  }
  function workbench() {
    ui.innerHTML =
      '<section class="poster settings"><small>MOTORVILLE CUSTOM SHOP</small><h2>Workbench</h2><p>Free practice setup. Grand Prix starts with stock parts.</p><div class="slots"></div><output></output><footer></footer></section>'
    for (const slot of slots) {
      const row = document.createElement('label'),
        select = document.createElement('select')
      row.textContent = slot + ' '
      for (const [key, value] of Object.entries(parts)) {
        if (value.slot !== slot) continue
        const option = document.createElement('option')
        option.textContent = value.name
        option.value = key
        select.append(option)
      }
      select.value = practiceKit[slot]
      select.onchange = () => {
        practiceKit[slot] = select.value as Part
        updatePreview()
      }
      row.append(select)
      ui.querySelector('.slots')!.append(row)
    }
    function updatePreview() {
      const m = modifiers(practiceKit)
      display.applyKit(practiceKit)
      ui.querySelector('output')!.textContent =
        'Asphalt ' +
        (tuning.target * m.speed * m.asphalt * 3.6).toFixed(0) +
        ' km/h · Accel ' +
        (tuning.accel * m.accel).toFixed(1) +
        ' m/s² · Boost ×' +
        (1 + m.boost).toFixed(2)
    }
    updatePreview()
    ui.querySelector('footer')!.append(
      button('Test drive', testDrive, true),
      button('Reset setup', () => {
        Object.assign(practiceKit, stock())
        workbench()
      }),
      button('Back', garage),
    )
  }
  function events() {
    ui.innerHTML =
      '<section class="poster"><small>MOTORVILLE FAIRGROUNDS</small><h2>Choose an event</h2><p>Grand Prix · Three laps, two pit upgrades.</p><p>Crown Chase · Claim the crown and hold it for the longest time.</p><p>Checkpoint Rush · First three through each gate score 5, 3 and 1.</p></section>'
    ui.querySelector('section')!.append(
      button('Grand Prix', () => {
        eventMode = 'GP'
        start()
      }),
      button('Cactus County · Mountain GP', () => {
        const url = new URL(location.href)
        url.searchParams.set('track', 'cactus')
        url.searchParams.delete('menu')
        location.assign(url)
      }),
      button('Checkpoint Rush', () => {
        eventMode = 'CP'
        start()
      }),
      button('Crown Chase', () => {
        eventMode = 'CC'
        start()
      }),
      button('Back', home),
    )
  }
  function records() {
    ui.innerHTML =
      '<section class="poster"><small>LOCAL MOTOR CLUB</small><h2>Club log</h2><p>' +
      profile.races +
      ' events · ' +
      profile.wins +
      ' wins</p><p>Grand Prix best · ' +
      (profile.best ? profile.best.toFixed(2) + ' s' : 'No finish yet') +
      '</p><p>' +
      profile.unlocked.length +
      ' / ' +
      finishes.length +
      ' paints collected</p></section>'
    const details = document.createElement('p')
    details.textContent =
      'Fastest lap · ' +
      (profile.lapBest ? profile.lapBest.toFixed(2) + ' s' : '—') +
      ' / Mountain GP · ' +
      (profile.mountainBest ? profile.mountainBest.toFixed(2) + ' s' : '—') +
      ' / Crown hold · ' +
      profile.crownBest.toFixed(1) +
      ' s'
    ui.querySelector('section')!.append(details, button('Back', home))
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
      '<section class="poster ledger"><small>DRIVER CHALLENGES</small><h2>Club awards</h2><div></div></section>'
    const panel = ui.querySelector('section')!
    for (const ch of challenges) {
      const row = document.createElement('article'),
        name = document.createElement('b'),
        text = document.createElement('p')
      name.textContent = ch.title
      text.textContent = ch.text
      row.append(name, text)
      if (profile.claimed.includes(ch.id)) row.append('Collected')
      else if (profile.completed.includes(ch.id))
        row.append(
          button('Claim ' + ch.tokens + ' tokens', () => {
            if (claim(profile, ch.id)) {
              const ok = saveProfile(profile)
              challengeList()
              if (!ok) ui.querySelector('section')!.append('Storage unavailable')
            }
          }),
        )
      else row.append(ch.tokens + ' tokens')
      panel.querySelector('div')!.append(row)
    }
    panel.append(button('Back', home))
  }
  function credits() {
    ui.innerHTML =
      '<section class="poster"><h2>Motor club credits</h2><p>Original vehicle, fairgrounds, music and sound design produced for Pixel Motor Mayhem.</p><p>Open source libraries</p><nav></nav></section>'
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
    ui.querySelector('section')!.append(button('Back', home))
  }
  function help() {
    ui.innerHTML =
      '<section class="poster"><h2>Driving controls</h2><p>W / ↑ to accelerate. S / ↓ to brake or reverse.<br>A and D to steer. Space to drift. Shift for turbo.</p><p>C changes view. R returns to your last gate.<br>Esc pauses. F3 shows wheel telemetry.</p></section>'
    ui.querySelector('section')!.append(button('Back', home))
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
    debug = true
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
    time = 0
    clock.remainder = 0
    hud()
    watch(true)
  }
  function hud() {
    ui.innerHTML =
      '<div class="hud"></div><div class="controls"></div><div class="pit"></div><div class="count"></div><div class="dash" hidden><span id="dial"></span><span id="rpm"></span></div><div class="speed"><b>0</b> km/h<br><small></small></div><div class="diag" hidden></div>'
    ui.querySelector('.controls')!.append(button('View · C', cycle), button('Pause', pause))
    if (testing)
      ui.querySelector('.controls')!.append(
        button('Tune', tune),
        button('Export', () => recording.download(player.car, clock.dropped)),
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
      // Left thumb: a steering strip, slide between halves to change direction.
      // Right thumb: tall gas and brake pedals, drift and turbo above them.
      const pad = document.createElement('div')
      pad.className = 'touch'
      ui.append(pad)
      const steer = document.createElement('div')
      steer.className = 'steer'
      steer.innerHTML = '<b>◀</b><b>▶</b>'
      pad.append(steer)
      const arrows = steer.querySelectorAll('b')
      const steerTo = (key: string | null) => {
        for (const k of ['ArrowLeft', 'ArrowRight']) if (k !== key) keys.delete(k)
        if (key && !keys.has(key)) keys.add(key)
        arrows[0].classList.toggle('on', key === 'ArrowLeft')
        arrows[1].classList.toggle('on', key === 'ArrowRight')
      }
      const steerAt = (e: PointerEvent) => {
        const box = steer.getBoundingClientRect()
        steerTo(e.clientX < box.left + box.width / 2 ? 'ArrowLeft' : 'ArrowRight')
      }
      steer.onpointerdown = (e) => {
        steer.setPointerCapture(e.pointerId)
        steerAt(e)
      }
      steer.onpointermove = (e) => {
        if (steer.hasPointerCapture(e.pointerId)) steerAt(e)
      }
      steer.onpointerup = steer.onpointercancel = steer.onlostpointercapture = () => steerTo(null)
      const pedals = document.createElement('div')
      pedals.className = 'pedals'
      pad.append(pedals)
      for (const [label, key, kind] of [
        ['Drift', 'Space', 'aux'],
        ['Turbo', 'ShiftLeft', 'aux'],
        ['Brake', 'ArrowDown', 'brake'],
        [autoGas ? 'Auto' : 'Gas', 'ArrowUp', 'gas'],
      ]) {
        const b = button(label, () => {})
        b.className = kind
        pedals.append(b)
        const release = () => {
          keys.delete(key)
          b.classList.remove('on')
        }
        b.onpointerdown = (e) => {
          b.setPointerCapture(e.pointerId)
          keys.add(key)
          b.classList.add('on')
        }
        b.onlostpointercapture = b.onpointerup = b.onpointercancel = release
      }
    } else {
      const hint = document.createElement('div')
      hint.className = 'hint'
      hint.textContent = 'WASD  Drive    /    SPACE  Drift    /    SHIFT  Turbo    /    R  Recover'
      ui.append(hint)
    }
    refresh()
  }
  function cycle() {
    cam = (cam + 1) % 3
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
      '<section class="poster center"><small>MOTORVILLE MOTOR CLUB</small><h2>Race paused</h2></section>'
    const panel = ui.querySelector('section')!
    panel.append(
      button('Resume', resume, true),
      button('Restart', () => confirmExit(testing ? testDrive : start)),
      button('Home', () => confirmExit(home)),
    )
    panel.append(button('Settings', () => settings(resume)))
    if (touch)
      panel.append(
        button(autoGas ? 'Auto throttle · On' : 'Auto throttle · Off', () => {
          autoGas = !autoGas
          resume()
        }),
      )
  }
  function tune() {
    pause()
    ui.innerHTML =
      '<section class="poster center"><small>V01 · TEST DRIVE</small><h2>Chassis tuning</h2><div id="sliders"></div></section>'
    for (const [key, label, min, max, step] of [
      ['accel', 'Acceleration (m/s²)', 5, 12, 0.1],
      ['stiffnessScale', 'Tire stiffness scale', 1, 6, 0.1],
      ['steering', 'Steering multiplier', 0.7, 1.3, 0.01],
    ] as const) {
      const row = document.createElement('label'),
        slider = document.createElement('input'),
        value = document.createElement('output')
      row.textContent = label + ' '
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
        button(label, () => {
          player.car.reset(labOrigin.x + offset, labOrigin.z, 0)
          brakeFrom = null
          brakeDistance = 0
          resume()
          watch(true)
        }),
      )
    }
    ui.querySelector('section')!.append(
      button('Resume', resume, true),
      button('Leave test drive', home),
    )
  }
  function confirmExit(action: () => void) {
    ui.innerHTML =
      '<section class="poster center"><h2>Discard this race?</h2><p>Your current lap and race time will be lost.</p></section>'
    ui.querySelector('section')!.append(button('Keep racing', resume), button('Discard', action))
  }
  function resume() {
    mode = previous
    clock.remainder = 0
    keys.clear()
    hud()
  }
  function finish() {
    mode = 'results'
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
      completed = cp || cc || player.finish > 0,
      reward = award(profile, eventId, rank, cp || cc || mountain ? 0 : player.finish, completed, {
        driftSeconds: player.car.scoredDrift,
        comeback: eventMode === 'GP' && comeback,
        shortcut: eventMode === 'GP' && player.branchCount > 0,
        clean: eventMode === 'GP' && player.resets === 0,
        crownSeconds: cc ? crown.scores[0] : 0,
        bestLap: cp || cc || mountain ? 0 : player.bestLap,
      })
    if (
      mountain &&
      player.finish &&
      (!profile.mountainBest || player.finish < profile.mountainBest)
    )
      profile.mountainBest = player.finish
    const saved = saveProfile(profile)
    ui.innerHTML =
      '<section class="poster center"><small>CHEQUERED FLAG</small><h2>' +
      (cp
        ? 'Checkpoint Rush'
        : cc
          ? 'Crown Chase'
          : mountain
            ? 'Cactus County Mountain GP'
            : 'Motorville Grand Prix') +
      '</h2><p>Place ' +
      rank +
      ' / 8 · ' +
      (cp
        ? checkpoint.scores[0] + ' pts'
        : cc
          ? crown.scores[0].toFixed(1) + ' s held'
          : completed
            ? player.finish.toFixed(2) + ' s'
            : 'Finish window closed') +
      '</p><p>Garage tokens +' +
      reward +
      ' · Balance ' +
      profile.tokens +
      '</p><p>' +
      (cp
        ? checkpoint.cycle + ' checkpoint windows'
        : cc
          ? 'Best crown hold ' + profile.crownBest.toFixed(1) + ' s'
          : mountain
            ? 'Mountain GP best ' +
              (profile.mountainBest ? profile.mountainBest.toFixed(2) + ' s' : '—')
            : 'Local GP best ' + (profile.best ? profile.best.toFixed(2) + ' s' : '—')) +
      (saved ? '' : ' · storage unavailable') +
      '</p></section>'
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
      row.textContent =
        e.name +
        ' · ' +
        (cp
          ? checkpoint.scores[entries.indexOf(e)] + ' pts'
          : cc
            ? crown.scores[entries.indexOf(e)].toFixed(1) + ' s held'
            : e.finish
              ? e.finish.toFixed(2) + ' s'
              : 'DNF')
      standings.append(row)
    })
    ui.querySelector('section')!.append(standings)
    ui.querySelector('section')!.append(
      button('Rematch', start, true),
      button('Garage', () => {
        if (mountain) {
          const url = new URL(location.href)
          url.searchParams.delete('track')
          url.searchParams.set('menu', 'garage')
          location.assign(url)
          return
        }
        home()
        garage()
      }),
      button('Home', home),
    )
    if (platform.offersRewards && completed) {
      const bonus = button('Watch ad · +10 garage tokens', async () => {
        const controls = ui.querySelectorAll('button')
        controls.forEach((b) => (b.disabled = true))
        const ok = await platform.reward()
        controls.forEach((b) => (b.disabled = false))
        if (ok) {
          profile.tokens += 10
          const stored = saveProfile(profile)
          bonus.textContent = stored
            ? 'Bonus claimed · ' + profile.tokens + ' tokens'
            : 'Bonus claimed · save unavailable'
          bonus.disabled = true
        } else bonus.textContent = 'Ad unavailable · Try again'
      })
      ui.querySelector('section')!.append(bonus)
    }
  }
  function refresh() {
    const h = ui.querySelector('.hud')
    if (!h) return
    const c = player.car,
      rank = 1 + entries.slice(1).filter((e) => e.progress > player.progress).length
    h.textContent = testing
      ? 'TEST DRIVE · V01'
      : 'POS ' + rank + '/8   ·   LAP ' + Math.min(3, player.lap) + '/3'
    if (eventMode === 'CC' && !testing)
      h.textContent =
        'CROWN · ' +
        (entries[crown.holder]?.name ?? 'Centre plaza') +
        '   ' +
        Math.ceil(crown.remaining) +
        ' s   /   Held ' +
        crown.scores[0].toFixed(1) +
        ' s'
    if (eventMode === 'CP' && !testing)
      h.textContent =
        'GATE ' +
        checkpoint.cycle +
        ' · ' +
        checkpoint.scores[0] +
        ' pts · ' +
        Math.ceil(checkpoint.remaining) +
        ' s' +
        (checkpoint.window <= 2 ? ' · Next gate opening' : '')
    const v = c.body.linvel(),
      speed = Math.round(3.6 * Math.hypot(v.x, v.z))
    ui.querySelector('.speed b')!.textContent = String(speed)
    ui.querySelector('.speed small')!.textContent = 'TURBO ' + Math.floor(c.energy) + ' / 100'
    const pit = ui.querySelector<HTMLElement>('.pit')!
    pit.hidden =
      testing ||
      eventMode !== 'GP' ||
      player.index < pitEntry - 15 ||
      player.index > pitExit ||
      player.lap > 2
    if (!pit.hidden)
      pit.textContent =
        player.pitChoice && player.pitLap === player.lap
          ? 'Fitted · ' + parts[player.pitChoice].name
          : drawParts(player.seed, player.lap)
              .map((id, i) => ['A', 'B', 'C'][i] + ' · ' + parts[id].name)
              .join('   /   ')
    ui.querySelector('.count')!.textContent =
      mode === 'grid' ? String(Math.ceil(count)) : !testing && time < 0.7 ? 'GO!' : ''
    // The 3D cabin already carries the dashboard; the speed box covers readouts.
    ui.querySelector<HTMLElement>('.dash')!.hidden = true
    ui.querySelector('#dial')!.textContent = speed + ' kph'
    ui.querySelector('#rpm')!.textContent =
      Math.round(900 + (6500 * Math.min(1, Math.abs(c.speed) / 28.6)) / 1) + ' rpm'
    const map = ui.querySelector<HTMLCanvasElement>('canvas.minimap'),
      ctx = map?.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, 155, 120)
      ctx.save()
      ctx.translate(77, 60)
      ctx.scale(0.57, 0.57)
      ctx.lineWidth = 6
      ctx.strokeStyle = '#ecdec4'
      ctx.beginPath()
      line.forEach((p, i) => {
        if (i) ctx.lineTo(p.x, p.z)
        else ctx.moveTo(p.x, p.z)
      })
      ctx.closePath()
      ctx.stroke()
      if (eventMode === 'CP') {
        for (const [index, color, size] of [
          [checkpoint.next, '#f5e6c8', 4],
          [checkpoint.index, '#e8b84d', 6],
        ] as const) {
          const gate = line[index]
          ctx.strokeStyle = color
          ctx.lineWidth = 3
          ctx.strokeRect(gate.x - size, gate.z - size, size * 2, size * 2)
        }
      }
      for (let i = entries.length - 1; i >= 0; i--) {
        const p = entries[i].car.body.translation()
        ctx.fillStyle =
          i === 0 ? '#eb5846' : eventMode === 'CC' && i === crown.holder ? '#ffc94e' : '#99cac1'
        ctx.beginPath()
        ctx.arc(p.x, p.z, i === 0 ? 6 : 3, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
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
      pressed = (...ks: string[]) => ks.some((k) => keys.has(k))
    // Set preserves press order. During an overlapping direction change the newer key wins.
    let turn = 0
    for (const key of keys) {
      if (key === 'KeyA' || key === 'ArrowLeft') turn = 1
      else if (key === 'KeyD' || key === 'ArrowRight') turn = -1
    }
    const input = {
      gas: Number(pressed('KeyW', 'ArrowUp') || autoGas),
      brake: Number(pressed('KeyS', 'ArrowDown')),
      turn,
      drift: pressed('Space'),
      boost: pressed('ShiftLeft', 'ShiftRight'),
    }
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
      count -= dt
      if (count <= 0) {
        mode = 'race'
        time = 0
        feedback.tone(660, 880, 0.28)
      } else if (Math.ceil(count) !== last) feedback.tone(365, 365, 0.15)
    }
    if (!active) return
    time += dt
    updateDraft(cars)
    entries.forEach((e, i) => {
      const p = e.car.body.translation()
      const outside = p.y < -3 || Math.abs(p.x) > 170 || Math.abs(p.z) > 145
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
    if (entries.every((e) => e.finish) || (firstFinish && time - firstFinish >= 30)) finish()
  }
  // First-person camera state, eased per frame so it stays frame-rate independent.
  const cockpitView = { look: 0, pitch: 0, roll: 0, fov: 64 }
  const worldUp = new T.Vector3(0, 1, 0)
  function watch(snap = false) {
    const homeView = mode === 'home'
    display.applyKit(practiceKit)
    display.root.visible = homeView
    stage.visible = homeView
    if (homeView) {
      display.root.position.copy(stage.position).add(new T.Vector3(0, 0.38, 0.35))
      display.root.rotation.y = 0.7 + Math.sin(performance.now() / 6800) * 0.22
    }
    const root = homeView ? display.root : models[0].root,
      p = root.position,
      f = new T.Vector3(0, 0, 1).applyQuaternion(root.quaternion)
    const climb = f.y
    f.y = 0
    f.normalize()
    const pos = p.clone(),
      aim = p.clone(),
      cameraUsed = cam === 1 && !homeView ? iso : camera
    if (homeView) {
      pos.add(new T.Vector3(-2.7, 2.25, 5.8))
      aim.add(new T.Vector3(-2, 0.72, -0.35))
    } else if (cam === 1) {
      pos.add(new T.Vector3(14, 19, 12))
      aim.addScaledVector(f, 3)
    } else if (cam === 2) {
      // Driver's eye: look into the corner, dip under braking, lean with the
      // lateral load and follow slopes partly. Effects off keeps only the look.
      const car = player.car,
        motion = prefs.effects ? 1 : 0,
        ease = snap ? 1 : 1 - Math.exp(-Math.min(frameMs, 100) / 110),
        speedRatio = Math.min(1.3, Math.abs(car.speed) / car.config.target)
      const look = T.MathUtils.clamp(car.actualYaw * 0.3 + car.slip * 0.45, -0.24, 0.24),
        pitch = motion * (car.braking * 0.03 * speedRatio - car.throttle * 0.008),
        roll = motion * T.MathUtils.clamp(-car.actualYaw * car.speed * 0.0035, -0.035, 0.035)
      cockpitView.look += (look - cockpitView.look) * ease
      cockpitView.pitch += (pitch - cockpitView.pitch) * ease
      cockpitView.roll += (roll - cockpitView.roll) * ease
      const buzz =
        motion * Math.sin(performance.now() * 0.047) * 0.0035 * Math.max(0, speedRatio - 0.4)
      pos.addScaledVector(f, -0.05)
      pos.y += 1.31 + buzz
      const gaze = f.clone().applyAxisAngle(worldUp, cockpitView.look)
      aim.copy(pos).addScaledVector(gaze, 20)
      aim.y += -0.42 + climb * 14 - cockpitView.pitch * 20
      camera.up.copy(worldUp).applyAxisAngle(gaze, cockpitView.roll)
    } else {
      pos.addScaledVector(f, -7.7)
      pos.y += 3.55
      aim.addScaledVector(f, 5)
      aim.y += 0.71
    }
    if (!homeView && cam === 0) {
      const target = p.clone()
      target.y += 1
      const direction = pos.clone().sub(target),
        length = direction.length()
      direction.normalize()
      const obstacle = world.castRay(
        new R.Ray(target, direction),
        length,
        true,
        R.QueryFilterFlags.EXCLUDE_DYNAMIC,
      )
      if (obstacle)
        pos.copy(target).addScaledVector(direction, Math.max(0.45, obstacle.timeOfImpact - 0.3))
    }
    cameraUsed.position.lerp(
      pos,
      snap || cam === 2 || homeView ? 1 : 1 - Math.exp(-Math.min(frameMs, 100) / 95),
    )
    if (cam !== 2 || homeView) camera.up.copy(worldUp)
    const boost = homeView || !prefs.effects ? 0 : player.car.boostBlend
    const pace = homeView ? 0 : Math.min(1.2, Math.abs(player.car.speed) / player.car.config.target)
    const targetFov =
      (cam === 2 && !homeView ? 64 + 10 * pace * pace : 53 + 3 * pace) + boost * 6
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = targetFov
      camera.updateProjectionMatrix()
    }
    const zoom = 1 - boost * 0.05
    if (Math.abs(iso.zoom - zoom) > 0.001) {
      iso.zoom = zoom
      iso.updateProjectionMatrix()
    }
    cameraUsed.lookAt(aim)
    interior.cabin.visible = !homeView && cam === 2
    interior.steering.rotation.z = player.car.angle * 2.5
    models[0].shell.visible = homeView || cam !== 2
    return cameraUsed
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
  function resize() {
    const w = innerWidth,
      h = innerHeight,
      quality = prefs.quality === 'auto' ? (touch ? 'low' : 'standard') : prefs.quality,
      height = { low: 270, standard: 360, high: 540 }[quality],
      s = Math.min(1, (height * 16) / 9 / w, height / h)
    renderer.setSize(Math.round(w * s), Math.round(h * s), false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    iso.left = (-14 * w) / h
    iso.right = -iso.left
    iso.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)
  place()
  home()
  if (!mountain && new URLSearchParams(location.search).get('menu') === 'garage') garage()
  platform.loaded()
  let firstVisit = true
  try {
    firstVisit = !platform.storage.getItem('pmm.hasDriven')
  } catch {
    /* Session-only mode */
  }
  if (mountain || (firstVisit && !new URLSearchParams(location.search).has('menu'))) start()
  // iOS only resumes Web Audio inside touchend / click handlers, so keep
  // listening on every gesture until the context is actually running.
  const unlockEvents = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const
  const unlockSound = () => {
    if (audio.state === 'running')
      for (const name of unlockEvents) document.removeEventListener(name, unlockSound, true)
    else void audio.resume()
  }
  for (const name of unlockEvents) document.addEventListener(name, unlockSound, true)
  let last = performance.now()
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
      m.root.position.y -= 0.52
      m.wheels.forEach((w, j) => {
        w.rotation.y = j < 2 ? c.angle : 0
        w.rotation.x += running ? (c.speed / 0.34) * Math.min(0.1, frameMs / 1000) : 0
        w.position.y = 0.34 + c.compression[j] - 0.024
      })
    }
    platform.play(mode === 'race')
    feedback.music = prefs.music
    feedback.enabled = prefs.sound && !platform.muted
    feedback.update(
      player.car,
      Math.min(0.1, frameMs / 1000),
      mode === 'race',
      mode !== 'pause' && !document.hidden,
      prefs.effects,
    )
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
    renderer.render(scene, watch())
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
