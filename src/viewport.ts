/**
 * ViewportManager (V4.3, 2026-12-17): the one place that measures the screen.
 *
 * CSS lays the page out (#ui and #world in style.css); this class reads the
 * result, writes the few numbers CSS cannot know to <html>, and tells the game
 * once per real change. The renderer, the cameras, the UI density and the
 * touch controls all work from the boxes measured here or from their own
 * bounding box, never from a size remembered at start.
 *
 * Every browser event only asks for a measurement on the next frame. After a
 * rotation or a return to the page a few late measurements follow, because
 * phone browsers settle their toolbars after the event. There is no polling.
 * See docs/redesign-v4/VIEWPORT_ROOT_CAUSE_V43.md.
 */
import { PageLock } from './pageLock'

export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}
export type LayoutMode = 'desktop' | 'tablet' | 'portrait' | 'landscape' | 'landscape-compact'
export interface ViewportState {
  /** Box of #ui: what the player can see and touch, CSS px. */
  containerWidth: number
  containerHeight: number
  /** Box of the canvas: it may bleed past #ui into the safe-area edges. */
  canvasWidth: number
  canvasHeight: number
  visualViewportWidth: number
  visualViewportHeight: number
  devicePixelRatio: number
  orientation: 'portrait' | 'landscape'
  safeAreaInsets: Insets
  layoutMode: LayoutMode
  embedded: boolean
  fullscreen: boolean
  /** Width hidden under browser chrome on each side (see hiddenSide). */
  hiddenSide: number
  /** Corrected frame for Chrome on iOS 26 held sideways (see chromeFrame). */
  frame: ChromeFrame | null
}

/** Same limits as the media queries in gameShell.css and deviceLayout.css. */
export function layoutModeFor(width: number, height: number, touch: boolean): LayoutMode {
  if (width > height) {
    if (height <= 350) return 'landscape-compact'
    if (height <= 500) return 'landscape'
    return touch ? 'tablet' : 'desktop'
  }
  if (width >= 1200) return 'desktop'
  return width >= 600 ? 'tablet' : 'portrait'
}

/** Thickness of the App Bar of Chrome on iOS (chromium app_bar_constants.mm). */
const appBar = 68
/**
 * Chrome on iOS moves its App Bar from the bottom to the side in landscape,
 * but can keep the portrait reservation: the page then loses 68 px at the
 * bottom (the grey band) and is laid out too wide, running under the side bar.
 * The page gets no event and no inset for it, so this reads the shape of the
 * fault: equal notch margins left and right (a correct layout has 68 px on one
 * side) together with a height short by both bars. Returns the width to keep
 * clear on each side; 0 when the layout is right and in every other browser.
 * Only for iOS before 26, where the web view itself is smaller than the screen
 * and no page can draw in the grey band. Newer versions: see chromeFrame.
 */
export function hiddenSide(v: { width: number; height: number; screenWidth: number; screenHeight: number; iosChrome: boolean }) {
  if (!v.iosChrome || v.width <= v.height) return 0
  const long = Math.max(v.screenWidth, v.screenHeight),
    short = Math.min(v.screenWidth, v.screenHeight)
  const side = (long - v.width) / 2
  if (side <= 0 || side >= appBar || short - v.height < appBar + 52) return 0
  return Math.ceil(appBar - side)
}

export interface ChromeFrame {
  width: number
  height: number
  /** Document width that lets the page rest at scroll position 0. */
  pageWidth: number
  /** Notch width that the browser did not report in env(). */
  notch: number
}
/**
 * Chrome on iOS 26 and later: the web view covers the whole screen and the
 * bars are only insets, so the page can draw right up to the side bar, also in
 * the band it was not told about. With its scroll position held at 0 (see
 * pageLock.ts) the visible area is the screen minus the side bar. After a
 * rotation the page can still have the portrait bottom inset (short by both
 * bars): `height` gives that band back. null in every other case, including
 * Chrome without a side bar.
 */
export function chromeFrame(v: { width: number; height: number; screenWidth: number; screenHeight: number; iosChromeInset: boolean }): ChromeFrame | null {
  if (!v.iosChromeInset || v.width <= v.height) return null
  const long = Math.max(v.screenWidth, v.screenHeight),
    short = Math.min(v.screenWidth, v.screenHeight),
    width = long - appBar,
    stale = short - v.height >= appBar + 52
  if (v.width > long || (!stale && v.width > width)) return null
  const notch = Math.max(0, stale ? (long - v.width) / 2 : width - v.width)
  return { width, height: stale ? v.height + appBar : v.height, pageWidth: stale ? Math.ceil(long - notch) : width, notch: Math.ceil(notch) }
}

let probe: HTMLElement | undefined
/** Safe-area insets as the browser resolves env(safe-area-inset-*). */
function safeArea(): Insets {
  if (!probe) {
    probe = document.createElement('div')
    probe.setAttribute('aria-hidden', 'true')
    probe.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;inset:0 auto auto 0;width:0;height:0;' +
      'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'
    document.body.append(probe)
  }
  const s = getComputedStyle(probe)
  return {
    top: parseFloat(s.paddingTop) || 0,
    right: parseFloat(s.paddingRight) || 0,
    bottom: parseFloat(s.paddingBottom) || 0,
    left: parseFloat(s.paddingLeft) || 0,
  }
}

/** Late measurements after a rotation or a return to the page, ms. */
const settle = [120, 350, 800, 1500]

export class ViewportManager {
  state!: ViewportState
  /** Last event that led to a real change, for the debug panel. */
  lastChange = { source: 'start', at: 0 }
  changes = 0
  private key = ''
  private frame = 0
  private source = ''
  private timers: ReturnType<typeof setTimeout>[] = []
  private readonly off = new AbortController()
  private readonly observer: ResizeObserver
  private readonly pages = new MutationObserver(() => this.hold())
  private readonly listeners = new Set<(state: ViewportState) => void>()
  private readonly iosChrome = /CriOS\//.test(navigator.userAgent)
  /** iOS 26 WebKit (it has anchor positioning): bars are insets, not a smaller web view. */
  private readonly iosChromeInset = this.iosChrome && CSS.supports('anchor-name: --a')
  private readonly lock = new PageLock()
  private readonly coarse = matchMedia('(pointer: coarse)')

  constructor(
    private readonly shell: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
  ) {
    const signal = this.off.signal,
      on = (target: EventTarget | null | undefined, type: string, late = false) =>
        target?.addEventListener(type, () => (late ? this.settle(type) : this.request(type)), { signal })
    on(window, 'resize')
    on(window.visualViewport, 'resize')
    on(window, 'orientationchange', true)
    on(window, 'pageshow', true)
    on(document, 'fullscreenchange', true)
    document.addEventListener('visibilitychange', () => !document.hidden && this.settle('visibilitychange'), { signal })
    this.observer = new ResizeObserver(() => this.request('ResizeObserver'))
    this.observer.observe(shell)
    this.observer.observe(canvas)
    // A menu page was swapped: make sure it starts edge to edge.
    this.pages.observe(shell, { childList: true })
    this.measure('start')
    this.settle('start')
  }
  /** Calls `listener` after every real change; returns the unsubscribe. */
  subscribe(listener: (state: ViewportState) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  /** Measures on the next frame; calls within one frame are merged. */
  request(source: string) {
    this.source ||= source
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      const from = this.source
      this.source = ''
      this.measure(from)
    })
  }
  private settle(source: string) {
    this.timers.forEach(clearTimeout)
    this.request(source)
    this.timers = settle.map((ms) =>
      setTimeout(() => {
        this.lock.resetZoom()
        this.hold()
        this.request(source + '+' + ms)
      }, ms),
    )
  }
  private hold() {
    if (this.iosChromeInset) this.lock.forcePin()
    else this.lock.pin()
  }
  private measure(source: string) {
    // A hidden tab or a page being swapped can report zero: keep the last size.
    if (!innerWidth || !innerHeight) return
    const root = document.documentElement,
      size = { width: innerWidth, height: innerHeight, screenWidth: screen.width, screenHeight: screen.height },
      frame = chromeFrame({ ...size, iosChromeInset: this.iosChromeInset }),
      hidden = hiddenSide({ ...size, iosChrome: this.iosChrome && !this.iosChromeInset })
    // Written before the boxes are read, so one pass is enough.
    root.style.setProperty('--vp-hidden-side', hidden + 'px')
    // The notch is on the left unless the phone is turned the other way.
    const notch = frame && (window as { orientation?: number }).orientation !== -90 ? frame.notch : 0
    for (const [name, value] of [['width', frame?.width], ['height', frame?.height], ['page-width', frame?.pageWidth], ['notch', notch || undefined]] as const)
      if (value) root.style.setProperty('--vp-' + name, value + 'px')
      else root.style.removeProperty('--vp-' + name)
    const shell = this.shell.getBoundingClientRect(),
      canvas = this.canvas.getBoundingClientRect()
    if (!shell.width || !shell.height || !canvas.width || !canvas.height) return
    // A pinch-zoomed page has a small visual viewport but the same layout.
    const vv = window.visualViewport,
      zoomed = !!vv && Math.abs(vv.scale - 1) > 0.01,
      w = Math.round(shell.width),
      h = Math.round(frame ? shell.height : Math.min(shell.height, zoomed || !vv ? innerHeight : vv.height))
    if (!w || !h) return
    const state: ViewportState = {
      containerWidth: w,
      containerHeight: h,
      canvasWidth: Math.round(canvas.width),
      canvasHeight: Math.round(canvas.height),
      visualViewportWidth: Math.round(vv?.width ?? innerWidth),
      visualViewportHeight: Math.round(vv?.height ?? innerHeight),
      devicePixelRatio: devicePixelRatio || 1,
      orientation: w > h ? 'landscape' : 'portrait',
      safeAreaInsets: safeArea(),
      layoutMode: layoutModeFor(w, h, this.coarse.matches),
      embedded: window.top !== window,
      fullscreen: !!document.fullscreenElement,
      hiddenSide: hidden,
      frame,
    }
    // Pinch zoom alone changes nothing the game draws.
    const key = JSON.stringify({ ...state, visualViewportWidth: 0, visualViewportHeight: 0 })
    this.state = state
    if (key === this.key) return
    this.key = key
    this.changes++
    this.lastChange = { source, at: Date.now() }
    root.dataset.layout = state.layoutMode
    this.listeners.forEach((listener) => listener(state))
  }
  dispose() {
    this.off.abort()
    this.observer.disconnect()
    this.pages.disconnect()
    this.lock.dispose()
    cancelAnimationFrame(this.frame)
    this.timers.forEach(clearTimeout)
    this.listeners.clear()
  }
}
