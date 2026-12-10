// Environment Quality Lab (envlab.html, Environment Art V7 Phase 3): one
// test plot with the stylized material library and the Asset Factory kit,
// rendered with the game's own pipeline (hybrid picture: device resolution,
// 4x MSAA, soft cel bands, ink post pass, the in-race sun and sky) next to
// the real V01 car. Presets frame it close-up, from the chase camera height
// and from above. window.envLab drives it from tools/env-lab-capture.mjs.
//   ?envArt=legacy  same plot with the old pixel atlas (before / after)
import * as T from 'three'
import { loadModel } from '../model'
import { PixelPost } from '../post'
import { installComicShading, setComicShading } from '../comic'
import { AtlasBuilder, atlasKind, loadAtlas, setTerrainTiles, shared, terrainMaterial } from '../world/atlas'
import { hasKit, kitGeometry, loadKit, tintedMaterial } from '../world/kit'

const canvas = document.querySelector('canvas')!

/** Deterministic pseudo random for placement (seeded, like the factory). */
function rng(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}
function noise2(x: number, z: number) {
  return Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2) * 0.5 + Math.sin(z * 0.17 + x * 0.05) * 0.5
}

/** Ground height: flat road corridor, a rock bank behind, gentle swells in front. */
function height(x: number, z: number) {
  const bank = z > 14 ? Math.pow((z - 14) / 10, 1.6) * 9 : 0
  const swell = z < -9 ? noise2(x, z) * 0.9 + 0.4 : 0
  return bank + swell * Math.min(1, (-z - 9) / 6)
}

/** Material weights per vertex: [grass, dirt, rock, alt(leaf litter), sand, gravel]. */
function weights(x: number, z: number, ny: number) {
  const d = Math.abs(z)
  const w = [0, 0, 0, 0, 0, 0]
  if (d < 6.2) w[5] = 1 // gravel shoulder
  else if (d < 7.6) {
    w[5] = (7.6 - d) / 1.4
    w[1] = 1 - w[5] // dirt verge
  } else {
    const dirt = Math.max(0, 1 - (d - 7.6) / 2.5)
    w[1] = dirt
    w[0] = 1 - dirt
    if (noise2(x * 1.7, z * 1.7) > 0.72) w[1] = Math.max(w[1], 0.8) // worn patches
  }
  if (ny < 0.8 && z > 14) w[2] = 1.2 + (0.8 - ny) * 2 // rock bank
  if (z < -12 && x > 8) w[3] = 1.1 // leaf litter under the trees
  if (z < -12 && x < -14) w[4] = 1.1 // sand / beach patch
  return w
}

function terrain() {
  const sx = 110,
    sz = 70,
    nx = 220,
    nz = 140
  const g = new T.PlaneGeometry(sx, sz, nx, nz)
  g.rotateX(-Math.PI / 2)
  const p = g.getAttribute('position') as T.BufferAttribute
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)))
  g.computeVertexNormals()
  const n = g.getAttribute('normal') as T.BufferAttribute
  const m1 = new Float32Array(p.count * 4),
    m2 = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const w = weights(p.getX(i), p.getZ(i), n.getY(i))
    m1.set(w.slice(0, 4), i * 4)
    m2.set(w.slice(4), i * 2)
  }
  g.setAttribute('aMat', new T.BufferAttribute(m1, 4))
  g.setAttribute('aMat2', new T.BufferAttribute(m2, 2))
  const mesh = new T.Mesh(g, terrainMaterial())
  mesh.userData.receiveOnly = true
  return mesh
}

/** Asphalt road with painted lines, red / white kerbs (same tiles as the courses). */
function road() {
  const b = new AtlasBuilder()
  const L = 55,
    y = 0.03
  const v = (x: number, z: number, yy = y) => new T.Vector3(x, yy, z)
  b.face([v(-L, 4), v(L, 4), v(L, -4), v(-L, -4)], 'asphalt')
  for (const side of [1, -1]) {
    const z0 = side * 4,
      z1 = side * 5.1
    const pts = side > 0 ? [v(-L, z1, 0.09), v(L, z1, 0.09), v(L, z0, 0.09), v(-L, z0, 0.09)] : [v(-L, z0, 0.09), v(L, z0, 0.09), v(L, z1, 0.09), v(-L, z1, 0.09)]
    b.face(pts, 'kerb')
  }
  // centre line dashes
  for (let x = -L; x < L; x += 6) b.face([v(x, 0.12, 0.05), v(x + 3, 0.12, 0.05), v(x + 3, -0.12, 0.05), v(x, -0.12, 0.05)], 'lining', { fit: true })
  const m = b.mesh(shared())
  m.userData.receiveOnly = true
  return m
}

interface Item {
  name: string
  x: number
  z: number
  yaw?: number
  s?: number
}

function place(scene: T.Scene, items: Item[]) {
  const byName = new Map<string, Item[]>()
  for (const it of items) {
    if (!hasKit(it.name)) continue
    if (!byName.has(it.name)) byName.set(it.name, [])
    byName.get(it.name)!.push(it)
  }
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0)
  let tris = 0
  for (const [name, list] of byName) {
    const g = kitGeometry(name)
    const mesh = new T.InstancedMesh(g, tintedMaterial, list.length)
    list.forEach((it, i) => {
      q.setFromAxisAngle(up, it.yaw ?? 0)
      const s = it.s ?? 1
      m.compose(new T.Vector3(it.x, height(it.x, it.z) - 0.05, it.z), q, new T.Vector3(s, s, s))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, new T.Color(1, 1, 1))
    })
    mesh.computeBoundingSphere()
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = name
    scene.add(mesh)
    tris += ((g.index ? g.index.count : g.getAttribute('position').count) / 3) * list.length
  }
  return tris
}

function layout(): Item[] {
  const r = rng(7)
  const items: Item[] = []
  // retaining walls along the bank side of the road, coping toward the road
  for (let i = 0; i < 5; i++) items.push({ name: i % 2 ? 'wall_stone_jp' : 'wall_stone', x: -28 + i * 6.1, z: 9.5, yaw: Math.PI })
  // forest edge behind the walls and on the bank
  const trees = ['conifer_tall', 'conifer_mid', 'conifer_wide', 'sugi_tall', 'sugi_mid', 'broadleaf_oak', 'broadleaf_round', 'broadleaf_maple', 'conifer_young']
  for (let i = 0; i < 26; i++) {
    const x = -50 + i * 4 + r() * 2.5
    items.push({ name: trees[Math.floor(r() * trees.length)], x, z: 15 + r() * 14, yaw: r() * 6.28, s: 0.85 + r() * 0.3 })
  }
  // front verge: shrubs, boulders, flowers
  const verge = ['shrub_round', 'shrub_flowering', 'shrub_azalea', 'boulder_moss', 'boulder_small', 'boulder_granite', 'boulder_mossy_dark', 'boulder_coastal', 'boulder_basalt']
  for (let i = 0; i < 18; i++) items.push({ name: verge[i % verge.length], x: -44 + i * 5 + r() * 2, z: -11 - r() * 6, yaw: r() * 6.28, s: 0.8 + r() * 0.4 })
  // ground cover: hundreds of instanced clumps on the grass
  const clumps = ['grass_clump', 'grass_clump', 'dry_grass_clump', 'flower_clump']
  for (let i = 0; i < 700; i++) {
    const x = -54 + r() * 108
    const z = r() < 0.5 ? -8.2 - r() * 26 : 8.2 + r() * 5.5
    if (z > 9 && z < 11) continue
    items.push({ name: clumps[Math.floor(r() * clumps.length)], x, z, yaw: r() * 6.28, s: 0.8 + r() * 0.6 })
  }
  // buildings from the site kit (pinewood) behind the verge
  items.push({ name: 'cabin', x: 26, z: -26, yaw: 0.3 }, { name: 'gas_station', x: -30, z: -27, yaw: -0.15 })
  return items
}

async function boot() {
  const [makeModel] = await Promise.all([loadModel(), loadAtlas(), loadKit('pinewood'), loadKit('env-factory')])
  setTerrainTiles({ grass: ['grass', 'grass2'], dirt: 'dirt', rock: ['granite', 'moss'], alt: 'leaf_litter', sand: 'sand', gravel: 'gravel' })
  installComicShading()
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.info.autoReset = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const post = new PixelPost(renderer)
  post.skyTop.set('#2f86d6')
  post.skyHorizon.set('#cfe8f2')
  post.setSamples(4)
  post.comic = true
  const scene = new T.Scene()
  scene.fog = new T.FogExp2('#b9d9ea', 0.004)
  // Same day rig as the courses (src/lab/pixelLab.ts, main.ts).
  const hemi = new T.HemisphereLight('#fff2d7', '#a9aa93', 2.05)
  const sun = new T.DirectionalLight('#ffe5bd', 2.05)
  sun.position.set(-40, 72, 36).normalize().multiplyScalar(90)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 50, bottom: -50, near: 1, far: 260 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.04
  scene.add(hemi, sun, sun.target)
  scene.add(terrain(), road())
  const propTris = place(scene, layout())
  const model = makeModel('#d94b3d', 'V01')
  model.root.position.set(-2, 0.02, -1.8)
  model.root.rotation.y = Math.PI / 2
  model.root.traverse((o) => {
    if (o instanceof T.Mesh && !o.userData.noShadow) o.castShadow = o.receiveShadow = true
  })
  scene.add(model.root)
  scene.traverse((o) => {
    if (o instanceof T.Mesh && o.userData.receiveOnly) o.receiveShadow = true
  })
  setComicShading(scene, true, true)
  const camera = new T.PerspectiveCamera(58, 1, 0.12, 900)
  // Presets: chase = the game's low chase camera (6 m back, 2.6 m up).
  const presets: Record<string, { eye: [number, number, number]; target: [number, number, number]; fov?: number }> = {
    chase: { eye: [-9, 2.6, -1.8], target: [6, 1.0, -0.6] },
    'chase-wall': { eye: [-14, 3.0, 1.5], target: [4, 1.2, 6] },
    'close-verge': { eye: [3, 1.3, -6.2], target: [9, 0.2, -9.5], fov: 50 },
    'close-wall': { eye: [-17, 1.4, 5.2], target: [-12, 1.2, 9.5], fov: 50 },
    'close-forest': { eye: [14, 2.0, 7.8], target: [20, 4.0, 18], fov: 55 },
    high: { eye: [-24, 22, -26], target: [0, 0, 2] },
    top: { eye: [0, 75, 0.01], target: [0, 0, 0], fov: 50 },
  }
  let current = 'chase'
  function setPreset(name: string) {
    const p = presets[name]
    if (!p) return
    current = name
    camera.position.set(...p.eye)
    camera.fov = p.fov ?? 58
    camera.lookAt(new T.Vector3(...p.target))
    camera.updateProjectionMatrix()
  }
  function resize() {
    const w = innerWidth,
      h = innerHeight,
      s = Math.min(devicePixelRatio, 1080 / h)
    renderer.setSize(w, h, false)
    post.resize(Math.round(w * s), Math.round(h * s))
    post.lineScale = Math.max(1, (h * s) / 540)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  resize()
  setPreset(new URLSearchParams(location.search).get('preset') ?? 'chase')
  const stats = { drawCalls: 0, triangles: 0, frameMs: 0, propTris, atlas: atlasKind() }
  let last = performance.now()
  function loop(now: number) {
    renderer.info.reset()
    post.time = now / 1000
    post.render(scene, camera)
    stats.drawCalls = renderer.info.render.calls
    stats.triangles = renderer.info.render.triangles
    stats.frameMs = stats.frameMs * 0.9 + (now - last) * 0.1
    last = now
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  Object.assign(window, { envLab: { ready: true, presets: Object.keys(presets), setPreset, stats, current: () => current } })
}
boot()
