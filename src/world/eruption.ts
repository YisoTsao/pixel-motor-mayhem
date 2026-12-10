import * as T from 'three'
// Volcanic eruption effect (M13, 2026-12-11): glowing lava bombs thrown out
// of a vent on ballistic arcs, and an ash column of grey puffs that rise,
// swell and drift. Each vent idles with a small fountain and bursts every
// few seconds. Visual only (no colliders); two instanced meshes per vent.

export interface VentDef {
  x: number
  y: number
  z: number
  /** Launch speed of the bombs, m/s (height ≈ v² / 2g). */
  power: number
  /** Horizontal spread of the bombs, m/s. */
  spread: number
  /** Size of the bombs and the ash puffs, m. */
  bomb: number
  puff: number
  /** Seconds between bursts (randomised ± 30 %). */
  every: number
}

const LAVA = 140,
  ASH = 48,
  G = 9.8
const hot = new T.Color('#ffe27a'),
  warm = new T.Color('#ff7a1e'),
  cool = new T.Color('#8a1e10')
const dummy = new T.Object3D(),
  tint = new T.Color()

class Vent {
  readonly lava: T.InstancedMesh
  readonly ash: T.InstancedMesh
  private readonly p = new Float32Array(LAVA * 3)
  private readonly v = new Float32Array(LAVA * 3)
  private readonly age = new Float32Array(LAVA).fill(1e9)
  private readonly ap = new Float32Array(ASH * 3)
  private readonly aAge = new Float32Array(ASH).fill(1e9)
  private readonly aLife = new Float32Array(ASH)
  private next = 0
  private burst = 0
  private idle = 0
  private puffClock = 0
  private seed: number
  constructor(private readonly def: VentDef, seed: number) {
    this.seed = seed
    this.lava = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial({ color: '#ffffff' }), LAVA)
    this.lava.instanceColor = new T.InstancedBufferAttribute(new Float32Array(LAVA * 3), 3)
    this.ash = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 1),
      new T.MeshLambertMaterial({ color: '#57504c', flatShading: true }),
      ASH,
    )
    for (const mesh of [this.lava, this.ash]) {
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.castShadow = false
      mesh.receiveShadow = false
    }
    this.next = this.rand() * def.every
  }
  private rand() {
    this.seed = (this.seed * 16807) % 2147483647
    return this.seed / 2147483647
  }
  private launch(k: number, strength: number) {
    const d = this.def,
      a = this.rand() * Math.PI * 2,
      s = d.spread * (0.3 + this.rand() * 0.9) * strength
    this.p.set([d.x + (this.rand() - 0.5) * 4, d.y, d.z + (this.rand() - 0.5) * 4], k * 3)
    this.v.set([Math.cos(a) * s, d.power * strength * (0.55 + this.rand() * 0.5), Math.sin(a) * s], k * 3)
    this.age[k] = 0
  }
  update(dt: number) {
    const d = this.def
    // Bursts: a heavy throw every `every` s; a light fountain between.
    this.next -= dt
    if (this.next <= 0) {
      this.burst = 0.9
      this.next = d.every * (0.7 + this.rand() * 0.6)
    }
    const rate = this.burst > 0 ? 110 : 10
    this.burst = Math.max(0, this.burst - dt)
    this.idle += rate * dt
    for (let k = 0; k < LAVA && this.idle >= 1; k++)
      if (this.age[k] > 1e8) {
        this.launch(k, this.burst > 0 ? 1 : 0.45)
        this.idle -= 1
      }
    this.idle = Math.min(this.idle, 4)
    for (let k = 0; k < LAVA; k++) {
      const i = k * 3
      if (this.age[k] > 1e8) {
        dummy.scale.setScalar(0)
        dummy.position.set(d.x, d.y - 50, d.z)
      } else {
        this.age[k] += dt
        this.v[i + 1] -= G * dt
        this.p[i] += this.v[i] * dt
        this.p[i + 1] += this.v[i + 1] * dt
        this.p[i + 2] += this.v[i + 2] * dt
        // Gone once it falls well below the vent (it lands on the flank).
        if (this.p[i + 1] < d.y - 40 || this.age[k] > 12) this.age[k] = 1e9
        // Stays white-hot for most of the flight, cools to red on the way down.
        const t = Math.min(1, this.age[k] / 7)
        tint.copy(hot).lerp(warm, Math.min(1, t * 2)).lerp(cool, Math.max(0, t * 2 - 1))
        this.lava.setColorAt(k, tint)
        dummy.position.set(this.p[i], this.p[i + 1], this.p[i + 2])
        dummy.scale.setScalar(d.bomb * (1 - 0.4 * t))
        dummy.rotation.set(this.age[k] * 3, this.age[k] * 2, 0)
      }
      dummy.updateMatrix()
      this.lava.setMatrixAt(k, dummy.matrix)
    }
    this.lava.instanceMatrix.needsUpdate = true
    if (this.lava.instanceColor) this.lava.instanceColor.needsUpdate = true
    // Ash column: one puff every 0.35 s (0.12 s in a burst).
    this.puffClock -= dt
    if (this.puffClock <= 0) {
      this.puffClock = this.burst > 0 ? 0.12 : 0.35
      let k = 0
      while (k < ASH - 1 && this.aAge[k] < 1e8) k++
      this.ap.set([d.x + (this.rand() - 0.5) * d.puff, d.y, d.z + (this.rand() - 0.5) * d.puff], k * 3)
      this.aAge[k] = 0
      this.aLife[k] = 9 + this.rand() * 5
    }
    for (let k = 0; k < ASH; k++) {
      const i = k * 3
      if (this.aAge[k] > 1e8) {
        dummy.scale.setScalar(0)
      } else {
        this.aAge[k] += dt
        const t = this.aAge[k] / this.aLife[k]
        if (t >= 1) this.aAge[k] = 1e9
        // Rise fast at first, then drift downwind (+x) and swell.
        this.ap[i] += (2 + 6 * t) * dt
        this.ap[i + 1] += (d.puff * 0.9 * (1 - t) + 2) * dt
        dummy.position.set(this.ap[i], this.ap[i + 1], this.ap[i + 2])
        dummy.scale.setScalar(d.puff * (0.35 + 1.6 * t) * (t > 0.85 ? (1 - t) / 0.15 : 1))
        dummy.rotation.set(t * 2, t * 3, 0)
      }
      dummy.updateMatrix()
      this.ash.setMatrixAt(k, dummy.matrix)
    }
    this.ash.instanceMatrix.needsUpdate = true
  }
}

export class Eruption {
  readonly group = new T.Group()
  private readonly vents: Vent[]
  constructor(defs: VentDef[]) {
    this.group.name = 'eruption'
    this.vents = defs.map((def, k) => new Vent(def, 1234 + k * 977))
    for (const v of this.vents) this.group.add(v.lava, v.ash)
  }
  update(seconds: number) {
    // Long frames (tab switches) would fling everything at once.
    const dt = Math.min(seconds, 0.1)
    for (const v of this.vents) v.update(dt)
  }
}
