import * as T from 'three'
// Pixel atlas sampling for the 3D courses (docs/PIXEL_TEXTURE_SPEC.md). One
// 640 px atlas of 8 x 8 tiles (64 px, 16 texels per metre, 8 px wrapped
// padding) is shared by every M11–M13 surface. Materials stay MeshLambertMaterial, so the comic
// cel bands, fog and shadow maps work unchanged; onBeforeCompile swaps the
// colour lookup:
//
//  - Mesh mode (kit GLB and runtime props): attribute aTileUV holds tiling
//    coordinates in tiles and aTile the atlas cell (col, 1 - row). The
//    fragment wraps fract(aTileUV) inside the cell.
//  - Terrain mode: tiles come from world position (top or side projection by
//    the normal) and per-vertex material weights; the winner per texel is
//    picked with an ordered dither on the texel grid, so borders between
//    grass, rock and snow are crisp pixel steps instead of blurry blends.
//
// Minification: gradients are clamped to mip level 3 (the padding still
// covers it) and the colour fades to the tile's mean colour past that, so
// far slopes do not shimmer.

export interface AtlasMeta {
  size: number
  tile: number
  pad: number
  cell: number
  cols: number
  texelsPerMetre: number
  tiles: Record<string, { col: number; row: number; mean: string }>
}

/** Shared uniforms: the Visual Lab edits these live. */
export const atlasUniforms = {
  pwAtlas: { value: null as T.Texture | null },
  /** 0 flat mean colours (original render), 1 pixel textures. */
  pwTextured: { value: 1 },
  /** Texel density multiplier (1 = 16 texels per metre). */
  pwDensity: { value: 1 },
  /** Distance fade to mean colour on (1) or off (0). */
  pwFade: { value: 1 },
  pwTime: { value: 0 },
  pwMeans: { value: [] as T.Color[] },
  /**
   * Terrain slots (site.ts TerrainTiles): grass A, grass B, dirt, rock side,
   * rock top, alt, sand, gravel, as atlas cells (col, 1 - row).
   */
  pwCells: { value: Array.from({ length: 8 }, () => new T.Vector2()) },
  /**
   * Self-lit tiles (night courses): atlas cell (col, 1 - row) and glow
   * strength; strength 0 is off. Kit faces with these tiles add their own
   * colour as emission, so windows and lanterns read without point lights.
   */
  pwGlow: { value: Array.from({ length: 6 }, () => new T.Vector3()) },
}

let meta: AtlasMeta | undefined
export const atlasMeta = () => meta
const tileIndex = new Map<string, number>()

export function tile(name: string): [number, number] {
  const t = meta?.tiles[name]
  if (!t) return [0, 0]
  return [t.col, 1 - t.row]
}
export function tileMean(name: string) {
  return meta?.tiles[name]?.mean ?? '#888888'
}

export async function loadAtlas(base = import.meta.env.BASE_URL) {
  const res = await fetch(base + 'assets/pixel-atlas.json')
  if (!res.ok) throw new Error('Pixel atlas metadata is unavailable')
  meta = (await res.json()) as AtlasMeta
  Object.keys(meta.tiles).forEach((name, i) => tileIndex.set(name, i))
  const texture = await new T.TextureLoader().loadAsync(base + 'assets/pixel-atlas.png')
  texture.colorSpace = T.SRGBColorSpace
  texture.flipY = false
  texture.magFilter = T.NearestFilter
  texture.minFilter = T.NearestMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 1
  atlasUniforms.pwAtlas.value = texture
  const means = Array.from({ length: meta.cols * meta.cols }, () => new T.Color(0, 0, 0))
  for (const t of Object.values(meta.tiles)) means[t.row * meta.cols + t.col] = new T.Color(t.mean)
  atlasUniforms.pwMeans.value = means
}
export const atlasReady = () => meta !== undefined

/** Points the terrain shader's eight slots at the site's tiles. */
export function setTerrainTiles(tiles: {
  grass: [string, string]
  dirt: string
  rock: [string, string]
  alt: string
  sand: string
  gravel: string
}) {
  const names = [tiles.grass[0], tiles.grass[1], tiles.dirt, tiles.rock[0], tiles.rock[1], tiles.alt, tiles.sand, tiles.gravel]
  names.forEach((name, k) => atlasUniforms.pwCells.value[k].set(...tile(name)))
}

/** Tiles that glow on this course (night): [tile name, strength]. */
export function setGlowTiles(list: [string, number][]) {
  atlasUniforms.pwGlow.value.forEach((v, k) => {
    const entry = list[k]
    if (entry) v.set(...tile(entry[0]), entry[1])
    else v.set(0, 0, 0)
  })
}

/** Switches the atlas between nearest (pixel) and linear (smooth) sampling. */
export function setAtlasFilter(pixel: boolean) {
  const tex = atlasUniforms.pwAtlas.value
  if (!tex) return
  tex.magFilter = pixel ? T.NearestFilter : T.LinearFilter
  tex.minFilter = pixel ? T.NearestMipmapLinearFilter : T.LinearMipmapLinearFilter
  tex.needsUpdate = true
}

const common = /* glsl */ `
uniform sampler2D pwAtlas;
uniform float pwTextured;
uniform float pwDensity;
uniform float pwFade;
uniform vec3 pwMeans[PW_COUNT];
// Sample tile (col, row) at tiling coordinate t (in tiles).
vec3 pwSample(vec2 cell, vec2 t) {
  vec2 f = fract(t);
  float rowTop = 1.0 - cell.y;
  vec2 px = vec2(cell.x * PW_CELL + PW_PAD + f.x * PW_TILE, rowTop * PW_CELL + PW_PAD + (1.0 - f.y) * PW_TILE);
  vec2 gx = dFdx(t) * PW_TILE, gy = dFdy(t) * PW_TILE;
  float rho = max(length(gx), length(gy));
  // Clamp to mip 3: 8 px padding still contains the filter footprint.
  float k = min(1.0, 8.0 / max(rho, 1e-4));
  vec3 c = textureGrad(pwAtlas, px / PW_SIZE, gx * k / PW_SIZE, gy * k / PW_SIZE).rgb;
  int idx = int(rowTop + 0.5) * PW_COLS + int(cell.x + 0.5);
  vec3 mean = pwMeans[idx];
  float lod = log2(max(rho, 1e-4));
  c = mix(c, mean, pwFade * smoothstep(2.4, 3.6, lod));
  return mix(mean, c, pwTextured);
}
`
function withSizes(src: string) {
  const f = (v: number) => v.toFixed(1)
  return (
    `#define PW_CELL ${f(meta?.cell ?? 80)}\n#define PW_PAD ${f(meta?.pad ?? 8)}\n` +
    `#define PW_TILE ${f(meta?.tile ?? 64)}\n#define PW_SIZE ${f(meta?.size ?? 640)}\n` +
    `#define PW_COLS ${meta?.cols ?? 8}\n#define PW_COUNT ${(meta?.cols ?? 8) ** 2}\n` +
    src
  )
}

function install(material: T.MeshLambertMaterial, kind: 'mesh' | 'terrain', glow = 0) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atlasUniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aTileUV;
attribute vec2 aTile;
attribute vec2 aFlow;
attribute vec4 aMat;
attribute vec2 aMat2;
uniform float pwTime;
uniform float pwDensity;
varying vec2 vTileUV;
varying vec2 vTile;
varying vec4 vMat;
varying vec2 vMat2;
varying vec3 vPwWorld;
varying vec3 vPwNormal;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 pwW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
pwW = instanceMatrix * pwW;
#endif
pwW = modelMatrix * pwW;
vPwWorld = pwW.xyz;
vPwNormal = normalize(mat3(modelMatrix) * objectNormal);
vTileUV = (aTileUV + aFlow * pwTime) * pwDensity;
vTile = aTile;
vMat = aMat;
vMat2 = aMat2;`,
      )
    let fragment = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
varying vec2 vTileUV;
varying vec2 vTile;
varying vec4 vMat;
varying vec2 vMat2;
varying vec3 vPwWorld;
varying vec3 vPwNormal;
uniform vec2 pwCells[8];
uniform vec3 pwGlow[6];
${withSizes(common)}`,
    )
    if (kind === 'mesh')
      fragment = fragment.replace(
        '#include <map_fragment>',
        `diffuseColor.rgb *= pwSample(vTile, vTileUV);`,
      )
    else fragment = fragment.replace('#include <map_fragment>', terrainFragment)
    // Night courses: faces with a self-lit tile add their colour as emission.
    if (kind === 'mesh')
      fragment = fragment.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
for (int i = 0; i < 6; i++) {
  vec3 g = pwGlow[i];
  if (g.z > 0.0 && abs(vTile.x - g.x) < 0.25 && abs(vTile.y - g.y) < 0.25) totalEmissiveRadiance += diffuseColor.rgb * g.z;
}`,
      )
    // Glowing surfaces (lava) light themselves from their own texels.
    if (glow > 0)
      fragment = fragment.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`,
      )
    shader.fragmentShader = fragment
  }
  material.customProgramCacheKey = () => 'world-' + kind + glow
  return material
}

// Terrain slots (pwCells): grass A / B, dirt, rock side / top, alt (snow,
// paving, lava crust), sand, gravel. Cells are (col, 1 - row) like aTile.
const terrainFragment = /* glsl */ `
{
  vec3 n = normalize(vPwNormal);
  float d = 16.0 / 64.0 * pwDensity;
  vec2 top = vPwWorld.xz * d;
  vec2 side = (abs(n.x) > abs(n.z) ? vPwWorld.zy : vPwWorld.xy) * d;
  bool steep = n.y < 0.72;
  vec2 t = steep ? side : top;
  // Ordered 4x4 dither on 4-texel blocks keeps borders pixel-stepped.
  vec2 cellPx = floor(t * 16.0);
  int bx = int(mod(cellPx.x, 4.0)), by = int(mod(cellPx.y, 4.0));
  float bayer[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  float dither = (bayer[by * 4 + bx] / 16.0 - 0.47) * 0.5;
  float w[6] = float[6](vMat.x, vMat.y, vMat.z, vMat.w, vMat2.x, vMat2.y);
  // Smooth low-frequency value noise picks the darker grass tile in
  // organic patches (dithered edge), never in grid squares.
  vec2 gp = vPwWorld.xz / 36.0, gi = floor(gp), gf = fract(gp);
  gf = gf * gf * (3.0 - 2.0 * gf);
  float h00 = fract(sin(dot(gi, vec2(12.9898, 78.233))) * 43758.5453);
  float h10 = fract(sin(dot(gi + vec2(1.0, 0.0), vec2(12.9898, 78.233))) * 43758.5453);
  float h01 = fract(sin(dot(gi + vec2(0.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453);
  float h11 = fract(sin(dot(gi + vec2(1.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453);
  float patchNoise = mix(mix(h00, h10, gf.x), mix(h01, h11, gf.x), gf.y) + dither * 0.5;
  int best = 0;
  float bestW = -1.0;
  for (int i = 0; i < 6; i++) {
    float v = w[i] + (i == 0 ? 0.0 : dither);
    if (v > bestW) { bestW = v; best = i; }
  }
  vec2 cell;
  if (best == 0) cell = patchNoise > 0.55 ? pwCells[1] : pwCells[0];
  else if (best == 1) cell = pwCells[2];
  else if (best == 2) cell = steep ? pwCells[3] : pwCells[4];
  else if (best == 3) cell = pwCells[5];
  else if (best == 4) cell = pwCells[6];
  else cell = pwCells[7];
  diffuseColor.rgb *= pwSample(cell, t);
}
`

/** Atlas material for kit meshes and runtime props (`glow` for lava). */
export function atlasMaterial(options: T.MeshLambertMaterialParameters = {}, glow = 0) {
  return install(new T.MeshLambertMaterial({ flatShading: true, ...options }), 'mesh', glow)
}
/** Terrain material: world-projected tiles chosen from material weights. */
export function terrainMaterial() {
  return install(new T.MeshLambertMaterial({ flatShading: false }), 'terrain')
}

/**
 * Builds geometry from quads tagged with a tile, with the same planar UV
 * rule as tools/pixel_kit.py (u horizontal, v up the face, 1 tile =
 * 4 m). Used for runtime props (gantry, tunnel shell, road furniture).
 */
export class AtlasBuilder {
  private pos: number[] = []
  private uvs: number[] = []
  private tiles: number[] = []
  private flows: number[] = []
  private colors: number[] = []
  private hasColor = false
  /** Adds a planar polygon (convex, counter-clockwise seen from the front). */
  face(points: T.Vector3[], name: string, options: { flow?: [number, number]; shade?: number; fit?: boolean } = {}) {
    const a = points[0],
      n = new T.Vector3().subVectors(points[1], a).cross(new T.Vector3().subVectors(points[2], a)).normalize()
    const t = Math.abs(n.y) > 0.97 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0).cross(n).normalize()
    const b = new T.Vector3().crossVectors(n, t).normalize()
    const [col, row] = tile(name)
    const d = 16 / 64
    let u0 = 0,
      v0 = 0,
      us = 1,
      vs = 1
    if (options.fit) {
      const uu = points.map((p) => p.dot(t)),
        vv = points.map((p) => p.dot(b))
      u0 = Math.min(...uu)
      v0 = Math.min(...vv)
      us = 0.998 / Math.max(1e-4, Math.max(...uu) - u0)
      vs = 0.998 / Math.max(1e-4, Math.max(...vv) - v0)
    }
    const shade = options.shade ?? 1
    if (options.shade !== undefined) this.hasColor = true
    for (let i = 1; i < points.length - 1; i++)
      for (const p of [points[0], points[i], points[i + 1]]) {
        this.pos.push(p.x, p.y, p.z)
        if (options.fit) this.uvs.push((p.dot(t) - u0) * us + 0.001, (p.dot(b) - v0) * vs + 0.001)
        else this.uvs.push(p.dot(t) * d, p.dot(b) * d)
        this.tiles.push(col, row)
        this.flows.push(...(options.flow ?? [0, 0]))
        this.colors.push(shade, shade, shade)
      }
  }
  /** Axis box rotated by yaw about its base centre. */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, name: string, yaw = 0, topName?: string) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const p = (x: number, y: number, z: number) => new T.Vector3(cx + x * c + z * s, cy + y, cz - x * s + z * c)
    const hx = sx / 2,
      hz = sz / 2
    const b = [p(-hx, 0, -hz), p(hx, 0, -hz), p(hx, 0, hz), p(-hx, 0, hz)],
      t = [p(-hx, sy, -hz), p(hx, sy, -hz), p(hx, sy, hz), p(-hx, sy, hz)]
    this.face([b[0], b[1], b[2], b[3]], name)
    this.face([t[3], t[2], t[1], t[0]], topName ?? name)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face([b[j], b[i], t[i], t[j]], name)
    }
  }
  get empty() {
    return this.pos.length === 0
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('aTileUV', new T.Float32BufferAttribute(this.uvs, 2))
    g.setAttribute('aTile', new T.Float32BufferAttribute(this.tiles, 2))
    g.setAttribute('aFlow', new T.Float32BufferAttribute(this.flows, 2))
    if (this.hasColor) g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.computeVertexNormals()
    return g
  }
  mesh(material?: T.Material) {
    const g = this.geometry()
    return new T.Mesh(g, material ?? (this.hasColor ? sharedVertexColour() : shared()))
  }
}
let sharedMat: T.MeshLambertMaterial | undefined
let sharedShadedMat: T.MeshLambertMaterial | undefined
export const shared = () => (sharedMat ??= atlasMaterial())
export const sharedVertexColour = () => (sharedShadedMat ??= atlasMaterial({ vertexColors: true }))
export { tileIndex }
