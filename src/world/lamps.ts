import * as T from 'three'
import { heading, line, nearby, pitEntry, pitExit, trackPoint } from '../track'
import { bridgeSpan, inSpan, pads, roadSurface, tunnelSpan } from './layout'
import { lightPools, placeMany, type DressContext } from './setpieces'
import { lampHeads } from './nightProfile'

interface Source {
  x: number
  z: number
  height: number
}
export function lampHaze(ctx: DressContext, pools: Source[], beams = true) {
  if (beams) {
    const mist = new T.InstancedMesh(
      new T.CylinderGeometry(0.38, 5.4, 7.2, 16, 1, true).translate(0, -3.6, 0),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: `varying float power;
          void main(){
            vec4 p = modelViewMatrix * instanceMatrix * vec4(position,1.);
            vec3 ray = normalize(p.xyz);
            float facing = max(0.,dot(normalize(normalMatrix * normal),-ray));
            power = facing * pow(uv.y,2.) * (1.-smoothstep(60.,260.,-p.z));
            gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: `varying float power;
          void main(){ gl_FragColor=vec4(1.,.66,.27,.38*power); }`,
      }),
      pools.length,
    )
    pools.forEach((p, k) =>
      mist.setMatrixAt(k, new T.Matrix4().makeTranslation(p.x, p.height, p.z)),
    )
    mist.userData.noShadow = true
    ctx.art.add(mist)
  }
  // Small lens halos, depth tested so they disappear behind the cliff.
  const halos = new T.Points(
    new T.BufferGeometry().setFromPoints(pools.map((p) => new T.Vector3(p.x, p.height, p.z))),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying float fade;
          void main(){
            vec4 p = modelViewMatrix * vec4(position,1.);
            fade = 1.-smoothstep(65.,245.,-p.z);
            gl_PointSize = clamp(3100./max(1.,-p.z),2.,110.);
            gl_Position = projectionMatrix * p;
            gl_Position.z -= .00025*gl_Position.w;
          }`,
      fragmentShader: `varying float fade;
          void main(){
            float w = max(0.,1.-length(gl_PointCoord-.5)*2.);
            gl_FragColor=vec4(1.,.68,.28,fade*w*w*.47);
          }`,
    }),
  )
  ctx.art.add(halos)
}

// Keep light sources in sync with the ceiling fixtures, including road grade.
export function tunnelLights(ctx: DressContext, lamps: T.Vector3[]) {
  const pools = lamps.map(({ x, y, z }) => ({ x, z, height: y - 0.13, r: 11, warm: 1 }))
  lightPools(ctx, pools, 0.18)
  lampHaze(ctx, pools)
}

export function roadsideLights(ctx: DressContext, fire: boolean) {
  const items: [string, number, number, number][] = []
  const pools = []
  const n = line.length
  const interval = fire ? 4 : 5
  for (let i = 3; i < n; i += interval) {
    if (
      inSpan(i, [bridgeSpan[0] - 1, bridgeSpan[1] + 1]) ||
      inSpan(i, [tunnelSpan[0] - 2, tunnelSpan[1] + 2])
    )
      continue
    if (fire && (Math.abs(i - 24) < 2 || Math.abs(i - 185) < 2)) continue
    const turn = Math.sin(heading((i + 2) % n) - heading((i + n - 2) % n))
    const side = inSpan(i, [pitEntry - 2, pitExit + 1])
      ? 1
      : Math.abs(turn) > 0.24
        ? -Math.sign(turn)
        : i % (2 * interval) === 3
          ? 1
          : -1
    const offset = side * (fire ? 13.4 : 12.6)
    const foot = trackPoint(i, offset)
    const src = trackPoint(i, fire ? offset : offset - side * 2.8)
    const { x, z } = foot
    if (nearby(x, z).distance < 12 || pads.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 1))
      continue
    const ground = ctx.ground(x, z)
    if (Math.abs(ground - roadSurface(i, offset)) > 2.5) continue
    items.push([fire ? 'sun_brazier' : 'fir_lantern', x, z, Math.atan2(src.x - x, src.z - z)])
    const height = ground + (fire ? 5.4 : 5.9)
    pools.push({ x: src.x, z: src.z, r: fire ? 15 : 13, warm: fire ? 2 : 1, height })
    if (fire) lampHeads.push(new T.Vector3(x, height, z))
  }
  placeMany(ctx, items)
  const lit = lightPools(ctx, pools, fire ? 0.3 : 0.15)
  lampHaze(ctx, pools, !fire)
  if (fire) return flameJets(ctx.art, pools, lit?.material as T.MeshBasicMaterial | undefined)
}

// Camera-facing sheets: tapered core, brighter at the mouth, wisp moving
// independently at each pedestal. All fires share one draw and one clock.
function flameJets(art: T.Group, sources: Source[], glow?: T.MeshBasicMaterial) {
  const clock = { value: 0 }
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(4, 4),
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `uniform float clock;
    varying vec2 fireUv;
    varying float phase;
    void main(){
      vec4 centre = modelViewMatrix * instanceMatrix[3];
      phase = clock*5.+instanceMatrix[3].x;
      fireUv = uv;
      centre.x += position.x;
      centre.y += (position.y+2.)*(.8+.11*sin(phase)+.07*sin(phase*2.6));
      gl_Position = projectionMatrix*centre;
    }`,
      fragmentShader: `varying vec2 fireUv;
    varying float phase;
    void main(){
      float h=fireUv.y;
      float x=fireUv.x-.5+.085*h*sin(phase-6.*h)+.035*sin(phase*1.6-11.*h);
      float heat=1.-h-abs(x)*2.6;
      gl_FragColor=vec4(1.,.13+max(heat,0.)*.83,.045,smoothstep(0.,.4,heat));
    }`,
    }),
    sources.length,
  )
  sources.forEach((p, i) =>
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, p.height - 0.6, p.z)),
  )
  mesh.userData.noShadow = true
  mesh.name = 'BrazierFlames'
  art.add(mesh)
  // Fire light breathes with the flames instead of sitting still like a
  // sodium lamp: two slow waves and a quick flutter, never below 70 %.
  const base = glow?.opacity ?? 0
  return (dt: number) => {
    clock.value += dt
    if (glow) {
      const t = clock.value
      glow.opacity = base * (0.85 + 0.09 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 13.1 + 1.7) + 0.04 * Math.sin(t * 23.9))
    }
  }
}
