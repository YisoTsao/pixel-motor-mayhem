import { Vector3, Quaternion } from 'three'
import { dt, idle } from './physics'
import type { Entry } from './race'
export const crownStart = new Vector3(0, 0, -32)
export function crownGrid(i: number) {
  const x = -38 - (i % 2) * 7,
    z = -44 + Math.floor(i / 2) * 6
  return { x, z, yaw: Math.atan2(crownStart.x - x, crownStart.z - z) }
}
export class Crown {
  holder = -1
  time = 0
  remaining = 150
  protection = 0
  overtime = false
  done = false
  scores: number[]
  constructor(count: number) {
    this.scores = Array(count).fill(0)
  }
  tick(entries: Entry[]) {
    if (this.done) return
    this.time += dt
    this.remaining = Math.max(0, this.remaining - dt)
    this.protection = Math.max(0, this.protection - dt)
    const prior = this.holder
    if (prior < 0) {
      this.holder = entries.findIndex((e) => {
        const p = e.car.body.translation()
        return Math.hypot(p.x - crownStart.x, p.z - crownStart.z) < 2.8
      })
    } else {
      this.scores[prior] += dt
      if (this.protection === 0) {
        const target = entries[prior].car,
          collider = target.body.collider(0)
        for (let i = 0; i < entries.length; i++) {
          if (i === prior) continue
          const other = entries[i].car
          const rel = other.lastVelocity.clone().sub(target.lastVelocity)
          if (rel.length() < 5) continue
          let touching = false
          target.world.contactPair(collider, other.body.collider(0), (manifold) => {
            if (Math.abs(rel.dot(manifold.normal())) <= 5) return
            for (let j = 0; j < manifold.numContacts(); j++)
              if (manifold.contactDist(j) <= 0.025) touching = true
          })
          if (touching) {
            this.holder = i
            break
          }
        }
      }
    }
    if (this.holder !== prior) {
      this.protection = 2
      if (prior >= 0) entries[prior].car.modeSpeed = 1
      entries[this.holder].car.modeSpeed = 0.93
    }
    if (this.remaining < 1e-8) {
      const ranked = this.scores.slice().sort((a, b) => b - a)
      if (!this.overtime && Math.abs(ranked[0] - ranked[1]) < dt * 0.5) {
        this.overtime = true
        this.remaining = 15
      } else this.done = true
    }
  }
  drop(entries: Entry[], index: number) {
    if (this.holder === index) {
      entries[index].car.modeSpeed = 1
      this.holder = -1
      this.protection = 0
    }
  }
  drive(entries: Entry[], i: number) {
    const e = entries[i]
    if (i === this.holder) return e.drive()
    const dest = crownStart.clone()
    if (this.holder >= 0) {
      const b = entries[this.holder].car.body
      dest
        .copy(b.translation())
        .addScaledVector(b.linvel(), Math.min(1.5, 0.25 + e.car.body.translation().y * 0.4))
    }
    const p = e.car.body.translation(),
      f = new Vector3(0, 0, 1).applyQuaternion(new Quaternion().copy(e.car.body.rotation()))
    const yaw = Math.atan2(dest.x - p.x, dest.z - p.z) - Math.atan2(f.x, f.z),
      error = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    const input = idle()
    input.turn = Math.max(-1, Math.min(1, error * 1.45 - e.car.actualYaw * 0.38))
    // Chasers run a little faster than the holder (who now drives the full
    // pace plan) and slow for sharp re-aims.
    const chase = this.holder >= 0 ? Math.max(24, entries[this.holder].car.speed + 6) : 30
    input.gas = e.car.speed < (Math.abs(error) > 0.9 ? 13 : chase) ? 1 : 0
    input.brake = e.car.speed > 16 && Math.abs(error) > 0.85 ? 0.75 : 0
    return input
  }
  rank(index: number) {
    return 1 + this.scores.filter((score) => score > this.scores[index] + 1e-8).length
  }
}
