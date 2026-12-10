import { Material, Mesh, ShaderChunk, type Object3D } from 'three'
// Pixel Comic art style. Every lit surface in the game is a vertex-coloured
// Lambert material, so the three-step cel lighting is patched into the shared
// Lambert chunk once at boot instead of per material. Faces then fall into
// three flat tones: warm cream-lit tops, mid sides and cool violet shade.
// The classic soft Lambert stays available behind a per-material define so
// Settings can switch back without reloading.

let installed = false
/** Patches the shared Lambert lighting chunks. Call before the first render. */
export function installComicShading() {
  if (installed) return
  installed = true
  ShaderChunk.lights_lambert_pars_fragment = ShaderChunk.lights_lambert_pars_fragment.replace(
    'vec3 irradiance = dotNL * directLight.color;',
    `#ifdef CLASSIC_SHADING
    vec3 irradiance = dotNL * directLight.color;
    #elif defined( SOFT_BANDS )
    // Hybrid style: the same three tones, blended over a short ramp so
    // rounded surfaces read as painted rather than stepped.
    float band = smoothstep(0.10, 0.34, dotNL) * 0.42 + smoothstep(0.50, 0.78, dotNL) * 0.58;
    #ifdef PW_DETAIL
    // Normal-mapped environment materials (Environment Art V7): half the
    // band comes from the plain cosine, so painted relief shades softly
    // instead of posterising into blotches.
    band = mix(band, smoothstep(0.0, 0.9, dotNL), 0.5);
    #endif
    vec3 tint = mix(vec3(0.80, 0.86, 1.0), vec3(1.05, 1.02, 0.93), band);
    vec3 irradiance = band * directLight.color * tint;
    #elif defined( TOON_STEPS )
    float band = clamp(floor(dotNL * float(TOON_STEPS) + 0.3) / float(TOON_STEPS - 1), 0.0, 1.0);
    vec3 tint = mix(vec3(0.80, 0.86, 1.0), vec3(1.05, 1.02, 0.93), band);
    vec3 irradiance = band * directLight.color * tint;
    #else
    float band = dotNL < 0.22 ? 0.0 : (dotNL < 0.62 ? 0.42 : 1.0);
    vec3 tint = mix(vec3(0.80, 0.86, 1.0), vec3(1.05, 1.02, 0.93), band);
    vec3 irradiance = band * directLight.color * tint;
    #endif`,
  )
  ShaderChunk.lights_fragment_end = ShaderChunk.lights_fragment_end.concat(`
    #if defined( RE_IndirectDiffuse_Lambert ) && !defined( CLASSIC_SHADING )
    reflectedLight.indirectDiffuse *= vec3(0.72, 0.76, 0.92);
    #endif`)
}

/**
 * Switches every Lambert material under `root` between comic and classic;
 * `soft` blends the comic bands (hybrid style) instead of stepping them.
 */
export function setComicShading(root: Object3D, comic: boolean, soft = false) {
  const seen = new Set<Material>()
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const list: Material[] = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of list) {
      if (seen.has(material) || material.type !== 'MeshLambertMaterial') continue
      seen.add(material)
      const defines = (material.defines ??= {})
      if (comic === !('CLASSIC_SHADING' in defines) && soft === 'SOFT_BANDS' in defines) continue
      if (comic) delete defines.CLASSIC_SHADING
      else defines.CLASSIC_SHADING = ''
      if (soft) defines.SOFT_BANDS = ''
      else delete defines.SOFT_BANDS
      material.needsUpdate = true
    }
  })
}

/**
 * Visual Lab: overrides the three cel bands with `steps` evenly spaced bands
 * (2–6) on every Lambert material under `root`; null restores the default.
 */
export function setToonSteps(root: Object3D, steps: number | null) {
  const seen = new Set<Material>()
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const list: Material[] = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of list) {
      if (seen.has(material) || material.type !== 'MeshLambertMaterial') continue
      seen.add(material)
      const defines = (material.defines ??= {})
      if (steps === null) delete defines.TOON_STEPS
      else defines.TOON_STEPS = Math.round(steps)
      material.needsUpdate = true
    }
  })
}

/**
 * Nitro dash overlay (2026-12-11, replaces the BOOST!! / SKRRT! text cards):
 * a hot edge glow with a punch when the nitro fires, and edge speed streaks
 * whenever the post pass is not drawing its own (minimal tier, classic look).
 * Plain DOM layers over the canvas, so it costs no extra render pass.
 */
export class DashFx {
  private readonly root = document.createElement('div')
  private level = 0
  private was = false
  constructor(host: HTMLElement) {
    this.root.className = 'dash-fx'
    this.root.setAttribute('aria-hidden', 'true')
    this.root.innerHTML = '<i class="glow"></i><i class="streaks"></i>'
    host.after(this.root)
  }
  /** boosting: nitro on now; streaks: draw the CSS streaks; seconds: frame time. */
  update(boosting: boolean, streaks: boolean, seconds: number) {
    this.level += ((boosting ? 1 : 0) - this.level) * Math.min(1, seconds * (boosting ? 10 : 5))
    if (this.level < 0.01) this.level = 0
    this.root.style.setProperty('--dash', this.level.toFixed(3))
    this.root.classList.toggle('on', this.level > 0)
    this.root.classList.toggle('with-streaks', streaks)
    if (boosting && !this.was) {
      // Restart the punch animation on every new nitro burst.
      this.root.classList.remove('kick')
      void this.root.offsetWidth
      this.root.classList.add('kick')
    }
    this.was = boosting
  }
}
