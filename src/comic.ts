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
 * a punch when the nitro fires, plus the desktop speed
 * lines wherever the post pass does not draw them (touch screens, where it
 * runs at a few hundred pixels; minimal tier; classic look).
 *
 * The streaks (second pass, user: phone nitro should feel like the desktop
 * dash) copy the post shader's rush lines: about 240 angular bins around a
 * point at 44 % of the height, a random 28 % lit and re-rolled 14 times a
 * second, faded in from 42 % to 78 % of the short side so the car and the
 * road ahead stay clear. The first CSS version used evenly spaced conic
 * rays from the centre, which read as a star burst; random flicker and the
 * wide clear centre are what make these read as speed. Drawn on a 2D canvas
 * at device resolution only while the nitro burns.
 * Third pass (2026-12-11, user: remove the yellow frame, stronger dash): the
 * orange edge glow is gone; the lines are denser (40 % lit), wider, start
 * nearer the centre (28–34 % of the short side, staggered), fade in up to
 * 68 % and flicker 20 times a second. The punch now scales the lines.
 */
export class DashFx {
  private readonly root = document.createElement('div')
  private readonly canvas = document.createElement('canvas')
  private readonly ctx = this.canvas.getContext('2d')
  private level = 0
  private was = false
  private tick = -1
  private size = ''
  private fill: CanvasGradient | null = null
  constructor(host: HTMLElement) {
    this.root.className = 'dash-fx'
    this.root.setAttribute('aria-hidden', 'true')
    this.canvas.className = 'streaks'
    this.root.append(this.canvas)
    host.after(this.root)
  }
  /** boosting: nitro on now; streaks: draw the speed lines here; seconds: frame time. */
  update(boosting: boolean, streaks: boolean, seconds: number) {
    this.level += ((boosting ? 1 : 0) - this.level) * Math.min(1, seconds * (boosting ? 10 : 5))
    if (this.level < 0.01) this.level = 0
    this.root.style.setProperty('--dash', this.level.toFixed(3))
    this.root.classList.toggle('on', this.level > 0)
    if (boosting && !this.was) {
      // Restart the punch animation on every new nitro burst.
      this.root.classList.remove('kick')
      void this.root.offsetWidth
      this.root.classList.add('kick')
    }
    this.was = boosting
    const draw = streaks && this.level > 0
    this.canvas.hidden = !draw
    if (draw) this.streaks()
  }
  private streaks() {
    const ctx = this.ctx
    if (!ctx) return
    const ratio = Math.min(2, devicePixelRatio || 1),
      w = Math.round((this.canvas.clientWidth || innerWidth) * ratio),
      h = Math.round((this.canvas.clientHeight || innerHeight) * ratio),
      cx = w * 0.5,
      cy = h * 0.44,
      short = Math.min(w, h)
    const key = w + 'x' + h
    if (key !== this.size) {
      this.size = key
      this.canvas.width = w
      this.canvas.height = h
      const g = ctx.createRadialGradient(cx, cy, short * 0.3, cx, cy, short * 0.68)
      g.addColorStop(0, 'rgba(255, 252, 240, 0)')
      g.addColorStop(1, 'rgba(255, 252, 240, 0.95)')
      this.fill = g
      this.tick = -1
    }
    // Same flicker rate as the shader (floor(time * 20)).
    const tick = Math.floor(performance.now() / (1000 / 20))
    if (tick === this.tick) return
    this.tick = tick
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = this.fill!
    ctx.beginPath()
    const bins = Math.round(Math.PI * 2 * 38),
      far = Math.hypot(w, h),
      half = 0.16 / 38
    for (let id = 0; id < bins; id++) {
      const lit = Math.abs(Math.sin(id * 91.7 + tick * 13.1) * 4375.5) % 1
      if (lit < 0.6) continue
      const a = (id + 0.5) / 38
      const a0 = a - half,
        a1 = a + half,
        r0 = short * (0.28 + (lit - 0.6) * 0.3)
      ctx.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0)
      ctx.lineTo(cx + Math.cos(a0) * far, cy + Math.sin(a0) * far)
      ctx.lineTo(cx + Math.cos(a1) * far, cy + Math.sin(a1) * far)
      ctx.lineTo(cx + Math.cos(a1) * r0, cy + Math.sin(a1) * r0)
      ctx.closePath()
    }
    ctx.fill()
  }
}
