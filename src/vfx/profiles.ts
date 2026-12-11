// Racing VFX profiles (docs/vfx/RACING_VFX_SPEC.md §5, §8). Visual only:
// nothing here is read by physics, the AI or the economy.
import type { Part } from '../parts'
import type { TierName } from '../quality'

/** Nitro flame looks from the spec table. Colours only; never a game stat. */
export interface NitroProfile {
  id: 'standard' | 'enhanced' | 'performance' | 'racing' | 'hyper'
  /** Main layer colour. */
  main: string
  /** Outer tongues. */
  outer: string
  /** Relative flame length. */
  length: number
  /** Mask atlas to use (short / medium / long outline). */
  shape: 'short' | 'medium' | 'long'
}
export const nitroProfiles: Record<NitroProfile['id'], NitroProfile> = {
  standard: { id: 'standard', main: '#368CFF', outer: '#1747D8', length: 1.0, shape: 'short' },
  enhanced: { id: 'enhanced', main: '#25E8FF', outer: '#147CFF', length: 1.2, shape: 'medium' },
  performance: {
    id: 'performance',
    main: '#C34DFF',
    outer: '#FF45A8',
    length: 1.4,
    shape: 'medium',
  },
  racing: { id: 'racing', main: '#FFAB35', outer: '#FF5622', length: 1.5, shape: 'long' },
  hyper: { id: 'hyper', main: '#49DFFF', outer: '#E74AFF', length: 1.7, shape: 'long' },
}
/**
 * The game has four real nitro parts (parts.ts, slot 'nitro'). Each maps to
 * one look; the spec's fifth look (hyper) has no part and stays unused
 * until one exists. Unknown ids fall back to standard.
 *   N01 Stock bottle  -> standard     (blue short flame)
 *   N02 Big bottle    -> enhanced     (cyan, a little longer: lasts longer)
 *   N03 Hot nitrous   -> racing       (orange-gold: "harder kick, burns quicker")
 *   N04 Twin bottles  -> performance  (purple / pink two-layer: two bottles)
 */
export const nitroPartProfile: Partial<Record<Part, NitroProfile['id']>> = {
  N01: 'standard',
  N02: 'enhanced',
  N03: 'racing',
  N04: 'performance',
}
export const nitroProfileFor = (part: Part | undefined) =>
  nitroProfiles[(part && nitroPartProfile[part]) || 'standard']

/** VFXQualityProfile: live budgets for the whole field (spec §8). */
export interface VFXQualityProfile {
  name: 'low' | 'medium' | 'high'
  smoke: number
  sparks: number
  skidSegments: number
  /** Bots farther than this from the camera emit nothing, m. */
  aiDistance: number
  /** Smoke emission scale. */
  smokeRate: number
}
export const vfxQuality: Record<VFXQualityProfile['name'], VFXQualityProfile> = {
  low: { name: 'low', smoke: 48, sparks: 64, skidSegments: 1024, aiDistance: 35, smokeRate: 0.55 },
  medium: {
    name: 'medium',
    smoke: 96,
    sparks: 128,
    skidSegments: 2048,
    aiDistance: 60,
    smokeRate: 0.8,
  },
  high: {
    name: 'high',
    smoke: 192,
    sparks: 256,
    skidSegments: 4096,
    aiDistance: 100,
    smokeRate: 1,
  },
}
/** Picture tier (quality.ts) -> VFX budget. */
export const vfxQualityFor = (tier: TierName): VFXQualityProfile =>
  tier === 'high' ? vfxQuality.high : tier === 'standard' ? vfxQuality.medium : vfxQuality.low
