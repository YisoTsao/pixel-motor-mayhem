import * as T from 'three'
import type { Part } from '../parts'
import type { VehicleId } from '../vehicles'
import { vehicle } from '../vehicles'

export type FxSurface = 'road' | 'dirt' | 'grass' | 'gravel' | 'ice' | string

/**
 * What the racing VFX read from one car each frame. The game fills it from
 * physics.ts (fromCar); the VFX Lab fills it from a scripted drive. Plain
 * data only, so the effects never touch the Rapier body.
 */
export interface FxCar {
  readonly id: number
  player: boolean
  /** Physics body pose and velocity (latest fixed step). */
  position: T.Vector3
  quaternion: T.Quaternion
  velocity: T.Vector3
  /** Forward speed, m/s (signed). */
  speed: number
  /** Per wheel (0 FL, 1 FR, 2 RL, 3 RR): load > 0 means on the ground. */
  wheelLoad: number[]
  wheelPoint: T.Vector3[]
  wheelNormal: T.Vector3[]
  /** Sideways tyre sliding speed at the contact patch, m/s. */
  wheelSlip: number[]
  braking: number
  drift: number
  /** > 0 while the car is held after a reset or respawn. */
  freeze: number
  /** Nitro burning (with energy left), its eased strength and the car's boost factor. */
  boosting: boolean
  nitroBlend: number
  boostPower: number
  nitroPart: Part
  exhaustPart: Part
  vehicleId: VehicleId
  tireWidth: number
  /** Surface under the rear axle. */
  surface: FxSurface
  /** Rendered model root (interpolated pose); exhaust sockets hang off it. */
  root: T.Object3D | null
  /** Seconds the rendered model trails the physics state (interpolation). */
  lag: number
}

export function fxCar(id: number, vehicleId: VehicleId = 'V01'): FxCar {
  return {
    id,
    player: id === 0,
    position: new T.Vector3(),
    quaternion: new T.Quaternion(),
    velocity: new T.Vector3(),
    speed: 0,
    wheelLoad: [0, 0, 0, 0],
    wheelPoint: [0, 1, 2, 3].map(() => new T.Vector3()),
    wheelNormal: [0, 1, 2, 3].map(() => new T.Vector3(0, 1, 0)),
    wheelSlip: [0, 0, 0, 0],
    braking: 0,
    drift: 0,
    freeze: 0,
    boosting: false,
    nitroBlend: 0,
    boostPower: 0.22,
    nitroPart: 'N01',
    exhaustPart: 'X01',
    vehicleId,
    tireWidth: vehicle(vehicleId).tireWidth,
    surface: 'road',
    root: null,
    lag: 0,
  }
}

/** Structural subset of physics.ts Car that fromCar reads. */
export interface CarSource {
  body: {
    translation(): { x: number; y: number; z: number }
    rotation(): { x: number; y: number; z: number; w: number }
    linvel(): { x: number; y: number; z: number }
  }
  speed: number
  wheelLoad: number[]
  wheelPoint: readonly T.Vector3[]
  wheelNormal: readonly T.Vector3[]
  wheelSlip: readonly number[]
  braking: number
  drift: number
  freeze: number
  boosting: boolean
  energy: number
  nitroBlend: number
  factors: { boost: number }
  kit: Partial<Record<string, Part>>
  vehicleId: VehicleId
  surface(x: number, z: number): string
}

export function fromCar(fx: FxCar, car: CarSource, root: T.Object3D | null, lag: number) {
  const p = car.body.translation(),
    q = car.body.rotation(),
    v = car.body.linvel()
  fx.position.set(p.x, p.y, p.z)
  fx.quaternion.set(q.x, q.y, q.z, q.w)
  fx.velocity.set(v.x, v.y, v.z)
  fx.speed = car.speed
  for (let i = 0; i < 4; i++) {
    fx.wheelLoad[i] = car.wheelLoad[i]
    fx.wheelPoint[i].copy(car.wheelPoint[i])
    fx.wheelNormal[i].copy(car.wheelNormal[i])
    fx.wheelSlip[i] = car.wheelSlip[i]
  }
  fx.braking = car.braking
  fx.drift = car.drift
  fx.freeze = car.freeze
  fx.boosting = car.boosting && car.energy > 0
  fx.nitroBlend = car.nitroBlend
  fx.boostPower = car.factors.boost
  fx.nitroPart = car.kit.nitro ?? 'N01'
  fx.exhaustPart = car.kit.exhaust ?? 'X01'
  if (fx.vehicleId !== car.vehicleId) {
    fx.vehicleId = car.vehicleId
    fx.tireWidth = vehicle(car.vehicleId).tireWidth
  }
  const rl = car.wheelPoint[2]
  fx.surface = car.wheelLoad[2] > 0 || car.wheelLoad[3] > 0 ? car.surface(rl.x, rl.z) : 'air'
  fx.root = root
  fx.lag = lag
  return fx
}
