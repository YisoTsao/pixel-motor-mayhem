import * as T from 'three'
// Shared VFX textures (public/assets/vfx, built by tools/blender/vfx/). One
// owner: every system borrows from here and only dispose() frees them, so a
// system being rebuilt (quality change) never frees a texture still in use.

export type SmokeVariant = 'chunky' | 'layered' | 'trailing'
export type SkidVariant = 'thin' | 'standard' | 'heavy'
export type FlameShape = 'short' | 'medium' | 'long'

const browser = typeof document !== 'undefined'
const loader = browser ? new T.TextureLoader() : undefined
const cache = new Map<string, T.Texture>()

function load(file: string, srgb: boolean, repeat = false, anisotropy = 4) {
  let tex = cache.get(file)
  if (tex) return tex
  tex = loader ? loader.load(import.meta.env.BASE_URL + 'assets/vfx/' + file) : new T.Texture()
  tex.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
  tex.wrapS = T.ClampToEdgeWrapping
  tex.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping
  // Three clamps this to the device maximum.
  tex.anisotropy = anisotropy
  // Straight alpha PNGs with dilated colour: plain bilinear + mips is safe.
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  cache.set(file, tex)
  return tex
}

export const vfxTextures = {
  smoke: (v: SmokeVariant) => load(`smoke_${v}_atlas.png`, true),
  // Marks lie flat and are seen at a grazing angle from the chase camera.
  skid: (v: SkidVariant) => load(`skid_${v}.png`, false, true, 8),
  flame: (s: FlameShape) => load(`nitro_${s}_mask_atlas.png`, false),
  sparks: () => load('sparks_atlas.png', true),
  /** Frees every VFX texture (page teardown only). */
  dispose() {
    for (const t of cache.values()) t.dispose()
    cache.clear()
  },
  get loaded() {
    return cache.size
  },
}
