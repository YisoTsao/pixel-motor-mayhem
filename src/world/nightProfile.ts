import * as T from 'three'
import { atlasKind, atlasUniforms, setReflectTiles } from './atlas'
import type { RailSegment } from '../guardrail'
import { trackPoint } from '../track'
// Night Environment Rendering Profile (Environment Art V7.1, M14 Moonlit
// Pass). The moonlit rig itself (cold moon, blue hemisphere, starry sky,
// self-lit window / lamp / lantern tiles, additive lamp pools on the road)
// lives in site.night, setpieces.ts and post.ts; this module adds what makes
// night driving readable and picks a desktop or mobile budget:
//
//  - headlight-lit retroreflection: road paint, kerbs, chevron signs and the
//    guardrail reflectors glow inside the player's beam (atlas shader,
//    pwBeam*), no extra lights
//  - real light only where it pays: the player's headlight spot (desktop)
//    and a fixed pool of point lights that hop to the nearest street lamps
//    (desktop 2, mobile 0; the light count never changes, so no shader
//    recompiles); every other lamp stays an emissive tile + light pool
//  - tail lights for every car, brightening under braking (additive cards)
//  - drift smoke that stays visible at night (faint self-lit puffs)
//  - denser, bluer distance fog on mobile to hide the shorter draw range

export interface NightProfile {
  name: 'desktop' | 'mobile'
  /** Real SpotLight for the player's headlights (the beam decal always draws). */
  headlightSpot: boolean
  /** Point lights that follow the nearest street lamps. */
  lampLights: number
  lampIntensity: number
  /** Retroreflection strength inside the beam. */
  reflect: number
  /** Beam decal opacity. */
  beam: number
  /** Fog density multiplier over the site's look. */
  fog: number
  /** Smoke self-illumination (0 = lit by the scene only). */
  smoke: number
}

const profiles: Record<NightProfile['name'], NightProfile> = {
  desktop: { name: 'desktop', headlightSpot: true, lampLights: 2, lampIntensity: 26, reflect: 2.4, beam: 0.42, fog: 1, smoke: 0.55 },
  mobile: { name: 'mobile', headlightSpot: false, lampLights: 0, lampIntensity: 0, reflect: 2.4, beam: 0.5, fog: 1.25, smoke: 0.6 },
}

/** Desktop with the hi atlas; touch devices and the low tier get mobile. */
export function nightProfile(): NightProfile {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('night') : null
  if (q === 'desktop' || q === 'mobile') return profiles[q]
  return profiles[atlasKind() === 'hi' ? 'desktop' : 'mobile']
}

/** Street lamp heads (light sources), filled by setpieces.lightPools. */
export const lampHeads: T.Vector3[] = []

const reflectorVertex = /* glsl */ `
varying vec3 vRefWorld;`
const reflectorFragment = /* glsl */ `
varying vec3 vRefWorld;
uniform vec3 pwBeamPos;
uniform vec3 pwBeamDir;
uniform float pwBeamOn;
float pwBeamCone(vec3 p) {
  vec3 d = p - pwBeamPos;
  float dist = length(d.xz);
  float facing = dot(d.xz / max(dist, 0.001), pwBeamDir.xz);
  return smoothstep(0.86, 0.985, facing) * (1.0 - smoothstep(30.0, 85.0, dist)) * smoothstep(1.0, 4.0, dist);
}`

/**
 * Amber reflectors on the guardrail posts, facing the road (ENV_ART_012):
 * dim discs that light up in the player's headlights.
 */
export function railReflectors(art: T.Object3D, segments: RailSegment[], strength: number) {
  const posts = segments.filter((_, k) => k % 2 === 0)
  if (!posts.length) return undefined
  const material = new T.MeshBasicMaterial({ color: '#ffb347' })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atlasUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + reflectorVertex)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 refW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
refW = instanceMatrix * refW;
#endif
vRefWorld = (modelMatrix * refW).xyz;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + reflectorFragment)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb *= 0.18 + ${strength.toFixed(2)} * pwBeamOn * pwBeamCone(vRefWorld);`,
      )
  }
  material.customProgramCacheKey = () => 'rail-reflector'
  const disc = new T.CircleGeometry(0.075, 10)
  const mesh = new T.InstancedMesh(disc, material, posts.length)
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    one = new T.Vector3(1, 1, 1),
    z = new T.Vector3(0, 0, 1)
  posts.forEach((s, k) => {
    const centre = trackPoint(s.i, 0)
    const face = new T.Vector3(centre.x - s.from.x, 0, centre.z - s.from.z).normalize()
    q.setFromUnitVectors(z, face)
    m.compose(new T.Vector3(s.from.x + face.x * 0.14, s.from.y + 0.72, s.from.z + face.z * 0.14), q, one)
    mesh.setMatrixAt(k, m)
  })
  mesh.computeBoundingSphere()
  mesh.name = 'RailReflectors'
  mesh.userData.noShadow = true
  art.add(mesh)
  return mesh
}

/** Tiles that retroreflect inside the beam: road paint, kerbs, chevrons. */
export function installReflectiveTiles(strength: number) {
  setReflectTiles([
    ['paint', strength * 0.55],
    ['kerb', strength * 0.35],
    ['hazard', strength * 0.6],
    ['lining', strength * 0.4],
  ])
}

let tailMap: T.Texture | undefined
function tailTexture() {
  if (tailMap || typeof document === 'undefined') return tailMap
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.35, 'rgba(255,255,255,0.6)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 32, 32)
  tailMap = new T.CanvasTexture(c)
  return tailMap
}

/**
 * Night rig: beam uniforms, the lamp light pool and tail light cards. One
 * per race scene; update() every rendered frame.
 */
export class NightRig {
  readonly lights: T.PointLight[] = []
  private tails: T.MeshBasicMaterial[] = []
  private from = new T.Vector3()
  private ahead = new T.Vector3()
  constructor(
    scene: T.Scene,
    readonly profile: NightProfile,
    readonly projectedBeam = 0,
  ) {
    for (let k = 0; k < profile.lampLights; k++) {
      const light = new T.PointLight('#ffb866', profile.lampIntensity, 22, 1.6)
      light.castShadow = false
      light.position.set(0, -500, 0)
      scene.add(light)
      this.lights.push(light)
    }
    installReflectiveTiles(profile.reflect)
    atlasUniforms.pwBeamOn.value = 1
    atlasUniforms.pwTwin.value = projectedBeam
  }
  /**
   * Two red glow cards behind a car's tail lights (the voxel lamp faces
   * stay as they are); brighter while braking.
   */
  attachTail(root: T.Object3D, shell: T.Object3D) {
    const map = tailTexture()
    if (!map) return
    root.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(shell).applyMatrix4(root.matrixWorld.clone().invert())
    const size = box.getSize(new T.Vector3()),
      mid = box.getCenter(new T.Vector3())
    const geo = new T.PlaneGeometry(0.75, 0.42)
    const mat = new T.MeshBasicMaterial({ map, color: '#ff2a1a', transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false })
    const group = new T.Group()
    for (const x of [-1, 1]) {
      const c = new T.Mesh(geo, mat)
      c.position.set(mid.x + x * size.x * 0.32, box.min.y + size.y * 0.42, box.min.z - 0.08)
      c.rotation.y = Math.PI
      c.userData.noShadow = true
      group.add(c)
    }
    if (atlasUniforms.pwTwin.value) {
      const lens = new T.MeshBasicMaterial({map, color:'#fff4c4', transparent:true, blending:T.AdditiveBlending, depthWrite:false})
      for (const sign of [-1,1]) {
        const lamp = new T.Mesh(geo, lens)
        lamp.position.set(mid.x + sign * size.x * .32, box.min.y + size.y * .42, box.max.z + .04)
        lamp.userData.noShadow = true
        group.add(lamp)
      }
    }
    group.name = 'TailGlow'
    root.add(group)
    this.tails.push(mat)
  }
  update(player: T.Object3D, braking: (k: number) => number) {
    player.updateMatrixWorld()
    this.from.set(0, 1.2, 1.9).applyMatrix4(player.matrixWorld)
    this.ahead.set(0, 1.2, 12).applyMatrix4(player.matrixWorld).sub(this.from)
    if (!atlasUniforms.pwTwin.value) this.ahead.y = 0
    this.ahead.normalize()
    atlasUniforms.pwBeamPos.value.copy(this.from)
    atlasUniforms.pwBeamDir.value.copy(this.ahead)
    // Fixed small light budget. Find the closest sources without sorting
    // every lamp or allocating temporary objects every frame.
    if (this.lights.length && lampHeads.length) {
      const p = player.position
      for (let i = 0; i < this.lights.length; i++) {
        const light = this.lights[i]
        let distance = Infinity
        candidates: for (const head of lampHeads) {
          const d = head.distanceToSquared(p)
          if (d >= distance) continue
          for (let j = 0; j < i; j++)
            if (head.equals(this.lights[j].position)) continue candidates
          distance = d
          light.position.copy(head)
        }
        light.intensity = distance < Infinity ? this.profile.lampIntensity : 0
      }
    }
    this.tails.forEach((mat, k) => {
      mat.opacity = 0.45 + 0.55 * Math.min(1, braking(k) * 1.5)
    })
  }
}
