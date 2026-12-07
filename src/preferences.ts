import { platform } from './platform'
import type { LangSetting } from './i18n'
import { hudScales, uiScales, type HudScale, type UiScale } from './uiDensity'
export interface Preferences {
  sound: boolean
  music: boolean
  effects: boolean
  /** Ink outlines and colour grade post pass. */
  outlines: boolean
  /** Pixel Comic art style (cel shading, ink, comic cards). */
  comic: boolean
  autoThrottle: boolean
  quality: 'auto' | 'low' | 'standard' | 'high'
  language: LangSetting
  /** Menu text and spacing size (Compact Mobile UI V4.0). */
  uiScale: UiScale
  /** Race HUD size; separate from the menus and from the touch controls. */
  hudScale: HudScale
}
export const defaults: Preferences = {
  sound: true,
  music: true,
  effects: true,
  outlines: true,
  comic: true,
  autoThrottle: false,
  quality: 'auto',
  language: 'auto',
  uiScale: 'auto',
  hudScale: 'auto',
}
export function readPrefs(): Preferences {
  const result = { ...defaults }
  try {
    const value = JSON.parse(platform.storage.getItem('pmm.settings') ?? '{}')
    for (const key of ['sound', 'music', 'effects', 'outlines', 'comic', 'autoThrottle'] as const)
      if (typeof value[key] === 'boolean') result[key] = value[key]
    if (['low', 'standard', 'high'].includes(value.quality)) result.quality = value.quality
    if (['en', 'zh-TW'].includes(value.language)) result.language = value.language
    if (uiScales.includes(value.uiScale)) result.uiScale = value.uiScale
    if (hudScales.includes(value.hudScale)) result.hudScale = value.hudScale
  } catch {
    /* Default settings remain usable with blocked or malformed storage. */
  }
  return result
}
export function storePrefs(p: Preferences) {
  try {
    platform.storage.setItem('pmm.settings', JSON.stringify(p))
    return true
  } catch {
    return false
  }
}
