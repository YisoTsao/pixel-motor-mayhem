// Camera rig: chase, isometric and first-person views of one shared world.
// Cameras only read the car's state; they never write back to physics.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import type { Car } from './physics'
import type { CockpitView } from './vehicles'

export const View = { Chase: 0, Isometric: 1, Cockpit: 2 } as const
export type View = (typeof View)[keyof typeof View]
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

export class CameraRig {
  readonly camera = new T.PerspectiveCamera(53, 1, 0.06, 480)
  readonly iso = new T.OrthographicCamera(-20, 20, 14, -14, 0.1, 480)
  // First-person state, eased per frame so it stays frame-rate independent.
  private readonly eye = { look: 0, pitch: 0, roll: 0 }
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
      pos.addScaledVector(f, -7.7)
      pos.y += 3.55
      aim.addScaledVector(f, 5)
      aim.y += 0.71
      this.avoidWalls(p, pos)
    }
    used.position.lerp(
      pos,
      snap || view === View.Cockpit || home ? 1 : 1 - Math.exp(-Math.min(frameMs, 100) / 95),
    )
    if (view !== View.Cockpit || home) camera.up.copy(worldUp)
    const boost = home || !effects ? 0 : car.boostBlend
    const pace = home ? 0 : Math.min(1.2, Math.abs(car.speed) / car.config.target)
    const fov = (view === View.Cockpit && !home ? 64 + 10 * pace * pace : 53 + 3 * pace) + boost * 6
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
