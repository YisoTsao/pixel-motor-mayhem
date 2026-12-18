// First-load progress (2026-12-11): drives the #boot loader in index.html.
// Each boot task carries a weight; the bar shows the finished share, and
// while a task is still running it creeps a little toward the next share so
// a long download never looks frozen (it never passes a task that has not
// finished). The loader fades out after the first frames are drawn.

import { lang } from './i18n'

const boot = document.getElementById('boot')
/** Stage labels in the game's language (Language setting, English by default). */
const labels = {
  engine: ['暖車中', 'Warming up the engine'],
  cars: ['車輛進場', 'Rolling out the cars'],
  track: ['鋪設賽道', 'Laying down the track'],
  scenery: ['佈置場景', 'Dressing the scenery'],
  grid: ['排上起跑格', 'Lining up on the grid'],
} as const
export type BootStage = keyof typeof labels

let total = 0,
  done = 0,
  shown = 0,
  frame = 0
// Picks up where the inline script's creep stopped.
const start = Number(boot?.style.getPropertyValue('--p') || 0)

function paint() {
  if (!boot) return
  const target = total ? start + (1 - start) * (done / total) : start
  // Creep: at most 6 % past the finished share, never past 99 %.
  const cap = Math.min(0.99, target + (done < total ? 0.06 : 0))
  shown = Math.max(shown, target)
  shown += (cap - shown) * 0.02
  boot.style.setProperty('--p', shown.toFixed(4))
  const pct = Math.floor(shown * 100)
  boot.querySelector('.boot-pct')!.textContent = pct + '%'
  boot.setAttribute('aria-valuenow', String(pct))
  frame = requestAnimationFrame(paint)
}
if (boot) {
  boot.dataset.live = '1'
  shown = start
  frame = requestAnimationFrame(paint)
}

let current: BootStage | undefined
/** Shows a stage label on the loader, in the current game language. */
export function bootStage(stage: BootStage = current!) {
  current = stage
  const box = boot?.querySelector('.boot-stage')
  if (!box || !stage) return
  const zh = lang() === 'zh-TW'
  box.textContent = labels[stage][zh ? 0 : 1]
  boot!.setAttribute('aria-label', zh ? '載入中' : 'Loading')
}

/** Counts `weight` toward the bar when `task` settles (success or failure). */
export function track<T>(task: Promise<T> | T, weight = 1): Promise<T> {
  total += weight
  return Promise.resolve(task).finally(() => {
    done += weight
  })
}

/** Reserves `weight` for synchronous work; call the returned function when it is done. */
export function reserve(weight = 1) {
  total += weight
  let settled = false
  return () => {
    if (settled) return
    settled = true
    done += weight
  }
}

/** Fills the bar and fades the loader out once two more frames are drawn. */
export function bootDone() {
  if (!boot) return
  done = total
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    cancelAnimationFrame(frame)
    boot.style.setProperty('--p', '1')
    boot.querySelector('.boot-pct')!.textContent = '100%'
    boot.classList.add('done')
    setTimeout(() => boot.remove(), 600)
  }
  requestAnimationFrame(() => requestAnimationFrame(close))
  // Background tabs draw no frames: close anyway.
  setTimeout(close, 1500)
}

/** Boot failed: drop the loader so the error poster in #ui shows. */
export function bootFailed() {
  cancelAnimationFrame(frame)
  boot?.remove()
}
