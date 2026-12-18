import * as T from 'three'
import { SmokeEmitter } from './smoke'
import { SkidMarkSystem } from './skidmarks'
import { NitroFlameController } from './nitro'
import {
  CollisionSparkEmitter,
  collectContacts,
  type ContactBody,
  type ContactWorld,
} from './sparks'
import { vfxQuality, type VFXQualityProfile } from './profiles'
import type { FxCar } from './types'
// RacingVFXManager (RACING_VFX_SPEC §7): owns the four core racing effects.
//  - collect()  physics side, after each fixed step: contact events.
//  - update()   render side, once per frame with the frame's seconds
//               (0 while paused: everything freezes in place).
//  - clear()    new race / restart; respawn(id) for one car.
// Budgets come from the VFX quality profile; the player always emits,
// bots only within the profile's distance of the camera.

const camPos = new T.Vector3()

export class RacingVFXManager {
  smoke: SmokeEmitter
  marks: SkidMarkSystem
  sparks: CollisionSparkEmitter
  readonly nitro: NitroFlameController
  quality: VFXQualityProfile = vfxQuality.high
  /** Seconds of the last update's CPU work (telemetry). */
  cpuMs = 0
  private night = false
  private cars: readonly FxCar[] = []
  constructor(private scene: T.Scene) {
    this.smoke = new SmokeEmitter(scene, this.quality.smoke)
    this.marks = new SkidMarkSystem(scene, this.quality.skidSegments)
    this.sparks = new CollisionSparkEmitter(scene, this.quality.sparks)
    this.nitro = new NitroFlameController(scene)
  }
  /** Rebuilds the pools at a new budget (rare: a picture tier change). */
  setQuality(q: VFXQualityProfile) {
    if (q.name === this.quality.name) return
    this.quality = q
    this.smoke.dispose()
    this.marks.dispose()
    this.sparks.dispose()
    this.smoke = new SmokeEmitter(this.scene, q.smoke)
    this.marks = new SkidMarkSystem(this.scene, q.skidSegments)
    this.sparks = new CollisionSparkEmitter(this.scene, q.sparks)
    this.setNight(this.night)
  }
  setNight(on: boolean) {
    this.night = on
    this.smoke.setNight(on)
    this.nitro.poolStrength = on ? 0.9 : 0.35
    this.marks.night = on
  }
  clear() {
    this.smoke.clear()
    this.marks.clear()
    this.sparks.clear()
    this.nitro.reset()
  }
  /** A car was put back on the track: end its ribbons and its flame. */
  respawn(id: number) {
    this.marks.breakCar(id)
    this.nitro.reset(id)
  }
  /** Within the effect distance of the camera (the player always is). */
  near(car: FxCar, camera: T.Vector3) {
    return car.player || car.position.distanceToSquared(camera) < this.quality.aiDistance ** 2
  }
  /** Physics tick: contact events for sparks. */
  collect(world: ContactWorld, bodies: readonly ContactBody[], now: number) {
    collectContacts(world, bodies, this.sparks, now, (i) => {
      const car = this.cars[i]
      return !car || this.near(car, camPos)
    })
  }
  update(cars: readonly FxCar[], camera: T.Camera, now: number, seconds: number, enabled: boolean) {
    const start = performance.now()
    this.cars = cars
    camera.getWorldPosition(camPos)
    const player = cars.find((c) => c.player) ?? null
    if (enabled && seconds > 0)
      for (const car of cars) {
        if (!this.near(car, camPos)) {
          this.marks.breakCar(car.id)
          continue
        }
        this.smoke.emitFor(car, seconds, this.quality.smokeRate * (car.player ? 1 : 0.6))
        this.marks.update(car, now)
      }
    this.marks.mesh.visible = enabled
    this.marks.flush(now)
    this.smoke.step(seconds, camera, player ? player.position : null, enabled)
    this.sparks.step(seconds, enabled)
    this.nitro.mesh.visible = enabled
    this.nitro.update(cars, now, enabled ? seconds : 0, (car) => this.near(car, camPos))
    this.cpuMs = performance.now() - start
  }
  stats(now: number) {
    return {
      quality: this.quality.name,
      smoke: this.smoke.mesh.count,
      smokeEmitted: this.smoke.emitted,
      sparks: this.sparks.mesh.count,
      sparkBursts: this.sparks.bursts,
      sparkSuppressed: this.sparks.suppressed,
      skidLive: this.marks.live(now),
      skidWritten: this.marks.written,
      skidBreaks: this.marks.breaks,
      flames: this.nitro.active,
      cpuMs: +this.cpuMs.toFixed(3),
      playerSurface: this.cars.find((c) => c.player)?.surface,
      playerRear: this.cars
        .find((c) => c.player)
        ?.wheelSlip.slice(2)
        .map((v) => +v.toFixed(1)),
      playerLoad: this.cars
        .find((c) => c.player)
        ?.wheelLoad.slice(2)
        .map((v) => Math.round(v)),
    }
  }
  dispose() {
    this.smoke.dispose()
    this.marks.dispose()
    this.sparks.dispose()
    this.nitro.dispose()
  }
}
