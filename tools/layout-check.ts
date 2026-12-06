// Circuit layout check: lap length, tightest bend radius and the closest
// approach between parts of the road that are not neighbours (must leave
// room for both roads, kerbs and barriers). Usage: npx tsx tools/layout-check.ts
import { CatmullRomCurve3, Vector3 } from 'three'
import { circuitGates } from '../src/track'

for (const [id, gates] of Object.entries(circuitGates)) {
  const curve = new CatmullRomCurve3(gates!.map(([x, z]) => new Vector3(x, 0, z)), true)
  const line = curve.getSpacedPoints(300).slice(0, -1),
    n = line.length,
    length = curve.getLength()
  let gap = Infinity,
    radius = Infinity
  for (let i = 0; i < n; i++) {
    for (let j = i + 25; j < n - 25 + i && j < n + i; j++) {
      const d = line[i].distanceTo(line[j % n])
      if (d < gap) gap = d
    }
    const a = line[(i - 3 + n) % n],
      b = line[i],
      c = line[(i + 3) % n]
    const ab = a.distanceTo(b),
      bc = b.distanceTo(c),
      ca = c.distanceTo(a)
    const area = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2
    if (area > 1e-6) radius = Math.min(radius, (ab * bc * ca) / (4 * area))
  }
  const xs = line.map((p) => p.x),
    zs = line.map((p) => p.z)
  console.log(
    id.padEnd(9),
    'length',
    length.toFixed(0),
    'm  min radius',
    radius.toFixed(1),
    'm  closest other road',
    gap.toFixed(1),
    'm  x',
    Math.min(...xs).toFixed(0),
    Math.max(...xs).toFixed(0),
    'z',
    Math.min(...zs).toFixed(0),
    Math.max(...zs).toFixed(0),
  )
}
