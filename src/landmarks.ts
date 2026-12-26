import { line, heading, trackPoint } from './track'

export const dinerSite = { x: -134, z: 5, yaw: 1.24 }
export const grandstandSite = { origin: trackPoint(18, 16), yaw: heading(18) - Math.PI / 2 }

export function landscapeLayout() {
  const trees: { x: number; z: number; s: number }[] = []
  let seed = 71423
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 140; i++) {
    const idx = Math.floor(random() * line.length),
      p = line[idx],
      a = heading(idx),
      d = 18 + random() * 34,
      x = p.x + d * Math.cos(a),
      z = p.z - d * Math.sin(a)
    if (Math.hypot(x + 89, z - 25) < 18) continue
    const s = 0.7 + random() * 1.1
    if (
      Math.hypot(x - dinerSite.x, z - dinerSite.z) > 13 &&
      Math.hypot(x - grandstandSite.origin.x, z - grandstandSite.origin.z) > 12
    )
      trees.push({ x, z, s })
  }
  const hills = Array.from({ length: 40 }, () => 20 + random() * 15)
  return { trees, hills }
}
export const landscape = landscapeLayout()
