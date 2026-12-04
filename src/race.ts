import R from '@dimforge/rapier3d-compat'
import { Car, idle } from './physics'
import {
  mountain,
  motorville,
  roadHeight,
  line,
  nearby,
  heading,
  pitEntry,
  pitExit,
  pitPick,
  pitOffset,
  offsetAt,
  nearestGateIndices,
  branchProjection,
  branchPoint,
  branchGates,
  crossing,
  route,
  polyProjection,
  polyPoint,
} from './track'
import { activeCrossing } from './crossing'
import { drawParts, type Part } from './parts'
import { Vector3, Quaternion } from 'three'
export const gateIndices = nearestGateIndices()
export class Entry {
  seed = 0
  pitLap = 0
  pitChoice: Part | null = null
  next = 1
  lap = 1
  finish = 0
  lastLapStart = 0
  bestLap = 0
  resets = 0
  lastGate = 0
  index = 0
  stuck = 0
  overturned = 0
  lastDistance = 0
  onBranch = false
  branchDistance = 0
  branchProgress = 0
  branchCount = 0
  savedBranch = -1
  /** On a crossing bypass (M03 beach). */
  onBypass = false
  bypassCount = 0
  constructor(
    public car: Car,
    public name: string,
    public lane: number,
  ) {}
  update(time: number) {
    const p = this.car.body.translation()
    const { index } = nearby(p.x, p.z)
    if (
      this.index < pitPick &&
      index >= pitPick &&
      index - pitPick < 2 &&
      this.lap < 3 &&
      this.pitLap !== this.lap &&
      this.next === 0
    ) {
      const offset = offsetAt(p.x, p.z, index),
        lane = Math.round((-offset - 9.1) / 3.25)
      if (lane >= 0 && lane < 3 && Math.abs(offset - pitOffset(index, lane)) <= 1.62) {
        this.pitChoice = drawParts(this.seed, this.lap)[lane]
        this.car.install(this.pitChoice)
        this.pitLap = this.lap
      }
    }
    this.index = index
    const branchGate = this.next - 3
    if (motorville && this.next === 3 && index >= 67 && index <= 85 && index !== this.lastGate) {
      const projection = branchProjection(p.x, p.z)
      if (projection.distance < 4 && projection.along > 4 && projection.along < 21)
        this.onBranch = true
    }
    if (this.onBranch && this.next === 5) {
      const q = branchProjection(p.x, p.z)
      this.branchProgress =
        q.along >= q.total - 1 ? Math.max(161, index) : 70 + (91 * q.along) / q.total
    }
    if (this.onBranch && (branchGate === 0 || branchGate === 1)) {
      const marker = branchGates[branchGate],
        dx = p.x - marker.p.x,
        dz = p.z - marker.p.z
      const signed = dx * Math.sin(marker.a) + dz * Math.cos(marker.a)
      const projected = branchProjection(p.x, p.z)
      this.branchProgress = 70 + (projected.along / projected.total) * (161 - 70)
      if (
        this.branchDistance < 0 &&
        signed >= 0 &&
        signed < 3 &&
        Math.abs(dx * Math.cos(marker.a) - dz * Math.sin(marker.a)) <= 4.25
      ) {
        this.savedBranch = branchGate
        this.lastGate = gateIndices[this.next]
        this.next++
        this.branchDistance = -Infinity
        if (this.next === 5) this.branchCount++
        return
      }
      this.branchDistance = signed
    }
    const gate = gateIndices[this.next],
      target = line[gate],
      a = heading(gate),
      dx = p.x - target.x,
      dz = p.z - target.z
    const signed = dx * Math.sin(a) + dz * Math.cos(a)
    const across = Math.abs(dx * Math.cos(a) - dz * Math.sin(a))
    if (!this.finish && this.lastDistance < 0 && signed >= 0 && signed < 3 && across < 8) {
      this.onBranch = false
      this.savedBranch = -1
      this.branchDistance = 0
      this.lastGate = gate
      if (this.next === 0) {
        const elapsed = time - this.lastLapStart
        this.lastLapStart = time
        if (!this.bestLap || elapsed < this.bestLap) this.bestLap = elapsed
        if (++this.lap > 3) this.finish = time
      }
      this.next = (this.next + 1) % gateIndices.length
      this.lastDistance = -Infinity
    } else this.lastDistance = signed
  }
  drive() {
    const car = this.car,
      p = car.body.translation(),
      i = this.index,
      look = mountain ? Math.floor(3 + Math.max(0, car.speed) * 0.17) : Math.floor(4 + Math.max(0, car.speed) * 0.24)
    const target = line[(i + look) % line.length],
      a = heading((i + look) % line.length)
    const ahead = (i + look) % line.length,
      offset =
        this.lap <= 2 && this.lane > 0 && ahead >= pitEntry && ahead <= pitExit
          ? pitOffset(ahead, Math.abs(Math.floor(this.lane * 3)) % 3)
          : this.lane
    const chooseDirt =
      this.lane < -1.8 && (this.car.kit.tires === 'T03' || (this.seed % 3 === 1 && this.lap === 2))
    if (
      motorville &&
      chooseDirt &&
      this.next >= 3 &&
      this.next <= 5 &&
      ((i >= 65 && i <= 75) || this.onBranch)
    ) {
      const q = branchProjection(p.x, p.z)
      if (q.along < q.total - 1 || this.next < 5) {
        const marker = branchGates[this.next - 3]
        if (marker && Math.hypot(marker.p.x - p.x, marker.p.z - p.z) < 28) {
          // Meet the gate on its incoming tangent before looking around the bend.
          const x = marker.p.x + 4 * Math.sin(marker.a)
          const z = marker.p.z + 4 * Math.cos(marker.a)
          return this.steerToward(Math.atan2(x - p.x, z - p.z), 12)
        }
        const aim = branchPoint(q.along + 8 + Math.max(0, car.speed) * 0.57)
        return this.steerToward(Math.atan2(aim.x - p.x, aim.z - p.z))
      }
    }
    const yaw = Math.atan2(
      target.x + Math.cos(a) * offset - p.x,
      target.z - Math.sin(a) * offset - p.z,
    )
    if (crossing) {
      const detour = this.crossingRoute(p, i)
      if (detour) return detour
    }
    if (!motorville) {
      const bend = heading((ahead + 4) % line.length) - heading(i)
      const severity = Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend)))
      return this.steerToward(yaw, Math.max(11, 19 - severity * 6))
    }
    return this.steerToward(yaw)
  }
  /** Bypass choice and barrier stops around a timed crossing. */
  private crossingRoute(p: { x: number; z: number }, i: number) {
    const layout = crossing!,
      c = activeCrossing,
      car = this.car
    if (!this.onBypass && i >= layout.fork - 14 && i <= layout.fork) {
      const metres = ((layout.span[0] - i) * route.getLength()) / line.length,
        eta = metres / Math.max(6, car.speed)
      const prefer =
        this.lane < -1.8 && (car.kit.tires === 'T03' || (this.seed % 3 === 1 && this.lap === 2))
      if (i >= layout.fork - 1 && (prefer || c?.blockedWithin(eta + 1.5))) {
        this.onBypass = true
        this.bypassCount++
      }
    }
    if (this.onBypass) {
      const q = polyProjection(layout.bypass, p.x, p.z)
      if (q.along >= q.total - 3 || i > layout.merge + 4 || i < layout.fork - 16) this.onBypass = false
      else {
        const aim = polyPoint(layout.bypass, q.along + 6 + Math.max(0, car.speed) * 0.45)
        return this.steerToward(Math.atan2(aim.x - p.x, aim.z - p.z), 13)
      }
    }
    // Caught on the road by the barriers: stop short and wait (or recover).
    if (c?.blocked && i >= layout.fork - 1 && i < layout.span[0]) {
      const input = idle()
      input.brake = car.speed > 0.3 ? 1 : 0
      return input
    }
    return undefined
  }
  steerToward(yaw: number, speedLimit = 18) {
    const car = this.car
    const f = new Vector3(0, 0, 1).applyQuaternion(new Quaternion().copy(car.body.rotation()))
    const error = Math.atan2(
      Math.sin(yaw - Math.atan2(f.x, f.z)),
      Math.cos(yaw - Math.atan2(f.x, f.z)),
    )
    const desired = Math.max(8, speedLimit - 9 * Math.abs(error))
    const input = idle()
    input.gas = car.speed < desired ? 1 : 0
    input.brake = car.speed > desired + 2 ? 0.65 : 0
    input.turn = Math.max(-1, Math.min(1, error * 1.45 - car.actualYaw * 0.38))
    return input
  }
  needsRecovery(driving: boolean, outside: boolean) {
    if (this.finish) return false
    if (outside) return true
    if (this.car.freeze) return false
    const q = this.car.body.rotation()
    const tipped = 1 - 2 * (q.x * q.x + q.z * q.z) < 0.25
    const velocity = this.car.body.linvel()
    this.overturned = tipped ? this.overturned + 1 : 0
    this.stuck = driving && Math.hypot(velocity.x, velocity.z) < 0.4 ? this.stuck + 1 : 0
    return this.overturned >= 72 || this.stuck >= 240
  }
  reset(traffic: readonly Entry[] = [], anchor?: { x: number; z: number; yaw: number }) {
    const marker = branchGates[this.savedBranch]
    const p = anchor ?? marker?.p ?? line[this.lastGate]
    const yaw = anchor?.yaw ?? marker?.a ?? heading(this.lastGate)
    const rotation = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }
    const shape = this.car.body.collider(0).shape
    // Search behind the earned gate so a recovery can never skip a checkpoint.
    for (let row = 0; row < 8; row++) {
      for (const side of [0, -2.4, 2.4]) {
        const spot = {
          x: p.x + side * Math.cos(yaw) - row * 5 * Math.sin(yaw),
          y: this.car.config.com + 0.08,
          z: p.z - side * Math.sin(yaw) - row * 5 * Math.cos(yaw),
        }
        if (!anchor) spot.y += roadHeight(spot.z)
        const blocked = this.car.world.intersectionWithShape(
          spot,
          rotation,
          shape,
          R.QueryFilterFlags.EXCLUDE_DYNAMIC | R.QueryFilterFlags.EXCLUDE_SENSORS,
        )
        if (
          blocked ||
          traffic.some(
            ({ car }) =>
              car !== this.car &&
              shape.intersectsShape(
                spot,
                rotation,
                car.body.collider(0).shape,
                car.body.translation(),
                car.body.rotation(),
              ),
          )
        )
          continue
        this.car.reset(spot.x, spot.z, yaw, spot.y - this.car.config.com - 0.08)
        this.resets++
        this.stuck = this.overturned = this.lastDistance = this.branchDistance = 0
        this.index = nearby(spot.x, spot.z).index
        this.onBranch = !!marker
        this.onBypass = false
        return true
      }
    }
    return false
  }
  get progress() {
    if (this.onBranch && this.next >= 3 && this.next <= 5)
      return (
        (this.lap - 1) * line.length +
        Math.max(this.lastGate, Math.min(gateIndices[this.next] - 0.01, this.branchProgress))
      )
    const span = (gateIndices[this.next] - this.lastGate + line.length) % line.length
    const along = (this.index - this.lastGate + line.length) % line.length
    return (this.lap - 1) * line.length + this.lastGate + (along <= span ? along : 0)
  }
}
