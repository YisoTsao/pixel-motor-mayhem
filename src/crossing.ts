import R from '@dimforge/rapier3d-compat'
import { heading, line, nearby, offsetAt, roadHeight, type CrossingLayout } from './track'
// A timed barrier across the main road (M03 lift bridge, M02 level crossing). The cycle is:
// open → 3 s warning → barriers drop once nobody is under them → the span
// acts (bridge lifts, train passes) once it is clear → barriers rise. The bypass is never
// closed, so the route is always reachable. Purely deterministic, stepped
// at the fixed 60 Hz physics rate, so bots and tests see the same timeline.

export type CrossingPhase = 'open' | 'warning' | 'closed'
export interface CrossingTiming {
  /** Seconds the road stays open each cycle. */
  open: number
  /** Warning before the barriers drop (TRACK_DESIGN: 3 s). */
  warning: number
  /** Seconds the span takes to rise, hold and come back down. */
  rise: number
  hold: number
  /** Open time already elapsed at the start of a race. */
  offset: number
}
export const bridgeTiming: CrossingTiming = { open: 24, warning: 3, rise: 2, hold: 4, offset: 6 }
/** M02 level crossing: the freight train takes 8 s to clear the road. */
export const railTiming: CrossingTiming = { open: 22, warning: 3, rise: 2.5, hold: 3, offset: 4 }

export class Crossing {
  phase: CrossingPhase = 'open'
  /** Seconds spent in the current phase. */
  t = 0
  /** 0 = span in place, 1 = fully raised. */
  raise = 0
  /** 0 = barriers up, 1 = down (visual). */
  boom = 0
  private acting = 0
  /** Completed closures since the race started. */
  cycles = 0
  /** 0→1 through the closed phase (train position, bridge timeline). */
  get progress() {
    const { rise, hold } = this.timing
    return this.phase === 'closed' ? Math.min(1, this.acting / (rise * 2 + hold)) : 0
  }
  readonly barriers: R.Collider[]
  constructor(
    readonly world: R.World,
    readonly layout: CrossingLayout,
    readonly timing: CrossingTiming,
    public onChange?: (c: Crossing) => void,
  ) {
    const [first, last] = layout.span
    this.barriers = [first - 1, last + 1].map((i) => {
      const p = line[i],
        a = heading(i)
      const c = world.createCollider(
        R.ColliderDesc.cuboid(9, 0.7, 0.3)
          .setTranslation(p.x, roadHeight(p.z, p.x) + 0.7, p.z)
          .setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }),
      )
      c.setEnabled(false)
      return c
    })
    this.reset()
  }
  reset() {
    this.phase = 'open'
    this.t = this.timing.offset
    this.raise = this.boom = this.acting = this.cycles = 0
    for (const b of this.barriers) b.setEnabled(false)
    this.onChange?.(this)
  }
  /** Barriers are solid: the main road is shut at the span. */
  get blocked() {
    return this.barriers.some((b) => b.isEnabled())
  }
  /** The road deck is down (dry) and drivable. */
  get deckDown() {
    return this.raise === 0
  }
  /** True when the road will be shut within `seconds`. */
  blockedWithin(seconds: number) {
    return this.phase !== 'open' || this.timing.open - this.t < seconds
  }
  /** Seconds until the warning starts (0 once it has). */
  get warningIn() {
    return this.phase === 'open' ? Math.max(0, this.timing.open - this.t) : 0
  }
  private onSpan(cars: readonly { x: number; z: number }[], from: number, to: number, margin = 9) {
    return cars.some(({ x, z }) => {
      const { index, distance } = nearby(x, z)
      return index >= from && index <= to && distance < margin && Math.abs(offsetAt(x, z, index)) < margin
    })
  }
  update(dt: number, cars: readonly { x: number; z: number }[]) {
    const [first, last] = this.layout.span
    this.t += dt
    if (this.phase === 'open') {
      if (this.t >= this.timing.open) {
        this.phase = 'warning'
        this.t = 0
      }
    } else if (this.phase === 'warning') {
      this.boom = Math.min(1, this.t / this.timing.warning)
      if (this.t >= this.timing.warning) {
        // Drop each barrier only when no car is under it.
        this.barriers.forEach((b, k) => {
          const i = k ? last + 1 : first - 1
          if (!b.isEnabled() && !this.onSpan(cars, i - 1, i + 1)) b.setEnabled(true)
        })
        if (this.blocked && this.barriers.every((b) => b.isEnabled())) {
          this.phase = 'closed'
          this.t = this.acting = 0
        }
      }
    } else {
      // Lift only once the span is empty; cars still on it drive off first.
      if (this.acting > 0 || !this.onSpan(cars, first, last)) this.acting += dt
      const { rise, hold } = this.timing
      const a = this.acting
      this.raise = a < rise ? a / rise : a < rise + hold ? 1 : Math.max(0, 1 - (a - rise - hold) / rise)
      if (a >= rise * 2 + hold) {
        this.raise = 0
        this.boom = 0
        for (const b of this.barriers) b.setEnabled(false)
        this.phase = 'open'
        this.t = 0
        this.cycles++
      }
    }
    this.onChange?.(this)
  }
}

/** The crossing of the loaded track, set by its scenery builder. */
export let activeCrossing: Crossing | undefined
export function setActiveCrossing(c: Crossing | undefined) {
  activeCrossing = c
}
