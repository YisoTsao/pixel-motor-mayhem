import { t } from './i18n'
import { icon } from './icons'
// Driver input devices. Each device fills an InputSource; vehicleInput.ts
// merges them into one VehicleInput per physics tick (docs/INPUT_MANAGER_SPEC.md).
import type { Input } from './physics'
import { emptySource, type InputSource } from './vehicleInput'

export const keyMap = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  gas: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  drift: ['Space'],
  boost: ['ShiftLeft', 'ShiftRight'],
} as const

/**
 * Keyboard as an input source. A Set keeps insertion order, so during an
 * overlapping direction change the newer key wins; releasing it hands control
 * back to the key still held.
 */
export function readKeyboard(keys: ReadonlySet<string>): InputSource {
  const pressed = (codes: readonly string[]) => codes.some((k) => keys.has(k))
  let turn = 0
  for (const key of keys) {
    if ((keyMap.left as readonly string[]).includes(key)) turn = 1
    else if ((keyMap.right as readonly string[]).includes(key)) turn = -1
  }
  return {
    digitalSteer: turn,
    analogSteer: null,
    throttle: Number(pressed(keyMap.gas)),
    brake: Number(pressed(keyMap.brake)),
    drift: pressed(keyMap.drift),
    nitro: pressed(keyMap.boost),
  }
}

/** Keyboard-only physics input (lab page, tests). */
export function readInput(keys: ReadonlySet<string>, autoGas: boolean): Input {
  const k = readKeyboard(keys)
  return { gas: Number(k.throttle > 0 || autoGas), brake: k.brake, turn: k.digitalSteer, drift: k.drift, boost: k.nitro }
}

/**
 * Touch state shared by every mounted pad. Pads write here; the game reads
 * `source` each tick. `reset()` lets go of every finger, used on pause,
 * screen changes, rotation, blur and hidden pages.
 */
export class TouchInput {
  source = emptySource()
  private releases = new Set<() => void>()
  onRelease(fn: () => void) {
    this.releases.add(fn)
    return () => this.releases.delete(fn)
  }
  reset() {
    for (const release of [...this.releases]) release()
    this.source = emptySource()
  }
}

export interface TouchOptions {
  autoGas: boolean
  steer: 'joystick' | 'buttons'
  stick: 'fixed' | 'floating'
  /** Touch control scale (independent of UI scale). */
  scale: number
  opacity: number
}

/**
 * Stop iOS from turning a held control into a native gesture (text loupe,
 * double-tap zoom, edge swipe). Such a gesture steals the touch and may never
 * send its pointerup, which left the stick stuck. Pointer events still fire.
 */
function blockGestures(element: HTMLElement) {
  element.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false })
  element.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false })
}

type MakeButton = (label: string, fn: () => void) => HTMLButtonElement

/**
 * Circular analog stick. The horizontal component steers. The
 * zone captures its pointer, so a thumb that slides off the stick keeps
 * steering until it lifts. Floating: the base appears under the thumb.
 */
function mountStick(zone: HTMLElement, touch: TouchInput, floating: boolean) {
  zone.className = 'stick-zone' + (floating ? ' floating' : '')
  zone.innerHTML = '<div class="stick" role="slider" aria-valuemin="-1" aria-valuemax="1" aria-valuenow="0"><b class="knob"></b></div>'
  const base = zone.querySelector<HTMLElement>('.stick')!,
    knob = zone.querySelector<HTMLElement>('.knob')!
  let active: number | null = null,
    cx = 0,
    cy = 0
  base.setAttribute('aria-label', t('Steering stick'))
  const show = (x: number, y: number, radius: number) => {
    knob.style.transform = 'translate(' + (x * radius).toFixed(1) + 'px, ' + (y * radius).toFixed(1) + 'px)'
    base.setAttribute('aria-valuenow', (-x).toFixed(2))
    base.classList.toggle('on', active !== null)
  }
  const release = () => {
    const pointer = active
    active = null
    if (pointer !== null && zone.hasPointerCapture(pointer)) zone.releasePointerCapture(pointer)
    touch.source.analogSteer = null
    base.style.left = base.style.top = base.style.bottom = ''
    zone.classList.remove('held')
    show(0, 0, 0)
  }
  const move = (e: PointerEvent) => {
    const radius = base.offsetWidth * 0.42,
      dx = e.clientX - cx,
      dy = e.clientY - cy,
      extent = Math.max(radius, Math.hypot(dx, dy)),
      x = dx / extent
    // Screen right = negative turn (physics: +turn is left).
    touch.source.analogSteer = -x
    show(x, dy / extent, radius)
  }
  zone.addEventListener('pointerdown', (e) => {
    if (active === e.pointerId) return
    // A new thumb on the stick while another is still "held" means the old
    // touch was lost (iOS can drop its pointerup); hand the stick over
    // instead of ignoring the new thumb, so a stuck stick heals itself.
    if (active !== null) release()
    active = e.pointerId
    zone.setPointerCapture(e.pointerId)
    e.preventDefault()
    if (floating) {
      const box = zone.getBoundingClientRect(),
        half = base.offsetWidth / 2
      const x = Math.max(box.left + half, Math.min(box.right - half, e.clientX)),
        y = Math.max(box.top + half, Math.min(box.bottom - half, e.clientY))
      base.style.left = x - box.left - half + 'px'
      base.style.top = y - box.top - half + 'px'
      base.style.bottom = 'auto'
    }
    const r = base.getBoundingClientRect()
    cx = floating ? e.clientX : r.left + r.width / 2
    cy = floating ? e.clientY : r.top + r.height / 2
    zone.classList.add('held')
    move(e)
  })
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId === active) move(e)
  })
  const releasePointer = (e: PointerEvent) => {
    if (e.pointerId === active) release()
  }
  zone.addEventListener('pointerup', releasePointer)
  zone.addEventListener('pointercancel', releasePointer)
  zone.addEventListener('lostpointercapture', releasePointer)
  blockGestures(zone)
  return release
}

/** Older control: two arrow pads, hold or slide between them. */
function mountArrows(zone: HTMLElement, touch: TouchInput) {
  zone.className = 'steer'
  zone.innerHTML = '<b aria-label="◀">' + icon('left') + '</b><b aria-label="▶">' + icon('right') + '</b>'
  const arrows = zone.querySelectorAll('b')
  let active: number | null = null
  const steerTo = (turn: number) => {
    touch.source.digitalSteer = turn
    arrows[0].classList.toggle('on', turn === 1)
    arrows[1].classList.toggle('on', turn === -1)
  }
  const steerAt = (e: PointerEvent) => {
    const box = zone.getBoundingClientRect()
    steerTo(e.clientX < box.left + box.width / 2 ? 1 : -1)
  }
  const release = () => {
    active = null
    steerTo(0)
  }
  zone.onpointerdown = (e) => {
    if (active === e.pointerId) return
    if (active !== null) release()
    active = e.pointerId
    zone.setPointerCapture(e.pointerId)
    steerAt(e)
  }
  zone.onpointermove = (e) => {
    if (e.pointerId === active) steerAt(e)
  }
  zone.onpointerup = (e) => {
    if (e.pointerId === active) release()
  }
  zone.onpointercancel = zone.onlostpointercapture = release
  blockGestures(zone)
  return release
}

/**
 * Race touch controls. Left thumb: analog stick (or arrow pads). Right thumb:
 * brake as the main key with drift to its left and nitro above; with manual
 * throttle the gas pedal takes the corner and brake moves beside it.
 */
export function mountTouchPad(parent: HTMLElement, touch: TouchInput, options: TouchOptions, button: MakeButton) {
  touch.reset()
  const pad = document.createElement('div')
  pad.className = 'touch ' + (options.autoGas ? 'auto-gas' : 'manual-gas')
  pad.style.setProperty('--touch-scale', String(options.scale))
  pad.style.setProperty('--touch-opacity', String(options.opacity))
  parent.append(pad)
  const left = document.createElement('div')
  pad.append(left)
  const offs: (() => void)[] = []
  offs.push(touch.onRelease(options.steer === 'joystick' ? mountStick(left, touch, options.stick === 'floating') : mountArrows(left, touch)))
  const pedals = document.createElement('div')
  pedals.className = 'pedals'
  pad.append(pedals)
  const set: Record<string, (on: boolean) => void> = {
    drift: (on) => (touch.source.drift = on),
    boost: (on) => (touch.source.nitro = on),
    brake: (on) => (touch.source.brake = Number(on)),
    gas: (on) => (touch.source.throttle = Number(on)),
  }
  for (const [label, kind, glyph] of [
    ['Drift', 'drift', 'driftCar'],
    ['Turbo', 'boost', 'nitro'],
    ['Brake', 'brake', 'pedal'],
    ['Gas', 'gas', 'gas'],
  ] as const) {
    if (kind === 'gas' && options.autoGas) continue
    const b = button(t(label), () => {})
    b.className = kind
    b.setAttribute('aria-label', t(label))
    b.innerHTML = icon(glyph) + '<span>' + t(label) + '</span>'
    pedals.append(b)
    let active: number | null = null
    const release = () => {
      active = null
      set[kind](false)
      b.classList.remove('on')
    }
    offs.push(touch.onRelease(release))
    b.onpointerdown = (e) => {
      if (active === e.pointerId) return
      if (active !== null) release()
      active = e.pointerId
      b.setPointerCapture(e.pointerId)
      set[kind](true)
      b.classList.add('on')
    }
    b.onpointerup = (e) => {
      if (e.pointerId === active) release()
    }
    b.onlostpointercapture = b.onpointercancel = release
    blockGestures(b)
  }
  // Rotating the phone, fullscreen changes or leaving the page can strand a
  // held control; let go of everything.
  const releaseAll = () => touch.reset()
  const hidden = () => {
    if (document.hidden) releaseAll()
  }
  // Last line of defence: when the screen reports no finger down at all,
  // nothing can still be held. iOS sometimes ends a touch (system gesture,
  // toolbar edge, notification) without a pointerup for the stick.
  const lifted = (e: TouchEvent) => {
    if (e.touches.length === 0) releaseAll()
  }
  document.addEventListener('touchend', lifted, true)
  document.addEventListener('touchcancel', lifted, true)

  addEventListener('orientationchange', releaseAll)
  screen.orientation?.addEventListener?.('change', releaseAll)
  addEventListener('blur', releaseAll)
  document.addEventListener('fullscreenchange', releaseAll)
  document.addEventListener('visibilitychange', hidden)
  // Long-press and edge swipes must not open menus or select text on the pads.
  pad.addEventListener('contextmenu', (e) => e.preventDefault())
  new MutationObserver((_, observer) => {
    if (pad.isConnected) return
    removeEventListener('orientationchange', releaseAll)
    screen.orientation?.removeEventListener?.('change', releaseAll)
    removeEventListener('blur', releaseAll)
    document.removeEventListener('fullscreenchange', releaseAll)
    document.removeEventListener('visibilitychange', hidden)
    document.removeEventListener('touchend', lifted, true)
    document.removeEventListener('touchcancel', lifted, true)
    offs.forEach((off) => off())
    touch.source = emptySource()
    observer.disconnect()
  }).observe(parent, { childList: true })
  return pad
}
