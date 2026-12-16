/**
 * Responsive UI density (Compact Mobile UI V4.0, 2026-12-07).
 *
 * Picks one of three densities from the usable viewport (visual viewport
 * minus the safe-area insets), its orientation and its height, never from
 * width alone:
 *   - ultra:       landscape with a usable height of 540 px or less (phones
 *                  held sideways, browser toolbars showing)
 *   - compact:     portrait up to 900 px wide (phones, small tablets)
 *   - comfortable: everything else (desktop, large tablets)
 *
 * The result is written to <html data-density> and <html data-orient>; the
 * design tokens in src/density.css hang off those attributes. The player's UI
 * size setting multiplies the type and spacing tokens through --ui-scale and
 * the race HUD layout through --hud-scale. Neither touches the WebGL canvas,
 * the camera or the physics: the renderer is sized from innerWidth and
 * innerHeight in main.ts and the quality tier alone. Touch-target tokens never
 * drop below 44 CSS px whatever the scale.
 * See docs/COMPACT_UI_SPEC.md.
 */
export type Density = 'comfortable' | 'compact' | 'ultra'
export type UiScale = 'auto' | 'small' | 'compact' | 'standard' | 'large'
export type HudScale = 'auto' | 'small' | 'standard' | 'large'

export const uiScales: readonly UiScale[] = ['auto', 'small', 'compact', 'standard', 'large']
export const hudScales: readonly HudScale[] = ['auto', 'small', 'standard', 'large']

/** Type and spacing multiplier per UI size. `auto` depends on the density. */
const scaleFor: Record<Exclude<UiScale, 'auto'>, number> = {
  small: 0.88,
  compact: 0.94,
  standard: 1,
  large: 1.1,
}
const autoScale: Record<Density, number> = { comfortable: 1, compact: 1, ultra: 1 }
const hudFor: Record<Exclude<HudScale, 'auto'>, number> = { small: 0.82, standard: 1, large: 1.15 }
const autoHud: Record<Density, number> = { comfortable: 1, compact: 0.86, ultra: 0.9 }

export interface Viewport {
  width: number
  height: number
  /** Safe-area insets in CSS px. */
  inset: { top: number; right: number; bottom: number; left: number }
}

/** Density for a viewport: orientation and usable height first, then width. */
export function densityFor(v: Viewport): Density {
  const w = v.width - v.inset.left - v.inset.right,
    h = v.height - v.inset.top - v.inset.bottom
  const landscape = v.width > v.height
  if (landscape && h <= 540) return 'ultra'
  if (!landscape && w <= 900) return 'compact'
  // Square-ish small windows (split screen) read better compact too.
  if (Math.min(w, h) <= 480) return 'compact'
  return 'comfortable'
}

export function uiScaleValue(setting: UiScale, density: Density) {
  return setting === 'auto' ? autoScale[density] : scaleFor[setting]
}
export function hudScaleValue(setting: HudScale, density: Density) {
  return setting === 'auto' ? autoHud[density] : hudFor[setting]
}

/**
 * Size of the menu panels (CSS zoom, --df-zoom). Panels are drawn for a
 * 390-wide phone or a 1440x860 window; a portrait tablet or a large monitor
 * has room to spare, so type, keys and spacing grow together there. The 3D
 * stage, the race HUD and phones are never scaled.
 */
export function panelZoom(v: Viewport, setting: UiScale, touch: boolean) {
  const w = v.width - v.inset.left - v.inset.right,
    h = v.height - v.inset.top - v.inset.bottom
  const landscape = v.width > v.height
  if (landscape ? h <= 500 : w < 600) return 1
  const room = landscape ? Math.min(w / 1440, h / 860, 1.7) : Math.min(w / 600, h / 870, 1.45)
  const zoom = Math.max(1, room) * (setting === 'auto' ? 1 : scaleFor[setting])
  // Keys are 44 px at 1: touch screens never go below that.
  return Math.round(Math.max(touch ? 1 : 0.88, zoom) * 100) / 100
}

let probe: HTMLElement | undefined
/** Safe-area insets as the browser resolves env(safe-area-inset-*). */
function safeArea() {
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

/** Current viewport: the visual viewport where the browser has one. */
export function currentViewport(): Viewport {
  const vv = window.visualViewport
  return {
    width: Math.round(vv?.width ?? innerWidth),
    height: Math.round(vv?.height ?? innerHeight),
    inset: safeArea(),
  }
}

/**
 * Writes the density, orientation and scale variables to <html>. Call on
 * start, on every viewport change (resize, rotation, toolbar slide,
 * fullscreen) and when the UI size settings change. Returns the density.
 */
export function applyDensity(ui: UiScale, hud: HudScale): Density {
  const v = currentViewport(),
    density = densityFor(v),
    root = document.documentElement
  root.dataset.density = density
  root.dataset.orient = v.width > v.height ? 'landscape' : 'portrait'
  root.dataset.uiScale = ui
  root.style.setProperty('--app-height', v.height + 'px')
  root.style.setProperty('--app-width', v.width + 'px')
  root.style.setProperty('--ui-scale', String(uiScaleValue(ui, density)))
  root.style.setProperty('--df-zoom', String(panelZoom(v, ui, matchMedia('(pointer: coarse)').matches)))
  root.style.setProperty('--hud-scale', String(hudScaleValue(hud, density)))
  return density
}
