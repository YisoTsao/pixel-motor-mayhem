// Picture tiers and the automatic downgrade used when Settings → Pixel
// resolution is "Device default". Tiers only change presentation (render
// size, shadows, post pass, particle density), never physics or the race.

export type TierName = 'high' | 'standard' | 'low' | 'minimal'
export interface Tier {
  name: TierName
  /** Render height in pixels at 16:9 for the pixel picture. */
  height: number
  /** Render height cap for the hybrid (smooth) picture. */
  smoothHeight: number
  /** MSAA samples for the hybrid picture; 0 skips anti-aliasing. */
  samples: number
  /** Shadow map size; 0 turns real shadows off (blob shadows stay). */
  shadow: number
  outlines: boolean
  /** Particle emission scale. */
  density: number
}
export const tiers: Tier[] = [
  { name: 'high', height: 540, smoothHeight: 1080, samples: 4, shadow: 2048, outlines: true, density: 1 },
  { name: 'standard', height: 360, smoothHeight: 720, samples: 4, shadow: 1024, outlines: true, density: 1 },
  { name: 'low', height: 270, smoothHeight: 540, samples: 0, shadow: 0, outlines: true, density: 0.5 },
  { name: 'minimal', height: 216, smoothHeight: 432, samples: 0, shadow: 0, outlines: false, density: 0.3 },
]
export const tier = (name: TierName) => tiers.find((t) => t.name === name)!

/**
 * Steps down one tier when frames stay slow, and never steps back up in the
 * same session, so the picture does not flicker between settings.
 * Mobile targets a steady 30 fps (33.3 ms), desktop 60 fps (16.7 ms).
 */
export class AutoQuality {
  index: number
  private sum = 0
  private count = 0
  private slowWindows = 0
  private settle = 0
  /** Reasons for each downgrade, for telemetry. */
  readonly log: { from: TierName; to: TierName; averageMs: number }[] = []
  constructor(
    start: TierName,
    readonly budgetMs: number,
    readonly windowSeconds = 2,
  ) {
    this.index = tiers.findIndex((t) => t.name === start)
  }
  get current() {
    return tiers[this.index]
  }
  /**
   * Feeds one rendered frame. Only frames while driving count. Returns true
   * when the tier changed.
   */
  sample(frameMs: number, driving: boolean) {
    if (!driving || frameMs <= 0 || frameMs > 250) return false
    // Skip the first second after a change while buffers resize.
    if (this.settle > 0) {
      this.settle -= frameMs / 1000
      return false
    }
    this.sum += frameMs
    this.count++
    if (this.sum < this.windowSeconds * 1000) return false
    const average = this.sum / this.count
    this.sum = this.count = 0
    // 25% over budget for two windows in a row.
    this.slowWindows = average > this.budgetMs * 1.25 ? this.slowWindows + 1 : 0
    if (this.slowWindows < 2 || this.index >= tiers.length - 1) return false
    const from = this.current.name
    this.index++
    this.slowWindows = 0
    this.settle = 1
    this.log.push({ from, to: this.current.name, averageMs: +average.toFixed(1) })
    return true
  }
}
