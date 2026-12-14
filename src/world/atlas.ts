import * as T from 'three'
import { trackId } from '../track'
import { platform } from '../platform'
import { readPrefs } from '../preferences'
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
  /**
   * Environment Art V7 (docs/environment/ENVIRONMENT_PROGRESS.md): packed
   * tangent normal xy + height of the stylized material library, same cell
   * layout as pwAtlas. A flat 1 px texture with the legacy pixel atlas.
   */
  pwNormal: { value: null as T.Texture | null },
  /** Normal map strength (0 = geometry normals only). */
  pwNormalScale: { value: 0 },
  /** Terrain macro variation amount (large-scale tone drift). */
  pwMacro: { value: 0 },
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
  /**
   * Night retroreflection (world/nightProfile.ts): the player's headlight
   * origin, its forward direction (xz) and on / off; tiles in pwReflect
   * (cell, strength) glow inside the beam cone.
   */
  pwBeamPos: { value: new T.Vector3() },
  pwBeamDir: { value: new T.Vector3(0, 0, 1) },
  pwBeamOn: { value: 0 },
  pwTwin: { value: 0 },
  pwReflect: { value: Array.from({ length: 4 }, () => new T.Vector3()) },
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

/**
 * Which atlas to load: the stylized environment library (hi on desktop, lo
 * on touch devices and low tiers), or the legacy pixel atlas for the
 * "Pixel picture" setting and `?envArt=legacy` comparisons.
 */
export function atlasVariant(): 'hi' | 'lo' | 'legacy' {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('envArt') : null
  if (q === 'legacy' || q === 'hi' || q === 'lo') return q
  const prefs = readPrefs()
  if (prefs.pixel) return 'legacy'
  const touch = typeof matchMedia !== 'undefined' && platform.touchControls
  return touch || prefs.quality === 'low' ? 'lo' : 'hi'
}
let variant: 'hi' | 'lo' | 'legacy' = 'legacy'
export const atlasKind = () => variant

export async function loadAtlas(base = import.meta.env.BASE_URL, want = atlasVariant()) {
  variant = want
  const json = want === 'legacy' ? 'pixel-atlas.json' : `env-atlas-${want}.json`
  const res = await fetch(base + 'assets/' + json)
  if (!res.ok) throw new Error('Atlas metadata is unavailable: ' + json)
  meta = (await res.json()) as AtlasMeta & { image?: string; normal?: string }
  Object.keys(meta.tiles).forEach((name, i) => tileIndex.set(name, i))
  const env = meta as AtlasMeta & { image?: string; normal?: string }
  const loader = new T.TextureLoader()
  const [texture, normal] = await Promise.all([
    loader.loadAsync(base + 'assets/' + (want === 'legacy' ? 'pixel-atlas.png' : env.image)),
    want === 'legacy' ? Promise.resolve(flatNormal()) : loader.loadAsync(base + 'assets/' + env.normal),
  ])
  texture.colorSpace = T.SRGBColorSpace
  texture.flipY = false
  const pixel = want === 'legacy'
  texture.magFilter = pixel ? T.NearestFilter : T.LinearFilter
  texture.minFilter = pixel ? T.NearestMipmapLinearFilter : T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = pixel ? 1 : 4
  normal.colorSpace = T.NoColorSpace
  normal.flipY = false
  normal.magFilter = T.LinearFilter
  normal.minFilter = T.LinearMipmapLinearFilter
  normal.generateMipmaps = true
  normal.anisotropy = pixel ? 1 : 4
  atlasUniforms.pwAtlas.value = texture
  atlasUniforms.pwNormal.value = normal
  atlasUniforms.pwNormalScale.value = pixel ? 0 : 1
  atlasUniforms.pwMacro.value = pixel ? 0 : 1
  const means = Array.from({ length: meta.cols * meta.cols }, () => new T.Color(0, 0, 0))
  for (const t of Object.values(meta.tiles)) means[t.row * meta.cols + t.col] = new T.Color(t.mean)
  atlasUniforms.pwMeans.value = means
}
export const atlasReady = () => meta !== undefined
function flatNormal() {
  const t = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)
  t.needsUpdate = true
  return t
}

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

/** Tiles that retroreflect in the headlights (night): [tile name, strength]. */
export function setReflectTiles(list: [string, number][]) {
  atlasUniforms.pwReflect.value.forEach((v, k) => {
    const entry = list[k]
    if (entry && meta?.tiles[entry[0]]) v.set(...tile(entry[0]), entry[1])
    else v.set(0, 0, 0)
  })
}

/** Switches the atlas between nearest (pixel) and linear (smooth) sampling. */
export function setAtlasFilter(pixel: boolean) {
  const tex = atlasUniforms.pwAtlas.value
  if (!tex) return
  // The env library is painted at 64 texels per metre: nearest only for the
  // pixel picture (it would alias otherwise).
  if (variant !== 'legacy') pixel = pixel && readPrefs().pixel
  tex.magFilter = pixel ? T.NearestFilter : T.LinearFilter
  tex.minFilter = pixel ? T.NearestMipmapLinearFilter : T.LinearMipmapLinearFilter
  tex.needsUpdate = true
}

const common = /* glsl */ `
uniform sampler2D pwAtlas;
uniform sampler2D pwNormal;
uniform float pwNormalScale;
uniform float pwMacro;
uniform float pwTextured;
uniform float pwDensity;
uniform float pwFade;
uniform vec3 pwMeans[PW_COUNT];
// Shared by pwSample / pwSampleN: atlas texel position and filter footprint.
float pwFar;
vec2 pwPx(vec2 cell, vec2 t, out vec2 gx, out vec2 gy) {
  vec2 f = fract(t);
  float rowTop = 1.0 - cell.y;
  gx = dFdx(t) * PW_TILE;
  gy = dFdy(t) * PW_TILE;
  float rho = max(length(gx), length(gy));
  // Clamp the footprint to the padding so mips never read a neighbour.
  float k = min(1.0, PW_PAD / max(rho, 1e-4));
  gx *= k;
  gy *= k;
  // Distance fade measured against a 64 px tile, so every atlas size fades
  // at the same world distance.
  float lod = log2(max(rho * 64.0 / PW_TILE, 1e-4));
  pwFar = pwFade * smoothstep(2.4, 3.6, lod);
  return vec2(cell.x * PW_CELL + PW_PAD + f.x * PW_TILE, rowTop * PW_CELL + PW_PAD + (1.0 - f.y) * PW_TILE);
}
// Sample tile (col, row) at tiling coordinate t (in tiles).
vec3 pwSample(vec2 cell, vec2 t) {
  vec2 gx, gy;
  vec2 px = pwPx(cell, t, gx, gy);
  vec3 c = textureGrad(pwAtlas, px / PW_SIZE, gx / PW_SIZE, gy / PW_SIZE).rgb;
  int idx = int(1.0 - cell.y + 0.5) * PW_COLS + int(cell.x + 0.5);
  vec3 mean = pwMeans[idx];
  c = mix(c, mean, pwFar);
  return mix(mean, c, pwTextured);
}
// Tangent normal (xy, -1..1) and height (z, 0..1); flattens with distance.
vec3 pwSampleN(vec2 cell, vec2 t) {
  vec2 gx, gy;
  vec2 px = pwPx(cell, t, gx, gy);
  vec3 n = textureGrad(pwNormal, px / PW_SIZE, gx / PW_SIZE, gy / PW_SIZE).rgb;
  n.xy = n.xy * 2.0 - 1.0;
  float keep = (1.0 - pwFar * 0.7) * pwTextured;
  return vec3(n.xy * keep, mix(0.5, n.z, keep));
}
// Periodic-free smooth value noise for macro variation (world metres).
float pwHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float pwNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pwHash(i), pwHash(i + vec2(1.0, 0.0)), f.x), mix(pwHash(i + vec2(0.0, 1.0)), pwHash(i + vec2(1.0, 1.0)), f.x), f.y);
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

/** Atlas GLSL helpers (pwSample, pwSampleN, pwNoise) with the loaded sizes. */
export const atlasShaderCommon = () => withSizes(common)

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
uniform vec3 pwReflect[4];
uniform vec3 pwBeamPos;
uniform vec3 pwBeamDir;
uniform float pwBeamOn;
uniform float pwTwin;
${withSizes(common)}`,
    )
    if (kind === 'mesh')
      fragment = fragment.replace(
        '#include <map_fragment>',
        `diffuseColor.rgb *= pwSample(vTile, vTileUV);
vec3 pwN = pwSampleN(vTile, vTileUV);`,
      )
    else fragment = fragment.replace('#include <map_fragment>', terrainFragment)
    // Normal mapping. Mesh faces: tangent frame from screen derivatives of
    // the view position and the tiling UV (no tangent attribute needed).
    // Terrain: the projection axes are known, so the tile normal is added in
    // world space and taken to view space.
    fragment = fragment.replace(
      '#include <normal_fragment_maps>',
      kind === 'mesh'
        ? `#include <normal_fragment_maps>
if (pwNormalScale > 0.0) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(vTileUV), st1 = dFdy(vTileUV);
  vec3 N = normal;
  vec3 q1perp = cross(q1, N), q0perp = cross(N, q0);
  vec3 Tt = q1perp * st0.x + q0perp * st1.x;
  vec3 Bt = q1perp * st0.y + q0perp * st1.y;
  float det = max(dot(Tt, Tt), dot(Bt, Bt));
  float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  vec2 d = pwN.xy * pwNormalScale;
  normal = normalize(Tt * sc * d.x + Bt * sc * d.y + N * sqrt(max(0.05, 1.0 - dot(d, d))));
}`
        : `#include <normal_fragment_maps>
if (pwNormalScale > 0.0) normal = normalize(mat3(viewMatrix) * pwWorldN);`,
    )
    // Night courses: faces with a self-lit tile add their colour as emission.
    if (kind === 'mesh')
      fragment = fragment.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
for (int i = 0; i < 6; i++) {
  vec3 g = pwGlow[i];
  if (g.z > 0.0 && abs(vTile.x - g.x) < 0.25 && abs(vTile.y - g.y) < 0.25) totalEmissiveRadiance += diffuseColor.rgb * g.z;
}
if (pwBeamOn > 0.0) {
  vec3 bd = vPwWorld - pwBeamPos;
  float bdist = length(bd.xz);
  float cone = smoothstep(0.86, 0.985, dot(bd.xz / max(bdist, 0.001), pwBeamDir.xz))
    * (1.0 - smoothstep(30.0, 85.0, bdist)) * smoothstep(1.0, 4.0, bdist) * pwBeamOn;
  // Project the two dipped beams onto the actual road, banks and barriers.
  if (pwTwin > 0.0) {
    float ahead = dot(bd.xz,pwBeamDir.xz);
    float side = abs(dot(bd.xz,vec2(pwBeamDir.z,-pwBeamDir.x)));
    float spread = .52 + .25*max(ahead,0.);
    float off = (side - .76 - .035*ahead)/spread;
    float falloff = smoothstep(0.,3.,ahead) * (1.-smoothstep(8.,43.,ahead));
    float cutoff = 1.-smoothstep(.1,1.3,bd.y - ahead*pwBeamDir.y);
    totalEmissiveRadiance += vec3(.52,.46,.33)*exp(-off*off)*falloff*cutoff*pwTwin;
  }
  for (int i = 0; i < 4; i++) {
    vec3 r = pwReflect[i];
    if (r.z > 0.0 && abs(vTile.x - r.x) < 0.25 && abs(vTile.y - r.y) < 0.25) totalEmissiveRadiance += diffuseColor.rgb * r.z * cone;
  }
}`,
      )
    // Only the hot cracks of the caldera's crust should emit in twilight.
    if (kind === 'terrain' && trackId === 'caldera')
      fragment = fragment.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float heat = smoothstep(.12,.45,diffuseColor.r-diffuseColor.g)*smoothstep(.35,.85,vMat.w);
        totalEmissiveRadiance += heat*vec3(1.,.17,.018);
      `)
    // Glowing surfaces (lava) light themselves from their own texels.
    if (glow > 0)
      fragment = fragment.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`,
      )
    shader.fragmentShader = fragment
  }
  material.defines = { ...(material.defines ?? {}), PW_DETAIL: '' }
  material.customProgramCacheKey = () => 'world-' + kind + glow
  return material
}

// Terrain slots (pwCells): grass A / B, dirt, rock side / top, alt (snow,
// paving, lava crust), sand, gravel. Cells are (col, 1 - row) like aTile.
//
// Environment Art V7: the two strongest materials are blended by their
// painted height (stones poke through grass, grass fills between gravel)
// instead of the dithered single winner; grass A / B split smoothly on a
// large-scale noise; steep and flat projections cross-fade instead of
// switching at one slope; a world-space macro tone drift breaks tiling.
// With the legacy pixel atlas (pwNormalScale 0) the height blend collapses
// to a hard pick, close to the original dithered look.
const terrainFragment = /* glsl */ `
vec3 pwWorldN = normalize(vPwNormal);
{
  vec3 n = pwWorldN;
  float d = 16.0 / 64.0 * pwDensity;
  vec2 top = vPwWorld.xz * d;
  bool xSide = abs(n.x) > abs(n.z);
  vec2 side = (xSide ? vPwWorld.zy : vPwWorld.xy) * d;
  // 0 = flat projection, 1 = side projection
  float steepK = 1.0 - smoothstep(0.62, 0.8, n.y);
  bool legacy = pwNormalScale <= 0.0;
  if (legacy) steepK = n.y < 0.72 ? 1.0 : 0.0;
  float w[7];
  float patchNoise = pwNoise(vPwWorld.xz / 36.0) * 0.7 + pwNoise(vPwWorld.xz / 9.0) * 0.3;
  float grassB = legacy ? step(0.55, patchNoise) : smoothstep(0.42, 0.62, patchNoise);
  w[0] = vMat.x * (1.0 - grassB);
  w[1] = vMat.y;
  w[2] = vMat.z;
  w[3] = vMat.w;
  w[4] = vMat2.x;
  w[5] = vMat2.y;
  w[6] = vMat.x * grassB;
  // Two strongest materials.
  int a = 0, b = 1;
  float wa = -1.0, wb = -1.0;
  for (int i = 0; i < 7; i++) {
    if (w[i] > wa) { b = a; wb = wa; a = i; wa = w[i]; }
    else if (w[i] > wb) { b = i; wb = w[i]; }
  }
  vec2 cellA, cellB, cellAs, cellBs;
  // flat-projection cell and side-projection cell per material index
  #define PW_CELLS(idx, flatC, sideC) \
    if (idx == 0) { flatC = pwCells[0]; sideC = pwCells[3]; } \
    else if (idx == 6) { flatC = pwCells[1]; sideC = pwCells[3]; } \
    else if (idx == 1) { flatC = pwCells[2]; sideC = pwCells[2]; } \
    else if (idx == 2) { flatC = pwCells[4]; sideC = pwCells[3]; } \
    else if (idx == 3) { flatC = pwCells[5]; sideC = pwCells[5]; } \
    else if (idx == 4) { flatC = pwCells[6]; sideC = pwCells[6]; } \
    else { flatC = pwCells[7]; sideC = pwCells[7]; }
  PW_CELLS(a, cellA, cellAs)
  PW_CELLS(b, cellB, cellBs)
  // Sample each material in the flat and / or side projection.
  vec3 colA = vec3(0.0), colB = vec3(0.0), nA = vec3(0.0, 0.0, 0.5), nB = vec3(0.0, 0.0, 0.5);
  if (steepK < 0.999) {
    float k = 1.0 - steepK;
    colA += pwSample(cellA, top) * k; nA += (pwSampleN(cellA, top) - vec3(0.0, 0.0, 0.5)) * k;
    colB += pwSample(cellB, top) * k; nB += (pwSampleN(cellB, top) - vec3(0.0, 0.0, 0.5)) * k;
  }
  if (steepK > 0.001) {
    colA += pwSample(cellAs, side) * steepK; nA += (pwSampleN(cellAs, side) - vec3(0.0, 0.0, 0.5)) * steepK;
    colB += pwSample(cellBs, side) * steepK; nB += (pwSampleN(cellBs, side) - vec3(0.0, 0.0, 0.5)) * steepK;
  }
  // Height blend: the material whose painted relief stands higher wins
  // near the border; a narrow band keeps the edge crisp and hand-made.
  float depth = legacy ? 0.001 : 0.16;
  float ha = wa + nA.z * depth * 2.0, hb = wb + nB.z * depth * 2.0;
  float top2 = max(ha, hb) - depth;
  float ba = max(ha - top2, 0.0), bb = max(hb - top2, 0.0);
  float t = bb / max(ba + bb, 1e-4);
  vec3 col = mix(colA, colB, t);
  vec3 tn = mix(nA, nB, t);
  // Macro variation: two scales of slow tone drift, warmer in sunny patches.
  float macro = pwNoise(vPwWorld.xz / 70.0) * 0.65 + pwNoise(vPwWorld.xz / 17.0) * 0.35;
  col *= mix(vec3(1.0), mix(vec3(0.84, 0.88, 0.86), vec3(1.1, 1.06, 0.94), macro), pwMacro);
  diffuseColor.rgb *= col;
  // Tile normal into world space along the projection axes (whiteout-style).
  if (!legacy) {
    vec2 tx = tn.xy * pwNormalScale;
    vec3 wf = vec3(tx.x, 0.0, tx.y);
    vec3 ws = xSide ? vec3(0.0, tx.y, tx.x) * sign(n.x) : vec3(tx.x, tx.y, 0.0) * sign(n.z);
    pwWorldN = normalize(n + mix(wf, ws, steepK));
  }
}
`

/**
 * Atlas material for kit meshes and runtime props (`glow` for lava).
 * Shades with the geometry's own normals (Environment Art V7): the low-poly
 * kit assets export flat normals and keep their facets, factory foliage and
 * rocks export smooth normals; runtime builders compute per-face normals.
 */
export function atlasMaterial(options: T.MeshLambertMaterialParameters = {}, glow = 0) {
  return install(new T.MeshLambertMaterial({ flatShading: false, ...options }), 'mesh', glow)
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
