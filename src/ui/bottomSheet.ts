import { t } from '../i18n'

/**
 * Modal sheet (V4.2): slides up from the bottom on an upright screen, sits
 * beside the car on a phone held sideways, centred on a desktop. A native
 * <dialog>, so focus stays inside and returns to the key that opened it;
 * Escape, the close key and a tap outside all close it.
 */
export function bottomSheet(title: string) {
  const dialog = document.createElement('dialog')
  dialog.className = 'df-sheetbox'
  const head = document.createElement('header'),
    heading = document.createElement('h2'),
    close = document.createElement('button'),
    body = document.createElement('div')
  heading.textContent = title
  close.type = 'button'
  close.className = 'df-sheetbox-close'
  close.textContent = '×'
  close.setAttribute('aria-label', t('Close'))
  close.onclick = () => dialog.close()
  head.append(heading, close)
  body.className = 'df-sheetbox-body'
  dialog.setAttribute('aria-label', title)
  dialog.append(head, body)
  // The dialog box itself is the backdrop's only other target.
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close()
  })
  // Escape closes the sheet only, not the page or the race behind it.
  dialog.addEventListener('keydown', (e) => e.stopPropagation())
  dialog.addEventListener('close', () => dialog.remove(), { once: true })
  document.body.append(dialog)
  dialog.showModal()
  return { body, close: () => dialog.close() }
}
