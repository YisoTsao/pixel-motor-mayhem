// Time Trial and Elimination (2026-12-17, user). Pure rules and data, no
// rendering: main.ts drives them from the fixed 60 Hz race tick.

// ---------------------------------------------------------------- Time Trial

/**
 * Gold medal time per race (raceKey), s: about 1 % under a clean autopilot
 * run alone on the road (measured 2026-12-17: M01 71.57, M11 97.92, M12
 * 103.43, M13 107.78, M15 128.78). Silver and bronze leave room for a first
 * run. Retime a course when its road changes.
 */
export const trialGold: Record<string, number> = {
  motorville: 71,
  'pinewood-1': 97,
  'harbor-1': 102.5,
  'caldera-1': 106.5,
  fjord: 127.5,
}
const silverFactor = 1.06,
  bronzeFactor = 1.15
export const medals = ['Bronze', 'Silver', 'Gold'] as const
/** [bronze, silver, gold] target times, s, rounded to tenths. */
export function medalTimes(key: string): [number, number, number] {
  const gold = trialGold[key] ?? trialGold.motorville
  const r = (n: number) => Math.round(n * 10) / 10
  return [r(gold * bronzeFactor), r(gold * silverFactor), gold]
}
/** 0 none, 1 bronze, 2 silver, 3 gold. */
export function medalFor(key: string, seconds: number) {
  if (!(seconds > 0)) return 0
  return medalTimes(key).filter((target) => seconds <= target).length
}
/** Personal leaderboard: the five fastest runs, fastest first. */
export const boardSize = 5
export function addRun(board: readonly number[], seconds: number) {
  return [...board, seconds].sort((a, b) => a - b).slice(0, boardSize)
}

/**
 * Ghost: the player's car pose ten times a second. Each sample is 8 int16
 * values: position as 2 cm steps from the previous sample, rotation as a
 * quaternion ×32767, and race progress ×10 (for the live gap). A 130 s run
 * is about 19 KB of base64.
 */
export const ghostRate = 10
const stride = 8
export class GhostTape {
  private values: number[] = []
  private last = [0, 0, 0]
  origin: [number, number, number] | null = null
  get samples() {
    return this.values.length / stride
  }
  push(p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number; w: number }, progress: number) {
    if (!this.origin) {
      this.origin = [p.x, p.y, p.z]
      this.last = [...this.origin]
    }
    const step = [p.x, p.y, p.z].map((v, k) => {
      const d = Math.max(-32767, Math.min(32767, Math.round((v - this.last[k]) * 50)))
      this.last[k] += d / 50
      return d
    })
    const unit = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)
    this.values.push(...step, unit(q.x), unit(q.y), unit(q.z), unit(q.w), Math.min(32767, Math.round(progress * 10)))
  }
  encode() {
    if (!this.origin) return ''
    const bytes = new Uint8Array(new Int16Array(this.values).buffer)
    let text = ''
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return this.origin.map((v) => v.toFixed(3)).join(',') + ';' + btoa(text)
  }
}
export interface Ghost {
  vehicle: string
  paint: number
  seconds: number
  /** Per sample: x, y, z, qx, qy, qz, qw, progress. */
  poses: Float32Array
}
export function decodeGhost(data: string): Float32Array | null {
  const [head, body] = data.split(';')
  const origin = head?.split(',').map(Number)
  if (!body || origin?.length !== 3 || origin.some((v) => !Number.isFinite(v))) return null
  try {
    const raw = atob(body)
    if (raw.length % (stride * 2)) return null
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    const values = new Int16Array(bytes.buffer)
    const poses = new Float32Array(values.length)
    const at = [...origin]
    for (let i = 0; i < values.length; i += stride) {
      for (let k = 0; k < 3; k++) poses[i + k] = at[k] += values[i + k] / 50
      for (let k = 3; k < 7; k++) poses[i + k] = values[i + k] / 32767
      poses[i + 7] = values[i + 7] / 10
    }
    return poses
  } catch {
    return null
  }
}
/** Pose at time `t` (s), interpolated; null once the tape has ended. */
export function ghostPose(poses: Float32Array, t: number) {
  const n = poses.length / stride
  const f = t * ghostRate
  if (!n || f < 0 || f > n - 1) return null
  const i = Math.min(n - 2, Math.floor(f)),
    a = f - i,
    p = i * stride,
    q = p + stride
  const mix = (k: number) => poses[p + k] + (poses[q + k] - poses[p + k]) * Math.max(0, Math.min(1, a))
  return { x: mix(0), y: mix(1), z: mix(2), qx: mix(3), qy: mix(4), qz: mix(5), qw: mix(6) }
}
/** Seconds the ghost needed to reach `progress`; the live gap is now minus this. */
export function ghostTimeAt(poses: Float32Array, progress: number) {
  const n = poses.length / stride
  if (n < 2 || progress < poses[7]) return null
  let lo = 0,
    hi = n - 1
  if (progress > poses[hi * stride + 7]) return null
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (poses[mid * stride + 7] <= progress) lo = mid
    else hi = mid
  }
  const p0 = poses[lo * stride + 7],
    p1 = poses[hi * stride + 7]
  return (lo + (p1 > p0 ? (progress - p0) / (p1 - p0) : 0)) / ghostRate
}

// --------------------------------------------------------------- Elimination

/**
 * Last car out: the first knockout at 20 s, then one every 12 s, so eight
 * cars are down to one after 92 s on any course. Places are final from the
 * moment a car is out; the cars still running are ordered by race progress.
 */
export const eliminationStart = 20
export const eliminationEvery = 12
export class Elimination {
  /** Race time each car went out, s; 0 while still running. */
  out: number[]
  /** Car indices in the order they went out. */
  order: number[] = []
  constructor(public count: number) {
    this.out = Array(count).fill(0)
  }
  /** Race time of the next knockout. */
  get next() {
    return eliminationStart + this.order.length * eliminationEvery
  }
  get running() {
    return this.count - this.order.length
  }
  get done() {
    return this.running <= 1
  }
  /** At a knockout time, the last of `ranking` (running cars, leader first) goes out. */
  tick(time: number, ranking: readonly number[]) {
    if (this.done || time < this.next || !ranking.length) return -1
    const last = ranking[ranking.length - 1]
    this.out[last] = time
    this.order.push(last)
    return last
  }
  /** Place of car `i`: running cars by `ranking`, then the knocked out, latest first. */
  place(i: number, ranking: readonly number[]) {
    if (this.out[i]) return this.count - this.order.indexOf(i)
    return ranking.indexOf(i) + 1
  }
}
/** Seconds a full elimination lasts: its reward time in src/rewards.ts. */
export const eliminationSeconds = (count = 8) => eliminationStart + (count - 2) * eliminationEvery
