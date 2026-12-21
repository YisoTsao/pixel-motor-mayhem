import * as T from 'three'
import { elevation, heading, line, trackPoint } from '../../track'
import { lampHaze, roadsideLights, tunnelLights } from '../lamps'
import { kitMesh, type Placement } from '../kit'
import { bridgeSpan, buildings, inSpan, riverAt, sectionAt, tunnelSpan, waterLake } from '../layout'
import { fbm, seeded } from '../noise'
import { coast, crater, summit, templeAt } from '../sites/caldera'
import { lightPools, gantry, grandstand, hairpinBoards, massif, place, placeBridge, placeMany, tunnel, type DressContext } from '../setpieces'
import { clearOfPads, tinter } from './pinewood'
import type { Dress, ScatterContext } from './types'
import { Eruption } from '../eruption'
// M13 Emberfall Caldera dressing (reference poster): the beach village with
// its pier and umbrellas, cliff watchtowers, the rope bridge over the lava
// canyon, steam vents in the crater, the smoke plume on the summit, the
// temple ruins with banners and torches and the stone Lava Tunnel portal.
// Twelve tree species (ENVIRONMENT_ASSET_SPEC §9): palms on the coast,
// rainforest in the lowlands, charred trees and crystals by the lava.

export const calderaDress: Dress = {
  railKind: (i) => {
    if (inSpan(i, [tunnelSpan[0] - 3, tunnelSpan[1] + 3])) return 'concrete'
    if (inSpan(i, [bridgeSpan[0] - 2, bridgeSpan[1] + 2])) return 'wood'
    const id = sectionAt(i).id
    return id === 3 || id === 5 ? 'steel' : 'wood'
  },
  landmarks(ctx) {
    placeMany(ctx, buildings.map(([name, x, z, yaw]) => [name, x, z, yaw]))
    // Smoke plume over the summit crater, steam vents in the rim crater.
    const plume = place(ctx, 'plume', summit.x, summit.z, 0.4, 0)
    plume.position.y = summit.h - 40
    plume.scale.setScalar(1.4)
    plume.userData.receiveOnly = true
    for (const [a, r] of [
      [0.3, 52],
      [1.5, 58],
      [2.6, 50],
      [3.9, 56],
      [5.1, 60],
    ])
      place(ctx, 'vent', crater.x + Math.cos(a) * r, crater.z + Math.sin(a) * r, a, 0.6)
    const bridge = placeBridge(ctx.art, 'bridge_rope', 100)
    // The deck curves away from the straight span at the exit. Spread the rope supports clear of both kerbs.
    bridge.scale.z = 1.45
    const sparks = canyonLights(ctx, bridge)
    tunnelLights(ctx, tunnel(ctx.art, 'tunnel_portal_stone', ['basalt', 'lava_crust']))
    const flames = roadsideLights(ctx, true)
    for (const i of [24,185]) {
      const gate = kitMesh('sun_gate')
      gate.position.copy(line[i]).setY(elevation[i])
      gate.rotation.y = heading(i) + Math.PI
      ctx.art.add(gate)
    }
    // Temple approach: banners and torches.
    for (const k of [-1, 1]) {
      place(ctx, 'banner', templeAt[0] + k * 14, templeAt[1] + 34, 0)
      place(ctx, 'torch', templeAt[0] + k * 8, templeAt[1] + 30, 0)
    }
    // Start: banners along the village side, piers and umbrellas on the beach.
    for (let x = -260; x <= 140; x += 50) place(ctx, 'banner', x, 336, 0)
    for (const x of [-180, -10]) {
      const p = place(ctx, 'pier', x, 418, -Math.PI / 2, 0)
      p.position.y = 0.9
    }
    placeMany(
      ctx,
      [-300, -270, -230, -90, -60, 40, 80, 120, 160].map((x, k) => ['umbrella', x, 400 + (k % 3) * 6, k] as [string, number, number, number]),
    )
    // Sea stacks offshore.
    massif(ctx, 'island_stack', -760, 120, 0.3, 0.6, 12)
    massif(ctx, 'island_stack', 720, -180, 1.4, 0.8, 12)
    massif(ctx, 'island_stack', 260, 620, 2.2, 0.7, 12)
    massif(ctx, 'island_stack', -520, 560, 0.9, 0.5, 12)
    gantry(ctx.art, 'checker')
    grandstand(ctx.art, ctx.ground, 'thatch')
    hairpinBoards(ctx.art)
    // Eruptions (2026-12-11): the summit throws lava bombs and an ash column
    // over the island; the crater the road climbs to boils with a smaller
    // fountain out of its lava lake.
    const eruption = new Eruption([
      { x: summit.x, y: ctx.ground(summit.x, summit.z) + 4, z: summit.z, power: 46, spread: 11, bomb: 4.5, puff: 22, every: 7 },
      { x: crater.x, y: crater.lake + 0.5, z: crater.z, power: 22, spread: 5, bomb: 2.2, puff: 5, every: 5 },
    ])
    ctx.art.add(eruption.group)
    return (seconds: number) => {
      sparks(seconds)
      eruption.update(seconds)
      flames?.(seconds)
    }
  },
  scatter({ terrain, ground }: ScatterContext) {
    const rand = seeded(1301),
      tint = tinter(rand)
    const out: Placement[] = []
    const pick = (names: string[]) => names[Math.floor(rand() * names.length)]
    for (let x = -740; x <= 700; x += 8)
      for (let z = -880; z <= 560; z += 8) {
        const px = x + (rand() - 0.5) * 6,
          pz = z + (rand() - 0.5) * 6
        const d = terrain.roadDistance(px, pz)
        const shore = coast(px, pz)
        if (d < 16 || shore > -12) continue
        const y = ground(px, pz)
        if (y < 3.2 || terrain.slope(px, pz) > 0.42 || !clearOfPads(px, pz, 6)) continue
        const lava = riverAt(px, pz, 'lava')
        if (lava.distance < 30 || riverAt(px, pz, 'water').distance < 16 || waterLake(px, pz) < 1.5) continue
        if (Math.hypot(px - crater.x, pz - crater.z) < crater.r + 18) continue
        const toSummit = Math.hypot(px - summit.x, pz - summit.z)
        const grove = fbm(px / 70, pz / 70, 59)
        // 2026-12-11: a stony volcanic island, not a rainforest; trees are
        // sparse groves, palms keep the coast.
        let density = (0.22 + Math.max(0, grove + 0.1) * 1.4) * (shore > -70 ? 0.8 : 0.22)
        // Rainforest thins out up the volcano; only charred trees on the ash.
        const high = y > 78 || toSummit < 300
        if (high) density *= 0.18
        else density *= 1 - Math.max(0, (y - 45) / 40) * 0.6
        if (d > 260) density *= 0.55
        // The beach village keeps its open sand.
        if (pz > 280 && px > -320 && px < 200) density *= 0.2
        if (rand() > density) continue
        const nearLava = lava.distance < 70 || waterLake(px, pz, 'lava') < 2.2
        const name = high || nearLava
          ? pick(['tree_dead', 'tree_dead', 'tree_fern', 'tree_dead'])
          : shore > -70
            ? pick(['palm_coconut', 'palm_coconut', 'palm_fan', 'tree_pandanus'])
            : y > 45
              ? pick(['tree_fern', 'tree_kapok', 'tree_mango', 'palm_royal', 'tree_dead', 'tree_bamboo'])
              : pick(['tree_kapok', 'tree_mango', 'tree_banana', 'tree_bamboo', 'tree_fern', 'tree_flame', 'tree_frangipani',
                  'palm_royal', 'palm_coconut', 'tree_mango', 'tree_kapok', 'tree_fern'])
        out.push({ name, x: px, y: y - 0.2, z: pz, yaw: rand() * 6.28, scale: 0.8 + rand() * 0.45, tint: tint() })
      }
    // Palms along the start straight and the beach.
    for (let x = -360; x < 300; x += 13)
      for (const z of [330 + rand() * 8, 392 + rand() * 14]) {
        if (coast(x, z) > -8 || terrain.roadDistance(x, z) < 16 || !clearOfPads(x, z, 3)) continue
        out.push({ name: rand() < 0.7 ? 'palm_coconut' : 'palm_fan', x, y: ground(x, z) - 0.2, z, yaw: rand() * 6.28, scale: 0.9 + rand() * 0.3, tint: tint() })
      }
    // Ferns and flowering shrubs along the road, ash rocks higher up.
    for (let k = 0; k < 800; k++) {
      const i = Math.floor(rand() * line.length),
        side = rand() < 0.5 ? -1 : 1,
        p = trackPoint(i, side * (14 + rand() * 26))
      const y = ground(p.x, p.z)
      if (terrain.roadDistance(p.x, p.z) < 13.5 || terrain.slope(p.x, p.z) > 0.25 || y < 3.2) continue
      if (!clearOfPads(p.x, p.z, 2) || riverAt(p.x, p.z).distance < 24 || waterLake(p.x, p.z) < 1.4) continue
      const names = y > 60 ? ['rock_ash', 'rock_lava', 'rock_lava', 'crystal_red'] : ['rock_slab', 'rock_lava', 'basalt_cluster', 'fern_small', 'shrub_tropical']
      out.push({ name: pick(names), x: p.x, y: y - 0.1, z: p.z, yaw: rand() * 6.28, scale: 0.8 + rand() * 0.6, tint: tint() })
    }
    // Rocks: basalt and obsidian by the lava, crystals, boulders on the cone
    // and the shore.
    let rocks = 0
    for (let k = 0; k < 16000 && rocks < 1300; k++) {
      const x = -700 + rand() * 1380,
        z = -880 + rand() * 1400
      const d = terrain.roadDistance(x, z),
        y = ground(x, z),
        s = terrain.slope(x, z),
        lava = riverAt(x, z, 'lava')
      if (d < 14 || !clearOfPads(x, z, 4) || waterLake(x, z) < 1.15 || coast(x, z) > 4) continue
      if (lava.distance < 10) continue
      const lavaSide = lava.distance < 45 || waterLake(x, z, 'lava') < 1.7
      const cone = y > 70
      // Open stony ground carries rocks too, more of them near the road
      // where they are seen.
      const open = rand() < (d < 80 ? 0.55 : 0.22)
      if (!(s > 0.3 || lavaSide || (cone && rand() < 0.5) || (y < 3 && rand() < 0.3) || open)) continue
      const names = lavaSide
        ? ['rock_obsidian', 'rock_lava', 'basalt_cluster', 'crystal_red']
        : cone
          ? ['rock_lava', 'rock_lava_big', 'rock_ash', 'basalt_cluster', 'rock_slab', 'crystal_red']
          : ['rock_lava', 'rock_lava_big', 'rock_slab', 'basalt_cluster']
      out.push({ name: pick(names), x, y: y - 0.25, z, yaw: rand() * 6.28, scale: 1 + rand() * 1.4 })
      rocks++
    }
    // Reserve the pier footprints of the two arches.
    const feet = [24, 185].flatMap(i => [-14, 14].map(o => trackPoint(i, o)))
    return out.filter(p => feet.every(f => Math.hypot(f.x-p.x, f.z-p.z) > 6))
  },
}

// The deck can tilt and stretch. Use the Blender bridge's local frame for
// both the hanging lamps and the rising embers on the canyon sides.
function canyonLights(ctx: DressContext, bridge: T.Object3D) {
  bridge.updateMatrix()
  const lamps = []
  for (const z of [-12.6,12.6]) {
    for(let k=1;k<20;k+=2) {
      const y = 15.2 - 13.8*(1-(k/10-1)**2) - .35
      const head = new T.Vector3(k*5-50,y,z).applyMatrix4(bridge.matrix)
      lamps.push({x:head.x,height:head.y,z:head.z})
    }
  }
  lampHaze(ctx,lamps,false)
  // Warm reflected light rises at the edges of the deck.
  const pools = []
  for(let i=bridgeSpan[0]; i<=bridgeSpan[1];i+=2)
    for(const side of [-1,1]){
      const p = trackPoint(i,side*9)
      pools.push({x:p.x,z:p.z,r:14,warm:2})
    }
  lightPools(ctx,pools,.23)
  const rand = seeded(117)
  const points = Array.from({length:220}, (_,i)=> new T.Vector3(
    rand()*86-43,rand(),(i%2 ? 1 : -1)*(13+rand()*6)
  ))
  const clock = {value:0}
  const geometry = new T.BufferGeometry().setFromPoints(points)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(),60)
  const motes = new T.Points(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{clock},
    vertexShader:`uniform float clock;
      varying float age;
      void main(){
        age=fract(position.y + clock*(.16+.06*sin(position.x)));
        vec3 p=vec3(position.x+1.8*sin(position.z+age*6.),age*22.-4.,position.z);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp(340./max(1.,-eye.z),1.,9.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying float age;
      void main(){
        float alpha=(1.-smoothstep(.15,.5,length(gl_PointCoord-.5)))*(1.-age*age)*smoothstep(0.,.12,age);
        gl_FragColor=vec4(1.,.59-.5*age,.042,alpha);
      }`,
  }))
  motes.name='CanyonEmbers'
  bridge.add(motes)
  return (dt:number)=>{clock.value+=dt}
}
