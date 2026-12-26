import R from '@dimforge/rapier3d-compat'
import { Car, dt, idle } from './physics'
import {
  circuit,
  spacing,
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
  route,
  branchProjection,
  branchPoint,
  branchGates,
  raceLaps,
  sprint,
  widthScale,
} from './track'
import { drawParts, type Part } from './parts'
import { Vector3, Quaternion } from 'three'
export const gateIndices = nearestGateIndices()
// Bot pace plan: the fastest speed each centreline point can be taken at
// (lateral grip on the local radius), then a backward pass so the bot brakes
// in time for the next bend. Read by `steerToward` instead of a fixed limit.
const aiGrip = 0.95,
  aiBrake = 9.5
export const pacePlan = (() => {
  const n = line.length,
    ds = route.getLength() / n,
    span = 4
  const plan = line.map((_, i) => {
    let bend = heading((i + span) % n) - heading((i - span + n) % n)
    bend = Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend)))
    const curvature = bend / (2 * span * ds)
    return curvature < 1e-4 ? 90 : Math.sqrt((aiGrip * 9.81) / curvature)
  })
  for (let pass = 0; pass < 2; pass++)
    for (let k = n - 1; k >= 0; k--) {
      const next = plan[(k + 1) % n]
      plan[k] = Math.min(plan[k], Math.sqrt(next * next + 2 * aiBrake * ds))
    }
  return plan
})()
export class Entry {
  seed = 0
  /** Start slot, 0 at the front: the last tie-break of the race order. */
  grid = 0
  /** Bot driving skill, 0.9–1 of the pace plan (the player ignores it). */
  skill = 1
  /** Learned corner margin: drops when the car runs wide, creeps back after. */
  margin = 1
  /** Seconds spent stuck nose-in, and seconds left backing out. */
  private pinned = 0
  private backing = 0
  pitLap = 0
  /** Pit lanes fit parts (Grand Prix); time trials and eliminations race as they start. */
  pits = true
  /** Laps never end the race (elimination): the car keeps lapping until it is out. */
  endless = false
  pitChoice: Part | null = null
  /** Upgrade card the player picked (0-2) for the next stop; any pit lane fits it. */
  pitWish = -1
  next = 1
  lap = 1
  finish = 0
  lastLapStart = 0
  bestLap = 0
  resets = 0
  lastGate = 0
  index = 0
  stuck = 0
  /** Bot: best race progress so far and ticks since it last grew. */
  private bestProgress = -Infinity
  private stalled = 0
  overturned = 0
  lastDistance = 0
  lastAcross = 0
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
      this.pits &&
      this.index < pitPick &&
      index >= pitPick &&
      index - pitPick < 2 &&
      this.lap < raceLaps &&
      this.pitLap !== this.lap &&
      this.next === 0
    ) {
      const offset = offsetAt(p.x, p.z, index),
        lane = Math.round((-offset - 9.1) / 3.25)
      const inLane = lane >= 0 && lane < 3 && Math.abs(offset - pitOffset(index, lane)) <= 1.62
      // A picked card wins over the lane, as long as the car is in the pit lanes.
      const inPits = offset < -6 && offset > pitOffset(index, 2) - 2
      if (inLane || (this.pitWish >= 0 && inPits)) {
        this.pitChoice = drawParts(this.seed, this.lap)[this.pitWish >= 0 ? this.pitWish : lane]
        this.pitWish = -1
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
    const across = dx * Math.cos(a) - dz * Math.sin(a)
    const crossed = this.lastDistance < 0 && signed >= 0
    // Test the position at the gate plane, before a diagonal exit can leave its width.
    const atGate = crossed
      ? this.lastAcross + (across - this.lastAcross) * (-this.lastDistance / (signed - this.lastDistance))
      : across
    // Gates span the road between the guardrails (±11 m).
    if (!this.finish && crossed && Math.abs(atGate) < 10.5 * widthScale(gate)) {
      this.onBranch = false
      this.savedBranch = -1
      this.branchDistance = 0
      this.lastGate = gate
      if (this.next === 0 || (sprint && this.next === gateIndices.length - 1)) {
        // Sprint: the last checkpoint is the finish line at the foot.
        // When inside this step the car met the line: two cars crossing in the
        // same step still finish apart.
        const cross = time - (dt * signed) / (signed - this.lastDistance)
        const elapsed = cross - this.lastLapStart
        this.lastLapStart = cross
        if (!this.bestLap || elapsed < this.bestLap) this.bestLap = elapsed
        if ((sprint || ++this.lap > raceLaps) && !this.endless) this.finish = cross
      }
      this.next = (this.next + 1) % gateIndices.length
      this.lastDistance = 0
    } else this.lastDistance = signed
    this.lastAcross = across
  }
  /** Metres the bot moves off its lane to pass or give room, eased. */
  private dodge = 0
  /**
   * Room for the cars around (2026-12-26): pass a slower car on the free
   * side, keep apart from one alongside, and tuck in behind when both sides
   * are taken instead of leaning on it. Returns the speed that allows.
   */
  private traffic(others: readonly Entry[]) {
    const p = this.car.body.translation(),
      a = heading(this.index),
      side = offsetAt(p.x, p.z, this.index),
      edge = 4.6 * widthScale(this.index)
    const seen = others.flatMap((o) => {
      if (o === this || !o.car.body.isEnabled()) return []
      const q = o.car.body.translation(),
        dx = q.x - p.x,
        dz = q.z - p.z
      if (Math.abs(dx) > 24 || Math.abs(dz) > 24) return []
      const ahead = dx * Math.sin(a) + dz * Math.cos(a),
        across = dx * Math.cos(a) - dz * Math.sin(a)
      return [{ ahead, across, at: side + across, speed: o.car.speed, slot: o.grid }]
    })
    let want = 0,
      limit = Infinity
    const block = seen
      .filter((o) => o.ahead > 1.5 && o.ahead < 8 + Math.max(0, this.car.speed - o.speed) * 1.6 && Math.abs(o.across) < 2.5 && o.speed < this.car.speed + 1)
      .sort((x, y) => x.ahead - y.ahead)[0]
    if (block) {
      const free = [block.at - 3, block.at + 3].filter(
        (c) => Math.abs(c) <= edge && !seen.some((o) => o !== block && o.ahead > -5 && o.ahead < block.ahead + 6 && Math.abs(o.at - c) < 2.3),
      )
      if (free.length) want = free.sort((x, y) => Math.abs(x - side) - Math.abs(y - side))[0] - this.lane
      else {
        want = side - this.lane
        limit = Math.max(6, block.speed + (block.ahead - 6) * 0.9)
      }
    }
    for (const o of seen)
      if (Math.abs(o.ahead) < 4.6 && Math.abs(o.across) < 2.6) {
        // Level cars split by grid slot, so both never pick the same side.
        const away = Math.abs(o.across) > 0.2 ? -Math.sign(o.across) : this.grid < o.slot ? -1 : 1
        want = Math.max(-edge, Math.min(edge, o.at + away * 3)) - this.lane
        // Nose to tail and overlapping: the car behind lets go first.
        if (o.ahead > 1.5 && Math.abs(o.across) < 1.6) limit = Math.min(limit, Math.max(6, o.speed - 1.5))
      }
    this.dodge += Math.max(-4 * dt, Math.min(4 * dt, want - this.dodge))
    return limit
  }
  drive(others: readonly Entry[] = []) {
    const car = this.car,
      p = car.body.translation()
    // Past the finish of the sprint: brake to a stop on the run-off.
    if (sprint && this.finish) {
      const stop = idle()
      stop.brake = 1
      return stop
    }
    // Running wide past the kerb teaches the bot to take bends a bit slower.
    const inPits = this.index >= pitEntry - 2 && this.index <= pitExit + 2,
      wide =
        !inPits &&
        !this.onBranch &&
        nearby(p.x, p.z).distance - Math.abs(this.lane + this.dodge) > 4.2
    this.margin = Math.min(1, Math.max(0.72, this.margin + (wide ? -0.004 : 0.0003)))
    const i = this.index,
      look = circuit
        ? // Same aim distance in metres as M01 on the longer course spacing.
          Math.max(2, Math.round(((4 + Math.max(0, car.speed) * 0.24) * 2.24) / spacing))
        : Math.floor(4 + Math.max(0, car.speed) * 0.24)
    const target = line[(i + look) % line.length],
      a = heading((i + look) % line.length)
    const ahead = (i + look) % line.length,
      pitting = this.pits && this.lap < raceLaps && this.lane > 0 && ahead >= pitEntry && ahead <= pitExit,
      offset = pitting ? pitOffset(ahead, Math.abs(Math.floor(this.lane * 3)) % 3) : this.lane + this.dodge
    const room = pitting || inPits ? Infinity : this.traffic(others)
    // Pit lane speed limit: the lane swing and the gantry posts need a slow car.
    const pitLimit =
      pitting || (this.pits && this.lap < raceLaps && this.lane > 0 && i >= pitEntry - 4 && i <= pitExit + 3)
        ? 15
        : Infinity
    // The M01 shortcut is closed (2026-12-11, one road): bots stay on it.
    const chooseDirt = false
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
        return this.steerToward(Math.atan2(aim.x - p.x, aim.z - p.z), 17)
      }
    }
    const yaw = Math.atan2(
      target.x + Math.cos(a) * offset - p.x,
      target.z - Math.sin(a) * offset - p.z,
    )
    return this.steerToward(yaw, Math.min(this.pace(), pitLimit, room))
  }
  /** Planned speed a little ahead of the car, scaled by skill and grip. */
  pace() {
    const n = line.length
    let v = Infinity
    for (let k = 0; k <= 3; k++) v = Math.min(v, pacePlan[(this.index + k) % n])
    // Loose surfaces under the wheels cost grip.
    const loose = this.car.surfaceFactor < 0.95 ? 0.8 : 1
    // Tall cars roll more: scale the plan by grip and centre-of-mass height.
    const c = this.car.config,
      balance = Math.min(1.05, c.grip * Math.sqrt(0.52 / c.com))
    return v * this.skill * this.margin * balance * loose
  }
  steerToward(yaw: number, speedLimit = this.pace()) {
    const car = this.car
    const f = new Vector3(0, 0, 1).applyQuaternion(new Quaternion().copy(car.body.rotation()))
    const error = Math.atan2(
      Math.sin(yaw - Math.atan2(f.x, f.z)),
      Math.cos(yaw - Math.atan2(f.x, f.z)),
    )
    const desired = Math.max(8, speedLimit - 14 * Math.max(0, Math.abs(error) - 0.04))
    const input = idle()
    // Pinned against a wall or another car: back out, wheel turned away.
    this.pinned = car.speed < 1.2 && Math.abs(error) > 0.25 ? this.pinned + dt : Math.max(0, this.pinned - dt)
    if (this.backing > 0 || this.pinned > 0.9) {
      if (this.backing <= 0) this.backing = 1.3
      this.backing -= dt
      if (this.backing <= 0) this.pinned = 0
      input.brake = 1
      input.turn = -Math.sign(error)
      return input
    }
    input.gas = car.speed < desired ? 1 : 0
    input.brake = car.speed > desired + 2 ? 0.65 : 0
    input.turn = Math.max(-1, Math.min(1, error * 1.45 - car.actualYaw * 0.38))
    return input
  }
  needsRecovery(driving: boolean, outside: boolean, bot = false) {
    // Finished cars drive on (cool-down lap) and can still be put back on a
    // circuit; at a sprint's end they brake to a stop on purpose.
    if (this.finish && sprint) return false
    if (outside) return true
    // A bot that ran wide past its next gate without scoring it goes back,
    // as a player would with R, instead of lapping without counting.
    // Gates no longer score after the finish: only the stuck and overturned checks apply.
    const scoring = bot && !this.finish
    if (scoring && !this.onBranch) {
      const past = (this.index - gateIndices[this.next] + line.length) % line.length
      if (past > 12 && past < 60) return true
    }
    if (this.car.freeze) return false
    const q = this.car.body.rotation()
    const tipped = 1 - 2 * (q.x * q.x + q.z * q.z) < 0.25
    const velocity = this.car.body.linvel()
    this.overturned = tipped ? this.overturned + 1 : 0
    this.stuck = driving && Math.hypot(velocity.x, velocity.z) < 0.4 ? this.stuck + 1 : 0
    // A bot rocking in place (trapped behind a rail, nose in a corner) moves
    // but gains no ground: recover after 15 s without progress.
    if (scoring) {
      const progress = this.progress
      if (progress > this.bestProgress + 0.5) {
        this.bestProgress = progress
        this.stalled = 0
      } else this.stalled++
    }
    return this.overturned >= 72 || this.stuck >= 240 || (scoring && this.stalled >= 900)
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
        if (!anchor) spot.y += roadHeight(spot.z, spot.x)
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
        this.stalled = 0
        this.bestProgress = this.progress
        this.pinned = this.backing = this.dodge = 0
        this.index = nearby(spot.x, spot.z).index
        this.onBranch = !!marker
        return true
      }
    }
    return false
  }
  /** Past the next gate along the road without having scored it. */
  missedGate() {
    if (this.onBranch) return false
    const past = (this.index - gateIndices[this.next] + line.length) % line.length
    return past > 12 && past < 60
  }
  /**
   * Centreline samples since the last gate, measured between samples and
   * negative on the grid. Orders cars whose `progress` is the same.
   */
  get along() {
    const p = this.car.body.translation(),
      c = line[this.index],
      a = heading(this.index),
      n = line.length,
      ahead = ((p.x - c.x) * Math.sin(a) + (p.z - c.z) * Math.cos(a)) / (route.getLength() / n)
    // To a hundredth: rounding noise must not decide between level cars.
    return Math.round((((this.index - this.lastGate + n * 1.5) % n) - n / 2 + ahead) * 100) / 100
  }
  get progress() {
    if (this.onBranch && this.next >= 3 && this.next <= 5)
      return (
        (this.lap - 1) * line.length +
        Math.max(this.lastGate, Math.min(gateIndices[this.next] - 0.01, this.branchProgress))
      )
    const span = (gateIndices[this.next] - this.lastGate + line.length) % line.length
    const half = line.length / 2
    const along = (this.index - this.lastGate + line.length + half) % line.length - half
    return (this.lap - 1) * line.length + this.lastGate + Math.max(0, Math.min(span - 0.01, along))
  }
}

/**
 * Leader first, never a tie: finish time, then race progress, then metres
 * along the road (cars on the same centreline sample, or still behind the
 * start line), then the grid slot.
 */
export function compareRaceOrder(a: Entry, b: Entry) {
  if (a.finish || b.finish) {
    if (!a.finish) return 1
    if (!b.finish) return -1
    return a.finish - b.finish || a.grid - b.grid
  }
  return b.progress - a.progress || b.along - a.along || a.grid - b.grid
}

/** Every car in race order; places are the index plus one, so 1…n without repeats. */
export const raceOrder = (entries: readonly Entry[]) => entries.slice().sort(compareRaceOrder)

export function racePlace(entries: readonly Entry[], player: Entry) {
  return raceOrder(entries).indexOf(player) + 1
}
