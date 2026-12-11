// Guardrails (2026-12-05, user: "all tracks need guardrails so cars cannot
// leave the road"). A steel W-beam on posts follows both sides of every
// course 11 m from the centreline (asphalt ±7, kerbs to 8.3, then run-off).
// On the left it swings out around the pit lanes. Since 2026-12-11 (user:
// every course is one road, no gaps to drive off it) it is unbroken: the M01
// shortcut and dirt links are closed, and on the inside of tight bends the
// rail moves in toward the kerb instead of stopping. It never crosses another
// part of the course. Colliders are low-friction so a car scrapes along the rail.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { box } from './scenery'
import {
  heading,
  line,
  nearby,
  offsetAt as sideOf,
  pitEntry,
  pitExit,
  pitOffset,
  roadHeight,
  trackPoint,
  hidden,
  sprint,
  widthScale,
} from './track'

/** Distance from the centreline to the rail, m. */
export const railOffset = 11

/** Rail distance at line index i: 11 m, or 3 m past the asphalt on M14's narrower road. */
export const railAt = (i: number) => (sprint ? 7 * widthScale(i) + 3 : railOffset)

/** Rail offset at line index i on one side (-1 left, +1 right). */
export function railOffsetAt(i: number, side: number) {
  const n = line.length
  // Inside a tight bend keep the rail short of the bend's centre.
  let bend = heading((i + 3) % n) - heading((i - 3 + n) % n)
  bend = Math.atan2(Math.sin(bend), Math.cos(bend))
  const arc = line[(i + 3) % n].distanceTo(line[(i - 3 + n) % n])
  const radius = Math.abs(bend) > 1e-3 ? arc / Math.abs(bend) : Infinity
  // heading grows to the right (+offset side) when bend > 0.
  const inner = (bend > 0 ? 1 : -1) === side
  const rail = railAt(i)
  // Never closer than 1.2 m past the kerb, so the inside stays closed too.
  const kerb = 7 * widthScale(i) + 1.3
  const reach = inner ? Math.max(kerb + 1.2, Math.min(rail, radius - 4)) : rail
  if (side < 0) return Math.min(-reach, pitOffset(i, 2) - 4.2)
  return reach
}

/**
 * Why a rail post at (x, z) for line index i cannot stand: 'hard' where the
 * rail must break (pit lanes, another stretch of the course), 'own' where it
 * only sits on the kerb of a neighbouring point of the same bend (a sharp
 * kink or the inside of a hairpin): that post is dropped and the rail runs
 * straight from the previous post to the next one, so the side stays closed.
 */
function blockedPost(x: number, z: number, i: number): 'hard' | 'own' | null {
  const near = nearby(x, z)
  const gap = Math.abs(near.index - i),
    apart = Math.min(gap, line.length - gap)
  if (near.index >= pitEntry - 2 && near.index <= pitExit + 2) {
    const side = sideOf(x, z, near.index)
    if (side <= 0 && side >= pitOffset(near.index, 2) - 2.8) return 'hard'
  }
  // Never on the drivable area: road, kerbs, run-off.
  if (near.distance < (sprint ? 7 * widthScale(near.index) + 2 : 9)) return apart <= 4 ? 'own' : 'hard'
  // Never run across or beside another stretch of the course.
  return near.distance < railAt(near.index) - 1.5 && apart > 12 ? 'hard' : null
}

/** One straight rail piece between two posts, for custom rail art (M11). */
export interface RailSegment {
  i: number
  side: number
  from: T.Vector3
  to: T.Vector3
  rotation: T.Euler
}
/**
 * Builds both rails under `art` and their colliders in `world`. With `draw`
 * the caller supplies the visuals and only the colliders are built here.
 */
export function guardrails(art: T.Object3D, world?: R.World, draw?: (segment: RailSegment) => void) {
  const n = line.length
  const segment = (i: number, side: number, p: T.Vector3, q: T.Vector3) => {
    const mx = (p.x + q.x) / 2,
      mz = (p.z + q.z) / 2
    const length = Math.hypot(q.x - p.x, q.z - p.z)
    const yaw = Math.atan2(q.x - p.x, q.z - p.z),
      y = roadHeight(mz, mx),
      rise = roadHeight(q.z, q.x) - roadHeight(p.z, p.x)
    const rotation = new T.Euler(-Math.atan2(rise, length), yaw, 0, 'YXZ')
    if (draw)
      draw({
        i,
        side,
        from: new T.Vector3(p.x, roadHeight(p.z, p.x), p.z),
        to: new T.Vector3(q.x, roadHeight(q.z, q.x), q.z),
        rotation,
      })
    else {
      const beam = box(art, '#b9c2c4', mx, y + 0.62, mz, 0.16, 0.34, length + 0.08)
      beam.rotation.copy(rotation)
      const stripe = box(art, i % 2 ? '#d94b3d' : '#f5e6c8', mx, y + 0.83, mz, 0.18, 0.07, length + 0.08)
      stripe.rotation.copy(beam.rotation)
      box(art, '#59636b', p.x, roadHeight(p.z, p.x) + 0.38, p.z, 0.14, 0.76, 0.14)
    }
    world?.createCollider(
      R.ColliderDesc.cuboid(0.15, 0.75, length / 2 + 0.05)
        .setTranslation(mx, y + 0.6, mz)
        .setRotation(new T.Quaternion().setFromEuler(rotation))
        .setFriction(0.05)
        .setRestitution(0.1),
    )
  }
  for (const side of [-1, 1]) {
    // Start the walk at a post that can stand, so the loop closes on itself.
    let start = 0
    while (start < n && (hidden(start) || blockedPost(...xz(trackPoint(start, railOffsetAt(start, side))), start))) start++
    if (start === n) continue
    let last: { p: T.Vector3; i: number } | null = null
    for (let step = 0; step <= n; step++) {
      const i = (start + step) % n
      if (hidden(i)) {
        last = null
        continue
      }
      const p = trackPoint(i, railOffsetAt(i, side))
      const post = blockedPost(p.x, p.z, i)
      if (post === 'hard') {
        last = null
        continue
      }
      if (post === 'own') continue
      if (!last) {
        last = { p, i }
        continue
      }
      // Posts closer than a metre merge into the next piece.
      const length = Math.hypot(p.x - last.p.x, p.z - last.p.z)
      if (length < 1 && step < n) continue
      const mid = blockedPost((p.x + last.p.x) / 2, (p.z + last.p.z) / 2, i)
      if (mid !== 'hard' && length <= 24) segment(last.i, side, last.p, p)
      last = { p, i }
    }
  }
}
const xz = (p: T.Vector3) => [p.x, p.z] as const
