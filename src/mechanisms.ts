// Circuit mechanisms (2026-12-05, MAP_PLAN §2): one timed closure on the main
// road of every M04–M10 circuit and an always-open shortcut, sharing the
// Crossing cycle of M02/M03 (warning → barriers → act → open). Visual only
// here; the barrier colliders and the timeline live in crossing.ts.
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Crossing, type CrossingTiming } from './crossing'
import { box, mesh, ribbon } from './scenery'
import { plane } from './props'
import { combinePaintedParts } from './coloredMesh'
import { crossing, feature, heading, line, trackPoint, type MechanismKind } from './track'

export const mechanismTiming: CrossingTiming = { open: 22, warning: 3, rise: 2, hold: 4, offset: 5 }
/** HUD lines: [warning, closed, where the shortcut is]. */
export const mechanismText: Record<MechanismKind, [string, string, string]> = {
  tram: ['Tram crossing', 'Tram passing', 'alley cut ahead'],
  snowgate: ['Snow gate closing', 'Snow gate shut', 'ice lake shortcut ahead'],
  lava: ['Lava surge', 'Lava on the road', 'jungle trail ahead'],
  plane: ['Plane taxiing', 'Plane crossing', 'service road ahead'],
  coaster: ['Coaster crossing', 'Coaster passing', 'boardwalk cut ahead'],
  logtruck: ['Log truck crossing', 'Log truck passing', 'forest trail ahead'],
  shutter: ['Factory gate closing', 'Factory gate shut', 'yard road ahead'],
}
const shortcutColor: Record<MechanismKind, string> = {
  tram: '#8f8477',
  snowgate: '#cfe9f5',
  lava: '#8a6a48',
  plane: '#a39a86',
  coaster: '#b98a5a',
  logtruck: '#9a7448',
  shutter: '#9a958c',
}

/** Builds the shortcut, the barriers and the moving set piece; returns the live crossing. */
export function circuitMechanism(scene: T.Scene, art: T.Group, world: R.World) {
  if (!crossing || !feature) return undefined
  const kind = feature.kind,
    layout = crossing
  // Shortcut paving with cream edge posts every 12 m (static, batched).
  ribbon(art, layout.bypass, 8.4, shortcutColor[kind], 0.05)
  ribbon(art, layout.bypass, 9.4, kind === 'snowgate' ? '#e8f4fb' : '#6f6656', 0.03)
  for (let m = 6, total = pathTotal(layout.bypass); m < total - 6; m += 12)
    for (const side of [-1, 1]) {
      const p = along(layout.bypass, m),
        q = along(layout.bypass, m + 1),
        a = Math.atan2(q.x - p.x, q.z - p.z)
      box(art, m % 24 < 12 ? '#f5e6c8' : '#d94b3d', p.x + Math.cos(a) * side * 5.4, 0.5, p.z - Math.sin(a) * side * 5.4, 0.25, 1, 0.25)
    }
  // Arrow board at the fork pointing into the shortcut.
  const fork = trackPoint(layout.fork + 2, -9.8)
  const sign = new T.Group()
  sign.position.set(fork.x, 0, fork.z)
  sign.rotation.y = heading(layout.fork) + Math.PI
  art.add(sign)
  box(sign, '#59636b', 0, 1.1, 0, 0.16, 2.2, 0.16)
  box(sign, '#263447', 0, 2.4, 0, 3, 0.9, 0.1)
  for (let k = 0; k < 3; k++) box(sign, '#e8b84d', -0.8 + k * 0.8, 2.4, 0.07, 0.45, 0.45, 0.04).rotation.z = Math.PI / 4
  const [first, last] = layout.span
  const mid = Math.round((first + last) / 2),
    centre = line[mid],
    a = heading(mid),
    across = new T.Vector3(Math.cos(a), 0, -Math.sin(a))
  // Signal posts with lamps outside both shoulders at each barrier.
  const lamps: T.Mesh[] = []
  const lampOn = new T.MeshBasicMaterial({ color: '#ff4a32' }),
    lampOff = new T.MeshBasicMaterial({ color: '#4a2a26' })
  const live = new T.Group()
  live.name = 'mechanism'
  scene.add(live)
  const booms: T.Group[] = []
  for (const i of [first - 1, last + 1])
    for (const side of [-1, 1]) {
      const p = trackPoint(i, side * 9.6)
      box(art, '#2f343b', p.x, 1.6, p.z, 0.25, 3.2, 0.25)
      const lamp = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 0.5), lampOff)
      lamp.position.set(p.x, 3.3, p.z)
      live.add(lamp)
      lamps.push(lamp)
      // Striped boom pivoting at the post, lying across its half of the road.
      const boom = new T.Group()
      boom.position.set(p.x, 1.1, p.z)
      boom.rotation.y = a + (side > 0 ? Math.PI : 0)
      live.add(boom)
      for (let k = 0; k < 6; k++) {
        const seg = new T.Mesh(new T.BoxGeometry(1.5, 0.22, 0.22), new T.MeshLambertMaterial({ color: k % 2 ? '#f5e6c8' : '#d94b3d' }))
        seg.position.x = 0.75 + k * 1.5
        boom.add(seg)
      }
      combinePaintedParts(boom)
      booms.push(boom)
    }
  // The moving set piece.
  const actor = new T.Group()
  live.add(actor)
  const panels: T.Object3D[] = []
  const crosser = kind === 'tram' || kind === 'plane' || kind === 'coaster' || kind === 'logtruck'
  if (crosser) {
    // Rails or a painted lane across the road where the actor runs.
    for (const off of [-0.8, 0.8]) {
      const r = centre.clone().addScaledVector(new T.Vector3(Math.sin(a), 0, Math.cos(a)), off)
      box(art, kind === 'plane' ? '#e8b84d' : '#3a3d42', r.x, 0.075, r.z, 40, 0.03, kind === 'plane' ? 0.3 : 0.18).rotation.y = a
    }
    actor.rotation.y = a + Math.PI / 2
    if (kind === 'tram')
      for (let k = 0; k < 3; k++) {
        const car = new T.Group()
        car.position.z = (1 - k) * 9.4
        actor.add(car)
        box(car, '#f5e6c8', 0, 1.9, 0, 2.6, 2.8, 9)
        box(car, '#419e9b', 0, 0.8, 0, 2.7, 0.6, 9.1)
        box(car, '#d94b3d', 0, 3.4, 0, 2.4, 0.2, 8.6)
        for (let w = 0; w < 4; w++) for (const sx of [-1.31, 1.31]) box(car, '#7fb6c4', sx, 2.3, -3 + w * 2, 0.04, 1, 1.4)
      }
    else if (kind === 'plane') plane(actor, '#f5f1e6', '#d94b3d')
    else if (kind === 'coaster')
      for (let k = 0; k < 4; k++) {
        const car = new T.Group()
        car.position.z = (1.5 - k) * 2.8
        actor.add(car)
        box(car, k % 2 ? '#e8b84d' : '#d94b3d', 0, 0.9, 0, 1.9, 1, 2.5)
        box(car, '#263447', 0, 1.55, 0.3, 1.6, 0.3, 0.6)
        box(car, '#f5e6c8', 0, 1.7, -0.6, 0.8, 0.5, 0.2)
      }
    else {
      box(actor, '#d94b3d', 0, 1.6, 4.5, 2.6, 2.4, 2.6)
      box(actor, '#7fb6c4', 0, 2.2, 5.85, 2.2, 0.9, 0.05)
      box(actor, '#2f343b', 0, 0.8, -2, 2.4, 0.4, 11)
      for (let k = 0; k < 6; k++)
        mesh(actor, new T.CylinderGeometry(0.42, 0.42, 10, 8), k % 2 ? '#8a5a3a' : '#a0703e', (k % 3) * 0.85 - 0.85, 1.45 + Math.floor(k / 3) * 0.8, -2).rotation.x = Math.PI / 2
    }
  } else if (kind === 'lava') {
    // Lava that wells up across the closed stretch, between dark rock lips.
    const flow = new T.Mesh(new T.BoxGeometry(24, 1, 6), new T.MeshBasicMaterial({ color: '#ff7a3a' }))
    flow.position.copy(centre)
    flow.rotation.y = a + Math.PI / 2
    actor.add(flow)
    panels.push(flow)
    for (const side of [-1, 1]) {
      const lip = centre.clone().addScaledVector(across, side * 13)
      box(art, '#3f3a3c', lip.x, 1.2, lip.z, 4, 2.4, 7).rotation.y = a
    }
  } else {
    // Snow gate or factory shutter: a frame over the road at each barrier,
    // with a door that rolls down while the stretch is shut.
    for (const i of [first, last]) {
      const p = line[i],
        h = heading(i)
      const frame = new T.Group()
      frame.position.set(p.x, 0, p.z)
      frame.rotation.y = h
      art.add(frame)
      const post = kind === 'shutter' ? '#59636b' : '#8a5a3a'
      for (const x of [-9.4, 9.4]) {
        box(frame, post, x, 3.8, 0, 0.9, 7.6, 0.9)
        const q = trackPoint(i, x)
        world.createCollider(R.ColliderDesc.cuboid(0.45, 3.8, 0.45).setTranslation(q.x, 3.8, q.z).setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }))
      }
      box(frame, kind === 'shutter' ? '#e8b84d' : '#f4f6fb', 0, 8, 0, 20, 1, 1.2)
      if (kind === 'shutter') for (let k = 0; k < 8; k++) box(frame, k % 2 ? '#263447' : '#e8b84d', -8.75 + k * 2.5, 8, 0.62, 2.5, 0.9, 0.05)
      const door = new T.Group()
      door.position.set(p.x, 0, p.z)
      door.rotation.y = h
      live.add(door)
      for (let k = 0; k < 7; k++)
        box(door, kind === 'shutter' ? (k % 2 ? '#8d989c' : '#a8b1b0') : k % 2 ? '#8a5a3a' : '#a0703e', 0, 0.5 + k, 0, 18, 0.95, 0.3)
      combinePaintedParts(door)
      panels.push(door)
    }
  }
  // One draw call for the moving set piece (lava keeps its unlit glow).
  if (crosser) {
    const pose = actor.rotation.y
    actor.rotation.y = 0
    combinePaintedParts(actor)
    actor.rotation.y = pose
  }
  const c = new Crossing(world, layout, mechanismTiming, (c) => {
    const blink = c.phase !== 'open' && Math.floor(c.t * 3) % 2 === 0
    lamps.forEach((l, k) => (l.material = blink === (k % 2 === 0) && c.phase !== 'open' ? lampOn : lampOff))
    for (const boom of booms) boom.rotation.z = (1 - c.boom) * 1.35
    if (crosser) {
      actor.visible = c.phase === 'closed'
      actor.position.copy(centre).addScaledVector(across, -70 + 140 * c.progress)
    } else if (kind === 'lava') {
      panels[0].scale.y = 0.05 + c.raise * 1.4
      panels[0].position.y = c.raise * 0.7
      actor.visible = c.phase === 'closed'
    } else for (const door of panels) door.position.y = 7.5 * (1 - c.raise)
  })
  return c
}

function pathTotal(points: readonly T.Vector3[]) {
  let total = 0
  for (let i = 1; i < points.length; i++) total += points[i].distanceTo(points[i - 1])
  return total
}
function along(points: readonly T.Vector3[], metres: number) {
  for (let i = 0; i < points.length - 1; i++) {
    const len = points[i].distanceTo(points[i + 1])
    if (metres <= len) return points[i].clone().lerp(points[i + 1], metres / len)
    metres -= len
  }
  return points[points.length - 1].clone()
}
