// Prints the loaded 3D course centreline (every 5th point): index, x, z,
// elevation, grade % and bend, to place sections, spans and buildings.
// Usage: node --import ./tools/<site>-test-location.mjs --import tsx tools/world-line.ts
import { elevation, heading, line, route, spacing } from '../src/track'
const n = line.length
let maxG = 0
for (let i = 0; i < n; i++) {
  const g = (elevation[(i + 1) % n] - elevation[i]) / spacing
  maxG = Math.max(maxG, Math.abs(g))
  if (i % 5) continue
  let bend = heading((i + 2) % n) - heading((i - 2 + n) % n)
  bend = Math.atan2(Math.sin(bend), Math.cos(bend))
  console.log(i, line[i].x.toFixed(0), line[i].z.toFixed(0), elevation[i].toFixed(1), (g * 100).toFixed(1) + '%', bend.toFixed(2))
}
console.log('lap', route.getLength().toFixed(0), 'm; max grade', (maxG * 100).toFixed(1) + '%', 'spacing', spacing.toFixed(2))
