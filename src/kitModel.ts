import * as T from 'three'
import { parts, slots, stock, type Part, type Slot } from './parts'
import { box, mesh } from './scenery'
import { combinePaintedParts } from './coloredMesh'
import { vehicle, type VehicleId } from './vehicles'
// Part meshes are authored on the V01 body; each car shifts them onto its own
// hood, tail and wheel positions.
interface Fit {
  engine: [number, number]
  rear: [number, number]
  wheelX: number
  wheelZ: number
  radius: number
  springX: number
  springZ: number
  /** R03 stabilizer fin height, length and base height (m, V01 frame). */
  fin: [number, number, number]
}
const anchors: Record<VehicleId, Pick<Fit, 'engine' | 'rear' | 'fin'>> = {
  V01: { engine: [0, 0], rear: [0, 0], fin: [0.46, 0.66, 0.85] },
  // The buggy's open tail is short, so full-size fins read as side walls.
  V02: { engine: [0, -0.12], rear: [0.05, 0.6], fin: [0.28, 0.42, 0.95] },
  V03: { engine: [-0.25, -2.18], rear: [-0.2, 0.75], fin: [0.46, 0.66, 0.85] },
}
function fitFor(id: VehicleId): Fit {
  const { chassis, tireWidth } = vehicle(id)
  return {
    ...anchors[id],
    wheelX: chassis.track / 2 + tireWidth / 2 + 0.018,
    wheelZ: chassis.base / 2,
    radius: chassis.radius,
    springX: chassis.track / 2 + 0.11,
    springZ: chassis.base / 2.65,
  }
}
const templates = new Map<string, T.Group>()
function attachment(part: Part, id: VehicleId) {
  let cached = templates.get(id + part)
  if (cached) return cached.clone()
  const fit = fitFor(id),
    k = fit.radius / 0.34
  cached = new T.Group()
  switch (parts[part].slot) {
    case 'engine':
      if (part === 'E02') {
        box(cached, '#9aa8a5', 0, 0.995, 1.12, 0.68, 0.18, 0.65)
        box(cached, '#293947', 0, 1.04, 1.46, 0.54, 0.095, 0.04)
        for (const x of [-0.17, 0, 0.17]) box(cached, '#d0c4ae', x, 1.04, 1.49, 0.035, 0.09, 0.02)
      } else
        for (const x of [-0.18, 0.18]) {
          mesh(cached, new T.CylinderGeometry(0.14, 0.1, 0.19, 12), '#a1aca8', x, 1.04, 1.08)
          mesh(cached, new T.CylinderGeometry(0.115, 0.115, 0.02, 12), '#31404a', x, 1.145, 1.08)
        }
      break
    case 'tires':
      for (const side of [-1, 1])
        for (const z of [-fit.wheelZ, fit.wheelZ]) {
          const ring = mesh(
            cached,
            new T.TorusGeometry(0.24 * k, part === 'T02' ? 0.02 : 0.033, 5, 20),
            part === 'T02' ? '#e8b84d' : '#765f47',
            side * fit.wheelX,
            fit.radius,
            z,
          )
          ring.rotation.y = Math.PI / 2
          if (part === 'T03')
            for (let i = 0; i < 12; i++) {
              const a = (i * Math.PI) / 6,
                lug = box(
                  cached,
                  '#333b40',
                  side * (fit.wheelX - 0.003),
                  fit.radius + 0.28 * k * Math.cos(a),
                  z + 0.28 * k * Math.sin(a),
                  0.04,
                  0.05,
                  0.064,
                )
              lug.rotation.x = a
            }
        }
      break
    case 'suspension':
      for (const side of [-1, 1]) {
        box(
          cached,
          part === 'S02' ? '#b94739' : '#c6a04d',
          side * fit.springX,
          (part === 'S02' ? 0.26 : 0.39) * k,
          0,
          0.15,
          0.1,
          1.78 * fit.springZ,
        )
      }
      break
    case 'rear':
      for (const x of [-0.56, 0.56]) {
        if (part === 'R02') {
          mesh(
            cached,
            new T.CylinderGeometry(0.15, 0.17, 0.68, 12),
            '#4d6770',
            x,
            0.74,
            -1.93,
          ).rotation.x = Math.PI / 2
          mesh(
            cached,
            new T.CylinderGeometry(0.14, 0.14, 0.07, 12),
            '#d99b46',
            x,
            0.74,
            -2.27,
          ).rotation.x = Math.PI / 2
        } else {
          // Fins keep the V01 tail edge (z -2.16).
          const [h, l, base] = fit.fin
          box(cached, '#417c7a', x, base + h / 2, -2.16 + l / 2, 0.075, h, l).rotation.x = -0.17
        }
      }
  }
  // Engine and rear parts were authored on the V01 hood and tail.
  const slot = parts[part].slot
  if (slot === 'engine') cached.position.set(0, fit.engine[0], fit.engine[1])
  if (slot === 'rear') cached.position.set(0, fit.rear[0], fit.rear[1])
  combinePaintedParts(cached)
  const placed = new T.Group()
  placed.add(cached)
  templates.set(id + part, placed)
  return placed.clone()
}
export function vehicleKit(root: T.Group, vehicleId: VehicleId = 'V01') {
  const ids = stock(),
    attached: Partial<Record<Slot, T.Group>> = {}
  return (kit: ReturnType<typeof stock>) => {
    for (const slot of slots) {
      const id = kit[slot]
      if (ids[slot] === id) continue
      const old = attached[slot]
      if (old) root.remove(old)
      if (!id.endsWith('01')) {
        const item = attachment(id, vehicleId)
        root.add(item)
        attached[slot] = item
      } else delete attached[slot]
      ids[slot] = id
    }
  }
}
