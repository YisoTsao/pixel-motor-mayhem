/**
 * Edge-to-edge on phone browsers in landscape (2026-12-15).
 *
 * CSS alone cannot fill the side next to the notch / camera in every
 * browser, because some browsers keep the page itself out of that strip:
 *
 * - Chrome on iOS lays its web view inside the safe area unless the page
 *   reports viewport-fit=cover. Its injected script (chromium
 *   ios/web/js_features/fullscreen/resources/fullscreen.ts) reads the
 *   viewport meta only on window "load" and then on <head> mutations, so a
 *   missed report leaves a grey strip beside the notch. Re-writing the meta
 *   after load and after each rotation makes the report again.
 *   Newer versions (side App Bar in landscape, seen 2026-12) inset the web view
 *   by the notch even with cover, so the grey strip stays there whatever the
 *   page does; see docs/redesign-v4/VIEWPORT_ROOT_CAUSE_V43.md.
 * - Chrome (and other Chromium browsers) on Android letterbox the display
 *   cutout in landscape unless the page is fullscreen; viewport-fit=cover
 *   only takes effect in fullscreen there. A tap in landscape enters
 *   fullscreen (a user gesture is required). If the player leaves it,
 *   nothing asks again until the next turn to landscape.
 * - Safari on iOS already honours viewport-fit=cover; style.css extends the
 *   canvas into the safe-area edges.
 *
 * CrazyGames forbids in-game fullscreen requests and runs the game in an
 * iframe, where none of this applies.
 */
import { platform } from './platform'

const landscape = matchMedia('(orientation: landscape)')
const coarse = matchMedia('(pointer: coarse)')

function reportCover() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  if (!meta) return
  const content = meta.getAttribute('content') ?? ''
  const cover = content.includes('viewport-fit=cover') ? content : content + ',viewport-fit=cover'
  // Any attribute write is a mutation record, even with the same value.
  meta.setAttribute('content', cover)
}

export function installFullBleed() {
  if (platform.crazyGamesBuild || window.top !== window) return
  const ua = navigator.userAgent
  const iosChrome = /CriOS\//.test(ua)
  const android = /Android/i.test(ua)
  if (iosChrome) {
    const again = () => setTimeout(reportCover, 300)
    if (document.readyState === 'complete') again()
    else addEventListener('load', again, { once: true })
    landscape.addEventListener('change', again)
    addEventListener('pageshow', again)
  }
  if (android && coarse.matches && document.fullscreenEnabled) {
    // Asks once per turn to landscape; leaving fullscreen is respected.
    let asked = false
    landscape.addEventListener('change', () => {
      if (!landscape.matches) asked = false
    })
    addEventListener(
      'pointerup',
      () => {
        if (asked || !landscape.matches || document.fullscreenElement) return
        asked = true
        document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
      },
      { capture: true, passive: true },
    )
  }
}
