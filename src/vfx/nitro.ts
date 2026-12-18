import * as T from 'three'
import { exhaustSockets, type ExhaustSocket } from '../kitModel'
import { vfxTextures } from './assets'
import { nitroProfileFor, type NitroProfile } from './profiles'
import type { FxCar } from './types'
// NitroFlameController (RACING_VFX_SPEC §5): one flame per exhaust socket of
// the fitted exhaust part, coloured by the fitted nitro part's look. The
// Blender mask atlas carries three layers (R silhouette, G main, B white
// core); the shader colours them here, so one texture serves every look.
// Each flame is a jet quad that turns about its own axis toward the camera,
// plus a small nozzle glow that keeps the flame readable from straight behind.

const vertex = /* glsl */ `
#include <fog_pars_vertex>
attribute vec3 aOrigin;
attribute vec3 aDir;
attribute vec4 aSize;   // length, width, glow size, mode (0 jet, 1 glow)
attribute vec3 aMain;
attribute vec3 aOuter;
attribute vec4 aParams; // shape, phase, intensity, -
varying vec2 vUv;
varying vec3 vMain;
varying vec3 vOuter;
varying float vShape;
varying float vPhase;
varying float vIntensity;
varying float vMode;
void main() {
  vec4 mvPosition;
  if (aSize.w < 0.5) {
    // Jet: x along the exhaust direction, y across, facing the camera.
    vec3 toCam = normalize(cameraPosition - aOrigin);
    vec3 side = cross(aDir, toCam);
    float sl = length(side);
    side = sl > 1e-3 ? side / sl : vec3(1.0, 0.0, 0.0);
    vec3 world = aOrigin + aDir * position.x * aSize.x + side * position.y * aSize.y;
    mvPosition = viewMatrix * vec4(world, 1.0);
  } else {
    // Glow: a camera-facing sprite on the nozzle.
    vec4 c = viewMatrix * vec4(aOrigin + aDir * aSize.z * 0.25, 1.0);
    mvPosition = c + vec4((position.x - 0.5) * 2.0 * aSize.z, position.y * 2.0 * aSize.z, 0.0, 0.0);
  }
  gl_Position = projectionMatrix * mvPosition;
  vUv = vec2(position.x, position.y + 0.5);
  vMain = aMain;
  vOuter = aOuter;
  vShape = aParams.x;
  vPhase = aParams.y;
  vIntensity = aParams.z;
  vMode = aSize.w;
  #include <fog_vertex>
}`
const fragment = /* glsl */ `
uniform sampler2D mapShort;
uniform sampler2D mapMedium;
uniform sampler2D mapLong;
uniform float time;
varying vec2 vUv;
varying vec3 vMain;
varying vec3 vOuter;
varying float vShape;
varying float vPhase;
varying float vIntensity;
varying float vMode;
#include <fog_pars_fragment>
const vec3 core = vec3(1.0, 0.973, 0.925);
void main() {
  vec3 m;
  if (vMode < 0.5) {
    // 8-frame loop at 24 fps; the jet spans u 10..246 px of a cell and the
    // middle 36 % of its height.
    float f = mod(floor(time * 24.0 + vPhase * 8.0), 8.0);
    float col = mod(f, 4.0), row = floor(f / 4.0);
    vec2 cell = vec2(mix(10.0 / 256.0, 246.0 / 256.0, vUv.x), mix(0.32, 0.68, vUv.y));
    vec2 uv = vec2((col + cell.x) / 4.0, 1.0 - (row + 1.0 - cell.y) / 2.0);
    m = vShape < 0.5 ? texture2D(mapShort, uv).rgb : vShape < 1.5 ? texture2D(mapMedium, uv).rgb : texture2D(mapLong, uv).rgb;
  } else {
    vec2 p = vec2(vUv.x - 0.5, vUv.y - 0.5) * 2.0;
    float d = length(p);
    m = vec3(smoothstep(1.0, 0.25, d), smoothstep(0.75, 0.15, d), smoothstep(0.42, 0.0, d)) * 0.85;
  }
  vec3 colour = mix(vOuter, vMain, m.g);
  colour = mix(colour, core, m.b);
  float a = m.r * vIntensity;
  if (a < 0.004) discard;
  // Premultiplied: covers a little (saturated in daylight) and adds glow.
  gl_FragColor = vec4(colour * a * 1.15, a * 0.55);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

const shapes = { short: 0, medium: 1, long: 2 } as const
interface FlameState {
  level: number
  on: boolean
  profile: NitroProfile
  sockets: ExhaustSocket[]
  key: string
}
export interface NitroTuning {
  /** Base flame length at profile length 1, m (spec 0.35-0.65). */
  length: number
  /** Ignition and burn-out times, s (spec 0.06-0.1 / 0.12-0.22). */
  ignite: number
  release: number
}
// 1.0 m (was 0.8): N01 read too small from the chase camera (user 2026-12-11).
export const nitroTuning: NitroTuning = { length: 1.0, ignite: 0.08, release: 0.17 }
const MAX = 64
/** One ground light per burning car (8 on the grid, room for tests). */
const MAX_POOLS = 16
const o = new T.Vector3(),
  d = new T.Vector3(),
  main = new T.Color(),
  outer = new T.Color(),
  tint = new T.Color(),
  poolMatrix = new T.Matrix4(),
  poolLocal = new T.Matrix4(),
  poolScale = new T.Matrix4(),
  flat = new T.Matrix4().makeRotationX(-Math.PI / 2)

/** Soft round falloff for the flame's light on the road. */
function poolTexture() {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.3, 'rgba(255,255,255,0.55)')
  grad.addColorStop(0.65, 'rgba(255,255,255,0.15)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  return t
}

export class NitroFlameController {
  readonly mesh: T.Mesh
  readonly material: T.ShaderMaterial
  private geometry: T.InstancedBufferGeometry
  private attrs: Record<
    'origin' | 'dir' | 'size' | 'main' | 'outer' | 'params',
    T.InstancedBufferAttribute
  >
  private state = new Map<number, FlameState>()
  tuning = nitroTuning
  /** Flames drawn last frame (telemetry). */
  active = 0
  /**
   * The flame lights the road behind the car: an additive pool in the
   * flame's outer colour (the same trick as the street-lamp pools).
   */
  readonly pools: T.InstancedMesh
  /** Pool brightness: low in daylight, strong on night courses. */
  poolStrength = 0.35
  constructor(scene: T.Scene) {
    this.pools = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        map: poolTexture(),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      MAX_POOLS,
    )
    this.pools.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX_POOLS * 3), 3)
    this.pools.instanceColor.setUsage(T.DynamicDrawUsage)
    this.pools.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.pools.count = 0
    this.pools.name = 'VFXNitroLight'
    this.pools.frustumCulled = false
    this.pools.renderOrder = 1
    this.pools.userData.noShadow = true
    scene.add(this.pools)
    const base = new T.PlaneGeometry(1, 1).translate(0.5, 0, 0)
    this.geometry = new T.InstancedBufferGeometry()
    this.geometry.index = base.index
    this.geometry.setAttribute('position', base.getAttribute('position'))
    const make = (n: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(MAX * n), n)
      a.setUsage(T.DynamicDrawUsage)
      return a
    }
    this.attrs = {
      origin: make(3),
      dir: make(3),
      size: make(4),
      main: make(3),
      outer: make(3),
      params: make(4),
    }
    this.geometry.setAttribute('aOrigin', this.attrs.origin)
    this.geometry.setAttribute('aDir', this.attrs.dir)
    this.geometry.setAttribute('aSize', this.attrs.size)
    this.geometry.setAttribute('aMain', this.attrs.main)
    this.geometry.setAttribute('aOuter', this.attrs.outer)
    this.geometry.setAttribute('aParams', this.attrs.params)
    this.geometry.instanceCount = 0
    this.material = new T.ShaderMaterial({
      uniforms: T.UniformsUtils.merge([
        T.UniformsLib.fog,
        {
          time: { value: 0 },
          mapShort: { value: null },
          mapMedium: { value: null },
          mapLong: { value: null },
        },
      ]),
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    })
    this.material.uniforms.mapShort.value = vfxTextures.flame('short')
    this.material.uniforms.mapMedium.value = vfxTextures.flame('medium')
    this.material.uniforms.mapLong.value = vfxTextures.flame('long')
    this.mesh = new T.Mesh(this.geometry, this.material)
    this.mesh.name = 'VFXNitro'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    this.mesh.userData.noShadow = true
    scene.add(this.mesh)
  }
  /** Drops a car's flame at once (respawn, kit swap preview, race restart). */
  reset(id?: number) {
    if (id === undefined) this.state.clear()
    else this.state.delete(id)
  }
  /** Current level of a car's flame, 0..1 (tests, telemetry). */
  level(id: number) {
    return this.state.get(id)?.level ?? 0
  }
  profileOf(id: number) {
    return this.state.get(id)?.profile
  }
  /** Updates every car's flame; call once per rendered frame. */
  update(cars: readonly FxCar[], now: number, seconds: number, visible: (car: FxCar) => boolean) {
    this.material.uniforms.time.value = now
    let n = 0,
      lit = 0
    const t = this.tuning
    for (const car of cars) {
      const key = car.vehicleId + car.exhaustPart + car.nitroPart
      let s = this.state.get(car.id)
      if (!s || s.key !== key) {
        // Kit or car changed: rebuild sockets and look, drop the old flame.
        s = {
          level: 0,
          on: false,
          profile: nitroProfileFor(car.nitroPart),
          sockets: exhaustSockets(car.vehicleId, car.exhaustPart),
          key,
        }
        this.state.set(car.id, s)
      }
      const burning = car.boosting && car.freeze <= 0
      s.on = burning
      if (burning) s.level = Math.min(1, s.level + seconds / t.ignite)
      else s.level = Math.max(0, s.level - seconds / t.release)
      if (s.level <= 0 || !car.root || !visible(car)) continue
      const root = car.root
      root.updateWorldMatrix(true, false)
      // Length follows the real boost: eased nitro strength and the car's
      // boost factor (parts can add to it); ignition grows from 35 %.
      const ease = s.on ? s.level * s.level * (3 - 2 * s.level) : s.level
      const power = Math.min(1.25, car.boostPower / 0.22)
      const strength =
        (0.68 + 0.32 * Math.max(car.nitroBlend, s.on ? 0.4 : 0)) * (0.92 + 0.08 * power)
      const wobble =
        1 + 0.05 * Math.sin(now * 31 + car.id * 1.7) + 0.03 * Math.sin(now * 53 + car.id)
      main.set(s.profile.main)
      outer.set(s.profile.outer)
      const scale = root.scale.x
      if (lit < MAX_POOLS && s.sockets.length) {
        // Centred between the tips, a flame length behind them, on the
        // ground under the car's own frame (it tilts with the body).
        let x = 0,
          z = 0
        for (const k of s.sockets) {
          x += k.x
          z += k.z
        }
        x /= s.sockets.length
        z /= s.sockets.length
        const spread = s.sockets.length > 1 ? Math.abs(s.sockets[0].x - s.sockets[s.sockets.length - 1].x) : 0
        const reach = t.length * s.profile.length * (0.5 + 0.5 * ease)
        poolLocal.makeTranslation(x, 0.07, z - 0.35 - reach * 0.55)
        poolScale.makeScale(1.6 + spread + reach * 0.8, 1.9 + reach * 2.2, 1)
        poolMatrix.multiplyMatrices(root.matrixWorld, poolLocal).multiply(flat).multiply(poolScale)
        this.pools.setMatrixAt(lit, poolMatrix)
        tint.copy(outer).lerp(main, 0.35).multiplyScalar(this.poolStrength * (0.55 + 0.45 * ease) * wobble)
        this.pools.setColorAt(lit, tint)
        lit++
      }
      for (const socket of s.sockets) {
        if (n + 2 > MAX) break
        o.set(socket.x, socket.y, socket.z).applyMatrix4(root.matrixWorld)
        d.set(socket.dx, 0, socket.dz).transformDirection(root.matrixWorld)
        const width = Math.sqrt(socket.r / 0.067)
        const length =
          t.length * s.profile.length * (0.35 + 0.65 * ease) * strength * wobble * scale
        const jetWidth = length * (256 / 236) * 0.42 * (0.75 + 0.25 * width)
        const phase = (car.id * 0.37 + socket.x * 1.3) % 1
        for (let mode = 0; mode < 2; mode++) {
          this.attrs.origin.setXYZ(n, o.x, o.y, o.z)
          this.attrs.dir.setXYZ(n, d.x, d.y, d.z)
          this.attrs.size.setXYZW(
            n,
            length,
            jetWidth,
            0.21 * width * scale * (0.6 + 0.4 * ease),
            mode,
          )
          this.attrs.main.setXYZ(n, main.r, main.g, main.b)
          this.attrs.outer.setXYZ(n, outer.r, outer.g, outer.b)
          this.attrs.params.setXYZW(
            n,
            shapes[s.profile.shape],
            phase,
            mode ? 0.75 * s.level : Math.min(1, 0.4 + 0.6 * ease),
            0,
          )
          n++
        }
      }
    }
    this.active = n / 2
    this.geometry.instanceCount = n
    this.pools.count = lit
    if (lit) {
      this.pools.instanceMatrix.needsUpdate = true
      this.pools.instanceColor!.needsUpdate = true
    }
    for (const a of Object.values(this.attrs)) a.needsUpdate = true
  }
  dispose() {
    this.pools.removeFromParent()
    this.pools.geometry.dispose()
    ;(this.pools.material as T.Material).dispose()
    this.mesh.removeFromParent()
    this.geometry.dispose()
    this.material.dispose()
  }
}
