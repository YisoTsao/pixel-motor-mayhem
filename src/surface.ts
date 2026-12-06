import * as T from 'three'
// Procedural ground grain for flat-coloured Lambert surfaces. Upward faces get
// world-space pixel noise picked by their colour: asphalt aggregate, grass
// tufts and dirt pebbles. No textures to download; it fades out with distance
// so far ground does not shimmer at the low pixel resolution.

const vertexPars = /* glsl */ `
varying vec3 vGrainPos;
varying float vGrainUp;`
const vertexMain = /* glsl */ `
{
  vec4 grainPos = vec4(transformed, 1.0);
  vec3 grainNormal = objectNormal;
  #ifdef USE_INSTANCING
    grainPos = instanceMatrix * grainPos;
    grainNormal = mat3(instanceMatrix) * grainNormal;
  #endif
  vGrainPos = (modelMatrix * grainPos).xyz;
  vGrainUp = normalize(mat3(modelMatrix) * grainNormal).y;
}`
const fragmentPars = /* glsl */ `
varying vec3 vGrainPos;
varying float vGrainUp;
float grainHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float grainPatch(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = smoothstep(vec2(0.0), vec2(1.0), fract(p));
  return mix(mix(grainHash(cell), grainHash(cell + vec2(1, 0)), f.x),
    mix(grainHash(cell + vec2(0, 1)), grainHash(cell + vec2(1, 1)), f.x), f.y);
}`
// Baked track colours reach the shader unconverted (sRGB bytes read as
// linear) while scenery colours are linear, so the bands are loose: greys
// under 0.5 luma that are not green or brown count as asphalt and gravel.
const fragmentMain = /* glsl */ `
if (vGrainUp > 0.75) {
  vec3 c = diffuseColor.rgb;
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  float sat = (hi - lo) / max(hi, 0.001);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float fade = 1.0 - smoothstep(25.0, 75.0, distance(vGrainPos, cameraPosition));
  vec2 p = vGrainPos.xz;
  float fine = grainPatch(vec2(p.x + 0.6 * p.y, p.y - 0.6 * p.x) * 3.0);
  float broad = grainPatch(p * 0.38 + 17.0);
  float k = 1.0;
  if (c.g > c.r && c.g > c.b && sat > 0.25) {
    // Grass: two-scale tufts.
    k = 0.91 + 0.06 * fine + 0.12 * broad;
  } else if (c.r > c.g && c.g > c.b && c.g > 0.45 * c.r && sat > 0.3 && luma < 0.75) {
    // Dirt and sand: pebbles, darker grit.
    k = 0.93 + 0.05 * fine + 0.09 * broad;
  } else if (sat < 0.5 && luma < 0.5) {
    // Low-contrast asphalt patches leave the lane markings legible at speed.
    k = 0.96 + 0.025 * fine + 0.055 * broad;
  }
  diffuseColor.rgb = c * mix(1.0, k, fade);
}`

const patched = new WeakSet<T.Material>()
/** Adds ground grain to a Lambert material in place (idempotent). */
export function groundGrain<M extends T.MeshLambertMaterial>(material: M): M {
  if (patched.has(material)) return material
  patched.add(material)
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + vertexPars)
      .replace('#include <project_vertex>', '#include <project_vertex>' + vertexMain)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + fragmentPars)
      .replace('#include <color_fragment>', '#include <color_fragment>' + fragmentMain)
  }
  material.customProgramCacheKey = () => 'ground-grain'
  return material
}
