// Top-down plan of the loaded 3D course from the live height function:
// sea / basin, land shaded by height with 10 m contours, the road (bridge
// span red, tunnel span black), building pads and section starts.
// Writes screenshots/<site>/plan.png (1 px = 2.5 m).
// Usage: node --import ./tools/<site>-test-location.mjs --import tsx tools/world-map.ts
import { createCanvas } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { line } from '../src/track'
import { bridgeSpan, inSpan, pads, sections, site, siteId, tunnelSpan, rivers, lakes } from '../src/world/layout'
import { shapedHeight } from '../src/world/terrain'

const { x0, x1, z0, z1 } = site.grid
const px = 2.5
const w = Math.round((x1 - x0) / px),
  h = Math.round((z1 - z0) / px)
const canvas = createCanvas(w, h),
  ctx = canvas.getContext('2d')
const img = ctx.createImageData(w, h)
const sea = site.sea ?? -1e9
for (let j = 0; j < h; j++)
  for (let i = 0; i < w; i++) {
    const x = x0 + i * px,
      z = z0 + j * px
    const y = shapedHeight(x, z).h
    let r: number, g: number, b: number
    if (y < sea - 0.3) {
      const d = Math.min(1, (sea - y) / 16)
      ;[r, g, b] = [60 - 30 * d, 140 - 50 * d, 200 - 40 * d]
    } else {
      const t = Math.min(1, Math.max(0, y / 200))
      ;[r, g, b] = [90 + 120 * t, 150 - 10 * t, 70 + 90 * t]
      if (Math.floor(y / 10) !== Math.floor(shapedHeight(x + px, z).h / 10)) [r, g, b] = [r * 0.7, g * 0.7, b * 0.7]
    }
    const k = (j * w + i) * 4
    img.data[k] = r
    img.data[k + 1] = g
    img.data[k + 2] = b
    img.data[k + 3] = 255
  }
ctx.putImageData(img, 0, 0)
const P = (x: number, z: number) => [(x - x0) / px, (z - z0) / px] as const
for (const r of rivers) {
  ctx.strokeStyle = r.kind === 'lava' ? '#ff6a10' : '#3aa0ff'
  ctx.lineWidth = 4
  ctx.beginPath()
  r.points.forEach(([x, z], k) => (k ? ctx.lineTo(...P(x, z)) : ctx.moveTo(...P(x, z))))
  ctx.stroke()
}
for (const l of lakes) {
  ctx.fillStyle = l.kind === 'lava' ? '#ff6a10' : '#3aa0ff'
  ctx.beginPath()
  ctx.ellipse(...P(l.x, l.z), l.rx / px, l.rz / px, 0, 0, Math.PI * 2)
  ctx.fill()
}
ctx.lineWidth = 6
for (let i = 0; i < line.length; i++) {
  const a = line[i],
    b = line[(i + 1) % line.length]
  ctx.strokeStyle = inSpan(i, bridgeSpan) && bridgeSpan[1] > 0 ? '#e02020' : inSpan(i, tunnelSpan) && tunnelSpan[1] > 0 ? '#000' : '#444'
  ctx.beginPath()
  ctx.moveTo(...P(a.x, a.z))
  ctx.lineTo(...P(b.x, b.z))
  ctx.stroke()
}
ctx.fillStyle = '#c83030'
for (const p of pads) {
  ctx.beginPath()
  ctx.arc(...P(p.x, p.z), p.r / px, 0, Math.PI * 2)
  ctx.fill()
}
ctx.fillStyle = '#fff'
ctx.font = 'bold 22px sans-serif'
for (const s of sections) ctx.fillText(String(s.id), ...P(line[s.start].x + 8, line[s.start].z - 8))
mkdirSync('screenshots/' + siteId, { recursive: true })
writeFileSync(`screenshots/${siteId}/plan.png`, canvas.toBuffer('image/png'))
console.log('plan', siteId, w, 'x', h)
