import { t } from './i18n'
import { coursePreview, type TrackId } from './track'

export function clubMark() {
  const mark = document.createElement('div')
  mark.className = 'club-mark'
  mark.innerHTML = '<span aria-hidden="true">DF</span><strong>Driftfizz<br>Motor Club</strong>'
  return mark
}

export function courseImage(id: TrackId) {
  const image = document.createElement('img')
  image.src = import.meta.env.BASE_URL + 'assets/courses/' + id + '.webp'
  image.alt = ''
  image.decoding = 'async'
  return image
}

export function courseMap(preview: ReturnType<typeof coursePreview>) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 180 108')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', t('Course map'))
  const xs = preview.points.map((p) => p.x),
    zs = preview.points.map((p) => p.z)
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minZ = Math.min(...zs),
    maxZ = Math.max(...zs)
  const scale = Math.min(151 / (maxX - minX), 80 / (maxZ - minZ))
  const points = preview.points.map((p) => [
    90 + (p.x - (minX + maxX) / 2) * scale,
    54 - (p.z - (minZ + maxZ) / 2) * scale,
  ])
  const path = document.createElementNS(ns, 'path')
  path.setAttribute(
    'd',
    'M' + points.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join('L') + (preview.open ? '' : 'Z'),
  )
  const start = document.createElementNS(ns, 'circle')
  start.setAttribute('cx', String(points[0][0]))
  start.setAttribute('cy', String(points[0][1]))
  start.setAttribute('r', '4')
  svg.append(path, start)
  return svg
}

export function raceTime(seconds: number) {
  const centiseconds = Math.round(seconds * 100)
  return (
    Math.floor(centiseconds / 6000) +
    ':' +
    ((centiseconds % 6000) / 100).toFixed(2).padStart(5, '0')
  )
}

export function confirmPurchase(message: string, confirm: string, commit: () => void) {
  const modal = document.createElement('dialog')
  modal.className = 'purchase-dialog df-skin'
  const p = document.createElement('p')
  p.textContent = message
  const form = document.createElement('form')
  form.method = 'dialog'
  const cancel = document.createElement('button'),
    yes = document.createElement('button')
  cancel.value = 'cancel'
  cancel.textContent = t('Cancel')
  cancel.autofocus = true
  yes.value = 'buy'
  yes.className = 'primary'
  yes.textContent = confirm
  form.append(cancel, yes)
  modal.append(p, form)
  modal.addEventListener(
    'close',
    () => {
      modal.remove()
      if (modal.returnValue === 'buy') commit()
    },
    { once: true },
  )
  document.body.append(modal)
  modal.showModal()
}
