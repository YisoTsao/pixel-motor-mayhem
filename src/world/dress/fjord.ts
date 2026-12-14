import * as T from 'three'
import { lampHaze } from '../lamps'
import { finishIndex, heading, line, nearby, trackPoint } from '../../track'
import { buildings, pads } from '../layout'
import { seeded } from '../noise'
import {
  gantry,
  place,
  type DressContext,
  hairpinBoards,
  lightPools,
  placeMany,
} from '../setpieces'
import { kitMesh, type Placement } from '../kit'
import type { Dress } from './types'

const liftEnds = [-173, 17]
function cableway(ctx: DressContext) {
  const supports = liftEnds.map((z) => place(ctx, 'lift_mast', 105, z))
  const cars = [-1, 1].map((side) => {
    const cable = new T.QuadraticBezierCurve3(
      ...([0, 0.5, 1].map((t) => {
        const point = supports[0].position.clone().lerp(supports[1].position, t)
        point.x += side * 4
        point.y += t === 0.5 ? 19 : 24
        return point
      }) as [T.Vector3, T.Vector3, T.Vector3]),
    )
    const wire = new T.Mesh(
      new T.TubeGeometry(cable, 24, 0.095, 5),
      new T.MeshBasicMaterial({ color: '#152034' }),
    )
    const cabin = kitMesh('gondola')
    ctx.art.add(wire, cabin)
    return { side, cable, cabin }
  })
  let phase = 0.85
  return (dt: number) => {
    phase += dt * 0.146
    for (const { side, cable, cabin } of cars)
      cable.getPoint(0.5 + side * 0.47 * Math.sin(phase), cabin.position)
  }
}

export const fjordDress: Dress = {
  railKind: () => 'steel',
  landmarks(ctx) {
    const moveCars = cableway(ctx)
    gantry(ctx.art, 'steel')
    gantry(ctx.art, 'steel', finishIndex)
    hairpinBoards(ctx.art)
    placeMany(
      ctx,
      buildings.map(([name, x, z, yaw]) => [name, x, z, yaw]),
    )
    const poles: [string, number, number, number][] = []
    const pools = []
    const n = line.length
    for (let k = -14; k <= finishIndex + 18; k += 5) {
      const i = (k + n) % n
      const bend = Math.sin(heading((i + 2) % n) - heading((i + n - 2) % n))
      const side = Math.abs(bend) > 0.24 ? -Math.sign(bend) : k % 10 === 1 ? 1 : -1
      const p = trackPoint(i, side * 12.3)
      const h = trackPoint(i, side * 8.5)
      poles.push(['swan_lamp', p.x, p.z, Math.atan2(h.x - p.x, h.z - p.z)])
      pools.push({ x: h.x, z: h.z, r: 13, warm: 1, height: ctx.ground(p.x, p.z) + 6.45 })
    }
    placeMany(ctx, poles)
    lightPools(ctx, pools, 0.2)
    lampHaze(ctx, pools)
    // Twin sweeping beams from the lantern room. Feather both the edges
    // and the reach, leaving the distant shore in darkness.
    const tower = buildings.find(([name]) => name === 'north_light')!
    const beacon = new T.Group()
    beacon.position.set(tower[1], ctx.ground(tower[1], tower[2]) + 25, tower[2])
    const lens = new T.CylinderGeometry(10, 1.3, 180, 24, 1, true)
    lens.translate(0, 90, 0)
    const haze = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying float reach;
        varying float edge;
        void main(){
          vec4 p = modelViewMatrix * vec4(position,1.);
          edge = abs(dot(normalize(normalMatrix * normal),normalize(p.xyz)));
          reach = uv.y;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `varying float reach;
        varying float edge;
        void main(){ gl_FragColor=vec4(1.,.84,.55,.34*edge*pow(1.-reach,2.)); }`,
    })
    for (const sign of [-1, 1]) {
      const shaft = new T.Mesh(lens, haze)
      shaft.rotation.z = (sign * Math.PI) / 2
      shaft.userData.noShadow = true
      beacon.add(shaft)
    }
    ctx.art.add(beacon)
    return (dt) => {
      moveCars(dt)
      beacon.rotation.y += dt * 0.42
    }
  },
  scatter({ ground }) {
    const rng = seeded(15031)
    const list: Placement[] = []
    for (let k = 0; k < 4300; k++) {
      const x = rng() * 1120 - 560,
        z = rng() * 810 - 500
      const { distance, index } = nearby(x, z)
      if (Math.abs(x - 105) < 11 && z > liftEnds[0] - 8 && z < liftEnds[1] + 8) continue
      if (distance < 17 || pads.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 5)) continue
      const y = ground(x, z)
      if (y < 3 || (z > 210 && x > 0)) continue
      const rock = rng() < 0.18
      // Keep valley-facing sight lines open on the exposed switchbacks.
      if (!rock && z > line[index].z && x > -100 && distance < 70) continue
      list.push({
        name: rock ? 'rock_gneiss' : 'pine_frost',
        x,
        y: y - 0.25,
        z,
        yaw: rng() * 6.28,
        scale: 0.55 + 0.74 * rng(),
      })
    }
    return list
  },
}
