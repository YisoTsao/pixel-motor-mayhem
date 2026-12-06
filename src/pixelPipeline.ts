import type { PixelPost } from './post'
// PixelRenderPipeline presets (docs/PIXEL_RENDERING_SPEC.md). The scene is
// drawn once into a low-resolution target (PixelPost), then upscaled with
// nearest filtering by the canvas CSS (image-rendering: pixelated). The HUD
// is DOM at native resolution and never passes through the target.
//
//   retro   320 x 180  chunky, ink off by default (lines would be 1/3 of a car)
//   comic   640 x 360  the default art target: cel bands + 1 px ink
//   hd      960 x 540  sharper pixels for large desktop screens
//
// Heights are for 16:9; other aspect ratios keep the row count and widen or
// narrow the column count, so pixels stay square on every screen.
export type PixelModeName = 'retro' | 'comic' | 'hd'
export interface PixelMode {
  label: string
  height: number
  outlines: boolean
  outlineWidth: number
}
export const pixelModes: Record<PixelModeName, PixelMode> = {
  retro: { label: 'Retro', height: 180, outlines: false, outlineWidth: 1 },
  comic: { label: 'Pixel Comic', height: 360, outlines: true, outlineWidth: 1 },
  hd: { label: 'HD', height: 540, outlines: true, outlineWidth: 1 },
}
/** Render-target size for a screen: square pixels, `height` rows at most. */
export function targetSize(mode: PixelMode, width: number, height: number) {
  const s = Math.min(1, mode.height / height)
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) }
}
/** Applies a preset's ink settings to the post pass. */
export function applyPixelMode(post: PixelPost, mode: PixelMode) {
  post.enabled = true
  post.outlineWidth = mode.outlines ? mode.outlineWidth : 0
}
