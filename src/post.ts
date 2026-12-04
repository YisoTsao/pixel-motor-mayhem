import * as T from 'three'
// One full-screen pass over the low-resolution frame: dark outlines from the
// depth buffer (comic voxel look) plus a light colour grade. The scene is
// still rendered once; this adds one quad draw at the pixel resolution.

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
varying vec2 vUv;
float viewDepth(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  float z = ortho ? orthographicDepthToViewZ(d, near, far) : perspectiveDepthToViewZ(d, near, far);
  return -z;
}
void main() {
  vec4 base = texture2D(tColor, vUv);
  vec3 c = base.rgb;
  if (outline > 0.0) {
    float d = viewDepth(vUv);
    // A neighbour only counts as background when the pixel after it is too,
    // so 1-pixel cracks between voxel faces do not leave ink dots.
    float n = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 dir = i == 0 ? vec2(texel.x, 0.0) : i == 1 ? vec2(-texel.x, 0.0) : i == 2 ? vec2(0.0, texel.y) : vec2(0.0, -texel.y);
      n = max(n, min(viewDepth(vUv + dir), viewDepth(vUv + 2.0 * dir)));
    }
    // Only the nearer pixel of a depth step is inked, so lines hug objects.
    float step = (n - d) / (0.35 + d * 0.06);
    float edge = smoothstep(1.0, 1.6, step) * (1.0 - smoothstep(70.0, 140.0, d));
    c = mix(c, c * ink, edge * outline);
  }
  // Grade in linear light: gentle saturation and warm highlights.
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma), c, 1.1);
  c *= vec3(1.02, 1.0, 0.97);
  gl_FragColor = vec4(max(c, 0.0), 1.0);
  #include <colorspace_fragment>
}`

export class PixelPost {
  readonly target: T.WebGLRenderTarget
  private material: T.ShaderMaterial
  private quad: T.Mesh
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  enabled = true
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
        ink: { value: new T.Color('#2c3442').multiplyScalar(0.9) },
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
  /** Matches the drawing buffer size (the pixel resolution). */
  resize(width: number, height: number) {
    this.target.setSize(width, height)
    this.material.uniforms.texel.value.set(1 / width, 1 / height)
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
