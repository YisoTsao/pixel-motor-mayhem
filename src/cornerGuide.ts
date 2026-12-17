// Corner guide (2026-12-17): a HUD sign that names the next bend before the
// player reaches it (left / right, how sharp, how far). Built once per track
// from the centreline; looked up each HUD refresh from the player's line
// index. Pure data, no DOM, so it is testable in Node.

export type Side = 'left' | 'right'
export interface Corner {
  /** First and last centreline index of the bend (end may wrap past 0). */
  start: number
  end: number
  /** Signed total heading change, rad (positive = left). */
  turn: number
  side: Side
  /** Tightest radius along the bend, m (smoothed centreline). */
  radius: number
  /** 1 gentle, 2 medium, 3 sharp / hairpin. */
  level: 1 | 2 | 3
}
export interface CornerCall {
  corner: Corner
  /** Metres to the corner's entry (0 once inside it). */
  distance: number
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Thresholds, tuned on M01 and the long touge courses. */
export const guide = {
  /** Heading change per metre (rad/m) that counts as "in a bend". */
  bendRate: 0.006,
  /** A bend must turn at least this much in total (rad, 22°) to be called. */
  minTurn: (22 * Math.PI) / 180,
  /** Straight gaps shorter than this (m) join two bends into one. */
  joinGap: 14,
  /** Level by the tightest radius (m): 2 below 55 m, 3 (hairpin) below 26 m. */
  medium: 55,
  sharp: 26,
  /** Bends turning less than 40° stay level 1 however tight. */
  smallTurn: (40 * Math.PI) / 180,
}

/**
 * Finds the bends of a closed (or sprint) centreline. `headings[i]` is the
 * direction from point i to i+1 (atan2(dx, dz)); `spacing` metres between
 * points; `skip(i)` marks points that are not raced (sprint return).
 */
export function findCorners(headings: readonly number[], spacing: number, skip: (i: number) => boolean = () => false): Corner[] {
  const n = headings.length
  if (n < 8) return []
  // Smoothed signed heading change per point over ±span points.
  const span = Math.max(2, Math.round(10 / spacing))
  const rate = headings.map((_, i) => {
    const d = wrapAngle(headings[(i + span) % n] - headings[(i - span + n) % n])
    return d / (2 * span * spacing)
  })
  const inBend = (i: number, sign: number) => !skip(i) && rate[i] * sign > guide.bendRate
  // Start the scan on a straight point so a bend across index 0 stays whole.
  let origin = rate.findIndex((r, i) => Math.abs(r) <= guide.bendRate || skip(i))
  if (origin < 0) origin = 0
  const gapPoints = Math.max(1, Math.round(guide.joinGap / spacing))
  const corners: Corner[] = []
  let m = 0
  while (m < n) {
    const i = (origin + m) % n
    const sign = Math.sign(rate[i])
    if (!sign || !inBend(i, sign)) {
      m++
      continue
    }
    // Extend while the same direction continues, bridging short straights.
    let last = m,
      k = m + 1
    while (k < n) {
      const j = (origin + k) % n
      if (inBend(j, sign)) last = k
      else if (k - last > gapPoints || skip(j) || rate[j] * sign < -guide.bendRate) break
      k++
    }
    let turn = 0,
      peak = 0
    for (let q = m; q <= last; q++) {
      const r = rate[(origin + q) % n]
      turn += r * spacing
      peak = Math.max(peak, Math.abs(r))
    }
    if (Math.abs(turn) >= guide.minTurn) {
      const radius = 1 / peak
      corners.push({
        start: i,
        end: (origin + last) % n,
        turn,
        side: turn > 0 ? 'left' : 'right',
        radius,
        level: Math.abs(turn) < guide.smallTurn ? 1 : radius < guide.sharp ? 3 : radius < guide.medium ? 2 : 1,
      })
    }
    m = last + 1
  }
  return corners
}

/**
 * The bend to show at line index `index`: the one the car is in (until its
 * apex) or the next one starting within `lookahead` metres.
 */
export function nextCorner(corners: readonly Corner[], n: number, spacing: number, index: number, lookahead: number): CornerCall | null {
  let best: CornerCall | null = null
  for (const c of corners) {
    const length = ((c.end - c.start + n) % n) + 1
    const into = (index - c.start + n) % n
    // Inside the first half of the bend: keep showing it.
    if (into < length && into <= length / 2) return { corner: c, distance: 0 }
    const ahead = ((c.start - index + n) % n) * spacing
    if (ahead <= lookahead && (!best || ahead < best.distance)) best = { corner: c, distance: ahead }
  }
  return best
}

/** How far ahead (m) to call a bend: about 2.6 s at the current speed, 45–150 m. */
export const lookaheadFor = (speed: number) => Math.min(150, Math.max(45, Math.abs(speed) * 2.6))
