// Low-frequency HUD drawing helpers (called at ~11 Hz, never per physics tick).
interface Point {
  x: number
  z: number
}
export interface MinimapState {
  /** Car positions; index 0 is the player. */
  cars: Point[]
  /** Index of a car drawn gold (crown holder), -1 for none. */
  highlight: number
  /** Line indices to leave out (a sprint course's hidden return). */
  skip?: (i: number) => boolean
  /** Checkpoint Rush: [upcoming gate, active gate] indices on the line. */
  gates: number[]
}

/** Track outline, optional gate boxes and car dots on the corner minimap. */
export function drawMinimap(map: HTMLCanvasElement, line: Point[], state: MinimapState) {
  const ctx = map.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, 155, 120)
  ctx.save()
  // Fit the course to the 155×120 map; M01 keeps its original 0.57 scale.
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity
  // Sprint courses (M14) draw only the drivable part, from the run-up to
  // the run-off, as an open line.
  const skip = state.skip
  let first = 0
  if (skip) while (first < line.length && !(skip(first - 1 + line.length) && !skip(first))) first++
  const order: number[] = []
  for (let m = 0; m < line.length; m++) {
    const i = (first + m) % line.length
    if (skip?.(i)) {
      if (order.length) break
      continue
    }
    order.push(i)
  }
  for (const p of order.map((i) => line[i])) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minZ = Math.min(minZ, p.z)
    maxZ = Math.max(maxZ, p.z)
  }
  const scale = Math.min(0.57, 143 / (maxX - minX + 12), 108 / (maxZ - minZ + 12))
  ctx.translate(77, 60)
  ctx.scale(scale, scale)
  ctx.translate(-(minX + maxX) / 2 * (scale < 0.57 ? 1 : 0), -(minZ + maxZ) / 2 * (scale < 0.57 ? 1 : 0))
  // At least 2.5 px on screen (M14's 10 km course is drawn very small).
  ctx.lineWidth = Math.max(6, 2.5 / scale)
  ctx.strokeStyle = '#ecdec4'
  ctx.beginPath()
  order.forEach((k, i) => {
    const p = line[k]
    if (i) ctx.lineTo(p.x, p.z)
    else ctx.moveTo(p.x, p.z)
  })
  if (!skip) ctx.closePath()
  ctx.stroke()
  state.gates.forEach((index, i) => {
    const gate = line[index],
      size = i ? 6 : 4
    ctx.strokeStyle = i ? '#e8b84d' : '#f5e6c8'
    ctx.lineWidth = 3
    ctx.strokeRect(gate.x - size, gate.z - size, size * 2, size * 2)
  })
  for (let i = state.cars.length - 1; i >= 0; i--) {
    const p = state.cars[i]
    ctx.fillStyle = i === 0 ? '#eb5846' : i === state.highlight ? '#ffc94e' : '#99cac1'
    ctx.beginPath()
    ctx.arc(p.x, p.z, i === 0 ? 6 : 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
