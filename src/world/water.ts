import * as T from 'three'
import { atlasMaterial, tile } from './atlas'
import { lakes, rivers, site } from './layout'
import type { RiverDef } from './site'
// 3D course water and lava: rivers with their waterfalls, lakes and the open
// sea. All use atlas tiles with a per-vertex flow (tiles per second) so the
// pixel pattern slides downstream without any smooth scrolling blur. Lava
// uses the same geometry with a self-lit material.

const D = 16 / 64
export const waterMaterial = atlasMaterial({ emissive: new T.Color('#0b2b3a') })
// Glints break up the low sun's reflection on the lake and open sea.
// The atlas shader provides world position, camera and the shared water clock.
if (site.night?.direction) {
  const direction = new T.Vector3(...site.night.direction).normalize()
  const install = waterMaterial.onBeforeCompile
  waterMaterial.onBeforeCompile = function(shader, renderer) {
    install.call(this, shader, renderer)
    shader.uniforms.waterSun = {value:direction}
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 waterSun;\nuniform float pwTime;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 sight = normalize(vPwWorld - cameraPosition);
        float ripples = pwNoise(vPwWorld.xz * vec2(.15,1.15) + vec2(pwTime*.19,pwTime*.58));
        float glint = dot(normalize(sight.xz + vec2(.0001)), normalize(waterSun.xz));
        float path = smoothstep(.94,1.,glint) * smoothstep(.32,.82,ripples);
        totalEmissiveRadiance += vec3(.91,.34,.095)*path*abs(vPwNormal.y);
      `)
  }
  waterMaterial.customProgramCacheKey = () => 'sunlit-water'
}
export const lavaMaterial = atlasMaterial({ emissive: new T.Color('#2a0800') }, 0.9)

interface Vert {
  p: T.Vector3
  u: number
  v: number
}
class Water {
  pos: number[] = []
  uv: number[] = []
  cell: number[] = []
  flow: number[] = []
  quad(a: Vert, b: Vert, c: Vert, d: Vert, name: string, flow: [number, number]) {
    const [col, row] = tile(name)
    for (const v of [a, b, c, a, c, d]) {
      this.pos.push(v.p.x, v.p.y, v.p.z)
      this.uv.push(v.u, v.v)
      this.cell.push(col, row)
      this.flow.push(...flow)
    }
  }
  get empty() {
    return this.pos.length === 0
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('aTileUV', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('aTile', new T.Float32BufferAttribute(this.cell, 2))
    g.setAttribute('aFlow', new T.Float32BufferAttribute(this.flow, 2))
    g.computeVertexNormals()
    const m = new T.Mesh(g, material)
    m.userData.receiveOnly = true
    return m
  }
}

function ribbon(w: Water, points: T.Vector3[], half: (t: number) => number, speed: number, name: string) {
  const curve = new T.CatmullRomCurve3(points),
    length = curve.getLength(),
    steps = Math.ceil(length / 4)
  let prev: Vert[] | undefined
  for (let k = 0; k <= steps; k++) {
    const t = k / steps,
      p = curve.getPointAt(t),
      tan = curve.getTangentAt(t),
      right = new T.Vector3(tan.z, 0, -tan.x).normalize(),
      h = half(t),
      along = t * length
    const row = [-h, h].map((o) => ({
      p: new T.Vector3(p.x + right.x * o, p.y, p.z + right.z * o),
      u: o * D,
      v: along * D,
    }))
    if (prev) w.quad(prev[0], row[0], row[1], prev[1], name, [0, -speed])
    prev = row
  }
}

function river(w: Water, r: RiverDef) {
  const main = r.kind === 'lava' ? 'lava' : 'water',
    froth = r.kind === 'lava' ? 'lava_crust' : 'foam'
  const pts = (from: number, to: number) => r.points.slice(from, to + 1).map(([x, z, y]) => new T.Vector3(x, y, z))
  if (r.lip === undefined) {
    ribbon(w, pts(0, r.points.length - 1), (t) => r.half[1] + t * (r.half[2] - r.half[1]), r.speed[1], main)
    return
  }
  // Stream down to the lip, then the river below the fall.
  ribbon(w, pts(0, r.lip), () => r.half[0], r.speed[0], main)
  ribbon(w, pts(r.lip + 1, r.points.length - 1), (t) => r.half[1] + t * (r.half[2] - r.half[1]), r.speed[1], main)
  // Waterfall: a bulging sheet from the lip to the pool, in the frame of
  // the fall (forward f from lip to pool, side s across it).
  const [lx, lz, ly] = r.points[r.lip],
    [px, pz, py] = r.points[r.lip + 1]
  const fl = Math.hypot(px - lx, pz - lz),
    fx = (px - lx) / fl,
    fz = (pz - lz) / fl,
    sx = -fz,
    sz = fx
  const rows = 14,
    cols = 6
  const sheet: Vert[][] = []
  for (let k = 0; k <= rows; k++) {
    const t = k / rows,
      width = r.half[0] + 0.1 + 3 * t,
      y = ly + 0.6 - (ly - py) * t,
      along = fl * Math.pow(t, 0.55) + 2.4 * Math.sin(Math.PI * t) - 0.6
    const row: Vert[] = []
    for (let c = 0; c <= cols; c++) {
      const o = -width + (2 * width * c) / cols,
        bulge = Math.cos((o / width) * 1.4) * 0.8
      row.push({
        p: new T.Vector3(lx + fx * (along + bulge) - sx * o, y, lz + fz * (along + bulge) - sz * o),
        u: o * D,
        v: y * D,
      })
    }
    sheet.push(row)
  }
  for (let k = 0; k < rows; k++)
    for (let c = 0; c < cols; c++) {
      const a = sheet[k][c],
        b = sheet[k + 1][c],
        cc = sheet[k + 1][c + 1],
        d = sheet[k][c + 1]
      w.quad(a, b, cc, d, k < rows - 2 ? main : froth, [0, 1.6])
      w.quad(a, d, cc, b, main, [0, 1.6])
    }
  // Foam ring at the foot of the fall.
  const steps = 20
  for (let k = 0; k < steps; k++) {
    const a0 = (k / steps) * Math.PI * 2,
      a1 = ((k + 1) / steps) * Math.PI * 2
    const ring = (a: number, rr: number) => {
      const p = new T.Vector3(px + fx * 6 + Math.cos(a) * rr, py + 0.25, pz + fz * 6 + Math.sin(a) * rr * 0.7)
      return { p, u: p.x * D, v: -p.z * D }
    }
    w.quad(ring(a0, 2), ring(a1, 2), ring(a1, 13), ring(a0, 13), froth, [0.1, -0.4])
  }
}

/** Ellipse disc with a slow drift and a ring of foam (or crust) on the shore. */
function lakeDisc(w: Water, l: (typeof lakes)[number]) {
  const segs = 48,
    main = l.kind === 'lava' ? 'lava' : 'water',
    shore = l.kind === 'lava' ? 'lava_crust' : 'foam'
  const centre = { p: new T.Vector3(l.x, l.level, l.z), u: l.x * D, v: -l.z * D }
  for (let k = 0; k < segs; k++) {
    const e = (a: number, r: number) => {
      const p = new T.Vector3(l.x + Math.cos(a) * l.rx * r, l.level, l.z + Math.sin(a) * l.rz * r)
      return { p, u: p.x * D, v: -p.z * D }
    }
    const a0 = (k / segs) * Math.PI * 2,
      a1 = ((k + 1) / segs) * Math.PI * 2
    w.quad(centre, e(a1, 0.94), e(a0, 0.94), centre, main, [0.04, 0.02])
    w.quad(e(a0, 0.94), e(a1, 0.94), e(a1, 1.06), e(a0, 1.06), shore, [0.05, 0])
  }
}

/** Open sea: concentric rings out to the far field, gently drifting. */
function sea(w: Water, level: number, radius: number) {
  const segs = 64,
    radii = [0, 300, 700, 1300, 2000, radius * 1.4]
  for (let r = 0; r < radii.length - 1; r++)
    for (let k = 0; k < segs; k++) {
      const v = (a: number, rr: number) => {
        const p = new T.Vector3(Math.cos(a) * rr, level, Math.sin(a) * rr)
        return { p, u: p.x * D, v: -p.z * D }
      }
      const a0 = (k / segs) * Math.PI * 2,
        a1 = ((k + 1) / segs) * Math.PI * 2
      // Counter-clockwise seen from above (normal up).
      w.quad(v(a0, radii[r]), v(a1, radii[r]), v(a1, radii[r + 1]), v(a0, radii[r + 1]), 'water', [0.03, 0.05])
    }
}

export function buildWater(art: T.Object3D) {
  const water = new Water(),
    lava = new Water()
  for (const r of rivers) river(r.kind === 'lava' ? lava : water, r)
  for (const l of lakes) lakeDisc(l.kind === 'lava' ? lava : water, l)
  if (site.sea !== undefined) sea(water, site.sea, site.farRadius)
  const out: T.Mesh[] = []
  if (!water.empty) out.push(water.mesh(waterMaterial))
  if (!lava.empty) {
    const m = lava.mesh(lavaMaterial)
    // Lava is self-lit: no shadow on it.
    m.userData.noShadow = true
    out.push(m)
  }
  out.forEach((m, k) => {
    m.name = k === 0 ? 'WorldWater' : 'WorldLava'
    art.add(m)
  })
  return out
}
