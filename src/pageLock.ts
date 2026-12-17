/**
 * Page lock (V4.4, 2026-12-17): the page itself never pans or zooms; only the
 * lists inside it scroll.
 *
 * Chrome on iOS 26 keeps its web view under the notch and adds the notch width
 * as a scroll inset (chromium crw_web_view_content_view.mm, kContentInset), so
 * the whole page can sit 47-59 px to the right with a grey strip on the left
 * and can be dragged. After a rotation Chrome corrects the vertical offset
 * only. It also ignores the viewport meta's scale limits. CSS cannot stop
 * either: `overflow: hidden` does not cover scroll insets, and touch-action on
 * <body> would stop the lists too. So:
 *  - a finger that no list can follow, and any pinch, is cancelled here;
 *  - a page that moved anyway is put back at 0,0, which is edge to edge.
 * See docs/redesign-v4/VIEWPORT_ROOT_CAUSE_V43.md.
 */

/** Room a scroller has left for a finger moving by `d` (content moves with it). */
export const canFollow = (d: number, scroll: number, client: number, size: number) => (d > 0 ? scroll > 0 : scroll + client < size - 1)

/** True when an element between `target` and <body> can scroll with the finger. */
function listFollows(target: EventTarget | null, dx: number, dy: number) {
  const ax = Math.abs(dx),
    ay = Math.abs(dy)
  for (let e = target instanceof Element ? target : null; e && e !== document.body; e = e.parentElement) {
    const s = getComputedStyle(e)
    if (ay >= ax / 2 && /auto|scroll/.test(s.overflowY) && canFollow(dy, e.scrollTop, e.clientHeight, e.scrollHeight)) return true
    if (ax >= ay / 2 && /auto|scroll/.test(s.overflowX) && canFollow(dx, e.scrollLeft, e.clientWidth, e.scrollWidth)) return true
  }
  return false
}

export class PageLock {
  private readonly off = new AbortController()
  private touching = false

  constructor() {
    const signal = this.off.signal,
      active = { passive: false, signal } as const
    let x = 0,
      y = 0
    document.addEventListener(
      'touchstart',
      (e) => {
        this.touching = true
        x = e.touches[0].clientX
        y = e.touches[0].clientY
      },
      { passive: true, capture: true, signal },
    )
    document.addEventListener(
      'touchmove',
      (e) => {
        if (!e.cancelable) return
        if (e.touches.length > 1) return e.preventDefault()
        // Sliders and the debug panel's text selection keep their own drag.
        if (e.target instanceof Element && e.target.closest('input, select, textarea')) return
        const t = e.touches[0]
        if (!listFollows(e.target, t.clientX - x, t.clientY - y)) e.preventDefault()
      },
      active,
    )
    for (const type of ['touchend', 'touchcancel'])
      document.addEventListener(
        type,
        (e) => {
          this.touching = (e as TouchEvent).touches.length > 0
          this.pin()
        },
        { passive: true, capture: true, signal },
      )
    // Pinch on iOS (WebKit only; other browsers never send these).
    for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), active)
    addEventListener('scroll', () => this.pin(), { passive: true, signal })
    window.visualViewport?.addEventListener('scroll', () => this.pin(), { passive: true, signal })
  }
  /** Puts a page that moved back at its origin; does nothing otherwise. */
  pin() {
    const vv = window.visualViewport
    if (!this.touching && (scrollX || scrollY || vv?.offsetLeft || vv?.offsetTop)) scrollTo(0, 0)
  }
  /**
   * Same, for a browser that may not report the offset (Chrome on iOS): WebKit
   * drops a scrollTo() to the position it already believes in, so make the
   * page one step taller, scroll there and come back within one frame.
   */
  forcePin() {
    if (this.touching) return
    const root = document.documentElement
    root.style.minHeight = Math.max(root.scrollHeight, innerHeight) + 2 + 'px'
    scrollTo(0, 1)
    root.style.minHeight = ''
    scrollTo(0, 0)
  }
  /** A page left enlarged (rotation, accessibility zoom): apply the meta again. */
  resetZoom() {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
    if (!meta || this.touching || Math.abs((window.visualViewport?.scale ?? 1) - 1) < 0.01) return
    const content = meta.content
    meta.content = content.replace('maximum-scale=1', 'maximum-scale=1.001')
    requestAnimationFrame(() => (meta.content = content))
  }
  dispose() {
    this.off.abort()
  }
}
