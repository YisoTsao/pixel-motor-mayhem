import * as T from 'three'
import { atlasKind, atlasShaderCommon, atlasUniforms, tile } from './atlas'
// Environment Art V7, Phase 4 (M01 Motorville): the fairgrounds are one baked
// vertex-coloured mesh (tools/bake-track.ts) instead of a weighted terrain,
// so the stylized material library is applied by colour. Upward faces are
// classified from their (linear) vertex colour and sample the env atlas in
// world space, 4 m per tile, like the M11–M14 terrain:
//
//   grass (two patches)  -> grass / grass2, library colour
//   asphalt              -> asphalt, library colour
//   paved shoulder       -> asphalt detail on the authored lighter grey
//   dirt cut and links   -> dirt, library colour
//   kerbs, lines, rest   -> authored paint x concrete detail
//
// Library-owned surfaces keep a little of the authored hue so the course
// palette stays recognisable. Tile normals tilt the face normal in world
// space; the macro tone drift is the terrain shader's. Side and downward
// faces (kerb sides, building walls in the bake) keep their flat colour.

export const libraryGroundUniforms = {
  lgCells: { value: Array.from({ length: 6 }, () => new T.Vector2()) },
}

/** True when the env library atlas (not the legacy pixel atlas) is loaded. */
export const libraryReady = () => atlasKind() !== 'legacy' && atlasUniforms.pwAtlas.value !== null

const fragment = /* glsl */ `
vec3 lgN = normalize(vLgNormal);
bool lgHit = false;
if (lgN.y > 0.75 && pwTextured > 0.5) {
  vec3 c = diffuseColor.rgb;
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  float sat = (hi - lo) / max(hi, 0.001);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec2 top = vLgWorld.xz * 0.25 * pwDensity;
  vec3 col;
  vec3 tn;
  float own = 0.0;  // 1 = library colour, 0 = authored colour with library detail
  float bump = 1.0;
  if (c.g > c.r && c.g > c.b && sat > 0.3) {
    float patchNoise = pwNoise(vLgWorld.xz / 36.0) * 0.7 + pwNoise(vLgWorld.xz / 9.0) * 0.3;
    float k = smoothstep(0.42, 0.62, patchNoise);
    vec3 a = pwSample(lgCells[0], top), b = pwSample(lgCells[1], top);
    vec3 na = pwSampleN(lgCells[0], top), nb = pwSampleN(lgCells[1], top);
    col = mix(a, b, k);
    tn = mix(na, nb, k);
    col *= mix(c / max(mix(lgMean(lgCells[0]), lgMean(lgCells[1]), k), vec3(0.01)), vec3(1.0), 0.5);
    own = 1.0;
  } else if (c.r > c.g && c.g > c.b && c.g > 0.35 * c.r && sat > 0.5 && luma < 0.45) {
    col = pwSample(lgCells[3], top);
    tn = pwSampleN(lgCells[3], top);
    col *= mix(c / max(lgMean(lgCells[3]), vec3(0.01)), vec3(1.0), 0.6);
    own = 1.0;
  } else if (sat < 0.45 && luma < 0.32) {
    vec3 a = pwSample(lgCells[2], top);
    tn = pwSampleN(lgCells[2], top);
    // Racing surface (darkest grey) takes the library asphalt; the lighter
    // paved shoulder keeps its grey with the same aggregate.
    float road = 1.0 - smoothstep(0.13, 0.17, luma);
    vec3 detail = c * a / max(lgMean(lgCells[2]), vec3(0.01));
    col = mix(detail, a * mix(c / max(lgMean(lgCells[2]), vec3(0.01)), vec3(1.0), 0.7), road);
    bump = 0.8;
    own = road;
  } else {
    vec3 d = pwSample(lgCells[4], top);
    tn = pwSampleN(lgCells[4], top);
    col = c * mix(vec3(1.0), d / max(lgMean(lgCells[4]), vec3(0.01)), 0.55);
    bump = 0.45;
  }
  float macro = pwNoise(vLgWorld.xz / 70.0) * 0.65 + pwNoise(vLgWorld.xz / 17.0) * 0.35;
  col *= mix(vec3(1.0), mix(vec3(0.86, 0.9, 0.88), vec3(1.08, 1.05, 0.95), macro), pwMacro * mix(0.4, 1.0, own));
  diffuseColor.rgb = col;
  vec2 tx = tn.xy * pwNormalScale * bump;
  lgN = normalize(lgN + vec3(tx.x, 0.0, tx.y));
  lgHit = true;
}
`

/**
 * Patches the baked fairgrounds material in place to sample the library.
 * Call only when libraryReady(); the material keeps vertex colours (they
 * pick the surface) and Lambert lighting, fog, shadows and cel bands.
 */
export function libraryGround(material: T.MeshLambertMaterial) {
  const names = ['grass', 'grass2', 'asphalt', 'dirt', 'concrete', 'gravel']
  names.forEach((name, k) => libraryGroundUniforms.lgCells.value[k].set(...tile(name)))
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, atlasUniforms, libraryGroundUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLgWorld;\nvarying vec3 vLgNormal;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vLgWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vLgNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vLgWorld;
varying vec3 vLgNormal;
uniform vec2 lgCells[6];
${atlasShaderCommon()}
vec3 lgMean(vec2 cell) { return pwMeans[int(1.0 - cell.y + 0.5) * PW_COLS + int(cell.x + 0.5)]; }`,
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + fragment)
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nif (lgHit && pwNormalScale > 0.0) normal = normalize(mat3(viewMatrix) * lgN);',
      )
  }
  material.defines = { ...(material.defines ?? {}), PW_DETAIL: '' }
  material.customProgramCacheKey = () => 'library-ground'
  material.needsUpdate = true
  return material
}
