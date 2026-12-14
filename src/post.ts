import * as T from 'three'
// One full-screen pass over the low-resolution frame: dark outlines from the
// depth buffer (comic voxel look) plus a light colour grade. The scene is
// still rendered once; this adds one quad draw at the pixel resolution.
//
// Pixel Comic adds, in the same pass: solid ink silhouettes, ink creases
// where the cel tones meet, a poster-blue sky with
// outlined cumulus clouds behind everything, and boost speed lines.

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`
const fragmentShader = /* glsl */ `
#include <packing>
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float near;
uniform float far;
uniform bool ortho;
uniform float outline;
uniform vec3 ink;
uniform float comic;
uniform float rush;
uniform float time;
uniform vec2 size;
uniform mat4 inverseProjection;
uniform mat4 cameraWorld;
uniform vec3 skyTop;
uniform vec3 skyHorizon;
uniform float night;
uniform vec3 sunDir;
uniform float outlineWidth;
uniform float saturation;
uniform float halftone;
uniform float ao;
uniform float aoRadius;
uniform float projScale;
varying vec2 vUv;
float viewDepth(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  float z = ortho ? orthographicDepthToViewZ(d, near, far) : perspectiveDepthToViewZ(d, near, far);
  return -z;
}
vec3 viewPos(vec2 uv, float d) {
  vec4 r = inverseProjection * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  return r.xyz / r.w / -(r.z / r.w) * d;
}
// Garage ambient occlusion from the depth buffer: 16 spiral taps in a disc of
// aoRadius metres, turned per pixel by interleaved gradient noise so the
// grain reads as fine pixel dither.
float occlusion(vec2 uv, float d) {
  vec3 p = viewPos(uv, d);
  // Normal from the flatter side of each axis, so silhouettes stay clean.
  vec2 dx = vec2(texel.x, 0.0), dy = vec2(0.0, texel.y);
  float l = viewDepth(uv - dx), r = viewDepth(uv + dx), b = viewDepth(uv - dy), t = viewDepth(uv + dy);
  vec3 px = abs(r - d) < abs(l - d) ? viewPos(uv + dx, r) - p : p - viewPos(uv - dx, l);
  vec3 py = abs(t - d) < abs(b - d) ? viewPos(uv + dy, t) - p : p - viewPos(uv - dy, b);
  vec3 n = normalize(cross(px, py));
  float turn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float reach = min(aoRadius * projScale / d, 48.0);
  float sum = 0.0;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float a = fi * 2.3999632 + turn;
    vec2 s = uv + vec2(cos(a), sin(a)) * sqrt((fi + 0.5) / 16.0) * reach * texel;
    float sd = viewDepth(s);
    vec3 v = viewPos(s, sd) - p;
    float dist = length(v);
    sum += max(dot(n, v) / (dist + 1e-4) - 0.12, 0.0) * (1.0 - smoothstep(aoRadius * 0.6, aoRadius, dist));
  }
  return clamp(sum / 16.0 * 1.6, 0.0, 1.0);
}
float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
// Cumulus puffs around the horizon. x counts 40 azimuth cells (wrapping),
// y is 16 per unit of sky height; one x cell is about 2.5 y units wide.
// Returns coverage (>0 inside) and, in .y, how close to the flat bottom.
vec2 puffs(vec2 p) {
  float best = -1.0, low = 0.0;
  float ci = floor(p.x);
  for (int k = -1; k <= 1; k++) {
    float cell = mod(ci + float(k), 40.0);
    if (hash(vec2(cell, 3.1)) < 0.4) continue;
    float base = 1.7 + hash(vec2(cell, 5.7)) * 2.2;
    float cx = ci + float(k) + 0.5 + (hash(vec2(cell, 8.3)) - 0.5) * 0.3;
    float size = 0.7 + hash(vec2(cell, 2.9)) * 0.6;
    for (int j = 0; j < 5; j++) {
      float fj = float(j);
      float mid = 1.0 - abs(fj - 2.0) * 0.3;
      float rad = (0.45 + hash(vec2(cell, fj + 9.0)) * 0.35) * mid * size;
      vec2 d = vec2((p.x - cx) * 2.5 - (fj - 2.0) * 0.5 * size, p.y - base - rad * 0.55);
      float v = 1.0 - length(d) / rad;
      if (p.y < base) v = min(v, (p.y - base) * 4.0);
      if (v > best) {
        best = v;
        low = 1.0 - smoothstep(0.0, 0.45 * size, p.y - base);
      }
    }
  }
  return vec2(best, low);
}
// Poster sky in linear light: deep blue overhead, pale at the horizon, and a
// ring of flat white cumulus with lavender, dotted undersides and ink rims.
vec3 comicSky(vec2 uv) {
  vec4 view = inverseProjection * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize((cameraWorld * vec4(view.xyz / view.w, 0.0)).xyz);
  float h = clamp(dir.y, 0.0, 1.0);
  vec3 sky = mix(skyHorizon, skyTop, pow(h, 0.55));
  float azimuth = atan(dir.x, dir.z) / 6.2831853 + 0.5;
  vec2 c = puffs(vec2(mod(azimuth * 40.0 + time * 0.01, 40.0), h * 16.0));
  float w = max(fwidth(c.x) * 1.2, 0.01);
  float body = smoothstep(-w, 0.0, c.x);
  float under = step(0.5, c.y);
  vec3 cloud = mix(vec3(1.0, 0.98, 0.94), vec3(0.64, 0.62, 0.88), under);
  if (night < 0.0) {
    bool dusk = night < -1.5;
    float dist = length(dir - sunDir);
    float sunRadius = dusk ? .086 : .057;
    float edge = max(fwidth(dist), .0006);
    float disc = 1. - smoothstep(sunRadius-edge,sunRadius+edge,dist);
    float glow = exp(-dist * (dusk ? 3.2 : 4.6));
    vec3 mid = dusk ? vec3(.46,.055,.104) : vec3(.47,.38,.61);
    sky = mix(mix(skyHorizon,mid,smoothstep(.0,.25,h)), skyTop,smoothstep(.17,.62,h));
    sky += vec3(1.,.48,.12) * (glow + .65 * exp(-dist*12.));
    sky = mix(sky,vec3(1.,.94,.62),disc);
    vec3 shadow = dusk ? vec3(.115,.039,.106) : vec3(.48,.33,.52);
    vec3 light = dusk ? vec3(.82,.22,.095) : vec3(1.,.74,.56);
    cloud = mix(light,shadow,smoothstep(.3,.7,c.y)) + glow*vec3(.54,.23,.1);
    body *= dusk ? .82 : .64;
  }
  if (night > 0.0) {
    // Night: stars in a pixel grid, the moon and dark clouds with moonlit
    // tops instead of the white cumulus.
    vec2 sp = vec2(azimuth * 900.0, h * 260.0);
    vec2 cell = floor(sp);
    float star = step(0.9965, fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453)) * smoothstep(0.04, 0.25, h);
    float twinkle = 0.65 + 0.35 * sin(time * 2.0 + cell.x * 1.7);
    sky += vec3(0.85, 0.9, 1.0) * star * twinkle;
    if (night > 1.5) {
      // Curtains are anchored to the world, continuous across the azimuth seam.
      float a = azimuth * 6.2831853;
      float phase = 5.0*a + time*.053 + 1.6*sin(3.0*a - time*.071);
      float fold = sin(phase) + .34*sin(phase*2.0 + a);
      float y = h - .155 - .057*fold;
      float veil = smoothstep(-.03,.018,y) * exp(-max(y,0.)*11.);
      float strands = .78 + .13*sin(81.*a + 9.*fold) + .09*sin(193.*a + time*.3);
      sky += mix(vec3(.025,.72,.44),vec3(.37,.09,.65),smoothstep(.01,.17,y))*veil*strands;
      body *= .24;
    }
    vec3 moonDir = normalize(vec3(-0.45, 0.42, -0.78));
    float m = dot(dir, moonDir);
    sky += vec3(0.55, 0.62, 0.8) * smoothstep(0.96, 1.0, m) * 0.25;
    sky = mix(sky, vec3(1.0, 0.97, 0.86), step(0.9988, m));
    cloud = mix(vec3(0.16, 0.2, 0.33), vec3(0.06, 0.08, 0.15), under);
  }
  sky = mix(sky, cloud, body);
  float rim = 1.0 - smoothstep(0.0, w * 1.5, abs(c.x));
  return mix(sky, ink, night < 0.0 || night > 1.5 ? 0.0 : rim);
}
void main() {
  vec4 base = texture2D(tColor, vUv);
  vec3 c = base.rgb;
  float raw = texture2D(tDepth, vUv).x;
  bool sky = comic > 0.0 && !ortho && raw >= 0.999999;
  if (sky) c = comicSky(vUv);
  if (ao > 0.0 && raw < 0.999999) c *= 1.0 - ao * occlusion(vUv, viewDepth(vUv));
  if (outline > 0.0 && outlineWidth > 0.0 && !sky) {
    float d = viewDepth(vUv);
    // A neighbour only counts as background when the pixel after it is too,
    // so 1-pixel cracks between voxel faces do not leave ink dots.
    float n = 0.0;
    float crease = 0.0;
    float l = luma(c);
    for (int i = 0; i < 4; i++) {
      vec2 dir = (i == 0 ? vec2(texel.x, 0.0) : i == 1 ? vec2(-texel.x, 0.0) : i == 2 ? vec2(0.0, texel.y) : vec2(0.0, -texel.y)) * outlineWidth;
      n = max(n, min(viewDepth(vUv + dir), viewDepth(vUv + 2.0 * dir)));
      // Comic: every edge against the sky is inked, however far away.
      if (comic > 0.0 && !ortho && texture2D(tDepth, vUv + dir).x >= 0.999999) crease = 1.0;
      // Comic: ink the darker side where two flat tones meet.
      float ln = luma(texture2D(tColor, vUv + dir).rgb);
      crease = max(crease, (ln - l) / (ln + l + 0.04));
    }
    // Only the nearer pixel of a depth step is inked, so lines hug objects.
    float step = (n - d) / (0.35 + d * 0.06);
    float fade = 1.0 - smoothstep(70.0, 140.0, d);
    float edge = smoothstep(1.0, 1.6, step) * fade;
    if (comic > 0.0) {
      edge = max(edge, crease >= 1.0 ? 1.0 : smoothstep(0.3, 0.45, crease) * (1.0 - smoothstep(25.0, 60.0, d)) * 0.85);
      c = mix(c, ink, edge * outline);
    } else c = mix(c, c * ink, edge * outline);
  }
  if (comic > 0.0) {
    // Flat poster colour with stronger saturation.
    float l = luma(c);
    c = mix(vec3(l), c, saturation);
    // Optional halftone: printed dots in the shade tones only.
    if (halftone > 0.0 && !sky) {
      vec2 cell = mod(gl_FragCoord.xy, 4.0) - 1.5;
      float spot = step(dot(cell, cell), 1.6);
      float shade = 1.0 - smoothstep(0.06, 0.16, l);
      c *= 1.0 - spot * shade * 0.35 * halftone;
    }
    // Boost speed lines: thin radial streaks that stay out of the centre.
    if (rush > 0.0) {
      // Measured against the short side, so portrait phones get streaks
      // down both edges too (they used to stay above and below only).
      vec2 q = (vUv - vec2(0.5, 0.56)) * vec2(size.x / size.y, 1.0) / min(1.0, size.x / size.y);
      float a = atan(q.y, q.x) * 38.0;
      float id = floor(a);
      float h = fract(sin(id * 91.7 + floor(time * 20.0) * 13.1) * 4375.5);
      float line = step(0.6, h) * step(abs(fract(a) - 0.5), 0.16);
      float r = smoothstep(0.3, 0.68, length(q));
      c = mix(c, vec3(1.0, 0.99, 0.94), line * r * rush * 0.95);
    }
  } else {
    // Grade in linear light: gentle saturation and warm highlights.
    float g = luma(c);
    c = mix(vec3(g), c, saturation / 1.18 * 1.1);
    c *= vec3(1.02, 1.0, 0.97);
  }
  gl_FragColor = vec4(max(c, 0.0), 1.0);
  #include <colorspace_fragment>
}`

const skyModes = { day: 0, moon: 1, aurora: 2, dawn: -1, sunset: -2 }

export class PixelPost {
  readonly target: T.WebGLRenderTarget
  private material: T.ShaderMaterial
  private quad: T.Mesh
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  enabled = true
  /** Pixel Comic look: ink lines, sky and boost speed lines. */
  comic = false
  /** Boost speed-line strength, 0–1. */
  rush = 0
  time = 0
  /** Comic sky gradient, overhead and at the horizon. */
  readonly skyTop = new T.Color('#3088dc')
  readonly skyHorizon = new T.Color('#9fd3ee')
  skyMode: 'day' | 'moon' | 'aurora' | 'dawn' | 'sunset' = 'day'
  readonly sunDir = new T.Vector3()
  /** Ink line offset in pixels (0 hides lines); Visual Lab parameter. */
  outlineWidth = 1
  /** Multiplies outlineWidth so lines keep their size at higher resolutions. */
  lineScale = 1
  /** Comic colour saturation (classic uses the same ratio, 1.1 at 1.18). */
  saturation = 1.18
  /** Printed halftone dots in shade, 0–1 (Pixel Comic only, off by default). */
  halftone = 0
  /** Screen-space ambient occlusion strength, 0–1 (the garage turns it on). */
  ao = 0
  /** Occlusion reach in metres. */
  aoRadius = 0.32
  constructor(private renderer: T.WebGLRenderer) {
    this.target = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      magFilter: T.NearestFilter,
      minFilter: T.NearestFilter,
      depthTexture: new T.DepthTexture(1, 1),
    })
    this.material = new T.ShaderMaterial({
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        texel: { value: new T.Vector2(1, 1) },
        near: { value: 0.1 },
        far: { value: 100 },
        ortho: { value: false },
        outline: { value: 1 },
        ink: { value: new T.Color() },
        comic: { value: 0 },
        rush: { value: 0 },
        time: { value: 0 },
        size: { value: new T.Vector2(1, 1) },
        inverseProjection: { value: new T.Matrix4() },
        cameraWorld: { value: new T.Matrix4() },
        skyTop: { value: this.skyTop },
        skyHorizon: { value: this.skyHorizon },
        night: { value: 0 },
        sunDir: { value: this.sunDir },
        outlineWidth: { value: 1 },
        saturation: { value: 1.18 },
        halftone: { value: 0 },
        ao: { value: 0 },
        aoRadius: { value: 0.32 },
        projScale: { value: 1 },
      },
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    })
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.material)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }
  /** MSAA samples for the scene pass; the target is rebuilt on change. */
  setSamples(samples: number) {
    if (this.target.samples === samples) return
    this.target.samples = samples
    this.target.dispose()
  }
  /** Matches the drawing buffer size (the pixel resolution). */
  resize(width: number, height: number) {
    this.target.setSize(width, height)
    this.material.uniforms.texel.value.set(1 / width, 1 / height)
    this.material.uniforms.size.value.set(width, height)
  }
  render(scene: T.Scene, camera: T.Camera) {
    if (!this.enabled) {
      this.renderer.setRenderTarget(null)
      this.renderer.render(scene, camera)
      return
    }
    const u = this.material.uniforms,
      cam = camera as T.PerspectiveCamera | T.OrthographicCamera
    u.near.value = cam.near
    u.far.value = cam.far
    u.ortho.value = (cam as T.OrthographicCamera).isOrthographicCamera === true
    u.comic.value = this.comic ? 1 : 0
    u.night.value = skyModes[this.skyMode]
    u.rush.value = this.comic ? this.rush : 0
    u.time.value = this.time
    u.outlineWidth.value = this.outlineWidth * this.lineScale
    u.saturation.value = this.saturation
    u.halftone.value = this.halftone
    u.ao.value = this.ao
    u.aoRadius.value = this.aoRadius
    // Pixels per metre at one metre of depth.
    u.projScale.value = (cam.projectionMatrix.elements[5] * u.size.value.y) / 2
    u.inverseProjection.value.copy(cam.projectionMatrixInverse)
    u.cameraWorld.value.copy(cam.matrixWorld)
    // Comic ink is a solid near-black; classic darkens the colour beneath.
    if (this.comic) u.ink.value.set('#121722')
    else u.ink.value.set('#2c3442').multiplyScalar(0.9)
    this.renderer.setRenderTarget(this.target)
    this.renderer.render(scene, camera)
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.scene, this.camera)
  }
  dispose() {
    this.target.dispose()
    this.material.dispose()
    this.quad.geometry.dispose()
  }
}
