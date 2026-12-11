// Unified driver input (Mobile Analog Control V5.0, docs/INPUT_MANAGER_SPEC.md).
// Every device (keyboard, touch buttons, virtual analog stick, gamepad) writes
// one VehicleInput per physics tick; the car only ever sees that, converted to
// the physics `Input` it has always used. Nothing here integrates motion:
// steering stays a *target* (-1..+1) that physics.ts turns into a wheel angle.
import type { Input } from './physics'

export interface VehicleInput {
  /** -1 full right … +1 full left (physics convention: +turn = left / +yaw). */
  steering: number
  throttle: number
  brake: number
  drift: boolean
  nitro: boolean
}

export const neutral = (): VehicleInput => ({ steering: 0, throttle: 0, brake: 0, drift: false, nitro: false })

export function toPhysics(v: VehicleInput): Input {
  return {
    turn: clamp(v.steering, -1, 1),
    gas: clamp(v.throttle, 0, 1),
    brake: clamp(v.brake, 0, 1),
    drift: v.drift,
    boost: v.nitro,
  }
}

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
const smooth = (x: number) => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Analog steering shaping. Applied only to analog sources (virtual stick,
 * gamepad axis); keyboard and arrow buttons stay digital ±1 so the arcade
 * feel Yiso asked for on 2026-12-04 is unchanged for them.
 */
export interface SteerShape {
  /** Share of the stick radius that reads as zero (0.08–0.12 recommended). */
  deadZone: number
  /** Response curve exponent: 1 linear, >1 finer near centre. */
  curve: number
  /** Output gain after the curve; >1 reaches full lock before full deflection. */
  sensitivity: number
  /** Time constant (s) while steering out from centre. Keep tiny: arcade. */
  steerTau: number
  /** Time constant (s) toward centre / on release. */
  returnTau: number
  /** High-speed assist: largest share of lock removed at top speed (0 off). */
  highSpeedAssist: number
  /** Linear part of the stick reaches this multiple of the yaw-rate cap (Car.analogRange). */
  rangeMargin: number
  /** Exponent of the tail that brings full stick to full lock (= keyboard). */
  rangeTail: number
}

export const steerShapeDefaults: SteerShape = {
  deadZone: 0.1,
  curve: 1.35,
  sensitivity: 1,
  steerTau: 0.02,
  returnTau: 0.02,
  highSpeedAssist: 0.15,
  rangeMargin: 1.3,
  rangeTail: 3,
}

/**
 * Speed-sensitive analog mapping. `range` is the input share that already
 * asks for the yaw cap at this speed; the stick covers 0..range linearly so
 * half a stick is about half the turn, and a steep tail lets a full stick
 * reach full lock, exactly like a keyboard key (no handicap vs keys).
 */
export function analogTurn(stick: number, range: number, tail = steerShapeDefaults.rangeTail) {
  const m = Math.min(1, Math.abs(stick)),
    r = Math.min(1, Math.max(0, range))
  return Math.sign(stick) * (m * r + (1 - r) * m ** tail)
}

/** Dead zone + response curve + sensitivity, no time dependence. */
export function shapeAxis(raw: number, shape: Pick<SteerShape, 'deadZone' | 'curve' | 'sensitivity'>) {
  const x = clamp(raw, -1, 1),
    m = Math.abs(x)
  if (m <= shape.deadZone) return 0
  const n = (m - shape.deadZone) / (1 - shape.deadZone)
  return Math.sign(x) * clamp(n ** shape.curve * shape.sensitivity, 0, 1)
}

/**
 * Stateful analog filter. `step` takes deltaTime so it is frame-rate
 * independent; the game calls it once per 60 Hz physics tick. It moves the
 * steering target toward the shaped stick value; it never accumulates an
 * angle, so holding the stick still gives a constant target.
 */
export class SteerFilter {
  value = 0
  constructor(public shape: SteerShape = { ...steerShapeDefaults }) {}
  reset() {
    this.value = 0
  }
  /** speedRatio: |speed| / car top speed (0..1+). */
  step(raw: number, dt: number, speedRatio = 0) {
    const s = this.shape
    let target = shapeAxis(raw, s)
    target *= 1 - s.highSpeedAssist * smooth((speedRatio - 0.45) / 0.55)
    const tau = Math.abs(target) > Math.abs(this.value) ? s.steerTau : s.returnTau
    this.value = tau <= 0 ? target : target + (this.value - target) * Math.exp(-dt / tau)
    // Snap the last few hundredths so a released stick is exactly centred.
    if (Math.abs(this.value) < 0.02 && target === 0) this.value = 0
    return this.value
  }
}

/** One device's contribution this tick. `analogSteer` is null when untouched. */
export interface InputSource {
  digitalSteer: number
  analogSteer: number | null
  throttle: number
  brake: number
  drift: boolean
  nitro: boolean
}

export const emptySource = (): InputSource => ({
  digitalSteer: 0,
  analogSteer: null,
  throttle: 0,
  brake: 0,
  drift: false,
  nitro: false,
})

/**
 * Merges devices: a digital steer key (keyboard, arrow pads) wins over
 * analog so a held key never fights the stick; otherwise the first active
 * analog source is filtered. Pedals take the strongest value, buttons OR.
 */
/** Car state the analog mapping reads each tick. */
export interface SteerContext {
  /** |speed| / top speed. */
  speedRatio: number
  /** Car.analogRange(): input share that reaches the yaw cap (1 = full lock usable). */
  range: number
  /** Car.drift (0..1): drifting uses the full lock range (independent drift steering). */
  drift: number
}
export const still: SteerContext = { speedRatio: 0, range: 1, drift: 0 }

export function combine(
  sources: InputSource[],
  filter: SteerFilter,
  dt: number,
  car: SteerContext,
  autoThrottle: boolean,
): VehicleInput {
  const out = neutral()
  let digital = 0,
    analog = 0
  for (const s of sources) {
    if (s.digitalSteer) digital = s.digitalSteer
    if (s.analogSteer !== null && analog === 0) analog = s.analogSteer
    out.throttle = Math.max(out.throttle, s.throttle)
    out.brake = Math.max(out.brake, s.brake)
    out.drift ||= s.drift
    out.nitro ||= s.nitro
  }
  const filtered = filter.step(digital ? 0 : analog, dt, car.speedRatio)
  // Speed-sensitive analog range; a drift gets the whole lock back.
  const range = car.range + (1 - car.range) * Math.min(1, Math.max(0, car.drift))
  out.steering = digital || analogTurn(filtered, range, filter.shape.rangeTail)
  if (digital) filter.reset()
  if (autoThrottle) out.throttle = 1
  return out
}

/**
 * Standard-mapping gamepad (extension point): left stick X steers, RT/LT
 * pedals, A drift, B or X nitro. Returns null when no pad is connected.
 */
export function readGamepad(): InputSource | null {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []
  for (const pad of pads) {
    if (!pad || !pad.connected) continue
    const b = (i: number) => pad.buttons[i]?.value ?? 0
    const x = pad.axes[0] ?? 0
    return {
      digitalSteer: b(14) > 0.5 ? 1 : b(15) > 0.5 ? -1 : 0,
      analogSteer: Math.abs(x) > 0.02 ? -x : null,
      throttle: b(7),
      brake: b(6),
      drift: b(0) > 0.5,
      nitro: b(1) > 0.5 || b(2) > 0.5,
    }
  }
  return null
}

/** Shoulder buttons of the first standard-mapping pad (LB 4, RB 5), for menus such as the pit cards. */
export function readPadShoulders(): { prev: boolean; next: boolean } | null {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []
  for (const pad of pads) {
    if (!pad || !pad.connected) continue
    return { prev: (pad.buttons[4]?.value ?? 0) > 0.5, next: (pad.buttons[5]?.value ?? 0) > 0.5 }
  }
  return null
}
