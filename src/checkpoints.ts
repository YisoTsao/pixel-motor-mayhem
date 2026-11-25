import { line, heading, trackPoint } from './track'
import type { Entry } from './race'
import { dt } from './physics'

// Checkpoints stay on the continuous asphalt centreline. Short seeded hops are
// reachable at normal driving speed during the twelve-second scoring window.
export class CheckpointRush {
  remaining = 180
  window = 12
  index = 20
  next: number
  cycle = 1
  done = false
  scores: number[]
  achievedAt: number[]
  private arrivals = new Set<number>()
  private previous: number[]
  constructor(
    private seed: number,
    count: number,
  ) {
    this.scores = Array(count).fill(0)
    this.achievedAt = Array(count).fill(Infinity)
    this.previous = Array(count).fill(NaN)
    this.next = this.choose(this.index)
  }
  private choose(start: number) {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return (start + 18 + (this.seed % 17)) % line.length
  }
  tick(entries: Entry[]) {
    if (this.done) return
    this.remaining = Math.max(0, this.remaining - dt)
    this.window -= dt
    const target = line[this.index],
      a = heading(this.index),
      fx = Math.sin(a),
      fz = Math.cos(a)
    const crossed: { i: number; fraction: number }[] = []
    entries.forEach((entry, i) => {
      const p = entry.car.body.translation(),
        dx = p.x - target.x,
        dz = p.z - target.z
      const along = dx * fx + dz * fz,
        last = this.previous[i]
      if (
        !this.arrivals.has(i) &&
        entry.car.freeze === 0 &&
        last < 0 &&
        along >= 0 &&
        along - last < 3 &&
        Math.abs(dx * fz - dz * fx) <= 7 &&
        Math.abs(p.y - 0.6) < 3
      )
        crossed.push({ i, fraction: -last / (along - last) })
      this.previous[i] = along
    })
    for (const { i, fraction } of crossed.sort((a, b) => a.fraction - b.fraction || a.i - b.i)) {
      if (this.arrivals.size === 3) break
      this.scores[i] += [5, 3, 1][this.arrivals.size]
      this.arrivals.add(i)
      this.achievedAt[i] = 180 - this.remaining - (1 - fraction) * dt
    }
    if (this.remaining < 1e-8) {
      this.done = true
      return
    }
    if (this.window < 1e-8 || this.arrivals.size === 3) {
      this.index = this.next
      this.next = this.choose(this.index)
      this.cycle++
      this.arrivals.clear()
      this.previous.fill(NaN)
      this.window = 12
    }
  }
  drive(e: Entry) {
    const aim = (e.index + Math.floor(4 + Math.max(0, e.car.speed) * 0.24)) % line.length
    const target = trackPoint(aim, Math.max(-2.6, Math.min(2.6, e.lane)))
    const p = e.car.body.translation()
    return e.steerToward(Math.atan2(target.x - p.x, target.z - p.z))
  }
  order(entries: Entry[]) {
    const toTarget = (i: number) => (this.index - entries[i].index + line.length) % line.length
    return entries
      .map((_, i) => i)
      .sort(
        (a, b) =>
          this.scores[b] - this.scores[a] ||
          this.achievedAt[a] - this.achievedAt[b] ||
          toTarget(a) - toTarget(b) ||
          a - b,
      )
  }
}
