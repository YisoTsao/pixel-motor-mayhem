import { t } from './i18n'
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
 * Left thumb: a steering strip, hold or slide between halves to change
 * direction. Right thumb: tall gas and brake pedals, drift and turbo above.
 */
export function mountTouchPad(parent: HTMLElement, keys: Set<string>, autoGas: boolean, button: MakeButton) {
  const pad = document.createElement('div')
  pad.className = 'touch'
  parent.append(pad)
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
    const b = button(t(label), () => {})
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
  return pad
}
