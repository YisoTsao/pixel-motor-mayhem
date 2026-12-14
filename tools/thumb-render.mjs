// Software renderer for part and car thumbnails (no WebGL): flat-shaded
// triangles of the real geometry, painter-sorted, 4-step light like the game.
// Shared by tools/vehicle-factory.mjs and tools/vehicles/part-thumbnails.mjs.
import { createCanvas } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'
import * as T from 'three'

export function render(root, direction, width, height, file) {
  const canvas = createCanvas(width, height),
    ctx = canvas.getContext('2d')
  const box = new T.Box3().setFromObject(root),
    center = box.getCenter(new T.Vector3())
  const eye = new T.Vector3(...direction).normalize(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
  const light = new T.Vector3(-0.52, 0.87, 0.53).normalize()
  camera.position.copy(center).addScaledVector(eye, 14)
  camera.lookAt(center)
  camera.updateMatrixWorld()
  root.updateWorldMatrix(true, true)
  const rows = []
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const geo = mesh.geometry,
      pos = geo.attributes.position,
      color = geo.attributes.color
    const normals = new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
    const index = geo.index,
      count = index ? index.count : pos.count
    for (let i = 0; i < count; i += 3) {
      const ids = [i, i + 1, i + 2].map((j) => (index ? index.getX(j) : j))
      const points = ids.map((j) =>
        new T.Vector3().fromBufferAttribute(pos, j).applyMatrix4(mesh.matrixWorld),
      )
      const normal = new T.Vector3()
        .fromBufferAttribute(geo.attributes.normal, ids[0])
        .applyNormalMatrix(normals)
      if (normal.dot(eye) < -0.015) continue
      const projected = points.map((p) => p.applyMatrix4(camera.matrixWorldInverse))
      const z = projected.reduce((sum, p) => sum + p.z, 0) / 3
      const rgb = color
        ? new T.Color().fromBufferAttribute(color, ids[0])
        : mesh.material.color.clone()
      const illumination = mesh.material.isMeshBasicMaterial
        ? 1
        : 0.58 + Math.round(Math.max(0, light.dot(normal)) * 4) * 0.14
      rows.push({ projected, z, color: '#' + rgb.multiplyScalar(illumination).getHexString() })
    }
  })
  if (!rows.length) return false
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (const { projected } of rows)
    for (const p of projected) {
      x0 = Math.min(x0, p.x)
      x1 = Math.max(x1, p.x)
      y0 = Math.min(y0, p.y)
      y1 = Math.max(y1, p.y)
    }
  const scale = Math.min(
    (width - 20) / Math.max(0.02, x1 - x0),
    (height - 14) / Math.max(0.02, y1 - y0),
  )
  ctx.fillStyle = '#293544'
  ctx.fillRect(0, 0, width, height)
  for (const row of rows.sort((a, b) => a.z - b.z)) {
    ctx.beginPath()
    row.projected.forEach((p, i) =>
      ctx[i ? 'lineTo' : 'moveTo'](
        width / 2 + (p.x - (x0 + x1) / 2) * scale,
        height / 2 - (p.y - (y0 + y1) / 2) * scale,
      ),
    )
    ctx.closePath()
    ctx.fillStyle = row.color
    ctx.strokeStyle = row.color
    ctx.lineWidth = 0.6
    ctx.fill()
    ctx.stroke()
  }
  writeFileSync(file, canvas.toBuffer(file.endsWith('.webp') ? 'image/webp' : 'image/png'))
  return true
}
