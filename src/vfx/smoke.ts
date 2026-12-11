import * as T from 'three'
import { vfxTextures } from './assets'
import type { FxCar } from './types'
// SmokeEmitter (RACING_VFX_SPEC §3): cartoon cloud flipbooks from the Blender
// atlases, one instanced camera-facing draw for the whole field. Puffs are
// born at the real rear-tyre contact points while the tyre slides, stay in
// world space, and are sorted back to front every frame.

const vertex = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aSmoke; // life 0..1, variant (+1, sign = mirror), angle, alpha
uniform vec3 uPlayer;  // player car in view space
varying vec2 vUv;
varying float vT;
varying float vAlpha;
varying float vVariant;
void main() {
  vec4 centre = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  float size = length(instanceMatrix[0].xyz);
  float c = cos(aSmoke.z), s = sin(aSmoke.z);
  // Slide the quad toward the lens by half its size, scaled so it covers
  // the same pixels: the lower lobes no longer cut into the road surface
  // (or the kerb) with a hard straight edge. Cars still hide what is behind.
  float d0 = max(-centre.z, 0.01);
  float k = (d0 - min(size * 0.5, max(d0 - 0.4, 0.0))) / d0;
  vec2 q = position.xy * size * k;
  vec4 mvPosition = vec4(centre.xyz * k, 1.0) + vec4(c * q.x - s * q.y, s * q.x + c * q.y, 0.0, 0.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = vec2(aSmoke.y < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
  vT = aSmoke.x;
  vVariant = abs(aSmoke.y) - 1.0;
  // Thin out right in front of the lens and over the player's car.
  float depth = -centre.z;
  float near = smoothstep(1.2, 4.0, depth);
  float playerDepth = -uPlayer.z;
  vec2 a = centre.xy / max(depth, 0.1), b = uPlayer.xy / max(playerDepth, 0.1);
  float over = depth < playerDepth - 0.6 ? 1.0 - 0.55 * (1.0 - smoothstep(0.12, 0.32, length(a - b))) : 1.0;
  vAlpha = aSmoke.w * near * over;
  #include <fog_vertex>
}`
const fragment = /* glsl */ `
uniform sampler2D mapChunky;
uniform sampler2D mapLayered;
uniform sampler2D mapTrailing;
uniform vec3 tint;
varying vec2 vUv;
varying float vT;
varying float vAlpha;
varying float vVariant;
#include <fog_pars_fragment>
vec4 cell(float f) {
  float col = mod(f, 4.0), row = floor(f / 4.0);
  vec2 uv = vec2((col + vUv.x) / 4.0, 1.0 - (row + 1.0 - vUv.y) / 2.0);
  if (vVariant < 0.5) return texture2D(mapChunky, uv);
  if (vVariant < 1.5) return texture2D(mapLayered, uv);
  return texture2D(mapTrailing, uv);
}
void main() {
  // Flipbook: 8 frames over the life, cross-faded.
  float f = clamp(vT, 0.0, 1.0) * 6.999;
  float f0 = floor(f);
  vec4 t = mix(cell(f0), cell(min(f0 + 1.0, 7.0)), f - f0);
  float a = t.a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(t.rgb * tint, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

/** Atlas cloud fills about 72 % of a cell: billboard size = visible size / fill. */
const fill = 0.72

interface Puff {
  p: T.Vector3
  v: T.Vector3
  age: number
  life: number
  size0: number
  size1: number
  peak: number
  variant: number
  angle: number
  spin: number
  depth: number
}

export interface SmokeTuning {
  /** Visible diameter at birth and at the end of life, m (spec 0.25-0.45 / 0.7-1.15). */
  start: [number, number]
  end: [number, number]
  /** Per-wheel puffs per second at low and full slide (spec 6-14). */
  rate: [number, number]
  /** Life, s (spec 0.65-1.25). */
  life: [number, number]
  /** Peak opacity (spec 0.8-0.95). */
  alpha: [number, number]
  /** Lateral sliding speed (m/s) where smoke starts and where it is full. */
  slip: [number, number]
}
// Tuned in the VFX Lab against the 4.4 m V01 (spec start values read as
// pebbles behind a car this size; see docs/vfx/PROGRESS.md).
export const smokeTuning: SmokeTuning = {
  start: [0.6, 0.9],
  end: [1.7, 2.5],
  rate: [6, 14],
  life: [0.65, 1.25],
  alpha: [0.8, 0.92],
  // 4.5 m/s is about 10 degrees of slip at 25 m/s: normal grip cornering
  // (up to ~6 degrees) stays clean, a real slide smokes.
  slip: [4.5, 9],
}

const dayTint = new T.Color('#ffffff'),
  nightTint = new T.Color('#7d89a8')
const v3 = new T.Vector3(),
  side = new T.Vector3(),
  m4 = new T.Matrix4()
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** How hard a rear tyre is sliding (0..1) from its real lateral slip speed. */
export function tyreSlide(car: FxCar, wheel: number, tuning = smokeTuning) {
  if (car.wheelLoad[wheel] <= 0) return 0
  const slide = smooth(tuning.slip[0], tuning.slip[1], Math.abs(car.wheelSlip[wheel]))
  // No wheel-spin model in physics.ts: a hard stop above 15 m/s stands in
  // for locked rear tyres (documented proxy, RACING_VFX_SPEC §3).
  const lock = car.braking > 0.85 && Math.abs(car.speed) > 15 ? 0.25 : 0
  return Math.max(slide, lock)
}

/** Render frames a rear tyre may be off the ground and still smoke. */
const liftGrace = 3

export class SmokeEmitter {
  readonly mesh: T.InstancedMesh
  readonly material: T.ShaderMaterial
  private puffs: Puff[] = []
  private order: number[] = []
  private cursor = 0
  private readonly attr: T.InstancedBufferAttribute
  private acc = new Map<number, { acc: number[]; lifted: number[] }>()
  tuning = smokeTuning
  /** Emitted since construction (tests, telemetry). */
  emitted = 0
  constructor(
    scene: T.Scene,
    readonly capacity: number,
  ) {
    for (let i = 0; i < capacity; i++)
      this.puffs.push({
        p: new T.Vector3(),
        v: new T.Vector3(),
        age: 1,
        life: 0,
        size0: 0,
        size1: 0,
        peak: 0,
        variant: 0,
        angle: 0,
        spin: 0,
        depth: 0,
      })
    const g = new T.PlaneGeometry(1, 1)
    this.attr = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    this.attr.setUsage(T.DynamicDrawUsage)
    g.setAttribute('aSmoke', this.attr)
    this.material = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([
        T.UniformsLib.fog,
        {
          mapChunky: { value: null },
          mapLayered: { value: null },
          mapTrailing: { value: null },
          tint: { value: dayTint.clone() },
          uPlayer: { value: new T.Vector3(0, 0, -1000) },
        },
      ]),
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: true,
    })
    this.material.uniforms.mapChunky.value = vfxTextures.smoke('chunky')
    this.material.uniforms.mapLayered.value = vfxTextures.smoke('layered')
    this.material.uniforms.mapTrailing.value = vfxTextures.smoke('trailing')
    this.mesh = new T.InstancedMesh(g, this.material, capacity)
    this.mesh.name = 'VFXSmoke'
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.renderOrder = 4
    this.mesh.userData.noShadow = true
    scene.add(this.mesh)
  }
  setNight(on: boolean) {
    ;(this.material.uniforms.tint.value as T.Color).copy(on ? nightTint : dayTint)
  }
  clear() {
    for (const p of this.puffs) p.age = p.life = 1
    this.acc.clear()
    this.mesh.count = 0
  }
  get live() {
    let n = 0
    for (const p of this.puffs) if (p.age < p.life) n++
    return n
  }
  /**
   * Emits for one car this frame (rate from an accumulator, not per frame).
   * Works per rear axle: in a slide the ray suspension often carries the
   * axle on one tyre, and on many frames the load swaps side every step, so
   * the slide is the axle's and a tyre lifted only for a moment (its contact
   * point is a frame old) still smokes. A tyre lifted for longer hands its
   * share to the loaded one, so the axle always makes two wheels' worth.
   */
  emitFor(car: FxCar, seconds: number, rateScale: number) {
    let st = this.acc.get(car.id)
    if (!st) this.acc.set(car.id, (st = { acc: [Math.random(), Math.random()], lifted: [0, 0] }))
    const { acc, lifted } = st
    for (let k = 0; k < 2; k++) lifted[k] = car.wheelLoad[2 + k] > 0 ? 0 : lifted[k] + 1
    if (car.freeze > 0 || car.surface !== 'road') {
      acc[0] = acc[1] = 0
      return
    }
    const speed = Math.abs(car.speed),
      t = this.tuning,
      s0 = tyreSlide(car, 2, t),
      s1 = tyreSlide(car, 3, t),
      s = Math.max(s0, s1)
    if (s <= 0.05) {
      acc[0] = Math.min(acc[0], 0.5)
      acc[1] = Math.min(acc[1], 0.5)
      return
    }
    const dir = Math.sign(s0 >= s1 ? car.wheelSlip[2] : car.wheelSlip[3]) || 1,
      fresh = [lifted[0] <= liftGrace, lifted[1] <= liftGrace]
    for (let k = 0; k < 2; k++) {
      if (!fresh[k]) continue
      const wheel = 2 + k,
        rate = (t.rate[0] + (t.rate[1] - t.rate[0]) * s) * rateScale * (fresh[1 - k] ? 1 : 2)
      acc[k] += seconds * rate
      while (acc[k] >= 1) {
        acc[k] -= 1
        this.spawn(car, wheel, s, dir, speed, acc[k] / Math.max(1e-3, rate))
      }
    }
  }
  /** One puff at a wheel; `back` s spreads puffs of one frame along the path. */
  private spawn(
    car: FxCar,
    wheel: number,
    s: number,
    slideDir: number,
    speed: number,
    back: number,
  ) {
    const q = this.puffs[this.cursor]
    this.cursor = (this.cursor + 1) % this.capacity
    const t = this.tuning
    // Contact point on the real surface, lifted along its normal, moved back
    // to where the drawn (interpolated) car is.
    q.p.copy(car.wheelPoint[wheel]).addScaledVector(car.wheelNormal[wheel], 0.16)
    q.p.addScaledVector(car.velocity, -(car.lag + back))
    side.set(wheel === 2 ? 1 : -1, 0, 0).applyQuaternion(car.quaternion)
    q.p.addScaledVector(side, 0.08)
    // Drift sideways off the tyre (the slide direction), up a little, and
    // keep a little of the car's motion so a fast slide trails.
    q.v.copy(car.velocity).multiplyScalar(0.12)
    q.v.addScaledVector(
      side.set(1, 0, 0).applyQuaternion(car.quaternion),
      -slideDir * (0.4 + 0.6 * s),
    )
    q.v.y += 0.35 + Math.random() * 0.35
    q.v.x += (Math.random() - 0.5) * 0.5
    q.v.z += (Math.random() - 0.5) * 0.5
    q.age = 0
    q.life = t.life[0] + (t.life[1] - t.life[0]) * (0.35 + 0.65 * s) * (0.85 + Math.random() * 0.3)
    const big = Math.min(1, speed / 30)
    q.size0 = (t.start[0] + (t.start[1] - t.start[0]) * s) / fill
    q.size1 = (t.end[0] + (t.end[1] - t.end[0]) * Math.max(s, big)) / fill
    q.peak = t.alpha[0] + (t.alpha[1] - t.alpha[0]) * s
    // Slow slides puff up in chunky domes, fast ones stream out as trails.
    const r = Math.random()
    q.variant =
      speed > 22
        ? r < 0.6
          ? 2
          : r < 0.85
            ? 1
            : 0
        : speed < 11
          ? r < 0.65
            ? 0
            : 1
          : r < 0.45
            ? 0
            : r < 0.8
              ? 1
              : 2
    q.angle = (Math.random() - 0.5) * 0.35
    q.spin = (Math.random() - 0.5) * 0.25
    q.variant = (q.variant + 1) * (Math.random() < 0.5 ? -1 : 1)
    this.emitted++
  }
  /** Advances, sorts back to front and uploads. Pass seconds 0 to freeze. */
  step(seconds: number, camera: T.Camera, player: T.Vector3 | null, visible: boolean) {
    const view = camera.matrixWorldInverse
    if (player) (this.material.uniforms.uPlayer.value as T.Vector3).copy(player).applyMatrix4(view)
    this.order.length = 0
    for (let i = 0; i < this.capacity; i++) {
      const q = this.puffs[i]
      if (q.age >= q.life) continue
      q.age += seconds
      if (q.age >= q.life) continue
      const drag = Math.max(0, 1 - 2.4 * seconds)
      q.v.multiplyScalar(drag)
      q.v.y += 0.25 * seconds
      q.p.addScaledVector(q.v, seconds)
      q.angle += q.spin * seconds
      q.depth = v3.copy(q.p).applyMatrix4(view).z
      this.order.push(i)
    }
    // Back to front (most negative view z first).
    this.order.sort((a, b) => this.puffs[a].depth - this.puffs[b].depth)
    const arr = this.attr.array as Float32Array
    let n = 0
    if (visible)
      for (const i of this.order) {
        const q = this.puffs[i],
          t = q.age / q.life
        // Spec timing: form in the first 15 %, spread through 65 %, fade the last 35 %.
        const grow = t < 0.15 ? 0.55 * (t / 0.15) : 0.55 + 0.45 * Math.pow((t - 0.15) / 0.85, 0.7)
        const size = q.size0 + (q.size1 - q.size0) * grow
        const alpha = q.peak * Math.min(1, t / 0.08) * (t < 0.65 ? 1 : 1 - smooth(0.65, 1, t))
        m4.makeScale(size, size, size).setPosition(q.p)
        this.mesh.setMatrixAt(n, m4)
        arr[n * 4] = t
        arr[n * 4 + 1] = q.variant
        arr[n * 4 + 2] = q.angle
        arr[n * 4 + 3] = alpha
        n++
      }
    this.mesh.count = n
    this.mesh.instanceMatrix.needsUpdate = true
    this.attr.needsUpdate = true
    return n
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}
