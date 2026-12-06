import * as T from 'three'
import {station,batch} from './scenery'
import { loadModel } from './model'
import { loadStationModel } from './stationModel'
async function inspect() {
  const base = import.meta.env.BASE_URL + 'assets/'
  const [factory, response, atlas] = await Promise.all([
    loadModel(),
    fetch(base + 'cherry.json'),
    new T.TextureLoader().loadAsync(base + 'cherry-stack.png'),
  ])
  const data = await response.json(),
    model = factory()
  const scene = new T.Scene()
  scene.background = new T.Color('#506877')
  const query = new URLSearchParams(location.search)
  const landmark = query.get('asset') === 'station'
  const building = new T.Group()
  if (landmark) {
    if (!query.has('originalScenery')) building.add(await loadStationModel())
    else {
      station(building)
      batch(building)
    }
    scene.add(building)
    document.querySelector('header')!.textContent = 'Motorville · Soda Pop Service Station'
  }
  scene.add(model.root)
  scene.add(new T.HemisphereLight('#fff2d7', '#9aabaf', 2))
  const key = new T.DirectionalLight('#ffefd9', 2.25)
  key.position.set(-3, 8, 6)
  scene.add(key)
  atlas.flipY = false
  atlas.colorSpace = T.SRGBColorSpace
  atlas.magFilter = atlas.minFilter = T.NearestFilter
  atlas.generateMipmaps = false
  const layers = new T.Group(),
    cut = new T.MeshLambertMaterial({ map: atlas, alphaTest: 0.5, side: T.DoubleSide })
  scene.add(layers)
  for (const slice of data.slices) {
    const [x, y, w, h] = slice.rect,
      aw = atlas.image.width,
      ah = atlas.image.height
    const geo = new T.PlaneGeometry(w / 16, h / 16)
    geo.rotateX(-Math.PI / 2)
    const uv = geo.getAttribute('uv')
    for (let j = 0; j < 4; j++) uv.setXY(j, (x + uv.getX(j) * w) / aw, (y + uv.getY(j) * h) / ah)
    const plane = new T.Mesh(geo, cut)
    plane.position.y = (slice.layer + 0.5) / 16
    layers.add(plane)
  }
  const renderer = new T.WebGLRenderer({
    canvas: document.querySelector('canvas')!,
    antialias: false,
  })
  const cam = new T.OrthographicCamera()
  let view = 'Quarter',
    source = 'Mesh',
    angle = 0
  const views: Record<string, number[]> = {
    Quarter: [4, 2.75, 5],
    Front: [0, 0.76, 7],
    Side: [7, 0.78, 0],
    Rear: [0, 0.78, -7],
    Top: [0.001, 8, 0],
    Low: [3, 0.82, 5],
  }
  function render() {
    const aspect = innerWidth / innerHeight
    renderer.setSize(Math.min(innerWidth, 900), Math.min(innerWidth, 900) / aspect, false)
    const range = landmark?10:source === 'Exploded' ? 3.1 : 2.55
    cam.top = range
    cam.bottom = -range
    cam.left = -range * aspect
    cam.right = range * aspect
    cam.near = 0.01
    cam.far = landmark?150:50
    cam.updateProjectionMatrix()
    const targetY = source === 'Exploded' ? 1.66 : 0.7,
      pos = views[view]
    cam.position.set(pos[0], pos[1] + targetY - 0.7, pos[2])
    if(landmark){const centre=new T.Vector3(1,5.7,1);cam.position.set(pos[0],pos[1]-.7,pos[2]).multiplyScalar(5).add(centre);cam.lookAt(centre);building.rotation.y=angle}
    else cam.lookAt(0, targetY, 0)
    model.root.visible=!landmark
    model.shell.visible = source === 'Mesh'
    model.root.rotation.y = layers.rotation.y = angle
    layers.visible = !landmark && source !== 'Mesh'
    layers.scale.y = source === 'Exploded' ? 2.2 : 1
    for (const b of document.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(b.textContent === view || b.textContent === source))
    renderer.render(scene, cam)
  }
  for (const label of [...Object.keys(views), ...(landmark?[]:['Mesh','Stack','Exploded'])]) {
    const b = document.createElement('button')
    b.textContent = label
    b.onclick = () => {
      if (label in views) {
        view = label
        angle = 0
      } else source = label
      render()
    }
    document.querySelector('nav')!.append(b)
  }
  let last: number | null = null
  const canvas = renderer.domElement
  canvas.onpointerdown = (e) => {
    last = e.clientX
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (last !== null) {
      angle += (e.clientX - last) * 0.01
      last = e.clientX
      render()
    }
  }
  canvas.onlostpointercapture = () => (last = null)
  window.addEventListener('resize', render)
  render()
}
inspect().catch((e) => (document.querySelector('header')!.textContent = String(e)))
