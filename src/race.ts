import { Car, idle } from './physics'
import {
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
} from './track'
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
  lastDistance = 0
  onBranch = false
  branchDistance = 0
  branchProgress = 0
  branchCount = 0
  savedBranch = -1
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
    if (this.next === 3 && index >= 67 && index <= 85 && index !== this.lastGate) {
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
      look = Math.floor(4 + Math.max(0, car.speed) * 0.24)
    const target = line[(i + look) % line.length],
      a = heading((i + look) % line.length)
    const ahead = (i + look) % line.length,
      offset =
        this.lap <= 2 && this.lane > 0 && ahead >= pitEntry && ahead <= pitExit
          ? pitOffset(ahead, Math.abs(Math.floor(this.lane * 3)) % 3)
          : this.lane
    const chooseDirt =
      this.lane < -1.8 && (this.car.kit.tires === 'T03' || (this.seed % 3 === 1 && this.lap === 2))
    if (chooseDirt && this.next >= 3 && this.next <= 5 && ((i >= 65 && i <= 75) || this.onBranch)) {
      const q = branchProjection(p.x, p.z)
      if (q.along < q.total - 1 || this.next < 5) {
        const aim = branchPoint(q.along + 8 + Math.max(0, car.speed) * 0.57)
        return this.steerToward(Math.atan2(aim.x - p.x, aim.z - p.z))
      }
    }
    const yaw = Math.atan2(
      target.x + Math.cos(a) * offset - p.x,
      target.z - Math.sin(a) * offset - p.z,
    )
    return this.steerToward(yaw)
  }
  steerToward(yaw: number) {
    const car = this.car
    const f = new Vector3(0, 0, 1).applyQuaternion(new Quaternion().copy(car.body.rotation()))
    const error = Math.atan2(
      Math.sin(yaw - Math.atan2(f.x, f.z)),
      Math.cos(yaw - Math.atan2(f.x, f.z)),
    )
    const desired = Math.max(8, 18 - 9 * Math.abs(error))
    const input = idle()
    input.gas = car.speed < desired ? 1 : 0
    input.brake = car.speed > desired + 2 ? 0.65 : 0
    input.turn = Math.max(-1, Math.min(1, error * 1.45 - car.actualYaw * 0.38))
    return input
  }
  reset() {
    this.resets++
    this.stuck = 0
    if (this.savedBranch >= 0) {
      const m = branchGates[this.savedBranch]
      this.car.reset(m.p.x, m.p.z, m.a)
      this.branchDistance = 0
      return
    }
    const p = line[this.lastGate]
    this.car.reset(p.x, p.z, heading(this.lastGate))
    this.lastDistance = 0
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
