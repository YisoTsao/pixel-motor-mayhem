import * as T from 'three'
import { vfxTextures } from './assets'
// CollisionSparkEmitter (RACING_VFX_SPEC §6). Contacts come from Rapier after
// each fixed physics step (collectContacts): the solver contact points,
// the manifold normal and the contact impulse. Each car pair (or car and
// wall) is de-duplicated: one burst per impact with a 140 ms cooldown, and
// a sliding scrape is throttled to 10 bursts per second. Sparks never feed
// back into damage or physics.

const vertex = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aSpark; // cell, alpha, stretch, -
attribute vec3 aVel;
varying vec2 vUv;
varying float vAlpha;
varying float vCell;
void main() {
  vec4 centre = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  float size = length(instanceMatrix[0].xyz);
  // Long axis along the projected velocity (head = +u).
  vec4 v = modelViewMatrix * vec4(aVel, 0.0);
  vec2 dir = length(v.xy) > 1e-4 ? normalize(v.xy) : vec2(1.0, 0.0);
  vec2 q = vec2(position.x * 2.0 * aSpark.z, position.y * 1.7) * size;
  vec4 mvPosition = centre + vec4(dir * q.x + vec2(-dir.y, dir.x) * q.y, 0.0, 0.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = uv;
  vAlpha = aSpark.y;
  vCell = aSpark.x;
  #include <fog_vertex>
}`
const fragment = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying float vAlpha;
varying float vCell;
#include <fog_pars_fragment>
void main() {
  float col = mod(vCell, 2.0), row = floor(vCell / 2.0);
  vec2 uv = vec2((col + vUv.x) / 2.0, 1.0 - (row + 1.0 - vUv.y) / 4.0);
  vec4 t = texture2D(map, uv);
  float a = t.a * vAlpha;
  if (a < 0.01) discard;
  // Push toward gold-orange so daylight asphalt does not wash it to cream.
  vec3 c = t.rgb * vec3(1.0, 0.8, 0.5) + vec3(0.0, 0.04, 0.0);
  gl_FragColor = vec4(c * a * 1.45, a * 0.85);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

/** Atlas cells (bake order). */
export const SparkCell = {
  long: 0,
  medium: 1,
  wedge: 2,
  star: 3,
  burst: 4,
  dots: 5,
  chip: 6,
  arc: 7,
} as const
export type SparkKind = 'scrape' | 'light' | 'heavy'
export interface SparkEvent {
  kind: SparkKind
  point: T.Vector3
  /** Unit contact normal, pointing out of the struck surface toward the car. */
  normal: T.Vector3
  /** Relative sliding velocity along the surface, m/s (world). */
  tangent: T.Vector3
  /** Velocity of the car the sparks ride with (they inherit a little). */
  carry: T.Vector3
  /** Velocity change from the contact impulse, m/s. */
  severity: number
  pair: string
}
export const sparkTuning = {
  /** Δv (impulse / mass) separating a scrape, a light and a heavy hit, m/s. */
  light: 1.2,
  heavy: 4.0,
  /** Minimum sliding speed for a scrape, m/s. */
  scrapeSpeed: 3,
  cooldown: 0.14,
  scrapeHz: 10,
  count: { scrape: [5, 10], light: [8, 14], heavy: [20, 35] } as Record<
    SparkKind,
    [number, number]
  >,
  life: { scrape: [0.15, 0.35], light: [0.12, 0.3], heavy: [0.2, 0.5] } as Record<
    SparkKind,
    [number, number]
  >,
  speed: [3, 10] as [number, number],
}

interface Spark {
  p: T.Vector3
  v: T.Vector3
  age: number
  life: number
  size: number
  cell: number
  stretch: number
}
const m4 = new T.Matrix4(),
  a = new T.Vector3(),
  b = new T.Vector3(),
  dir = new T.Vector3()
const rand = (r: [number, number]) => r[0] + Math.random() * (r[1] - r[0])

export class CollisionSparkEmitter {
  readonly mesh: T.InstancedMesh
  readonly material: T.ShaderMaterial
  private sparks: Spark[] = []
  private cursor = 0
  private sparkAttr: T.InstancedBufferAttribute
  private velAttr: T.InstancedBufferAttribute
  private last = new Map<string, { burst: number; scrape: number }>()
  private queue: SparkEvent[] = []
  tuning = sparkTuning
  /** Bursts fired and events dropped by the de-duplication (telemetry, tests). */
  bursts = 0
  suppressed = 0
  constructor(
    scene: T.Scene,
    readonly capacity: number,
  ) {
    for (let i = 0; i < capacity; i++)
      this.sparks.push({
        p: new T.Vector3(),
        v: new T.Vector3(),
        age: 1,
        life: 0,
        size: 0,
        cell: 0,
        stretch: 1,
      })
    const g = new T.PlaneGeometry(1, 1)
    this.sparkAttr = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    this.velAttr = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    this.sparkAttr.setUsage(T.DynamicDrawUsage)
    this.velAttr.setUsage(T.DynamicDrawUsage)
    g.setAttribute('aSpark', this.sparkAttr)
    g.setAttribute('aVel', this.velAttr)
    this.material = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { map: { value: null } }]),
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    })
    this.material.uniforms.map.value = vfxTextures.sparks()
    this.mesh = new T.InstancedMesh(g, this.material, capacity)
    this.mesh.name = 'VFXSparks'
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.renderOrder = 7
    this.mesh.userData.noShadow = true
    scene.add(this.mesh)
  }
  clear() {
    for (const s of this.sparks) s.age = s.life = 1
    this.last.clear()
    this.queue.length = 0
    this.mesh.count = 0
  }
  get live() {
    let n = 0
    for (const s of this.sparks) if (s.age < s.life) n++
    return n
  }
  /**
   * Offers one contact (physics tick). Returns true when it becomes a burst;
   * repeats inside the cooldown or above the scrape rate are dropped.
   */
  offer(e: SparkEvent, now: number) {
    const t = this.tuning
    let seen = this.last.get(e.pair)
    if (!seen) this.last.set(e.pair, (seen = { burst: -1e9, scrape: -1e9 }))
    if (e.kind === 'scrape') {
      if (now - seen.scrape < 1 / t.scrapeHz || now - seen.burst < t.cooldown) {
        this.suppressed++
        return false
      }
      seen.scrape = now
    } else {
      if (now - seen.burst < t.cooldown) {
        this.suppressed++
        return false
      }
      seen.burst = seen.scrape = now
    }
    if (this.queue.length < 32) this.queue.push(e)
    this.bursts++
    return true
  }
  /** Turns queued bursts into particles (render frame). */
  private fire(e: SparkEvent) {
    const t = this.tuning
    const count = Math.round(rand(t.count[e.kind]))
    // Tangent: the sliding direction (scrapes trail along it); fall back to
    // any direction in the contact plane.
    if (e.tangent.lengthSq() > 0.01) a.copy(e.tangent).normalize()
    else a.set(e.normal.z, 0, -e.normal.x).normalize()
    b.crossVectors(e.normal, a).normalize()
    for (let k = 0; k < count; k++) {
      const s = this.sparks[this.cursor]
      this.cursor = (this.cursor + 1) % this.capacity
      const speed = rand(t.speed) * (e.kind === 'heavy' ? 1 : e.kind === 'light' ? 0.75 : 0.85)
      if (e.kind === 'scrape') {
        // Ground off the panel: they trail back against the slide, hug the
        // surface and kick upward a little.
        dir
          .copy(a)
          .multiplyScalar(-1)
          .addScaledVector(e.normal, 0.15 + Math.random() * 0.25)
        dir.addScaledVector(b, (Math.random() - 0.5) * 0.5)
        dir.y += 0.25 + Math.random() * 0.35
      } else {
        // Fan out in the contact plane (never into either body) and upward.
        const ang = Math.random() * Math.PI * 2,
          spread = e.kind === 'heavy' ? 1.25 : 1
        dir
          .copy(a)
          .multiplyScalar(Math.cos(ang) * spread)
          .addScaledVector(b, Math.sin(ang) * spread * 0.6)
        dir.y += 0.45 + Math.random() * 0.4
      }
      s.v.copy(dir.normalize()).multiplyScalar(speed).addScaledVector(e.carry, 0.5)
      // Start above the touching sills / bumpers so the bodies do not hide them.
      s.p.copy(e.point)
      s.p.y += 0.18
      s.age = 0
      s.life = rand(t.life[e.kind])
      const r = Math.random()
      s.cell =
        e.kind === 'scrape'
          ? r < 0.5
            ? SparkCell.long
            : r < 0.8
              ? SparkCell.arc
              : SparkCell.medium
          : r < 0.45
            ? SparkCell.medium
            : r < 0.65
              ? SparkCell.long
              : r < 0.8
                ? SparkCell.wedge
                : r < 0.9
                  ? SparkCell.dots
                  : SparkCell.chip
      s.size = e.kind === 'heavy' ? 0.42 + Math.random() * 0.24 : 0.3 + Math.random() * 0.16
      s.stretch = 1
    }
    // Impacts get one bright star at the contact (no screen flash).
    if (e.kind !== 'scrape') {
      const s = this.sparks[this.cursor]
      this.cursor = (this.cursor + 1) % this.capacity
      s.p.copy(e.point)
      s.p.y += 0.3
      s.v.copy(e.carry).multiplyScalar(0.8)
      s.age = 0
      s.life = e.kind === 'heavy' ? 0.16 : 0.1
      s.cell = e.kind === 'heavy' ? SparkCell.burst : SparkCell.star
      s.size = e.kind === 'heavy' ? 1.0 : 0.6
      s.stretch = 0.5
    }
  }
  step(seconds: number, visible: boolean) {
    if (seconds > 0) for (const e of this.queue.splice(0)) this.fire(e)
    const sp = this.sparkAttr.array as Float32Array,
      vel = this.velAttr.array as Float32Array
    let n = 0
    for (const s of this.sparks) {
      if (s.age >= s.life) continue
      s.age += seconds
      if (s.age >= s.life) continue
      s.v.y -= 9.8 * 0.8 * seconds
      s.v.multiplyScalar(Math.max(0, 1 - 1.5 * seconds))
      s.p.addScaledVector(s.v, seconds)
      if (!visible) continue
      const t = s.age / s.life
      const speed = s.v.length()
      const stretch =
        s.cell === SparkCell.star || s.cell === SparkCell.burst
          ? s.stretch
          : Math.min(3.2, 1 + speed * 0.18)
      const size =
        s.size * (s.cell === SparkCell.burst || s.cell === SparkCell.star ? 1 + t : 1 - 0.4 * t)
      m4.makeScale(size, size, size).setPosition(s.p)
      this.mesh.setMatrixAt(n, m4)
      sp[n * 4] = s.cell
      sp[n * 4 + 1] = Math.pow(1 - t, 1.3)
      sp[n * 4 + 2] = stretch
      vel[n * 3] = s.v.x
      vel[n * 3 + 1] = s.v.y
      vel[n * 3 + 2] = s.v.z
      n++
    }
    this.mesh.count = n
    this.mesh.instanceMatrix.needsUpdate = true
    this.sparkAttr.needsUpdate = true
    this.velAttr.needsUpdate = true
    return n
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}

/* ---------- Contact collection (physics side) ---------- */

/** The few Rapier calls collectContacts uses (structural, testable). */
export interface ContactWorld {
  contactPairsWith(collider: ContactCollider, f: (other: ContactCollider) => void): void
  contactPair(
    a: ContactCollider,
    b: ContactCollider,
    f: (m: ContactManifold, flipped: boolean) => void,
  ): void
}
export interface ContactCollider {
  parent(): ContactBody | null
  /** Rapier ShapeType (6 TriMesh, 7 HeightField); optional for test doubles. */
  shapeType?(): number
}
export interface ContactBody {
  handle: number
  isFixed(): boolean
  mass(): number
  translation(): { x: number; y: number; z: number }
  linvel(): { x: number; y: number; z: number }
  numColliders(): number
  collider(i: number): ContactCollider
}
export interface ContactManifold {
  normal(): { x: number; y: number; z: number }
  numSolverContacts(): number
  solverContactPoint(i: number): { x: number; y: number; z: number } | null
  numContacts(): number
  contactImpulse(i: number): number
}

const n3 = new T.Vector3(),
  p3 = new T.Vector3(),
  rel = new T.Vector3(),
  va = new T.Vector3(),
  vb = new T.Vector3(),
  ca = new T.Vector3()

/**
 * Reads this step's car contacts and offers them to the emitter. Car pairs
 * are visited once (lower index first); walls are fixed cuboid / cylinder
 * colliders (guard rails, barriers, props) whose normal is mostly
 * horizontal; terrain and road meshes never spark. Impact size uses the real contact impulse over the car's mass.
 */
const TRIMESH = 6,
  HEIGHTFIELD = 7
const isGround = (c: ContactCollider) => {
  const type = c.shapeType?.()
  return type === TRIMESH || type === HEIGHTFIELD
}

export function collectContacts(
  world: ContactWorld,
  bodies: readonly ContactBody[],
  sparks: CollisionSparkEmitter,
  now: number,
  near: (i: number) => boolean,
) {
  const index = new Map<number, number>()
  bodies.forEach((b, i) => index.set(b.handle, i))
  const t = sparks.tuning
  bodies.forEach((body, i) => {
    if (!near(i)) return
    for (let c = 0; c < body.numColliders(); c++) {
      const collider = body.collider(c)
      world.contactPairsWith(collider, (other) => {
        // Course walls are often colliders without a body: static.
        const ob = other.parent()
        const j = ob ? index.get(ob.handle) : undefined
        if (j !== undefined && j <= i) return
        if (ob && j === undefined && !ob.isFixed()) return
        // Terrain and road surfaces are triangle meshes: a car brushing a
        // bank or a steep verge is not scraping metal (user 2026-12-11).
        // Walls are cuboids and cylinders (guard rails, barriers, props).
        if (j === undefined && isGround(other)) return
        world.contactPair(collider, other, (m) => {
          const solver = m.numSolverContacts()
          if (!solver) return
          p3.set(0, 0, 0)
          let k = 0
          for (let s = 0; s < solver; s++) {
            const p = m.solverContactPoint(s)
            if (p) {
              p3.x += p.x
              p3.y += p.y
              p3.z += p.z
              k++
            }
          }
          if (!k) return
          p3.multiplyScalar(1 / k)
          const nn = m.normal()
          n3.set(nn.x, nn.y, nn.z).normalize()
          // Point the normal at this car (out of the struck surface).
          const bp = body.translation()
          ca.set(bp.x, bp.y, bp.z)
          if (n3.dot(ca.sub(p3)) < 0) n3.negate()
          if (j === undefined && Math.abs(n3.y) > 0.6) return
          let impulse = 0
          for (let s = 0; s < m.numContacts(); s++) impulse += Math.abs(m.contactImpulse(s))
          const lv = body.linvel()
          va.set(lv.x, lv.y, lv.z)
          if (j !== undefined && ob) {
            const ov = ob.linvel()
            vb.set(ov.x, ov.y, ov.z)
          } else vb.set(0, 0, 0)
          rel.subVectors(va, vb)
          rel.addScaledVector(n3, -rel.dot(n3))
          const mass = j !== undefined && ob ? Math.min(body.mass(), ob.mass()) : body.mass()
          const severity = impulse / Math.max(1, mass)
          const kind: SparkKind | null =
            severity >= t.heavy
              ? 'heavy'
              : severity >= t.light
                ? 'light'
                : rel.length() >= t.scrapeSpeed
                  ? 'scrape'
                  : null
          if (!kind) return
          sparks.offer(
            {
              kind,
              point: p3.clone(),
              normal: n3.clone(),
              tangent: rel.clone(),
              carry: va
                .clone()
                .add(vb)
                .multiplyScalar(j !== undefined ? 0.5 : 1),
              severity,
              pair: j !== undefined ? `${i}:${j}` : `${i}:wall`,
            },
            now,
          )
        })
      })
    }
  })
}
