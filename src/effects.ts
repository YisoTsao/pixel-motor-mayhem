import * as T from 'three'
import type { Car } from './physics'
// Driving effects shared by every car: tire marks on the ground and chunky
// voxel puffs, flames and sparks. Everything is pooled, two to three draw
// calls in total, and visual only (never read by physics).

const up = new T.Vector3(),
  local = new T.Vector3(),
  world = new T.Vector3(),
  quat = new T.Quaternion(),
  color = new T.Color()

/**
 * Rear tire contact patch in world space, following the rendered wheel
 * (model.ts places wheel j at compression[j] - 0.024 above the body floor),
 * lifted 6 cm because road meshes sit a few cm above the physics ground.
 * Rear wheels are indices 2 (side -1) and 3 (side +1).
 */
function rearContact(car: Car, side: number, out: T.Vector3) {
  const { track, base, com } = car.config
  const p = car.body.translation()
  quat.copy(car.body.rotation() as T.Quaternion)
  return out
    .set(side * track * 0.5, -com + car.compression[side < 0 ? 2 : 3] - 0.024 + 0.06, -base * 0.5)
    .applyQuaternion(quat)
    .add(p as T.Vector3)
}

/** How hard the tires are working: drift, heavy braking or wheelspin. */
export function tireScrub(car: Car) {
  if (car.contacts === 0 || Math.abs(car.speed) < 4) return 0
  const slide = Math.max(0, Math.abs(car.slip) - 0.1) * 3.2,
    brake = car.braking > 0.55 && Math.abs(car.speed) > 9 ? 0.55 : 0,
    drift = car.drift > 0.4 ? 0.75 : 0
  return Math.min(1, Math.max(slide, brake, drift))
}

const markVertex = /* glsl */ `
#include <fog_pars_vertex>
attribute float birth;
attribute float strength;
attribute vec3 tint;
uniform float now;
uniform float life;
varying float vAlpha;
varying vec3 vTint;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vAlpha = strength * clamp(1.0 - (now - birth) / life, 0.0, 1.0);
  vTint = tint;
  #include <fog_vertex>
}`
const markFragment = /* glsl */ `
varying float vAlpha;
varying vec3 vTint;
#include <fog_pars_fragment>
void main() {
  if (vAlpha <= 0.003) discard;
  gl_FragColor = vec4(vTint, vAlpha);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

/** Ring buffer of flat quads that trace each rear tire while it scrubs. */
export class SkidMarks {
  readonly mesh: T.Mesh
  readonly capacity: number
  private position: T.BufferAttribute
  private birth: T.BufferAttribute
  private strength: T.BufferAttribute
  private tint: T.BufferAttribute
  private material: T.ShaderMaterial
  private cursor = 0
  /** Segments written so far (tests read this). */
  written = 0
  private last = new Map<Car, (T.Vector3 | null)[]>()
  constructor(scene: T.Scene, capacity = 900, life = 14) {
    this.capacity = capacity
    const g = new T.BufferGeometry(),
      vertices = capacity * 4
    this.position = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
    this.birth = new T.BufferAttribute(new Float32Array(vertices).fill(-1e6), 1)
    this.strength = new T.BufferAttribute(new Float32Array(vertices), 1)
    this.tint = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
    for (const a of [this.position, this.birth, this.strength, this.tint])
      a.setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', this.position)
    g.setAttribute('birth', this.birth)
    g.setAttribute('strength', this.strength)
    g.setAttribute('tint', this.tint)
    const index = new Uint32Array(capacity * 6)
    for (let i = 0; i < capacity; i++)
      index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6)
    g.setIndex(new T.BufferAttribute(index, 1))
    this.material = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([
        T.UniformsLib.fog,
        { now: { value: 0 }, life: { value: life } },
      ]),
      vertexShader: markVertex,
      fragmentShader: markFragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    this.mesh = new T.Mesh(g, this.material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
    this.mesh.userData.noShadow = true
    scene.add(this.mesh)
  }
  /** Drops every mark, e.g. when a new race starts. */
  clear() {
    ;(this.birth.array as Float32Array).fill(-1e6)
    this.birth.needsUpdate = true
    this.last.clear()
  }
  update(cars: Car[], now: number, enabled: boolean) {
    this.material.uniforms.now.value = now
    let dirty = false
    for (const car of cars) {
      let last = this.last.get(car)
      if (!last) this.last.set(car, (last = [null, null]))
      const scrub = enabled ? tireScrub(car) : 0
      for (let w = 0; w < 2; w++) {
        if (scrub < 0.2 || car.wheelLoad[2 + w] <= 0) {
          last[w] = null
          continue
        }
        const p = rearContact(car, w ? 1 : -1, world),
          prior = last[w]
        if (!prior) {
          last[w] = p.clone()
          continue
        }
        const gap = prior.distanceTo(p)
        if (gap < 0.3) continue
        if (gap > 3) {
          prior.copy(p)
          continue
        }
        this.segment(prior, p, car, scrub, now)
        prior.copy(p)
        dirty = true
      }
    }
    if (dirty)
      for (const a of [this.position, this.birth, this.strength, this.tint]) a.needsUpdate = true
  }
  private segment(a: T.Vector3, b: T.Vector3, car: Car, scrub: number, now: number) {
    const width = 0.15 + car.config.track * 0.05
    up.subVectors(b, a)
    // Perpendicular on the ground plane.
    local.set(-up.z, 0, up.x).normalize().multiplyScalar(width)
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.capacity
    this.written++
    const pos = this.position.array as Float32Array
    const corners = [
      a.x + local.x, a.y, a.z + local.z,
      a.x - local.x, a.y, a.z - local.z,
      b.x + local.x, b.y, b.z + local.z,
      b.x - local.x, b.y, b.z - local.z,
    ]
    pos.set(corners, i * 12)
    const dirt = car.surfaceFactor < 0.9
    color.set(dirt ? '#6f5435' : '#2b2a2c')
    for (let v = 0; v < 4; v++) {
      ;(this.birth.array as Float32Array)[i * 4 + v] = now
      ;(this.strength.array as Float32Array)[i * 4 + v] = (dirt ? 0.42 : 0.5) * scrub
      ;(this.tint.array as Float32Array).set([color.r, color.g, color.b], (i * 4 + v) * 3)
    }
  }
}

interface Bit {
  p: T.Vector3
  v: T.Vector3
  spin: T.Vector3
  age: number
  life: number
  size: number
  grow: number
  gravity: number
}
function pool(n: number): Bit[] {
  return Array.from({ length: n }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    spin: new T.Vector3(),
    age: 1,
    life: 0,
    size: 0,
    grow: 0,
    gravity: 0,
  }))
}
class Burst {
  readonly mesh: T.InstancedMesh
  private bits: Bit[]
  private cursor = 0
  private dummy = new T.Object3D()
  constructor(scene: T.Scene, material: T.Material, count: number) {
    this.bits = pool(count)
    this.mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), material, count)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.userData.noShadow = true
    this.mesh.setColorAt(0, color.set('#ffffff'))
    scene.add(this.mesh)
  }
  emit(
    p: T.Vector3,
    v: T.Vector3,
    hex: string,
    life: number,
    size: number,
    grow: number,
    gravity = 0,
  ) {
    const i = this.cursor++ % this.bits.length,
      b = this.bits[i]
    b.p.copy(p)
    b.v.copy(v)
    b.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5)
    b.age = 0
    b.life = life
    b.size = size
    b.grow = grow
    b.gravity = gravity
    this.mesh.setColorAt(i, color.set(hex))
  }
  get live() {
    return this.bits.filter((b) => b.age < b.life).length
  }
  step(seconds: number, visible: boolean) {
    let count = 0
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i]
      b.age += seconds
      const alive = visible && b.age < b.life
      if (alive) {
        b.v.y -= b.gravity * seconds
        b.v.multiplyScalar(Math.max(0, 1 - 1.6 * seconds))
        b.p.addScaledVector(b.v, seconds)
        const t = b.age / b.life
        this.dummy.position.copy(b.p)
        this.dummy.rotation.set(b.spin.x * b.age, b.spin.y * b.age, b.spin.z * b.age)
        // Grow, then shrink away instead of fading so puffs stay opaque voxels.
        this.dummy.scale.setScalar(b.size * (1 + b.grow * t) * Math.min(1, (1 - t) * 3))
        count = i + 1
      } else this.dummy.scale.setScalar(0)
      this.dummy.updateMatrix()
      this.mesh.setMatrixAt(i, this.dummy.matrix)
    }
    this.mesh.count = count
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}

const sparkColors = ['#fff0bc', '#e8b84d', '#ee8648', '#55c5b6']

/** Smoke, dust, exhaust flames and sparks for every car near the camera. */
export class DrivingEffects {
  readonly marks: SkidMarks
  readonly puffs: Burst
  readonly glow: Burst
  private timers = new Map<Car, { puff: number; flame: number; impact: number }>()
  /** 1 on standard/high quality, 0.5 on low. */
  density = 1
  /** Pixel Comic palette: blue-white boost flames instead of orange. */
  comic = false
  constructor(scene: T.Scene) {
    this.marks = new SkidMarks(scene)
    this.puffs = new Burst(scene, new T.MeshLambertMaterial(), 220)
    this.glow = new Burst(scene, new T.MeshBasicMaterial({ toneMapped: false }), 160)
  }
  clear() {
    this.marks.clear()
  }
  update(cars: Car[], camera: T.Vector3, now: number, seconds: number, enabled: boolean) {
    const near = cars.filter((c) => camera.distanceTo(c.body.translation() as T.Vector3) < 70)
    this.marks.update(near, now, enabled)
    if (enabled && seconds > 0) for (const car of near) this.emit(car, seconds)
    this.puffs.step(seconds, enabled)
    this.glow.step(seconds, enabled)
  }
  private emit(car: Car, seconds: number) {
    let t = this.timers.get(car)
    if (!t) this.timers.set(car, (t = { puff: 0, flame: 0, impact: 0 }))
    t.puff += seconds * this.density
    t.flame += seconds * this.density
    const scrub = tireScrub(car),
      rough = car.contacts > 0 && car.surfaceFactor < 0.9 && Math.abs(car.speed) > 5
    quat.copy(car.body.rotation() as T.Quaternion)
    if ((scrub > 0.3 || rough) && t.puff > 0.035) {
      t.puff = 0
      for (const side of [-1, 1]) {
        if (car.wheelLoad[side < 0 ? 2 : 3] <= 0) continue
        rearContact(car, side, world)
        world.y += 0.12
        local
          .set(side * 0.6 + (Math.random() - 0.5) * 0.6, 1.1 + Math.random() * 0.5, -1.2)
          .applyQuaternion(quat)
        if (rough)
          this.puffs.emit(world, local, Math.random() < 0.5 ? '#d2b48a' : '#c09f74', 0.7, 0.13, 2, 1.2)
        else
          this.puffs.emit(world, local, Math.random() < 0.5 ? '#eeeae2' : '#d9d4ca', 0.9, 0.12, 3, -0.4)
      }
      // Drift charge sparks from the outside rear wheel.
      if (car.driftEnergyThisTick && car.sparkStage > 0) {
        rearContact(car, Math.sign(car.slip) || 1, world)
        for (let k = 0; k < 2; k++) {
          local
            .set((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, -2 - Math.random() * 2)
            .applyQuaternion(quat)
          this.glow.emit(world, local, sparkColors[car.sparkStage], 0.3, 0.07, 0, 9)
        }
      }
    }
    if (car.boosting && t.flame > 0.03) {
      t.flame = 0
      const { base, com } = car.config
      for (const side of [-1, 1]) {
        world.set(side * 0.44, 0.45 - com, -base * 0.5 - 0.6).applyQuaternion(quat)
        world.add(car.body.translation() as T.Vector3)
        local.set((Math.random() - 0.5) * 0.8, 0.3, -5).applyQuaternion(quat)
        local.add(car.body.linvel() as T.Vector3)
        const flame = this.comic
          ? Math.random() < 0.35 ? '#ffffff' : Math.random() < 0.5 ? '#7fd4ff' : '#3a6dff'
          : Math.random() < 0.5 ? '#ffc254' : '#e64e36'
        this.glow.emit(world, local, flame, 0.16, 0.2, -0.6)
      }
    }
    // Sparks on a hard hit, once per impact.
    if (car.impactCooldown > 0.21 && t.impact <= 0) {
      t.impact = 0.3
      const p = car.body.translation() as T.Vector3
      for (let k = 0; k < 10; k++) {
        world.set(p.x, p.y, p.z)
        local.set((Math.random() - 0.5) * 7, 2 + Math.random() * 4, (Math.random() - 0.5) * 7)
        this.glow.emit(world, local, k % 2 ? '#fff0bc' : '#ffc254', 0.35, 0.08, 0, 14)
      }
    }
    t.impact -= seconds
  }
}
