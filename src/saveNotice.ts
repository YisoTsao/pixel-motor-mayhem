import { t } from './i18n'
import type { SaveLevel, SaveStore } from './saveStore'

/**
 * A small, dismissible line on the menus and results when saves will not
 * last, with a retry. It never covers a race and never blocks a button.
 */
export class SaveNotice {
  private root: HTMLElement | null = null
  private level: SaveLevel = 'kept'
  private dismissed = false
  constructor(private store: SaveStore) {
    this.level = store.level
    store.subscribe((level) => {
      this.level = level
      this.dismissed = false
      this.close()
    })
  }
  update(allowed: boolean) {
    const show = allowed && this.level !== 'kept' && !this.dismissed
    if (show && !this.root) this.open()
    else if (!show && this.root) this.close()
  }
  private close() {
    this.root?.remove()
    this.root = null
  }
  private open() {
    const root = (this.root = document.createElement('aside'))
    root.className = 'save-notice'
    root.setAttribute('role', 'status')
    const text = document.createElement('p')
    text.textContent = t(
      this.level === 'tab'
        ? 'Your browser blocks saving. Progress lasts until you close this tab.'
        : 'Progress is not being saved.',
    )
    const retry = document.createElement('button')
    retry.type = 'button'
    retry.textContent = t('Try saving again')
    retry.onclick = () => {
      if (this.store.retry() !== 'kept') {
        // Still blocked: a nudge shows the tap was taken.
        root.classList.remove('again')
        void root.offsetWidth
        root.classList.add('again')
        return
      }
      const done = document.createElement('aside')
      done.className = 'save-notice done'
      done.setAttribute('role', 'status')
      done.textContent = t('Progress saved.')
      document.body.append(done)
      setTimeout(() => done.remove(), 2500)
    }
    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'close'
    close.textContent = '×'
    close.setAttribute('aria-label', t('Close'))
    close.onclick = () => {
      this.dismissed = true
      this.close()
    }
    root.append(text, retry, close)
    document.body.append(root)
  }
}
