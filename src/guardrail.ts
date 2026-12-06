// Guardrails (2026-12-05, user: "all tracks need guardrails so cars cannot
// leave the road"). A steel W-beam on posts follows both sides of every
// course 11 m from the centreline (asphalt ±7, kerbs to 8.3, then run-off).
// On the left it swings out around the pit lanes. It opens where a legal
// route leaves the road (shortcuts, crossing bypasses, M01 dirt links), at
// the M02 level crossing and the M03 inlet, and never crosses another part
// of the course. Colliders are low-friction so a car scrapes along the rail.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { box } from './scenery'
import {
  branchProjection,
  canal,
  crossing,
  dirtLinks,
  heading,
  line,
  motorville,
  mountain,
  nearby,
  offsetAt as sideOf,
  pitEntry,
  pitExit,
  pitOffset,
  polyProjection,
  railX,
  roadHeight,
  seabreeze,
  trackPoint,
} from './track'

/** Distance from the centreline to the rail, m. */
export const railOffset = 11

/** Rail offset at line index i on one side (-1 left, +1 right). */
function offsetAt(i: number, side: number) {
  const n = line.length
  // Inside a tight bend keep the rail short of the bend's centre.
  let bend = heading((i + 3) % n) - heading((i - 3 + n) % n)
  bend = Math.atan2(Math.sin(bend), Math.cos(bend))
  const arc = line[(i + 3) % n].distanceTo(line[(i - 3 + n) % n])
  const radius = Math.abs(bend) > 1e-3 ? arc / Math.abs(bend) : Infinity
  // heading grows to the right (+offset side) when bend > 0.
  const inner = (bend > 0 ? 1 : -1) === side
  const reach = inner ? Math.min(railOffset, radius - 4) : railOffset
  if (side < 0) return Math.min(-reach, pitOffset(i, 2) - 4.2)
  return reach
}

function opening(x: number, z: number, i: number) {
  if (crossing) {
    // Wider mouths where the bypass leaves and rejoins, so a car exiting it
    // a little wide still lands inside the rails.
    const q = polyProjection(crossing.bypass, x, z),
      mouth = Math.min(q.along, q.total - q.along) < 40
    if (q.distance < (mouth ? 16 : 9)) return true
  }
  if (motorville) {
    if (branchProjection(x, z).distance < 8) return true
    for (const [idx, bx, bz] of dirtLinks) {
      const a = line[idx],
        dx = bx - a.x,
        dz = bz - a.z,
        t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
      if (Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < 7) return true
    }
  }
  if (mountain && Math.abs(x - railX) < 7) return true
  if (seabreeze && Math.abs(x - canal.x) < canal.half + 4 && z > canal.south - 4) return true
  // Never on the drivable area: road, kerbs, run-off or the pit lanes (the
  // inside of a tight hairpin and a pit lane round a bend stay unrailed).
  const near = nearby(x, z)
  if (near.distance < 9) return true
  if (near.index >= pitEntry - 2 && near.index <= pitExit + 2) {
    const side = sideOf(x, z, near.index)
    if (side <= 0 && side >= pitOffset(near.index, 2) - 2.8) return true
  }
  // Never run across or beside another stretch of the course.
  const gap = Math.abs(near.index - i),
    apart = Math.min(gap, line.length - gap)
  return near.distance < railOffset - 1.5 && apart > 12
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
  for (const side of [-1, 1])
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const p = trackPoint(i, offsetAt(i, side)),
        q = trackPoint(j, offsetAt(j, side))
      const mx = (p.x + q.x) / 2,
        mz = (p.z + q.z) / 2
      if (opening(mx, mz, i) || opening(p.x, p.z, i) || opening(q.x, q.z, j)) continue
      const length = Math.hypot(q.x - p.x, q.z - p.z)
      if (length < 0.2 || length > 20) continue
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
}
