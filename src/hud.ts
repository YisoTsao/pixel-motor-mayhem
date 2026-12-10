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
  /** Player heading (rad, atan2(x, z) of the nose) for the arrow marker. */
  heading?: number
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
  // Markers are sized in screen pixels (÷ scale): on the long courses the
  // map scale is ~0.02, and world-sized dots vanished.
  const px = 1 / scale
  state.gates.forEach((index, i) => {
    const gate = line[index],
      size = (i ? 4 : 3) * px
    ctx.strokeStyle = i ? '#e8b84d' : '#f5e6c8'
    ctx.lineWidth = 1.6 * px
    ctx.strokeRect(gate.x - size, gate.z - size, size * 2, size * 2)
  })
  // Rivals: small dots with a dark rim, drawn under the player.
  ctx.lineWidth = 1 * px
  ctx.strokeStyle = '#131e2b'
  for (let i = state.cars.length - 1; i >= 1; i--) {
    const p = state.cars[i]
    ctx.fillStyle = i === state.highlight ? '#ffc94e' : '#7fd0ff'
    ctx.beginPath()
    ctx.arc(p.x, p.z, 3.4 * px, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  // Player: a red arrow pointing along the car's heading, cream rim.
  const me = state.cars[0]
  if (me) {
    const a = state.heading ?? 0,
      fx = Math.sin(a),
      fz = Math.cos(a)
    ctx.save()
    ctx.translate(me.x, me.z)
    ctx.beginPath()
    ctx.moveTo(fx * 7.5 * px, fz * 7.5 * px)
    ctx.lineTo((-fx * 5 + fz * 5) * px, (-fz * 5 - fx * 5) * px)
    ctx.lineTo(-fx * 1.8 * px, -fz * 1.8 * px)
    ctx.lineTo((-fx * 5 - fz * 5) * px, (-fz * 5 + fx * 5) * px)
    ctx.closePath()
    ctx.fillStyle = state.highlight === 0 ? '#ffc94e' : '#eb5846'
    ctx.strokeStyle = '#fff4dc'
    ctx.lineWidth = 1.4 * px
    ctx.lineJoin = 'round'
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}
