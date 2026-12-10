import * as T from 'three'
import type { Car } from './physics'
// Driving effects shared by every car (Racing VFX, 2026-12-11): tire marks
// on the ground and stylized billboard particles from one sprite atlas:
// drift smoke, dirt dust, gravel chips, grass bits, landing dust, nitro
// flames, collision sparks and slipstream streaks. Two pooled instanced
// draws (soft and additive) plus the marks; visual only (never read by
// physics). Strength follows tire slip, speed, acceleration and surface.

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

/* ---------- Sprite atlas (2 x 2 cells, drawn once) ---------- */

/** Atlas cells: soft puff, spark streak, chunk, blade. */
const Cell = { puff: 0, streak: 1, chunk: 2, blade: 3 } as const
let atlas: T.Texture | undefined
function spriteAtlas() {
  if (atlas) return atlas
  if (typeof document === 'undefined') return (atlas = new T.Texture())
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  // Puff: a cluster of soft blobs (stylized, hand-drawn cloud edge).
  for (const [x, y, r] of [[32, 34, 18], [22, 28, 12], [42, 26, 13], [26, 42, 12], [40, 42, 13]]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, 'rgba(255,255,255,0.95)')
    gr.addColorStop(0.6, 'rgba(255,255,255,0.55)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  // Streak: a bright tapered line (sparks, slipstream).
  const st = g.createLinearGradient(64, 32, 128, 32)
  st.addColorStop(0, 'rgba(255,255,255,0)')
  st.addColorStop(0.7, 'rgba(255,255,255,1)')
  st.addColorStop(1, 'rgba(255,255,255,0.2)')
  g.fillStyle = st
  g.beginPath()
  g.moveTo(66, 32)
  g.lineTo(124, 28)
  g.lineTo(126, 32)
  g.lineTo(124, 36)
  g.closePath()
  g.fill()
  // Chunk: an angular pebble with a darker underside.
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.moveTo(20, 84)
  g.lineTo(44, 76)
  g.lineTo(52, 98)
  g.lineTo(30, 112)
  g.lineTo(14, 100)
  g.closePath()
  g.fill()
  g.fillStyle = 'rgba(0,0,0,0.35)'
  g.beginPath()
  g.moveTo(52, 98)
  g.lineTo(30, 112)
  g.lineTo(14, 100)
  g.closePath()
  g.fill()
  // Blade: a curved grass / leaf bit.
  g.strokeStyle = '#ffffff'
  g.lineWidth = 6
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(80, 116)
  g.quadraticCurveTo(84, 86, 112, 72)
  g.stroke()
  atlas = new T.CanvasTexture(c)
  atlas.colorSpace = T.SRGBColorSpace
  return atlas
}

const spriteVertex = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aColor;
attribute vec3 aSprite;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  // Billboard: instance translation and scale, quad corners in view space.
  vec4 centre = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  float size = length(instanceMatrix[0].xyz);
  float stretch = aSprite.z;
  float c = cos(aSprite.y), s = sin(aSprite.y);
  vec2 q = vec2(position.x * stretch, position.y) * size;
  vec4 mvPosition = centre + vec4(c * q.x - s * q.y, s * q.x + c * q.y, 0.0, 0.0);
  gl_Position = projectionMatrix * mvPosition;
  float cell = aSprite.x;
  vUv = (uv + vec2(mod(cell, 2.0), floor(cell / 2.0))) * 0.5;
  vUv.y = 1.0 - vUv.y;
  vColor = aColor;
  #include <fog_vertex>
}`
const spriteFragment = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vColor;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vColor.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb * t.rgb, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

interface Particle {
  p: T.Vector3
  v: T.Vector3
  age: number
  life: number
  size0: number
  size1: number
  alpha: number
  spin: number
  angle: number
  gravity: number
  drag: number
  cell: number
  stretch: number
  color: T.Color
}
export interface Emit {
  life: number
  size: [number, number]
  alpha: number
  cell: number
  gravity?: number
  drag?: number
  stretch?: number
  spin?: number
}

/** Pooled billboard particles: one instanced draw, ring-buffer reuse. */
export class SpritePool {
  readonly mesh: T.InstancedMesh
  private parts: Particle[]
  private cursor = 0
  private readonly colorAttr: T.InstancedBufferAttribute
  private readonly spriteAttr: T.InstancedBufferAttribute
  private readonly m = new T.Matrix4()
  constructor(scene: T.Scene, count: number, additive: boolean) {
    this.parts = Array.from({ length: count }, () => ({
      p: new T.Vector3(),
      v: new T.Vector3(),
      age: 1,
      life: 0,
      size0: 0,
      size1: 0,
      alpha: 0,
      spin: 0,
      angle: 0,
      gravity: 0,
      drag: 0,
      cell: 0,
      stretch: 1,
      color: new T.Color(),
    }))
    const g = new T.PlaneGeometry(1, 1)
    this.colorAttr = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
    this.spriteAttr = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
    this.colorAttr.setUsage(T.DynamicDrawUsage)
    this.spriteAttr.setUsage(T.DynamicDrawUsage)
    g.setAttribute('aColor', this.colorAttr)
    g.setAttribute('aSprite', this.spriteAttr)
    const material = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { map: { value: null } }]),
      vertexShader: spriteVertex,
      fragmentShader: spriteFragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
    })
    material.uniforms.map.value = spriteAtlas()
    this.mesh = new T.InstancedMesh(g, material, count)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.userData.noShadow = true
    this.mesh.renderOrder = additive ? 3 : 2
    scene.add(this.mesh)
  }
  emit(p: T.Vector3, v: T.Vector3, color: T.ColorRepresentation, e: Emit) {
    const q = this.parts[this.cursor++ % this.parts.length]
    q.p.copy(p)
    q.v.copy(v)
    q.age = 0
    q.life = e.life * (0.8 + Math.random() * 0.4)
    q.size0 = e.size[0]
    q.size1 = e.size[1]
    q.alpha = e.alpha
    q.gravity = e.gravity ?? 0
    q.drag = e.drag ?? 1.6
    q.cell = e.cell
    q.stretch = e.stretch ?? 1
    q.spin = (e.spin ?? 1) * (Math.random() - 0.5) * 2
    q.angle = Math.random() * Math.PI * 2
    q.color.set(color)
  }
  get live() {
    return this.parts.filter((q) => q.age < q.life).length
  }
  step(seconds: number, visible: boolean) {
    let count = 0
    const col = this.colorAttr.array as Float32Array,
      spr = this.spriteAttr.array as Float32Array
    for (const q of this.parts) {
      q.age += seconds
      if (!visible || q.age >= q.life) continue
      q.v.y -= q.gravity * seconds
      q.v.multiplyScalar(Math.max(0, 1 - q.drag * seconds))
      q.p.addScaledVector(q.v, seconds)
      q.angle += q.spin * seconds
      const t = q.age / q.life
      // Grow quickly then slowly (smoke spreads), fade in fast and out slowly.
      const size = q.size0 + (q.size1 - q.size0) * Math.pow(t, 0.6)
      const alpha = q.alpha * Math.min(1, t * 8) * Math.pow(1 - t, 1.4)
      this.m.makeScale(size, size, size).setPosition(q.p)
      this.mesh.setMatrixAt(count, this.m)
      col.set([q.color.r, q.color.g, q.color.b, alpha], count * 4)
      spr.set([q.cell, q.angle, q.stretch], count * 3)
      count++
    }
    this.mesh.count = count
    this.mesh.instanceMatrix.needsUpdate = true
    this.colorAttr.needsUpdate = true
    this.spriteAttr.needsUpdate = true
  }
}

const sparkColors = ['#fff0bc', '#e8b84d', '#ee8648', '#55c5b6']
const smokeDay = new T.Color('#ece8df'),
  smokeNight = new T.Color('#a7b0c6')
const surfaceColors = { dirt: ['#c4a175', '#a9865c'], grass: ['#7fae4f', '#5f8f3a'], gravel: ['#8d8a84', '#6c6964'] }

/** Smoke, dust, gravel, grass, flames, sparks and slipstream for cars near the camera. */
export class DrivingEffects {
  readonly marks: SkidMarks
  /** Soft (alpha-blended) particles: smoke, dust, chips, blades. */
  readonly puffs: SpritePool
  /** Additive particles: flames, sparks, slipstream streaks. */
  readonly glow: SpritePool
  private timers = new Map<Car, { puff: number; flame: number; impact: number; ground: number; draft: number; speed: number }>()
  /** 1 on standard/high quality, 0.5 on low. */
  density = 1
  /** Pixel Comic palette: blue-white boost flames instead of orange. */
  comic = false
  /** Smoke tint (day white; night set by the night profile). */
  smoke = smokeDay.clone()
  constructor(scene: T.Scene) {
    this.marks = new SkidMarks(scene)
    this.puffs = new SpritePool(scene, 360, false)
    this.glow = new SpritePool(scene, 220, true)
  }
  /** Night courses: cooler, brighter smoke so it reads under the moon. */
  setNight(on: boolean) {
    this.smoke.copy(on ? smokeNight : smokeDay)
  }
  clear() {
    this.marks.clear()
  }
  update(cars: Car[], camera: T.Vector3, now: number, seconds: number, enabled: boolean) {
    const near = cars.filter((c) => camera.distanceTo(c.body.translation() as T.Vector3) < 70)
    this.marks.update(near, now, enabled)
    if (enabled && seconds > 0) for (const car of near) this.emit(car, seconds, car === cars[0])
    this.puffs.step(seconds, enabled)
    this.glow.step(seconds, enabled)
  }
  private emit(car: Car, seconds: number, player: boolean) {
    let t = this.timers.get(car)
    if (!t) this.timers.set(car, (t = { puff: 0, flame: 0, impact: 0, ground: 0, draft: 0, speed: car.speed }))
    const speed = Math.abs(car.speed),
      accel = (car.speed - t.speed) / Math.max(seconds, 1e-3)
    t.speed = car.speed
    t.puff += seconds * this.density
    t.flame += seconds * this.density
    t.ground += seconds * this.density
    t.draft += seconds * this.density
    const scrub = tireScrub(car)
    quat.copy(car.body.rotation() as T.Quaternion)
    const pos = car.body.translation() as T.Vector3,
      vel = car.body.linvel() as T.Vector3
    const surface = car.contacts > 0 ? car.surface(pos.x, pos.z) : 'road'
    // Drift smoke: rate and opacity from tire slip, size from speed; hard
    // launches (wheelspin) add a little. Fewer from bots, never in front.
    const launch = car.contacts > 0 && accel > 6 && speed < 12 ? 0.4 : 0
    const strength = Math.max(scrub, launch)
    const interval = 0.05 / Math.max(0.2, strength) * (player ? 1 : 1.6)
    if (strength > 0.25 && surface === 'road' && t.puff > interval) {
      t.puff = 0
      for (const side of [-1, 1]) {
        if (car.wheelLoad[side < 0 ? 2 : 3] <= 0) continue
        rearContact(car, side, world)
        world.y += 0.2
        local.set(side * 0.8 + (Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 0.5, -1.4).applyQuaternion(quat).addScaledVector(vel, 0.25)
        this.puffs.emit(world, local, this.smoke, {
          life: 1.2 + strength * 0.6,
          size: [0.5, 2.4 + speed * 0.05],
          alpha: 0.22 + strength * 0.3,
          cell: Cell.puff,
          drag: 2.2,
          gravity: -0.5,
          spin: 0.6,
        })
      }
      // Drift charge sparks from the outside rear wheel.
      if (car.driftEnergyThisTick && car.sparkStage > 0) {
        rearContact(car, Math.sign(car.slip) || 1, world)
        for (let k = 0; k < 2; k++) {
          local.set((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, -2 - Math.random() * 2).applyQuaternion(quat)
          this.glow.emit(world, local, sparkColors[car.sparkStage], { life: 0.3, size: [0.16, 0.08], alpha: 1, cell: Cell.streak, gravity: 9, stretch: 3, spin: 0 })
        }
      }
    }
    // Off the asphalt: dust clouds, plus gravel chips or grass bits thrown back.
    if (surface !== 'road' && car.contacts > 0 && speed > 4 && t.ground > 0.06 / Math.min(1, speed / 20)) {
      t.ground = 0
      const kind = surface === 'grass' ? 'grass' : surface === 'dirt' ? 'dirt' : 'gravel'
      const [a, b] = surfaceColors[kind]
      for (const side of [-1, 1]) {
        rearContact(car, side, world)
        world.y += 0.15
        local.set(side * 0.6, 0.9 + Math.random(), -2).applyQuaternion(quat).addScaledVector(vel, 0.3)
        if (kind !== 'grass')
          this.puffs.emit(world, local, Math.random() < 0.5 ? a : b, { life: 1.1, size: [0.6, 2.8], alpha: 0.3, cell: Cell.puff, drag: 2, gravity: -0.2 })
        for (let k = 0; k < 2; k++) {
          local.set(side * (0.5 + Math.random()), 2 + Math.random() * 2.5, -3 - Math.random() * 3).applyQuaternion(quat).addScaledVector(vel, 0.5)
          this.puffs.emit(world, local, Math.random() < 0.5 ? a : b, {
            life: 0.7,
            size: kind === 'grass' ? [0.32, 0.3] : [0.16, 0.14],
            alpha: 0.95,
            cell: kind === 'grass' ? Cell.blade : Cell.chunk,
            gravity: 12,
            drag: 0.6,
            spin: 6,
          })
        }
      }
    }
    // Landing dust: a ring of puffs once, sized by the impact speed.
    if (car.didLand && car.landingSpeed > 2.5) {
      const ring = Math.min(14, 6 + Math.round(car.landingSpeed))
      for (let k = 0; k < ring; k++) {
        const a = (k / ring) * Math.PI * 2
        world.set(pos.x + Math.cos(a) * 1.2, pos.y - car.config.com + 0.2, pos.z + Math.sin(a) * 1.2)
        local.set(Math.cos(a) * 4, 0.6, Math.sin(a) * 4)
        this.puffs.emit(world, local, surface === 'road' ? this.smoke : surfaceColors.dirt[0], { life: 0.9, size: [0.6, 2.2], alpha: 0.35, cell: Cell.puff, drag: 3 })
      }
    }
    // Nitro: flame tongues at the exhausts, streaked along the jet.
    if (car.boosting && t.flame > 0.03) {
      t.flame = 0
      const { base, com } = car.config
      for (const side of [-1, 1]) {
        world.set(side * 0.44, 0.45 - com, -base * 0.5 - 0.6).applyQuaternion(quat)
        world.add(pos)
        local.set((Math.random() - 0.5) * 0.8, 0.3, -5).applyQuaternion(quat)
        local.add(vel)
        const flame = this.comic
          ? Math.random() < 0.35 ? '#ffffff' : Math.random() < 0.5 ? '#7fd4ff' : '#3a6dff'
          : Math.random() < 0.5 ? '#ffc254' : '#e64e36'
        this.glow.emit(world, local, flame, { life: 0.18, size: [0.45, 0.2], alpha: 0.9, cell: Cell.puff, drag: 0.6, gravity: -0.6 })
      }
    }
    // Slipstream: faint air streaks flowing past the player while drafting.
    if (player && car.draftTime > 0.2 && speed > 15 && t.draft > 0.05) {
      t.draft = 0
      for (let k = 0; k < 2; k++) {
        local.set((Math.random() < 0.5 ? -1 : 1) * (1.4 + Math.random()), 0.4 + Math.random() * 1.2, 4 + Math.random() * 3).applyQuaternion(quat)
        world.copy(pos).add(local)
        local.copy(vel).multiplyScalar(0.6)
        this.glow.emit(world, local, '#cfe6ff', { life: 0.35, size: [0.5, 0.7], alpha: 0.35, cell: Cell.streak, drag: 0, stretch: 4, spin: 0 })
      }
    }
    // Sparks on a hard hit, once per impact.
    if (car.impactCooldown > 0.21 && t.impact <= 0) {
      t.impact = 0.3
      for (let k = 0; k < 12; k++) {
        local.set((Math.random() - 0.5) * 7, 2 + Math.random() * 4, (Math.random() - 0.5) * 7)
        this.glow.emit(pos, local, k % 2 ? '#fff0bc' : '#ffc254', { life: 0.35, size: [0.2, 0.08], alpha: 1, cell: Cell.streak, gravity: 14, stretch: 3, spin: 0 })
      }
    }
    t.impact -= seconds
  }
}
