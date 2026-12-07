import { t } from './i18n'
import { icon } from './icons'
// Driver input: keyboard key set -> InputFrame, plus the on-screen touch pad.
// Touch controls write into the same key set so every device shares one path.
import type { Input } from './physics'

export const keyMap = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  gas: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  drift: ['Space'],
  boost: ['ShiftLeft', 'ShiftRight'],
} as const

/**
 * Builds this tick's input. A Set keeps insertion order, so during an
 * overlapping direction change the newer key wins; releasing it hands control
 * back to the key still held.
 */
export function readInput(keys: ReadonlySet<string>, autoGas: boolean): Input {
  const pressed = (codes: readonly string[]) => codes.some((k) => keys.has(k))
  let turn = 0
  for (const key of keys) {
    if ((keyMap.left as readonly string[]).includes(key)) turn = 1
    else if ((keyMap.right as readonly string[]).includes(key)) turn = -1
  }
  return {
    gas: Number(pressed(keyMap.gas) || autoGas),
    brake: Number(pressed(keyMap.brake)),
    turn,
    drift: pressed(keyMap.drift),
    boost: pressed(keyMap.boost),
  }
}

type MakeButton = (label: string, fn: () => void) => HTMLButtonElement

/**
 * Left thumb: two arrow pads, hold or slide between them to change direction.
 * Right thumb: gas and brake pedals with drift and turbo above, laid out like
 * a common phone gamepad. Every pad captures its pointer, so a cancelled or
 * lost touch always releases its key.
 */
export function mountTouchPad(parent: HTMLElement, keys: Set<string>, autoGas: boolean, button: MakeButton) {
  const pad = document.createElement('div')
  pad.className = 'touch'
  parent.append(pad)
  const steer = document.createElement('div')
  steer.className = 'steer'
  steer.innerHTML = '<b aria-label="◀">' + icon('left') + '</b><b aria-label="▶">' + icon('right') + '</b>'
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
  const releases: (() => void)[] = [() => steerTo(null)]
  for (const [label, key, kind, glyph] of [
    ['Drift', 'Space', 'drift', 'drift'],
    ['Turbo', 'ShiftLeft', 'boost', 'turbo'],
    ['Brake', 'ArrowDown', 'brake', 'brake'],
    [autoGas ? 'Auto' : 'Gas', 'ArrowUp', 'gas', 'gas'],
  ] as const) {
    const b = button(t(label), () => {})
    b.className = kind
    b.setAttribute('aria-label', t(label))
    b.innerHTML = icon(glyph) + '<span>' + t(label) + '</span>'
    pedals.append(b)
    const release = () => {
      keys.delete(key)
      b.classList.remove('on')
    }
    releases.push(release)
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      keys.add(key)
      b.classList.add('on')
    }
    b.onlostpointercapture = b.onpointerup = b.onpointercancel = release
  }
  // Rotating the phone or leaving the page can strand a held pad; let go of everything.
  const releaseAll = () => releases.forEach((r) => r())
  const hidden = () => {
    if (document.hidden) releaseAll()
  }
  addEventListener('orientationchange', releaseAll)
  addEventListener('blur', releaseAll)
  document.addEventListener('visibilitychange', hidden)
  // Long-press and edge swipes must not open menus or select text on the pads.
  pad.addEventListener('contextmenu', (e) => e.preventDefault())
  new MutationObserver((_, observer) => {
    if (pad.isConnected) return
    removeEventListener('orientationchange', releaseAll)
    removeEventListener('blur', releaseAll)
    document.removeEventListener('visibilitychange', hidden)
    observer.disconnect()
  }).observe(parent, { childList: true })
  return pad
}
