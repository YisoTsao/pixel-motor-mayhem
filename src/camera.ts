// Camera rig: chase, isometric and first-person views of one shared world.
// Cameras only read the car's state; they never write back to physics.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import type { Car } from './physics'
import { pastBarriers, railOffsetAt } from './guardrail'
import { heading, nearby, offsetAt } from './track'
import type { CockpitView } from './vehicles'

export const View = { Chase: 0, Isometric: 1, Cockpit: 2 } as const
export type View = (typeof View)[keyof typeof View]
const scales = new WeakMap<T.Object3D, number>()
/** Chase distance factor from the followed car's height, measured once. */
function carScale(root: T.Object3D) {
  let k = scales.get(root)
  if (k === undefined) {
    const box = new T.Box3().setFromObject(root)
    k = T.MathUtils.clamp((box.max.y - box.min.y) / 1.45, 1, 1.3)
    scales.set(root, k)
  }
  return k
}
export interface RigFrame {
  /** Interpolated render root of the followed car (or the showroom car). */
  root: T.Object3D
  car: Car
  view: View
  /** Showroom framing on the home screen. */
  home: boolean
  frameMs: number
  snap: boolean
  /** Motion effects setting: FOV kick, lean, dip, buzz. */
  effects: boolean
  cockpit: CockpitView
  /**
   * Start-grid framing, 1 on the grid easing to 0 shortly after GO: the
   * chase camera pulls back and up so the whole grid is in the picture
   * before the start instead of rivals appearing from behind the lens.
   */
  grid?: number
  rear?: number
}

/** Seconds after GO over which the grid framing eases into the chase view. */
export const GRID_CAMERA_SECONDS = 1.6
/** Grid framing blend: 1 throughout the countdown, smoothstep to 0 after GO. */
export function gridCameraBlend(onGrid: boolean, raceSeconds: number) {
  if (onGrid) return 1
  const k = Math.min(1, Math.max(0, 1 - raceSeconds / GRID_CAMERA_SECONDS))
  return k * k * (3 - 2 * k)
}

const worldUp = new T.Vector3(0, 1, 0)

/**
 * Dynamic Racing Camera profiles (2026-12-11). One per screen kind; every
 * value is tunable live from the console through `window.cameraProfiles`
 * (?telemetry). Distances scale with the car's bounding box (carScale);
 * the car's physical size is never touched.
 */
export interface CameraProfile {
  /** Chase distance behind and height above the car, m (times car scale). */
  distance: number
  height: number
  /** Aim point ahead of the car and its height, m. */
  aimAhead: number
  aimHeight: number
  /** Base vertical FOV, extra FOV at top speed and with nitro, degrees. */
  fov: number
  fovSpeed: number
  fovNitro: number
  /** Drift: swing toward the slide (rad per rad of slip) and side offset (m). */
  driftSwing: number
  driftOffset: number
  /** Share of the road's pitch the camera follows (0 flat, 1 fully). */
  pitchFollow: number
  /** Position smoothing time constant, ms (lower is stiffer). */
  damping: number
  /** Impact shake amplitude multiplier (0 off). */
  shake: number
}
export const cameraProfiles: Record<'desktop' | 'portrait' | 'landscape', CameraProfile> = {
  // Desktop 16:9: the original framing.
  desktop: { distance: 6.9, height: 2.75, aimAhead: 9, aimHeight: 0.95, fov: 55, fovSpeed: 9, fovNitro: 11, driftSwing: 0.55, driftOffset: 0.6, pitchFollow: 0.6, damping: 95, shake: 1 },
  // Phone portrait: the car was small with too much road behind it; sit
  // closer and lower, aim further ahead so the upper half shows the road.
  portrait: { distance: 5.3, height: 2.3, aimAhead: 13, aimHeight: 0.2, fov: 58, fovSpeed: 7, fovNitro: 13, driftSwing: 0.45, driftOffset: 0.4, pitchFollow: 0.7, damping: 85, shake: 0.7 },
  // Phone landscape: a little closer than desktop for the small screen.
  landscape: { distance: 6.2, height: 2.5, aimAhead: 10, aimHeight: 0.8, fov: 56, fovSpeed: 8, fovNitro: 13, driftSwing: 0.5, driftOffset: 0.5, pitchFollow: 0.6, damping: 90, shake: 0.8 },
}
/** Profile for a screen: portrait below 1:1, landscape on touch screens. */
export function cameraProfile(aspect: number, touch: boolean): CameraProfile {
  if (aspect < 1) return cameraProfiles.portrait
  return touch ? cameraProfiles.landscape : cameraProfiles.desktop
}

/**
 * Keep the horizontal field of view on narrow screens: below a 16:9-ish
 * aspect the vertical FOV opens up (capped) so the road ahead stays in frame.
 */
export function widen(fov: number, aspect: number) {
  if (aspect >= 1.6) return fov
  const half = Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(2.2, 1.6 / Math.max(aspect, 0.3)))
  return Math.min(100, (half * 360) / Math.PI)
}

/** Ease out before a trailing bonnet reaches the lens, then back in as it passes. */
export function rearApproach(p: T.Vector3Like, forward: T.Vector3Like, other: T.Vector3Like) {
  const x = p.x - other.x, z = p.z - other.z
  const behind = x * forward.x + z * forward.z
  const across = Math.abs(x * forward.z - z * forward.x)
  const smooth = T.MathUtils.smoothstep
  return smooth(behind, 0, 4) * (1 - smooth(behind, 6, 14)) *
    (1 - smooth(across, 1.5, 5)) * (1 - smooth(Math.abs(other.y - p.y), 2, 5))
}

export class CameraRig {
  readonly camera = new T.PerspectiveCamera(53, 1, 0.06, 480)
  readonly iso = new T.OrthographicCamera(-20, 20, 14, -14, 0.1, 480)
  // First-person state, eased per frame so it stays frame-rate independent.
  private readonly eye = { look: 0, pitch: 0, roll: 0 }
  // Chase state: swing toward the direction of travel and impact shake.
  private readonly chase = { rear: 0, swing: 0, turn: 0, shake: 0, impact: 0, pitch: 0, offset: 0 }
  /** Touch screen (picks the mobile profiles); set by main.ts. */
  touch = false
  constructor(private readonly world: R.World) {}
  get profile() {
    return cameraProfile(this.camera.aspect, this.touch)
  }

  /** Camera Reset: drop eased state (after a car reset or a view change). */
  reset() {
    Object.assign(this.chase, { swing: 0, turn: 0, shake: 0, impact: 0, pitch: 0, offset: 0 })
    Object.assign(this.eye, { look: 0, pitch: 0, roll: 0 })
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.iso.left = (-14 * width) / height
    this.iso.right = -this.iso.left
    this.iso.updateProjectionMatrix()
  }

  update(frame: RigFrame): T.Camera {
    const { root, car, view, home, frameMs, snap, effects } = frame
    const camera = this.camera,
      iso = this.iso
    const p = root.position,
      f = new T.Vector3(0, 0, 1).applyQuaternion(root.quaternion)
    const climb = f.y
    f.y = 0
    f.normalize()
    const pos = p.clone(),
      aim = p.clone(),
      used = view === View.Isometric && !home ? iso : camera
    if (home) {
      pos.add(new T.Vector3(-2.7, 2.25, 5.8))
      aim.add(new T.Vector3(-2, 0.72, -0.35))
    } else if (view === View.Isometric) {
      pos.add(new T.Vector3(14, 19, 12))
      aim.addScaledVector(f, 3)
    } else if (view === View.Cockpit) {
      this.cockpit(frame, f, climb, pos, aim)
    } else {
      this.chaseView(frame, f, pos, aim)
      this.insideRails(p, pos)
      this.avoidWalls(p, pos)
    }
    const prof = this.profile
    used.position.lerp(
      pos,
      snap || view === View.Cockpit || home ? 1 : 1 - Math.exp(-Math.min(frameMs, 100) / prof.damping),
    )
    if (view !== View.Cockpit || home) camera.up.copy(worldUp)
    const boost = home || !effects ? 0 : car.nitroBlend
    const pace = home ? 0 : Math.min(1.2, Math.abs(car.speed) / car.config.target)
    const base =
      view === View.Cockpit && !home
        ? 64 + 10 * pace * pace + boost * 10
        : prof.fov + (effects ? prof.fovSpeed : 3) * pace * pace + boost * prof.fovNitro
    const fov = home ? base : widen(base, camera.aspect)
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const zoom = 1 - boost * 0.05
    if (Math.abs(iso.zoom - zoom) > 0.001) {
      iso.zoom = zoom
      iso.updateProjectionMatrix()
    }
    used.lookAt(aim)
    return used
  }

  /**
   * Driver's eye: look into the corner, dip under braking, lean with the
   * lateral load and follow slopes partly. Effects off keeps only the look.
   */
  private cockpit(frame: RigFrame, f: T.Vector3, climb: number, pos: T.Vector3, aim: T.Vector3) {
    const { car, frameMs, snap, effects, cockpit } = frame,
      eye = this.eye,
      motion = effects ? 1 : 0,
      ease = snap ? 1 : 1 - Math.exp(-Math.min(frameMs, 100) / 110),
      speedRatio = Math.min(1.3, Math.abs(car.speed) / car.config.target)
    const look = T.MathUtils.clamp(car.actualYaw * 0.3 + car.slip * 0.45, -0.24, 0.24),
      pitch = motion * (car.braking * 0.03 * speedRatio - car.throttle * 0.008),
      roll = motion * T.MathUtils.clamp(-car.actualYaw * car.speed * 0.0035, -0.035, 0.035)
    eye.look += (look - eye.look) * ease
    eye.pitch += (pitch - eye.pitch) * ease
    eye.roll += (roll - eye.roll) * ease
    const buzz =
      motion * Math.sin(performance.now() * 0.047) * 0.0035 * Math.max(0, speedRatio - 0.4)
    pos.addScaledVector(f, cockpit.eyeForward)
    pos.y += cockpit.eyeHeight + buzz
    const gaze = f.clone().applyAxisAngle(worldUp, eye.look)
    aim.copy(pos).addScaledVector(gaze, 20)
    aim.y += -cockpit.aimDrop + climb * 14 - eye.pitch * 20
    this.camera.up.copy(worldUp).applyAxisAngle(gaze, eye.roll)
  }

  /**
   * Racing chase: low behind the car, aim well ahead so the road reads early,
   * swing toward the direction of travel in a drift so the car's flank shows,
   * lead the view into corners and shake briefly on impacts.
   */
  private chaseView(frame: RigFrame, f: T.Vector3, pos: T.Vector3, aim: T.Vector3) {
    const { car, frameMs, snap, effects } = frame,
      c = this.chase,
      prof = this.profile,
      ease = snap ? 1 : 1 - Math.exp(-Math.min(frameMs, 100) / 160),
      moving = Math.min(1, Math.abs(car.speed) / 6)
    const swing = T.MathUtils.clamp(car.slip, -0.6, 0.6) * prof.driftSwing * moving,
      turn = T.MathUtils.clamp(car.actualYaw * 0.18, -0.16, 0.16) * moving
    c.swing += (swing - c.swing) * ease
    c.turn += (turn - c.turn) * ease
    const back = f.clone().applyAxisAngle(worldUp, c.swing),
      ahead = f.clone().applyAxisAngle(worldUp, c.turn)
    // Taller bodies (roll cages, roof spares) sit further back so every car
    // fills about the same share of the frame (docs/ART_DIRECTION.md §3).
    const size = carScale(frame.root)
    // Road pitch: follow part of the car's climb or descent so steep grades
    // (M14 reaches 15 %) keep the road ahead in the frame.
    const grade = new T.Vector3(0, 0, 1).applyQuaternion(frame.root.quaternion).y
    c.pitch += (grade * prof.pitchFollow - c.pitch) * ease
    // On the start grid, sit far back and high, aiming back over the grid:
    // the four rows span ~16.5 m behind the player, so anything closer
    // leaves the back rows behind the lens. Ease in after GO.
    const grid = frame.grid ?? 0
    c.rear += ((frame.rear ?? 0) - c.rear) * ease
    const rear = c.rear * (1 - grid)
    // A sliding car shows its flank, twice as wide as its tail: give it room.
    const distance = prof.distance * size * (1 + 2.4 * grid + 0.6 * Math.abs(c.swing)) + 3.4 * rear
    pos.addScaledVector(back, -distance)
    pos.y += prof.height * size * (1 + 1.6 * grid) + 1.65 * rear - c.pitch * distance
    // Drift: slide the camera out toward the slide so the car's flank shows.
    const side = new T.Vector3(back.z, 0, -back.x)
    c.offset += (T.MathUtils.clamp(car.slip, -0.6, 0.6) * prof.driftOffset * moving - c.offset) * ease
    pos.addScaledVector(side, c.offset)
    aim.addScaledVector(ahead, prof.aimAhead * (1 - 2.2 * grid - 0.55 * rear))
    aim.y += prof.aimHeight + c.pitch * prof.aimAhead
    if (effects && prof.shake > 0 && car.impactCooldown > 0.21 && c.impact <= 0.21)
      c.shake = Math.min(0.35, 0.1 + Math.abs(car.speed) * 0.008) * prof.shake
    c.impact = car.impactCooldown
    if (c.shake > 0.002) {
      const t = performance.now() * 0.06
      pos.x += Math.sin(t * 1.7) * c.shake
      pos.y += Math.sin(t * 2.3) * c.shake * 0.6
      c.shake *= Math.exp(-Math.min(frameMs, 100) / 90)
    } else c.shake = 0
    // Nitro rumble: a small fast shake and a pull back while it burns, so the
    // burst reads as a kick of speed (2026-12-11, user: stronger dash).
    const burn = effects && !frame.home ? car.nitroBlend * prof.shake : 0
    if (burn > 0.01) {
      const t = performance.now() * 0.001
      pos.x += Math.sin(t * 61) * 0.035 * burn
      pos.y += Math.sin(t * 47 + 1.3) * 0.03 * burn
      pos.addScaledVector(back, -0.45 * burn * size)
    }
  }

  /**
   * A car turned away from the rail put the camera behind the fence, among the
   * crowd: slide it back over the road, as far as it can go without crowding
   * the car.
   */
  private insideRails(p: T.Vector3, pos: T.Vector3) {
    const { index, distance } = nearby(pos.x, pos.z)
    if (distance > 24) return
    const side = offsetAt(pos.x, pos.z, index),
      limit = railOffsetAt(index, Math.sign(side) || 1),
      over = Math.max(0, Math.abs(side) - Math.abs(limit) + 0.5) * Math.sign(side)
    if (!over) return
    const a = heading(index)
    for (let share = 1; share > 0; share -= 0.1) {
      const x = pos.x - Math.cos(a) * over * share,
        z = pos.z + Math.sin(a) * over * share
      if (Math.hypot(x - p.x, z - p.z) < 5) continue
      pos.x = x
      pos.z = z
      return
    }
  }

  /** Pull the chase camera in front of static geometry between it and the car. */
  private avoidWalls(p: T.Vector3, pos: T.Vector3) {
    const target = p.clone()
    target.y += 1
    const direction = pos.clone().sub(target),
      length = direction.length()
    direction.normalize()
    const obstacle = this.world.castRay(
      new R.Ray(target, direction),
      length,
      true,
      R.QueryFilterFlags.EXCLUDE_DYNAMIC,
      // Rails never hide the car from up here; stopping at them put the lens on
      // its boot whenever it turned across the road.
      pastBarriers,
    )
    if (obstacle)
      pos.copy(target).addScaledVector(direction, Math.max(0.45, obstacle.timeOfImpact - 0.3))
  }
}
