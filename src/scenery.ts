import { landscape, dinerSite, grandstandSite } from './landmarks'
import { shortcut, branchGates } from './track'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { line, heading, start, trackPoint, pitOffset, pitEntry, pitExit, pitPick } from './track'
const cream = '#f5e6c8',
  red = '#d94b3d',
  ink = '#263447',
  teal = '#419e9b',
  gold = '#e8b84d'
const mats = new Map<string, T.MeshLambertMaterial>()
function material(color: string) {
  if (!mats.has(color)) mats.set(color, new T.MeshLambertMaterial({ color, flatShading: true }))
  return mats.get(color)!
}
export function mesh(
  parent: T.Object3D,
  g: T.BufferGeometry,
  c: string,
  x: number,
  y: number,
  z: number,
) {
  const m = new T.Mesh(g, material(c))
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
export function box(
  p: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return mesh(p, new T.BoxGeometry(w, h, d), c, x, y, z)
}
function cyl(
  p: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  top: number,
  base: number,
  h: number,
  n = 12,
) {
  return mesh(p, new T.CylinderGeometry(top, base, h, n), c, x, y, z)
}
function sign(
  p: T.Object3D,
  title: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  bg: string,
  fg: string,
) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = Math.round((512 * h) / w)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.strokeStyle = fg
  ctx.lineWidth = 5
  ctx.strokeRect(7, 7, 498, c.height - 14)
  ctx.fillStyle = fg
  ctx.font = 'italic 900 ' + Math.round(c.height * 0.68) + 'px Georgia'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText(title, 256, c.height * 0.5, 474)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.magFilter = T.NearestFilter
  const m = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }),
  )
  m.position.set(x, y, z)
  p.add(m)
  return m
}
export function batch(group: T.Group) {
  group.updateMatrixWorld(true)
  const inv = group.matrixWorld.clone().invert(),
    bins = new Map<T.Material, T.BufferGeometry[]>()
  group.traverse((item) => {
    if (!(item instanceof T.Mesh) || Array.isArray(item.material)) return
    const geo = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone()
    if (!item.material.map) geo.deleteAttribute('uv')
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, item.matrixWorld))
    if (!bins.has(item.material)) bins.set(item.material, [])
    bins.get(item.material)!.push(geo)
    item.geometry.dispose()
  })
  group.clear()
  for (const [m, geos] of bins) {
    const g = mergeGeometries(geos)
    group.add(new T.Mesh(g, m))
    for (const src of geos) src.dispose()
  }
}
export function station(p: T.Group) {
  box(p, teal, 0, 2, 0, 13, 4, 6)
  for (let i = -1; i <= 1; i++) {
    box(p, cream, i * 4, 1.95, 3.04, 3.6, 2.6, 0.15)
    box(p, '#507889', i * 4, 1.98, 3.17, 3.28, 2.25, 0.1)
    box(p, cream, i * 4, 2, 3.25, 0.13, 2.35, 0.08)
  }
  box(p, red, 0, 4.18, 0.7, 14, 0.55, 8)
  box(p, cream, 0, 4.46, 0.7, 14.4, 0.22, 8.3)
  sign(p, 'MOTORVILLE  •  GAS', 0, 4.95, 3.3, 10, 1.65, teal, cream)
  for (const x of [-4, 4]) {
    box(p, '#d1ae80', x, 0.17, 7, 2.4, 0.34, 1.6)
    box(p, red, x, 1.03, 7, 1.05, 1.42, 0.86)
    box(p, cream, x, 1.99, 7, 1.25, 1, 0.94)
    box(p, ink, x, 2.07, 7.49, 0.85, 0.38, 0.04)
    cyl(p, red, x, 2.59, 7, 0.42, 0.42, 0.23)
  }
  box(p,ink,0,1.55,3.34,1.44,3.1,.12)
  box(p,teal,0,1.49,3.42,1.29,2.98,.1)
  box(p,'#87aaa7',0,2.03,3.49,.98,1.62,.05)
  box(p,cream,-.46,1.3,3.55,.09,.32,.08)
  for(const side of [-1,1]){
    for(const z of [-1.55,1.2]){
      box(p,cream,side*6.54,2.3,z,.11,1.58,2.3)
      box(p,'#567981',side*6.62,2.3,z,.07,1.36,2.08)
      box(p,cream,side*6.67,2.3,z,.045,.075,2.08)
    }
    box(p,red,side*6.53,.82,0,.12,.15,5.95)
  }
  for(const x of [-4,0,4]){
    box(p,'#6b8278',x,1.85,-3.05,2.8,2.9,.12)
    for(let j=0;j<7;j++)box(p,'#b6c7b2',x,.7+j*.36,-3.14,2.66,.24,.08)
  }
  for(const x of [-4,4]){
    const points=[[.52,1.98,7.03],[.86,1.64,7.05],[.87,.68,7.05],[.68,.48,7.1],[.5,.68,7.18],[.52,1.46,7.2]].map(([dx,y,z])=>new T.Vector3(x+dx,y,z))
    mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points),16,.048,5,false),ink,0,0,0)
    box(p,ink,x+.54,1.56,7.2,.095,.29,.12).rotation.z=-.2
    for(let j=0;j<4;j++)box(p,cream,x-.28+j*.18,2.08,7.52,.12,.18,.024)
  }
  const tower = new T.Group()
  tower.position.set(8, 0, -1)
  p.add(tower)
  const profile = [
    [0, 0],
    [1.7, 0],
    [1.85, 0.38],
    [1.77, 1.0],
    [1.58, 1.5],
    [1.69, 4.9],
    [1.57, 5.8],
    [0.79, 7.2],
    [0.63, 8.9],
    [0.76, 9.15],
    [0.76, 9.45],
    [0, 9.45],
  ]
  mesh(
    tower,
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      16,
    ),
    teal,
    0,
    4,
    0,
  )
  cyl(tower, red, 0, 7.5, 0, 1.75, 1.72, 2.5, 16)
  cyl(tower, cream, 0, 13.55, 0, 0.88, 0.88, 0.42, 16)
  sign(tower, 'POP!', 0, 7.65, 1.72, 3, 1.32, red, cream)
  for (const x of [-1.1, 1.1]) for (const z of [-1.1, 1.1]) box(tower, ink, x, 2, z, 0.3, 4, 0.3)
}
function tent(g: T.Group, x: number, z: number, color: string) {
  const p = new T.Group()
  p.position.set(x, 0, z)
  g.add(p)
  for (const a of [-2.8, 2.8]) for (const b of [-2, 2]) box(p, cream, a, 1.55, b, 0.18, 3.1, 0.18)
  for (let i = 0; i < 8; i++)
    for (const side of [-1, 1]) {
      const m = box(p, i % 2 ? cream : color, (i - 3.5) * 0.82, 3.5, side * 1.18, 0.83, 0.17, 2.76)
      m.rotation.x = side * 0.43
      box(p, i % 2 ? cream : color, (i - 3.5) * 0.82, 2.8, side * 2.41, 0.83, 0.48, 0.14)
    }
  box(p, color, 0, 0.8, 0.8, 5.8, 1.6, 1.8)
  box(p, cream, 0, 1.65, 0.8, 6, 0.16, 2)
}
export function scenery(scene: T.Scene) {
  const g = new T.Group()
  scene.add(g)
  box(g, '#8fa966', 0, -0.3, 0, 650, 0.55, 620)
  function ribbon(inner: number, outer: number, color: string, y: number) {
    const points: number[] = []
    const edge = (i: number, d: number) => {
      const a = heading(i),
        p = line[i]
      return [p.x + Math.cos(a) * d, y, p.z - Math.sin(a) * d]
    }
    for (let i = 0; i < line.length; i++) {
      const j = (i + 1) % line.length
      points.push(
        ...edge(i, inner),
        ...edge(j, inner),
        ...edge(i, outer),
        ...edge(i, outer),
        ...edge(j, inner),
        ...edge(j, outer),
      )
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.computeVertexNormals()
    mesh(g, geo, color, 0, 0, 0)
  }
  ribbon(-7.1, 7.1, cream, 0.025)
  ribbon(-6.7, 6.7, '#56616a', 0.045)
  for (let i = 0; i < line.length; i++) {
    const a = heading(i),
      p = line[i]
    if (i % 4 === 0) box(g, '#e2d7ba', p.x, 0.058, p.z, 0.15, 0.015, 2.0).rotation.y = a
    for (const s of [-1, 1])
      if (i % 2 === 0)
        box(
          g,
          red,
          p.x + s * 7 * Math.cos(a),
          0.06,
          p.z - s * 7 * Math.sin(a),
          0.45,
          0.08,
          2.1,
        ).rotation.y = a
    if (i % 4 === 0) {
      const dx = Math.cos(a),
        dz = -Math.sin(a)
      for (const d of [11.4, 11.7])
        box(g, cream, p.x + dx * d, 0.66, p.z + dz * d, 0.26, 1.32, 0.32).rotation.y = a
      box(g, '#d9c29b', p.x + dx * 11.5, 0.86, p.z + dz * 11.5, 0.18, 0.27, 7.4).rotation.y = a
    }
  }
  for (let lane = 0; lane < 3; lane++) {
    const vertices: number[] = []
    const corner = (i: number, edge: number) => {
      const p = trackPoint(i, pitOffset(i, lane) + edge)
      return [p.x, 0.052, p.z]
    }
    for (let i = pitEntry; i < pitExit; i++) {
      vertices.push(
        ...corner(i, -1.68),
        ...corner(i + 1, -1.68),
        ...corner(i, 1.68),
        ...corner(i, 1.68),
        ...corner(i + 1, -1.68),
        ...corner(i + 1, 1.68),
      )
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.computeVertexNormals()
    mesh(g, geo, '#657077', 0, 0, 0)
    const gate = new T.Group()
    gate.position.copy(trackPoint(pitPick, pitOffset(pitPick, lane)))
    gate.rotation.y = heading(pitPick)
    g.add(gate)
    const color = [red, gold, teal][lane]
    for (const x of [-1.56, 1.56]) box(gate, color, x, 1.85, 0, 0.17, 3.7, 0.23)
    box(gate, color, 0, 3.7, 0, 3.4, 0.6, 0.4)
    sign(
      gate,
      ['PIT A', 'PIT B', 'PIT C'][lane],
      0,
      3.72,
      -0.23,
      2.5,
      0.55,
      ink,
      cream,
    ).rotation.y = Math.PI
  }
  for (const [idx, x, z] of [
    [70, -20, -29],
    [143, 20, -32],
    [195, 20, -32],
    [256, 36, 24],
  ]) {
    const point = line[idx],
      dx = x - point.x,
      dz = z - point.z
    const branch = box(
      g,
      '#b88959',
      (point.x + x) / 2,
      0.012,
      (point.z + z) / 2,
      6.5,
      0.025,
      Math.hypot(dx, dz),
    )
    branch.rotation.y = Math.atan2(dx, dz)
  }
  box(g, '#ad845d', 0, 0.022, -32, 54, 0.035, 10)
  for (let i = 0; i < 3; i++) {
    const a = shortcut[i],
      b = shortcut[i + 1],
      dx = b.x - a.x,
      dz = b.z - a.z,
      angle = Math.atan2(dx, dz)
    box(
      g,
      '#ba9468',
      (a.x + b.x) / 2,
      0.015,
      (a.z + b.z) / 2,
      7.4,
      0.028,
      Math.hypot(dx, dz),
    ).rotation.y = angle
    for (let wheel = -1; wheel <= 1; wheel += 2)
      box(
        g,
        '#b18a62',
        (a.x + b.x) / 2 + Math.cos(angle) * wheel * 0.96,
        0.031,
        (a.z + b.z) / 2 - Math.sin(angle) * wheel * 0.96,
        0.47,
        0.011,
        Math.hypot(dx, dz),
      ).rotation.y = angle
  }
  for (const { p, a } of branchGates) {
    for (const side of [-1, 1]) {
      const x = p.x + side * 4.15 * Math.cos(a),
        z = p.z - side * 4.15 * Math.sin(a)
      box(g, cream, x, 0.85, z, 0.22, 1.7, 0.22)
      box(g, red, x, 1.36, z, 0.24, 0.34, 0.24)
    }
  }
  const dirtSign = new T.Group()
  g.add(dirtSign)
  dirtSign.position.copy(shortcut[0]).add(new T.Vector3(5, 0, 4))
  dirtSign.rotation.y = heading(70) + Math.PI
  box(dirtSign, ink, 0, 0.92, 0, 0.2, 1.84, 0.24)
  sign(dirtSign, 'DIRT  CUT', 0, 2.12, 0.08, 3.4, 0.9, gold, ink)
  const grid = new T.Group()
  g.add(grid)
  grid.position.copy(start)
  grid.rotation.y = heading(0)
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 3; j++)
      box(grid, (i + j) % 2 ? cream : ink, (i - 9.5) * 0.65, 0.075, j * 0.65, 0.65, 0.06, 0.65)
  for (const x of [-7.5, 7.5]) {
    box(grid, red, x, 2.6, 0, 0.62, 5.2, 0.7)
    box(grid, cream, x, 0.65, 0, 0.96, 1.3, 1)
  }
  box(grid, ink, 0, 5.36, 0, 16, 0.96, 0.72)
  sign(grid, 'MOTORVILLE    •    MOTOR CLUB', 0, 5.38, -0.38, 14, 0.95, ink, cream).rotation.y =
    Math.PI
  const st = new T.Group()
  g.add(st)
  st.position.set(-89, 0, 25)
  st.rotation.y = -0.92
  station(st)
  for (let i = 0; i < 9; i++)
    tent(g, (-2 + (i % 4)) * 12, (-1 + Math.floor(i / 4)) * 14, i % 2 ? red : gold)
  for (const { x, z, s } of landscape.trees) {
    cyl(g, '#906b4d', x, 1.1 * s, z, 0.32 * s, 0.43 * s, 2.2 * s, 7)
    for (let j = 0; j < 3; j++) {
      const m = mesh(
        g,
        new T.IcosahedronGeometry(1, 0),
        ['#4d8061', '#72965b', '#a2b763'][j],
        x + (j - 1) * s,
        (2.9 + j * 0.59) * s,
        z + (j % 2) * s,
      )
      m.scale.set(2.4 * s, 2.2 * s, 2.15 * s)
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = i * 0.16,
      m = mesh(
        g,
        new T.IcosahedronGeometry(1, 1),
        i % 2 ? '#839d82' : '#a6b798',
        250 * Math.sin(a),
        -9,
        230 * Math.cos(a),
      )
    m.scale.set(42, landscape.hills[i], 36)
  }
  // Roadside aluminium diner with raised chrome bands, wraparound windows and a pylon.
  const diner = new T.Group()
  g.add(diner)
  diner.position.set(dinerSite.x, 0, dinerSite.z)
  diner.rotation.y = dinerSite.yaw
  box(diner, cream, 0, 1.72, 0, 16, 3.44, 6.7)
  for (const x of [-8, 8]) cyl(diner, cream, x, 1.72, 0, 3.35, 3.35, 3.44, 16)
  for (const height of [0.48, 0.82, 1.16, 3.54]) {
    box(diner, height === 3.54 ? red : '#99aca7', 0, height, 0, 16.2, 0.16, 6.95)
    for (const x of [-8, 8])
      cyl(diner, height === 3.54 ? red : '#99aca7', x, height, 0, 3.48, 3.48, 0.16, 16)
  }
  for (const side of [-1, 1])
    for (let i = -3; i <= 3; i++) {
      box(diner, ink, i * 2.15, 2.38, side * 3.37, 1.96, 1.42, 0.12)
      box(diner, '#7ca7a7', i * 2.15, 2.39, side * 3.46, 1.76, 1.21, 0.08)
      box(diner, cream, i * 2.15, 2.44, side * 3.52, 1.76, 0.07, 0.05)
    }
  sign(diner, 'Moonpie Diner', 0, 4.53, 1.2, 11.6, 1.85, red, cream)
  const stand = new T.Group()
  g.add(stand)
  stand.position.copy(grandstandSite.origin)
  stand.rotation.y = grandstandSite.yaw
  for (let i = 0; i < 5; i++) {
    box(stand, '#936b4c', 0, 0.3 + i * 0.52, -i * 0.95, 18, 0.55 + i * 0.92, 0.9)
    box(stand, '#e3b17a', 0, 0.63 + i * 0.98, -i * 0.95, 18.3, 0.12, 1.04)
    for (let j = 0; j < 10; j++)
      if ((i + j) % 3 !== 0) {
        const x = (j - 4.5) * 1.5,
          y = 1 + i * 0.98,
          z = -i * 0.95
        mesh(stand, new T.IcosahedronGeometry(0.32), [teal, red, gold, ink][(i + j) % 4], x, y, z)
        mesh(stand, new T.IcosahedronGeometry(0.23), '#deb38a', x, y + 0.4, z)
      }
  }
  for (const x of [-9, 9]) box(stand, teal, x, 3.9, -3.7, 0.31, 7.8, 0.32)
  box(stand, red, 0, 7.8, -2.7, 19, 0.25, 4.2).rotation.x = -0.08
  for (const index of [7, 15, 27, 86, 112, 154, 188, 233, 255]) {
    const mast = new T.Group()
    g.add(mast)
    mast.position.copy(trackPoint(index, -9.4))
    mast.rotation.y = heading(index)
    box(mast, cream, 0, 2.65, 0, 0.14, 5.3, 0.14)
    const geom = new T.BufferGeometry()
    geom.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [0, 5.25, 0, 0, 4.32, 0, 1.75, 4.86, 0.24, 1.75, 4.86, 0.24, 0, 4.32, 0, 0, 5.25, 0],
        3,
      ),
    )
    geom.computeVertexNormals()
    mesh(mast, geom, index % 2 ? red : gold, 0, 0, 0)
  }
  batch(g)
}
