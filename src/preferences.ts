import { platform } from './platform'
import type { LangSetting } from './i18n'
import { hudScales, uiScales, type HudScale, type UiScale } from './uiDensity'
export interface Preferences {
  /** Sound effects volume, 0–1 (0 is off). Replaced the on/off switch 2026-12-18. */
  soundVolume: number
  /** Music volume, 0–1 (0 is off). */
  musicVolume: number
  effects: boolean
  /** Ink outlines and colour grade post pass. */
  outlines: boolean
  /** Pixel Comic art style (cel shading, ink, comic cards). */
  comic: boolean
  /**
   * Low-resolution pixel picture (the pre-2026-12-09 look). Off by default:
   * the hybrid style renders at device resolution with soft cel bands.
   */
  pixel: boolean
  /** Touch steering: analog stick or the older left/right arrow pads. */
  touchSteer: 'joystick' | 'buttons'
  /** Fixed stick base, or a base that appears where the thumb lands. */
  stickType: 'fixed' | 'floating'
  /** Analog steering gain, 0.6–1.6. */
  steerSensitivity: number
  /** Touch control scale, 0.8–1.3 (separate from any UI scale). */
  touchScale: number
  /** Touch control opacity, 0.35–1. */
  touchOpacity: number
  /** Trim analog lock at high speed for steadier straights. */
  steerAssist: boolean
  /** Race HUD sign naming the next bend (left / right, sharpness, distance). */
  cornerGuide: boolean
  quality: 'auto' | 'low' | 'standard' | 'high'
  language: LangSetting
  /** Menu text and spacing size (Compact Mobile UI V4.0). */
  uiScale: UiScale
  /** Race HUD size; separate from the menus and from the touch controls. */
  hudScale: HudScale
}
export const defaults: Preferences = {
  soundVolume: 1,
  musicVolume: 1,
  effects: true,
  outlines: true,
  comic: true,
  pixel: false,
  touchSteer: 'joystick',
  stickType: 'floating',
  steerSensitivity: 1,
  touchScale: 1,
  touchOpacity: 0.8,
  steerAssist: true,
  cornerGuide: true,
  // Highest picture by default (2026-12-19, user). 'Device default' (auto,
  // steps down when frames are slow) stays one pick away in Settings.
  quality: 'high',
  // English first (2026-12-18); 'auto' follows the browser or CrazyGames locale.
  language: 'en',
  uiScale: 'auto',
  hudScale: 'auto',
}
export function readPrefs(): Preferences {
  const result = { ...defaults }
  try {
    const value = JSON.parse(platform.storage.getItem('pmm.settings') ?? '{}')
    // Settings saved before the volume sliders kept on/off switches.
    if (value.sound === false) result.soundVolume = 0
    if (value.music === false) result.musicVolume = 0
    for (const key of ['soundVolume', 'musicVolume'] as const)
      if (typeof value[key] === 'number' && Number.isFinite(value[key])) result[key] = Math.min(1, Math.max(0, value[key]))
    for (const key of ['effects', 'outlines', 'comic', 'pixel', 'cornerGuide'] as const)
      if (typeof value[key] === 'boolean') result[key] = value[key]
    if (['low', 'standard', 'high'].includes(value.quality)) result.quality = value.quality
    // Settings saved before 'high' became the default stored 'auto' without a
    // choice; only an 'auto' picked since then (qualityV 2) is kept.
    if (value.quality === 'auto' && value.qualityV === 2) result.quality = 'auto'
    if (['en', 'zh-TW'].includes(value.language)) result.language = value.language
    // Settings saved before English became the default stored 'auto' without
    // a choice; only an 'auto' picked since then (langV 2) is kept.
    if (value.language === 'auto' && value.langV === 2) result.language = 'auto'
    readControls(value, result)
    if (uiScales.includes(value.uiScale)) result.uiScale = value.uiScale
    if (hudScales.includes(value.hudScale)) result.hudScale = value.hudScale
  } catch {
    /* Default settings remain usable with blocked or malformed storage. */
  }
  return result
}
export function storePrefs(p: Preferences) {
  try {
    platform.storage.setItem('pmm.settings', JSON.stringify({ ...p, langV: 2, qualityV: 2 }))
    return platform.storage.level !== 'none'
  } catch {
    return false
  }
}

/** Control fields of defaults, for the Settings "reset controls" button. */
export const controlKeys = ['touchSteer', 'stickType', 'steerSensitivity', 'touchScale', 'touchOpacity', 'steerAssist'] as const
const ranges = { steerSensitivity: [0.6, 1.6], touchScale: [0.8, 1.3], touchOpacity: [0.35, 1] } as const
export function readControls(value: Record<string, unknown>, result: Preferences) {
  if (typeof value.steerAssist === 'boolean') result.steerAssist = value.steerAssist
  if (value.touchSteer === 'joystick' || value.touchSteer === 'buttons') result.touchSteer = value.touchSteer
  if (value.stickType === 'fixed' || value.stickType === 'floating') result.stickType = value.stickType
  for (const key of Object.keys(ranges) as (keyof typeof ranges)[]) {
    const n = value[key]
    if (typeof n === 'number' && Number.isFinite(n)) result[key] = Math.min(ranges[key][1], Math.max(ranges[key][0], n))
  }
}
