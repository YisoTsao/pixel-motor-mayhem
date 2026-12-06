import * as T from 'three'
// Garage-only soft contact shadow. The car is drawn once from below the floor
// into a small target (darker where geometry sits lower), blurred twice and
// laid on the turntable as a child of the car, so it turns with it. It is
// redrawn only when the car or its fitted parts change.

const reach = 0.9
const heightMaterial = new T.ShaderMaterial({
  uniforms: { ground: { value: 0 } },
  vertexShader: /* glsl */ `
uniform float ground;
varying float h;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  h = world.y - ground;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
  fragmentShader: /* glsl */ `
varying float h;
void main() {
  float a = 1.0 - clamp(h / ${reach.toFixed(2)}, 0.0, 1.0);
  gl_FragColor = vec4(vec3(pow(a, 1.5)), 1.0);
}`,
  side: T.DoubleSide,
})
const blurMaterial = new T.ShaderMaterial({
  uniforms: { map: { value: null }, step: { value: new T.Vector2() } },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`,
  fragmentShader: /* glsl */ `
uniform sampler2D map;
uniform vec2 step;
varying vec2 vUv;
void main() {
  float w[5];
  w[0] = 0.2270; w[1] = 0.1945; w[2] = 0.1216; w[3] = 0.0540; w[4] = 0.0162;
  vec4 c = texture2D(map, vUv) * w[0];
  for (int i = 1; i < 5; i++) {
    c += texture2D(map, vUv + step * float(i)) * w[i];
    c += texture2D(map, vUv - step * float(i)) * w[i];
  }
  gl_FragColor = c;
}`,
  depthTest: false,
  depthWrite: false,
})
const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blurMaterial)
quad.frustumCulled = false
const quadScene = new T.Scene().add(quad)
const quadCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)

interface Entry {
  key: string
  plane: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
  targets: [T.WebGLRenderTarget, T.WebGLRenderTarget]
}
const entries = new WeakMap<T.Object3D, Entry>()

/** Draws (or reuses) the soft shadow under `root`; `key` names its parts. */
export function contactShadow(renderer: T.WebGLRenderer, root: T.Object3D, key: string) {
  let entry = entries.get(root)
  if (entry?.key === key) return
  if (!entry) {
    const options = { type: T.UnsignedByteType, depthBuffer: true }
    const plane = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        color: '#14161c',
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    )
    plane.name = 'ContactShadow'
    plane.userData.noShadow = true
    plane.rotation.x = Math.PI / 2
    plane.renderOrder = 1
    entry = { key, plane, targets: [new T.WebGLRenderTarget(1, 1, options), new T.WebGLRenderTarget(1, 1, options)] }
    entries.set(root, entry)
    root.add(plane)
  }
  entry.key = key
  const { plane, targets } = entry

  // Measure and draw the car in its own frame, without either floor shadow.
  const position = root.position.clone(),
    quaternion = root.quaternion.clone(),
    parent = root.parent
  root.position.set(0, 0, 0)
  root.quaternion.identity()
  root.remove(plane)
  const hidden: T.Object3D[] = []
  root.traverse((o) => {
    if (o.visible && o.name === 'Blob') {
      o.visible = false
      hidden.push(o)
    }
  })
  root.updateMatrixWorld(true)
  const bounds = new T.Box3().setFromObject(root)
  const margin = 0.45
  const minX = bounds.min.x - margin,
    maxX = bounds.max.x + margin,
    minZ = bounds.min.z - margin,
    maxZ = bounds.max.z + margin
  const across = 192,
    along = Math.round((across * (maxZ - minZ)) / (maxX - minX))
  for (const t of targets) t.setSize(across, along)
  // Looking up from the floor: image x is +X, image up is +Z.
  const camera = new T.OrthographicCamera(minX, maxX, maxZ, minZ, 0, reach + 0.05)
  camera.rotation.x = Math.PI / 2
  const floor = bounds.min.y
  heightMaterial.uniforms.ground.value = floor
  camera.position.y = floor - 0.02
  camera.updateMatrixWorld(true)
  const scene = new T.Scene()
  scene.overrideMaterial = heightMaterial
  scene.add(root)

  const prior = renderer.getRenderTarget(),
    clear = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha(),
    shadows = renderer.shadowMap.autoUpdate
  renderer.shadowMap.autoUpdate = false
  renderer.setClearColor(0x000000, 1)
  renderer.setRenderTarget(targets[0])
  renderer.clear()
  renderer.render(scene, camera)
  // Two separable passes: a wide spread, then a narrower one to smooth it.
  for (const spread of [2.2, 1.1]) {
    blurMaterial.uniforms.map.value = targets[0].texture
    blurMaterial.uniforms.step.value.set(spread / across, 0)
    renderer.setRenderTarget(targets[1])
    renderer.render(quadScene, quadCamera)
    blurMaterial.uniforms.map.value = targets[1].texture
    blurMaterial.uniforms.step.value.set(0, spread / along)
    renderer.setRenderTarget(targets[0])
    renderer.render(quadScene, quadCamera)
  }
  renderer.setRenderTarget(prior)
  renderer.setClearColor(clear, alpha)
  renderer.shadowMap.autoUpdate = shadows

  scene.remove(root)
  parent?.add(root)
  root.position.copy(position)
  root.quaternion.copy(quaternion)
  for (const o of hidden) o.visible = true
  root.add(plane)
  plane.material.alphaMap = targets[0].texture
  plane.material.opacity = 1
  plane.material.needsUpdate = true
  plane.scale.set(maxX - minX, maxZ - minZ, 1)
  plane.position.set((minX + maxX) / 2, floor + 0.012, (minZ + maxZ) / 2)
}

/** Shows or hides the contact shadow and the pixel blob under `root`. */
export function useContactShadow(root: T.Object3D, on: boolean) {
  root.traverse((o) => {
    if (o.name === 'ContactShadow') o.visible = on
    if (o.name === 'Blob') o.visible = !on
  })
}
