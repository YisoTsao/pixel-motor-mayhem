import * as T from 'three'
import { vfxTextures } from './assets'
import { tyreSlide } from './smoke'
import type { FxCar } from './types'
// SkidMarkSystem (RACING_VFX_SPEC §4): one continuous ribbon per sliding rear
// tyre, built from the real contact point and surface normal of the physics
// raycast. Each new sample reuses the previous sample's edge vertices, so
// the ribbon stays joined through corners; UV v accumulates travelled
// distance so the Blender strip tiles along it. A fixed ring of segments
// (quality budget) holds every mark on the course: no growing meshes.

const vertex = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aMark; // birth, life, strength, variant
attribute vec3 aTint;
uniform float now;
varying vec2 vUv;
varying float vAlpha;
varying float vVariant;
varying vec3 vTint;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float age = (now - aMark.x) / aMark.y;
  // Hold, then fade over the last quarter of the life.
  vAlpha = aMark.z * (1.0 - smoothstep(0.75, 1.0, age)) * step(age, 1.0);
  vVariant = aMark.w;
  vUv = uv;
  vTint = aTint;
  #include <fog_vertex>
}`
const fragment = /* glsl */ `
uniform sampler2D mapThin;
uniform sampler2D mapStandard;
uniform sampler2D mapHeavy;
varying vec2 vUv;
varying float vAlpha;
varying float vVariant;
varying vec3 vTint;
#include <fog_pars_fragment>
void main() {
  if (vAlpha <= 0.003) discard;
  vec4 t = vVariant < 0.5 ? texture2D(mapThin, vUv) : vVariant < 1.5 ? texture2D(mapStandard, vUv) : texture2D(mapHeavy, vUv);
  // Coverage is soft across the strip; firm it up so the mark still reads
  // as a dark band from the chase camera (grazing angle, user 2026-12-11).
  float a = min(1.0, t.a * 1.4) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vTint * t.r, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

export interface SkidTuning {
  /** Sample spacing along the path, m (spec 0.15-0.35). */
  spacing: number
  /** Ribbon width limits, m (spec 0.15-0.30, from the real tyre width). */
  width: [number, number]
  /** Lift along the surface normal, m (plus polygonOffset). */
  lift: number
  /** Opacity at the lightest and heaviest slide (spec 0.2-0.75). */
  alpha: [number, number]
  /** Lifetime of normal and heavy marks, s (spec 15-30 / 30-60). */
  life: [number, number]
  /** Longest gap a ribbon bridges before it breaks, m. */
  maxGap: number
}
export const skidTuning: SkidTuning = {
  spacing: 0.25,
  width: [0.15, 0.3],
  // The drawn road meshes sit a few cm above the physics ground on every
  // course (the old marks used 6 cm too); 3 cm hid under the asphalt.
  lift: 0.065,
  alpha: [0.35, 0.75],
  life: [22, 45],
  maxGap: 1.2,
}
const rubber = new T.Color('#151418'),
  rubberNight = new T.Color('#141419'),
  mud = new T.Color('#5e4630')

interface Chain {
  active: boolean
  /** Frames without a qualifying slide while active (hysteresis). */
  idle: number
  point: T.Vector3
  left: T.Vector3
  right: T.Vector3
  distance: number
}
const dir = new T.Vector3(),
  across = new T.Vector3(),
  at = new T.Vector3(),
  normal = new T.Vector3(),
  l = new T.Vector3(),
  r = new T.Vector3()

export class SkidMarkSystem {
  readonly mesh: T.Mesh
  readonly material: T.ShaderMaterial
  private position: T.BufferAttribute
  private uv: T.BufferAttribute
  private mark: T.BufferAttribute
  private tint: T.BufferAttribute
  private chains = new Map<number, [Chain, Chain]>()
  private cursor = 0
  private dirty = false
  night = false
  tuning = skidTuning
  /** Segments written since construction (tests, telemetry). */
  written = 0
  /** Ribbon breaks (air, teleport, respawn, gap). */
  breaks = 0
  constructor(
    scene: T.Scene,
    readonly capacity: number,
  ) {
    const g = new T.BufferGeometry(),
      verts = capacity * 4
    this.position = new T.BufferAttribute(new Float32Array(verts * 3), 3)
    this.uv = new T.BufferAttribute(new Float32Array(verts * 2), 2)
    this.mark = new T.BufferAttribute(new Float32Array(verts * 4), 4)
    this.tint = new T.BufferAttribute(new Float32Array(verts * 3), 3)
    const marks = this.mark.array as Float32Array
    for (let i = 0; i < verts; i++) marks.set([-1e6, 1, 0, 0], i * 4)
    for (const a of [this.position, this.uv, this.mark, this.tint]) a.setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', this.position)
    g.setAttribute('uv', this.uv)
    g.setAttribute('aMark', this.mark)
    g.setAttribute('aTint', this.tint)
    const index = new Uint32Array(capacity * 6)
    for (let i = 0; i < capacity; i++)
      index.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3], i * 6)
    g.setIndex(new T.BufferAttribute(index, 1))
    this.material = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([
        T.UniformsLib.fog,
        {
          now: { value: 0 },
          mapThin: { value: null },
          mapStandard: { value: null },
          mapHeavy: { value: null },
        },
      ]),
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    })
    this.material.uniforms.mapThin.value = vfxTextures.skid('thin')
    this.material.uniforms.mapStandard.value = vfxTextures.skid('standard')
    this.material.uniforms.mapHeavy.value = vfxTextures.skid('heavy')
    this.mesh = new T.Mesh(g, this.material)
    this.mesh.name = 'VFXSkidMarks'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
    this.mesh.userData.noShadow = true
    scene.add(this.mesh)
  }
  clear() {
    const marks = this.mark.array as Float32Array
    for (let i = 0; i < this.capacity * 4; i++) marks[i * 4] = -1e6
    this.mark.needsUpdate = true
    this.chains.clear()
  }
  /** Ends a car's ribbons (respawn, teleport): the next sample starts fresh. */
  breakCar(id: number) {
    const c = this.chains.get(id)
    if (c) for (const chain of c) chain.active = false
  }
  /** Live segments (age below their life). */
  live(now: number) {
    const marks = this.mark.array as Float32Array
    let n = 0
    for (let i = 0; i < this.capacity; i++) if (now - marks[i * 16] < marks[i * 16 + 1]) n++
    return n
  }
  update(car: FxCar, now: number) {
    let chains = this.chains.get(car.id)
    if (!chains) {
      const chain = (): Chain => ({
        active: false,
        idle: 0,
        point: new T.Vector3(),
        left: new T.Vector3(),
        right: new T.Vector3(),
        distance: 0,
      })
      this.chains.set(car.id, (chains = [chain(), chain()]))
    }
    const t = this.tuning
    for (let k = 0; k < 2; k++) {
      const wheel = 2 + k,
        chain = chains[k]
      const s = car.freeze > 0 ? 0 : tyreSlide(car, wheel)
      // Hysteresis: a ribbon starts at 0.15 and keeps going down to 0.08; a
      // tyre that skips off the ground for a few frames (body roll over the
      // inside wheel) pauses the ribbon instead of cutting it.
      if (s < (chain.active ? 0.08 : 0.15) || car.wheelLoad[wheel] <= 0 || car.freeze > 0) {
        if (chain.active && (++chain.idle > 6 || car.freeze > 0)) {
          this.breaks++
          chain.active = false
        }
        continue
      }
      chain.idle = 0
      // Where the drawn tyre touches: physics contact, moved back by the
      // render interpolation lag, lifted off the real surface.
      normal.copy(car.wheelNormal[wheel])
      at.copy(car.wheelPoint[wheel])
        .addScaledVector(car.velocity, -car.lag)
        .addScaledVector(normal, t.lift)
      const width = Math.min(t.width[1], Math.max(t.width[0], car.tireWidth * (0.7 + 0.3 * s)))
      if (!chain.active) {
        dir.set(0, 0, 1).applyQuaternion(car.quaternion)
        this.edges(at, dir, normal, width, chain.left, chain.right)
        chain.point.copy(at)
        chain.distance = 0
        chain.active = true
        continue
      }
      const gap = at.distanceTo(chain.point)
      if (gap < t.spacing) continue
      if (gap > t.maxGap) {
        // Teleport, respawn or a jump: never draw a streak across it.
        this.breaks++
        chain.active = false
        continue
      }
      dir.subVectors(at, chain.point)
      this.edges(at, dir, normal, width, l, r)
      const heavy = s > 0.8 || (car.drift > 0.5 && s > 0.6)
      const variant = heavy ? 2 : s > 0.45 ? 1 : 0
      const v0 = chain.distance / (2 * width)
      chain.distance += gap
      const v1 = chain.distance / (2 * width)
      const colour = car.surface === 'road' ? (this.night ? rubberNight : rubber) : mud
      const alpha =
        (t.alpha[0] + (t.alpha[1] - t.alpha[0]) * s) * (car.surface === 'road' ? 1 : 0.7)
      this.write(
        chain.left,
        chain.right,
        l,
        r,
        v0,
        v1,
        now,
        heavy ? t.life[1] : t.life[0],
        alpha,
        variant,
        colour,
      )
      chain.point.copy(at)
      chain.left.copy(l)
      chain.right.copy(r)
    }
  }
  private edges(
    p: T.Vector3,
    forward: T.Vector3,
    n: T.Vector3,
    width: number,
    left: T.Vector3,
    right: T.Vector3,
  ) {
    across
      .crossVectors(n, forward)
      .normalize()
      .multiplyScalar(width / 2)
    left.copy(p).add(across)
    right.copy(p).sub(across)
  }
  private write(
    a0: T.Vector3,
    b0: T.Vector3,
    a1: T.Vector3,
    b1: T.Vector3,
    v0: number,
    v1: number,
    now: number,
    life: number,
    alpha: number,
    variant: number,
    colour: T.Color,
  ) {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.capacity
    this.written++
    const pos = this.position.array as Float32Array,
      uv = this.uv.array as Float32Array,
      mk = this.mark.array as Float32Array,
      tn = this.tint.array as Float32Array
    const corners = [a0, b0, a1, b1]
    for (let c = 0; c < 4; c++) {
      const v = i * 4 + c
      pos[v * 3] = corners[c].x
      pos[v * 3 + 1] = corners[c].y
      pos[v * 3 + 2] = corners[c].z
      uv[v * 2] = c % 2
      uv[v * 2 + 1] = c < 2 ? v0 : v1
      mk[v * 4] = now
      mk[v * 4 + 1] = life
      mk[v * 4 + 2] = alpha
      mk[v * 4 + 3] = variant
      tn[v * 3] = colour.r
      tn[v * 3 + 1] = colour.g
      tn[v * 3 + 2] = colour.b
    }
    this.dirty = true
  }
  /** Uploads changed segments; `now` drives the fade. */
  flush(now: number) {
    this.material.uniforms.now.value = now
    if (!this.dirty) return
    for (const a of [this.position, this.uv, this.mark, this.tint]) a.needsUpdate = true
    this.dirty = false
  }
  /** Reads back one segment's corner positions (tests). */
  segment(i: number) {
    const pos = this.position.array as Float32Array
    return [0, 1, 2, 3].map((c) => new T.Vector3().fromArray(pos, (i * 4 + c) * 3))
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}
