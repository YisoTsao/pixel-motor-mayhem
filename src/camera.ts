// Camera rig: chase, isometric and first-person views of one shared world.
// Cameras only read the car's state; they never write back to physics.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import type { Car } from './physics'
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
}

const worldUp = new T.Vector3(0, 1, 0)

/**
 * Keep the horizontal field of view on narrow screens: below a 16:9-ish
 * aspect the vertical FOV opens up (capped) so the road ahead stays in frame.
 */
export function widen(fov: number, aspect: number) {
  if (aspect >= 1.6) return fov
  const half = Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(2.2, 1.6 / Math.max(aspect, 0.3)))
  return Math.min(100, (half * 360) / Math.PI)
}

export class CameraRig {
  readonly camera = new T.PerspectiveCamera(53, 1, 0.06, 480)
  readonly iso = new T.OrthographicCamera(-20, 20, 14, -14, 0.1, 480)
  // First-person state, eased per frame so it stays frame-rate independent.
  private readonly eye = { look: 0, pitch: 0, roll: 0 }
  // Chase state: swing toward the direction of travel and impact shake.
  private readonly chase = { swing: 0, turn: 0, shake: 0, impact: 0 }
  constructor(private readonly world: R.World) {}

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
      this.avoidWalls(p, pos)
    }
    used.position.lerp(
      pos,
      snap || view === View.Cockpit || home ? 1 : 1 - Math.exp(-Math.min(frameMs, 100) / 95),
    )
    if (view !== View.Cockpit || home) camera.up.copy(worldUp)
    const boost = home || !effects ? 0 : car.boostBlend
    const pace = home ? 0 : Math.min(1.2, Math.abs(car.speed) / car.config.target)
    const base =
      (view === View.Cockpit && !home ? 64 + 10 * pace * pace : 55 + (effects ? 9 : 3) * pace * pace) +
      boost * 6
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
      ease = snap ? 1 : 1 - Math.exp(-Math.min(frameMs, 100) / 160),
      moving = Math.min(1, Math.abs(car.speed) / 6)
    const swing = T.MathUtils.clamp(car.slip, -0.6, 0.6) * 0.55 * moving,
      turn = T.MathUtils.clamp(car.actualYaw * 0.18, -0.16, 0.16) * moving
    c.swing += (swing - c.swing) * ease
    c.turn += (turn - c.turn) * ease
    const back = f.clone().applyAxisAngle(worldUp, c.swing),
      ahead = f.clone().applyAxisAngle(worldUp, c.turn)
    // Portrait screens show far more sky: sit higher and look further down.
    const tall = Math.max(0, 1 - this.camera.aspect)
    // Taller bodies (roll cages, roof spares) sit further back so every car
    // fills about the same share of the frame (docs/ART_DIRECTION.md §3).
    const size = carScale(frame.root)
    pos.addScaledVector(back, -6.9 * size)
    pos.y += 2.75 * size + tall * 2.4
    aim.addScaledVector(ahead, 9)
    aim.y += 0.95 - tall * 6.5
    if (effects && car.impactCooldown > 0.21 && c.impact <= 0.21)
      c.shake = Math.min(0.35, 0.1 + Math.abs(car.speed) * 0.008)
    c.impact = car.impactCooldown
    if (c.shake > 0.002) {
      const t = performance.now() * 0.06
      pos.x += Math.sin(t * 1.7) * c.shake
      pos.y += Math.sin(t * 2.3) * c.shake * 0.6
      c.shake *= Math.exp(-Math.min(frameMs, 100) / 90)
    } else c.shake = 0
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
    )
    if (obstacle)
      pos.copy(target).addScaledVector(direction, Math.max(0.45, obstacle.timeOfImpact - 0.3))
  }
}
