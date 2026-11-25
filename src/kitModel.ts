import * as T from 'three'
import { parts, slots, stock, type Part, type Slot } from './parts'
import { box, mesh } from './scenery'
import { combinePaintedParts } from './coloredMesh'
const templates = new Map<Part, T.Group>()
function attachment(part: Part) {
  let cached = templates.get(part)
  if (cached) return cached.clone()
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
        for (const z of [-1.325, 1.325]) {
          const ring = mesh(
            cached,
            new T.TorusGeometry(0.24, part === 'T02' ? 0.02 : 0.033, 5, 20),
            part === 'T02' ? '#e8b84d' : '#765f47',
            side * 0.973,
            0.34,
            z,
          )
          ring.rotation.y = Math.PI / 2
          if (part === 'T03')
            for (let i = 0; i < 12; i++) {
              const a = (i * Math.PI) / 6,
                lug = box(
                  cached,
                  '#333b40',
                  side * 0.97,
                  0.34 + 0.28 * Math.cos(a),
                  z + 0.28 * Math.sin(a),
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
          side * 0.91,
          part === 'S02' ? 0.26 : 0.39,
          0,
          0.15,
          0.1,
          1.78,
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
        } else box(cached, '#417c7a', x, 1.08, -1.83, 0.075, 0.46, 0.66).rotation.x = -0.17
      }
  }
  combinePaintedParts(cached)
  templates.set(part, cached)
  return cached.clone()
}
export function vehicleKit(root: T.Group) {
  const ids = stock(),
    attached: Partial<Record<Slot, T.Group>> = {}
  return (kit: ReturnType<typeof stock>) => {
    for (const slot of slots) {
      const id = kit[slot]
      if (ids[slot] === id) continue
      const old = attached[slot]
      if (old) root.remove(old)
      if (!id.endsWith('01')) {
        const item = attachment(id)
        root.add(item)
        attached[slot] = item
      } else delete attached[slot]
      ids[slot] = id
    }
  }
}
