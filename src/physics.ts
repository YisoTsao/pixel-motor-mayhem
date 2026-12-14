import { stock, modifiers, parts, type Part } from './parts'
import R from '@dimforge/rapier3d-compat'
import { Vector3 as V, Quaternion } from 'three'
import { chassisOf, type Chassis, type VehicleId } from './vehicles'
export const dt = 1 / 60
// V01 baseline kept for callers that show stock numbers; per-car values live in vehicles.ts.
export const tuning = chassisOf('V01')
// The front wheels ease toward the requested lock and bounded torque follows
// the resulting yaw target. Rapier integrates the body.
export const arcade = {
  /** Time constant (s) of the yaw-rate tracker while gripping. */
  yawTau: 0.055,
  /** Lateral acceleration the yaw target may ask for, in g. */
  lateralG: 1.32,
  /** Low / high speed yaw caps (deg/s). */
  yawLow: 108,
  yawHigh: 62,
  /** Extra lateral tire budget so the velocity follows the heading. */
  lateralGrip: 1.85,
  /** Low-speed precision and extra tire response at racing speed. */
  lateralStiffness: 2.2,
  racingStiffness: 4.2,
  /** Throttle ease in a long held full-lock corner (0 disables). */
  cornerEase: 0.48,
  /**
   * Height (0 ground, 1 centre of mass) where tire side forces act. Real
   * tires push at the contact patch, which rolled tall cars (V02) over in a
   * held corner; arcade cars lean a little and never tip from cornering.
   */
  rollCentre: 0.85,
  /** Upright spring (1/s²) and damping (1/s) on roll and pitch while grounded. */
  uprightSpring: 60,
  uprightDamping: 9,
  /**
   * Smooth-carve (2026-12-05, user: smoother turns, less realism). Wheel
   * angle eases in over steerIn and back over steerOut instead of jumping;
   * a reversal still answers on the next tick through the countersteer path.
   */
  steerIn: 0.11,
  steerOut: 0.075,
  /** Share of sideways speed turned into forward speed per second while gripping. */
  carve: 6,
  /**
   * Speed-sensitive steering (STEERING_PHYSICS_SPEC, 2026-12-07). Full-lock
   * front wheel angle at standstill and at the car's top speed, blended with
   * smoothstep(|v| / target). Chassis and parts scale the resulting angle.
   */
  steerLowDeg: 33,
  steerHighDeg: 12,
  /** Drift keeps its steering response and extra lock for corrections. */
  driftSteerTau: 0.045,
  driftExtraLockDeg: 2,
  /**
   * Drift carry (2026-12-11, user: drifts slid out sideways instead of on
   * through the bend). While drifting, sideways speed beyond driftSlipDeg of
   * slip bends toward the nose at driftCarve per second and is handed back
   * as forward speed (driftKeep of it), so the car flows along its nose.
   */
  driftCarve: 3.2,
  driftSlipDeg: 19,
  driftKeep: 0.85,
}
export type ChassisId = VehicleId
/** Ground under a wheel. Ice: low grip, nearly full speed. */
export type Surface = 'road' | 'grass' | 'dirt' | 'ice'
export const idle = () => ({ gas: 0, brake: 0, turn: 0, drift: false, boost: false })
export type Input = ReturnType<typeof idle>
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
const smooth = (x: number) => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}
const approach = (x: number, t: number, tau: number) => t + (x - t) * Math.exp(-dt / tau)
// Upshift points are fractions of the fitted car's asphalt speed target.
const shiftPoints = [0.23, 0.43, 0.63, 0.82]
const wheelLock = (speedRatio: number) =>
  arcade.steerLowDeg - (arcade.steerLowDeg - arcade.steerHighDeg) * smooth(speedRatio)
const maxYaw = (speed: number, chassis: Chassis) =>
  Math.min(
    ((arcade.yawLow - (arcade.yawLow - arcade.yawHigh) * smooth(speed / chassis.target)) * Math.PI / 180) *
      chassis.steering,
    (arcade.lateralG * 9.81) / Math.max(2, speed),
  )
export function gripScale(long: number, lat: number, limit: number) {
  return Math.min(1, Math.max(0, limit) / Math.max(1e-9, Math.hypot(long, lat)))
}
const vec = (p: R.Vector) => new V(p.x, p.y, p.z)
export function createWorld() {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = dt
  world.createCollider(R.ColliderDesc.cuboid(4000, 0.5, 4000).setTranslation(0, -0.5, 0))
  return world
}
export class Car {
  kit = stock()
  factors = modifiers(this.kit)
  installed = modifiers(this.kit)
  install(part: Part) {
    this.kit[parts[part].slot] = part
    this.installed = modifiers(this.kit)
  }
  private heldSteer = 0
  private turnAssistTicks = 0
  scoredDrift = 0
  driftTicks = 0
  private missedDriftTicks = 0
  driftEnergyThisTick = 0
  get sparkStage() {
    if (this.driftTicks >= 150) return 3
    if (this.driftTicks >= 84) return 2
    return this.driftTicks >= 36 ? 1 : 0
  }
  draftTime = 0
  modeSpeed = 1
  config: Chassis
  landingSpeed = 0
  airTicks = 0
  impactCooldown = 0
  lastVelocity = new V()
  didLand = false
  body: R.RigidBody
  energy = 50
  speed = 0
  /** 0 represents reverse. */
  gear = 1
  rpm = 900
  slip = 0
  contacts = 0
  load = 0
  boostTime = 0
  boosting = false
  boostLatch = false
  boostBlend = 0
  /** Eased 0..1 for the nitro alone (camera and screen effects; launch excluded). */
  nitroBlend = 0
  /** Free launch boost left after a perfect start, s (no turbo energy used). */
  launch = 0
  drift = 0
  steer = 0
  throttle = 0
  braking = 0
  reverseWait = 0
  surfaceFactor = 1
  actualYaw = 0
  freeze = 0
  wheelLoad = [0, 0, 0, 0]
  compression = [0, 0, 0, 0]
  /**
   * Read-only outputs for the racing VFX (never read back by the controller):
   * each wheel's ray hit on the real contact surface, that surface's normal,
   * and the tyre's sideways sliding speed at the contact patch (m/s, signed).
   * Valid where wheelLoad[i] > 0.
   */
  readonly wheelPoint = [new V(), new V(), new V(), new V()]
  readonly wheelNormal = [new V(0, 1, 0), new V(0, 1, 0), new V(0, 1, 0), new V(0, 1, 0)]
  readonly wheelSlip = [0, 0, 0, 0]
  angle = 0
  constructor(
    public world: R.World,
    x = 0,
    z = 0,
    yaw = 0,
    public surface: (x: number, z: number) => Surface = () => 'road',
    public readonly vehicleId: ChassisId = 'V01',
  ) {
    this.config = chassisOf(vehicleId)
    const {com,track,base,mass}=this.config
    this.body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, com+0.08, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
        .setCcdEnabled(true)
        .setCanSleep(false),
    )
    world.createCollider(
      R.ColliderDesc.roundCuboid(track*.55,com*(.24/.52),base*(1.91/2.65),.055)
        .setCollisionGroups(0x0002ffff)
        .setMass(mass)
        .setRestitution(0.08)
        .setFriction(0.15),
      this.body,
    )
    // Massless cabin volume: a car on its side or roof rests on this box
    // instead of sinking the roll cage or roof through the ground.
    world.createCollider(
      R.ColliderDesc.cuboid(track * 0.42, com * 0.55, base * 0.5)
        .setTranslation(0, com * 0.75, -base * 0.05)
        .setCollisionGroups(0x0002ffff)
        .setMass(0)
        .setRestitution(0.05)
        .setFriction(0.3),
      this.body,
    )
  }
  /**
   * Analog steering range (STEERING_PHYSICS_SPEC): the steering input share
   * (0..1) whose wheel angle already asks for the arcade yaw-rate cap at the
   * current speed. Keyboard ±1 always saturates the cap; analog input is
   * mapped onto 0..range so half a stick is about half the turn at any speed.
   * Read-only: uses the same formulas as step(), changes nothing.
   */
  analogRange(margin = 1.1) {
    const t = this.config,
      v = Math.abs(this.speed)
    if (v < 2) return 1
    const cap = maxYaw(v, t)
    const needed = Math.atan((cap * t.base) / v)
    const lockDeg = wheelLock(v / t.target)
    const full = (t.steering * this.factors.steer * lockDeg * Math.PI) / 180
    return clamp((needed / full) * margin, 0, 1)
  }
  reset(x: number, z: number, yaw: number, height = 0) {
    this.heldSteer = this.turnAssistTicks = 0
    this.body.setTranslation({ x, y: height + this.config.com+.08, z }, true)
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true)
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    for (let i = 0; i < this.body.numColliders(); i++) this.body.collider(i).setCollisionGroups(0x0002fffd)
    this.driftTicks = this.missedDriftTicks = this.driftEnergyThisTick = 0
    this.lastVelocity.set(0, 0, 0)
    this.airTicks = this.impactCooldown = this.draftTime = this.boostTime = 0
    this.didLand = this.boostLatch = false
    this.freeze = 60
    this.throttle = this.braking = this.steer = this.reverseWait = this.drift = this.boostBlend = this.nitroBlend = 0
    this.launch = 0
    this.boosting = false
    this.gear = 1
    this.rpm = 900
  }
  step(command: Input) {
    const mod = this.factors
    for (const field of Object.keys(mod) as (keyof typeof mod)[])
      mod[field] = approach(mod[field], this.installed[field], 0.25)
    const input = this.freeze > 0 ? idle() : command
    if (this.freeze > 0 && --this.freeze === 0)
      for (let i = 0; i < this.body.numColliders(); i++) this.body.collider(i).setCollisionGroups(0x0002ffff)
    const b = this.body,
      pos = vec(b.translation()),
      rot = new Quaternion().copy(b.rotation()),
      vel = vec(b.linvel()),
      omega = vec(b.angvel())
    const up = new V(0, 1, 0).applyQuaternion(rot),
      forward = new V(0, 0, 1).applyQuaternion(rot),
      left = new V(1, 0, 0).applyQuaternion(rot)
    const v = vel.dot(forward)
    this.speed = v
    this.actualYaw = omega.dot(up)
    this.slip = Math.atan2(vel.dot(left), Math.max(1.5, Math.abs(v)))
    const wheels = []
    const t = this.config,
      k = (t.mass / 4) * (2 * Math.PI * t.frequency) ** 2,
      c = 2 * t.damping * Math.sqrt((k * t.mass) / 4)
    const rayDir = up.clone().negate()
    this.wheelLoad.fill(0)
    this.wheelSlip.fill(0)
    this.compression.fill(-t.travel)
    for (let i = 0; i < 4; i++) {
      // Per-axle wheel size and track (V2.0 hot rod); V01-V03 have neither.
      const r = i < 2 ? (t.radiusFront ?? t.radius) : t.radius,
        track = i < 2 ? (t.trackFront ?? t.track) : t.track
      const anchor = new V(
        ((i % 2 ? 1 : -1) * track) / 2,
        t.rest + r - t.com - 9.81 / (2 * Math.PI * t.frequency) ** 2,
        ((i < 2 ? 1 : -1) * t.base) / 2,
      )
        .applyQuaternion(rot)
        .add(pos)
      const hit = this.world.castRayAndGetNormal(
        new R.Ray(anchor, rayDir),
        r + t.rest + t.travel,
        true,
        R.QueryFilterFlags.EXCLUDE_DYNAMIC | R.QueryFilterFlags.EXCLUDE_SENSORS,
      )
      if (!hit || hit.normal.y < 0.707 || up.dot(hit.normal) < 0.5) continue
      const point = anchor.addScaledVector(rayDir, hit.timeOfImpact),
        n = vec(hit.normal),
        pv = omega.clone().cross(point.clone().sub(pos)).add(vel)
      const groundBody = hit.collider.parent()
      if (groundBody?.isKinematic()) {
        const platformVelocity = vec(groundBody.angvel())
          .cross(point.clone().sub(groundBody.worldCom()))
          .add(groundBody.linvel())
        pv.sub(platformVelocity)
      }
      const x = clamp(t.rest + r - hit.timeOfImpact, -t.travel, t.travel)
      const load = clamp(k * x - c * pv.dot(up), 0, (2.5 * t.mass * 9.81) / 4)
      const surface = this.surface(point.x, point.z)
      this.compression[i] = x
      this.wheelLoad[i] = load
      this.wheelPoint[i].copy(point)
      this.wheelNormal[i].copy(n)
      wheels.push({
        i,
        n,
        pv,
        point,
        load,
        mu: t.grip * (surface === 'road' ? mod.grip : surface === 'grass' ? 0.8 : surface === 'ice' ? 0.42 : 0.72),
        factor:
          surface === 'road'
            ? mod.asphalt
            : surface === 'ice'
              ? 0.92 * mod.asphalt
              : Math.min(1, (surface === 'grass' ? 0.70 : 0.76) * t.offroad * mod.offroad),
      })
    }
    this.load = wheels.reduce((s, w) => s + w.load, 0)
    this.contacts = wheels.length
    const ground = this.contacts >= 2
    this.didLand = ground && this.airTicks >= 3
    if (this.didLand) {
      this.landingSpeed = Math.max(0, -vel.y)
      this.impactCooldown = Math.max(
        this.impactCooldown,
        this.landingSpeed > 7 ? 0.5 : this.landingSpeed > 3 ? 0.3 : 0.15,
      )
    }
    if (ground) this.airTicks = 0
    else this.airTicks++
    if (this.lastVelocity.distanceTo(vel) > 2 && this.airTicks === 0) this.impactCooldown = 0.25
    this.impactCooldown = Math.max(0, this.impactCooldown - dt)
    this.lastVelocity.copy(vel)
    const reversingSteer = input.turn * this.steer < 0
    // A deliberate countersteer takes priority over the outgoing turn's momentum.
    const directSteer = ground && v > 4 && !input.drift && this.drift < 0.1 &&
      this.impactCooldown === 0 && Math.abs(input.turn) >= 0.8
    if (!directSteer) this.turnAssistTicks = 0
    if (directSteer && reversingSteer && Math.abs(this.steer) >= 0.45)
      this.turnAssistTicks = 6
    // Ease normal turn-in while keeping drift and deliberate countersteer responsive.
    this.steer =
      this.turnAssistTicks
        ? input.turn
        : this.drift < 0.1
          ? approach(this.steer, input.turn, Math.abs(input.turn) > Math.abs(this.steer) ? arcade.steerIn : arcade.steerOut)
          : approach(this.steer, input.turn, arcade.driftSteerTau)
    this.throttle = approach(this.throttle, input.gas, 0.08)
    this.braking = approach(this.braking, input.brake, 0.05)
    this.reverseWait = input.brake && v < 0.5 ? this.reverseWait + dt : 0
    const reverse = this.reverseWait >= 0.15
    if (!input.boost) {
      this.boostLatch = false
      this.boosting = false
    }
    if (input.boost && !this.boostLatch && this.energy >= 25) {
      this.boosting = true
      this.boostLatch = true
      this.boostTime = 0
    }
    if (this.boosting) {
      this.boostTime += dt
      if (ground) this.energy = Math.max(0, this.energy - 30 * mod.drain * dt)
      if (this.energy <= 0 || this.boostTime >= 3 - 1e-9) this.boosting = false
    }
    const boosted = this.boosting || this.launch > 0
    this.boostBlend = approach(this.boostBlend, boosted ? 1 : 0, boosted ? 0.15 : 0.25)
    this.nitroBlend = approach(this.nitroBlend, this.boosting ? 1 : 0, this.boosting ? 0.15 : 0.25)
    this.launch = Math.max(0, this.launch - dt)
    const drifting =
      ground && this.impactCooldown === 0 && input.drift && v >= 10 && Math.abs(this.steer) >= 0.15
    this.drift = approach(this.drift, drifting ? 1 : 0, drifting ? 0.18 : 0.3)
    this.driftEnergyThisTick = 0
    if (
      drifting &&
      !this.boosting &&
      Math.abs(this.slip) >= Math.PI / 15 &&
      Math.abs(this.slip) <= Math.PI / 4
    ) {
      this.scoredDrift += dt
      this.driftTicks++
      this.missedDriftTicks = 0
      this.driftEnergyThisTick = 12 * mod.energy * dt
      this.energy = Math.min(100, this.energy + this.driftEnergyThisTick)
    } else if (++this.missedDriftTicks > 12) {
      this.driftTicks = 0
    }
    if (this.load)
      this.surfaceFactor = approach(
        this.surfaceFactor,
        wheels.reduce((s, w) => s + w.load * w.factor, 0) / this.load,
        0.2,
      )
    // Ease off the accelerator in a held hairpin so the player can keep holding gas.
    this.heldSteer = ground && input.gas > 0.8 && !input.brake && !input.drift && Math.abs(input.turn) > 0.8
      ? Math.min(3, this.heldSteer + dt)
      : Math.max(0, this.heldSteer - 3 * dt)
    const cornerAssist = 1 - arcade.cornerEase * smooth((this.heldSteer - 0.35) / 0.9)
    const straightTarget =
        (reverse ? 6 : t.target * mod.speed * this.surfaceFactor * this.modeSpeed) *
        (1 + mod.boost * this.boostBlend),
      target = straightTarget * cornerAssist,
      q = Math.abs(v) / target
    const drag = (s: number) => 0.3 + 0.0012 * s * s
    const power = reverse ? -this.braking * 0.55 : input.brake || v < -0.5 ? 0 : this.throttle
    const roadRatio = Math.max(0, v) / (t.target * mod.speed)
    let gear = 1,
      shiftDip = 0
    for (const threshold of shiftPoints) {
      if (roadRatio >= threshold) gear++
      shiftDip = Math.max(shiftDip, 1 - smooth(Math.abs(roadRatio - threshold) / 0.024))
    }
    this.gear = reverse || v < -0.5 ? 0 : gear
    const lower = shiftPoints[gear - 2] ?? 0,
      upper = shiftPoints[gear - 1] ?? 1,
      revs = clamp((roadRatio - lower) / (upper - lower), 0, 1)
    const idleRpm = gear === 1 ? 900 : 3300
    this.rpm = this.gear === 0
      ? 900 + 3500 * clamp(-v / 6, 0, 1)
      : idleRpm + (7100 - idleRpm) * revs
    const launchTorque = 0.86 + 0.14 * smooth(roadRatio / 0.32)
    const driveScale = reverse ? 1 : launchTorque * (1 - 0.14 * shiftDip)
    let request =
      power *
      (t.accel * mod.accel * driveScale * (1 + 0.35 * this.boostBlend) * (1 - smooth((q - 0.65) / 0.35)) +
        drag(target) * smooth(q))
    const brake = reverse ? 0 : v < -0.5 ? this.throttle : this.braking
    request -=
      Math.sign(v) *
      Math.min(
        Math.abs(v) / dt,
        drag(v) + t.brake * mod.brake * brake +
          3 * Math.max(0, Math.abs(v) - straightTarget) +
          Math.min(4, 3 * Math.max(0, Math.min(Math.abs(v), straightTarget) - target)),
      )
    const lockDeg = wheelLock(Math.abs(v) / t.target) + arcade.driftExtraLockDeg * this.drift
    this.angle = (this.steer * t.steering * mod.steer * lockDeg * Math.PI) / 180
    const recovery = smooth(((Math.abs(this.slip) * 180) / Math.PI - 45) / 20)
    // Blend countersteer into the actual front wheel angle as the rear breaks away.
    // Recovery consumes the same contact patch budget as a driver steering input.
    const countersteer = this.drift * smooth(((Math.abs(this.slip) * 180) / Math.PI - 27) / 23)
    this.angle += (clamp(this.slip, -0.52, 0.52) - this.angle) * countersteer
    const yawCap = maxYaw(Math.abs(v), t)
    const slipLimit = (this.drift * 20 * Math.PI) / 180
    const slipError = Math.sign(this.slip) * Math.max(0, Math.abs(this.slip) - slipLimit)
    const requestedYaw = clamp((v * Math.tan(this.angle)) / t.base, -yawCap, yawCap) + slipError * 2
    const excessYaw = this.actualYaw - requestedYaw
    // Boost trades some front drive for cornering within the same tire grip budget.
    const frontDrive =
      request > 0
        ? 1 - 0.9 * this.boostBlend * smooth(Math.abs(this.steer)) * smooth((v - 10) / 5)
        : 1
    const stiffness = arcade.lateralStiffness +
      (arcade.racingStiffness - arcade.lateralStiffness) * smooth((Math.abs(v) - 3) / 9)
    let used = 0
    for (const w of wheels) {
      const f = forward
          .clone()
          .applyAxisAngle(up, w.i < 2 ? this.angle : 0)
          .projectOnPlane(w.n)
          .normalize(),
        r = w.n.clone().cross(f)
      const side = w.pv.dot(r),
        u = w.pv.dot(f),
        alpha = Math.atan2(side, Math.max(Math.abs(u), 1.5))
      this.wheelSlip[w.i] = side
      let lat =
        -t.mass *
        9.81 *
        0.35 *
        alpha *
        t.stiffnessScale *
        (1 + (stiffness - 1) * (1 - this.drift)) *
        (1 - (w.i >= 2 ? 0.45 * (t.driftRearRelease ?? 1) : 0) * this.drift * (1 - recovery))
      // Unload front lateral demand when it would amplify excess yaw. The rear
      // tires then supply a restoring moment without exceeding their grip circle.
      if (w.i < 2 && excessYaw * lat > 0 && v > 4) lat *= 1 - smooth(Math.abs(excessYaw) / 0.7)
      const driveBudget =
        1 -
        smooth(((Math.abs(this.slip) * 180) / Math.PI - 16) / 24) * (v > 3 && power > 0 ? 0.88 : 0)
      const driveShare = w.i < 2 ? frontDrive : 1
      const lon = (driveShare * driveBudget * t.mass * request * w.load) / Math.max(1, this.load),
        limit = w.mu * w.load * (1 - this.drift * (w.i >= 2 ? 0.42 * (t.driftRearRelease ?? 1) * (1 - recovery) : 0.1)),
        // Arcade lateral budget: tires hold the line harder sideways than they
        // can push forward, fading out as a drift takes over.
        latScale = 1 + (arcade.lateralGrip - 1) * (1 - this.drift),
        s = gripScale((lon / mod.ellipse) * latScale, lat, limit * latScale)
      used += Math.min(1, Math.hypot(lon * latScale, lat) / Math.max(1, limit * latScale))
      const force = up
        .clone()
        .multiplyScalar(w.load)
        .addScaledVector(f, lon * s)
      b.applyImpulseAtPoint(force.multiplyScalar(dt), w.point, true)
      // Side force at the roll centre: same lateral grip, little roll moment.
      const lift = up.clone().multiplyScalar(pos.clone().sub(w.point).dot(up) * arcade.rollCentre)
      b.applyImpulseAtPoint(r.clone().multiplyScalar(lat * s * dt), w.point.clone().add(lift), true)
    }
    if (wheels.length) {
      // Keep the chassis level with the ground under its wheels: a bounded
      // spring-damper on roll and pitch only (yaw is the steering's job).
      const normal = wheels.reduce((n, w) => n.add(w.n), new V()).normalize()
      const axis = up.clone().cross(normal),
        angle = Math.asin(clamp(axis.length(), 0, 1))
      const tiltRate = omega.clone().sub(up.clone().multiplyScalar(omega.dot(up)))
      const inertia = b.principalInertia()
      const scale = Math.max(inertia.x, inertia.z) * (wheels.length / 4)
      const torque = (axis.lengthSq() > 1e-10 ? axis.normalize().multiplyScalar(angle * arcade.uprightSpring) : new V())
        .addScaledVector(tiltRate, -arcade.uprightDamping)
        .multiplyScalar(scale * dt)
      b.applyTorqueImpulse(torque, true)
    }
    if (ground) {
      const targetYaw = clamp((v * Math.tan(this.angle)) / t.base, -yawCap, yawCap)
      const torque = clamp(
        (1500 * (targetYaw - this.actualYaw) * mod.yaw) / 0.22,
        -0.25 * t.mass * 9.81 * t.base,
        0.25 * t.mass * 9.81 * t.base,
      )
      const direction = Math.sign(input.turn)
      const yawInNewDirection = this.actualYaw * direction
      const assistTarget = Math.min(0.24, Math.abs(targetYaw))
      if (this.turnAssistTicks && yawInNewDirection < assistTarget) {
        const limit = 0.85 * t.mass * 9.81 * t.base
        const assist = Math.min(limit, 1500 * (assistTarget - yawInNewDirection) / (2 * dt))
        b.applyTorqueImpulse(up.multiplyScalar(direction * assist * dt), true)
        this.turnAssistTicks--
      } else if (this.drift < 0.1 && this.impactCooldown === 0 && Math.abs(v) > 1) {
        // Arcade yaw tracker: close the yaw-rate gap with a bounded torque
        // impulse over arcade.yawTau, independent of tire saturation.
        this.turnAssistTicks = 0
        const inertia = b.principalInertia().y * mod.yaw
        const gain = 1 - Math.exp(-dt / arcade.yawTau)
        const limit = 1.2 * t.mass * 9.81 * t.base * dt * (wheels.length / 4)
        // If the car starts sliding across its own heading, let the tires
        // bring it back in line before asking for more rotation.
        const gripYaw = clamp(targetYaw + this.slip * 2, -yawCap, yawCap)
        const impulse = clamp(inertia * (gripYaw - this.actualYaw) * gain, -limit, limit)
        b.applyTorqueImpulse(up.multiplyScalar(impulse), true)
      } else {
        this.turnAssistTicks = 0
        b.applyTorqueImpulse(up.multiplyScalar(torque * (1 - used / wheels.length) * dt), true)
      }
      // Carve: while the tires grip, bend the velocity toward the heading at
      // the centre of mass (no roll moment, no speed gain) so the car follows
      // its nose smoothly instead of scrubbing sideways.
      if (this.drift < 0.1 && this.impactCooldown === 0 && Math.abs(v) > 3 && wheels.length >= 3) {
        const sideways = vel.dot(left),
          keep = Math.exp(-arcade.carve * dt),
          removed = sideways * (1 - keep)
        const along = Math.sign(v) * Math.sqrt(Math.max(0, v * v + sideways * sideways - (sideways - removed) ** 2)) - v
        b.applyImpulse(left.clone().multiplyScalar(-removed * t.mass).addScaledVector(forward, along * t.mass * 0.5), true)
      }
      if (this.drift >= 0.1 && this.impactCooldown === 0 && Math.abs(v) > 3 && wheels.length >= 3) {
        const sideways = vel.dot(left),
          hold = Math.abs(v) * Math.tan((arcade.driftSlipDeg * Math.PI) / 180),
          excess = Math.sign(sideways) * Math.max(0, Math.abs(sideways) - hold),
          removed = excess * (1 - Math.exp(-arcade.driftCarve * (t.driftCarve ?? 1) * this.drift * dt))
        const along = Math.sign(v) * Math.sqrt(Math.max(0, v * v + sideways * sideways - (sideways - removed) ** 2)) - v
        b.applyImpulse(left.clone().multiplyScalar(-removed * t.mass).addScaledVector(forward, along * t.mass * arcade.driftKeep), true)
      }
    } else if (!wheels.length && Math.abs(omega.y) < (25 * Math.PI) / 180) {
      b.applyTorqueImpulse({ x: 0, y: this.steer * 90 * dt, z: 0 }, true)
    }
  }
}
export class Clock {
  remainder = 0
  dropped = 0
  advance(seconds: number, step: () => void) {
    this.dropped += Math.max(0, seconds - 0.1)
    this.remainder += Math.min(0.1, Math.max(0, seconds))
    while (this.remainder + 1e-10 >= dt) {
      step()
      this.remainder -= dt
    }
  }
}
