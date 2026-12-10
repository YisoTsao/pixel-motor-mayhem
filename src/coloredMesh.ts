import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
// Opaque toy parts share lighting. Bake their base colors into vertices.
const paint = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
// Hybrid bodies keep their authored normals: bevels and arches shade round.
const smoothPaint = new T.MeshLambertMaterial({ vertexColors: true })
// bakedColors: keep each vertex's own colour (voxel AO and edge light from
// tools/voxel_hd.py) and tint it by the material colour.
export function combinePaintedParts(root: T.Group, bakedColors = false, smooth = false) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const geometries: T.BufferGeometry[] = []
  root.traverse((item) => {
    if (!(item instanceof T.Mesh)) return
    const geom = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone()
    geom.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, item.matrixWorld))
    const { r, g, b } = item.material.color
    const own = bakedColors ? geom.getAttribute('color') : undefined
    const rgb = new Float32Array(geom.getAttribute('position').count * 3)
    for (let i = 0; i < rgb.length; i += 3) {
      const v = i / 3
      rgb[i] = r * (own ? own.getX(v) : 1)
      rgb[i + 1] = g * (own ? own.getY(v) : 1)
      rgb[i + 2] = b * (own ? own.getZ(v) : 1)
    }
    for (const name of Object.keys(geom.attributes))
      if (name !== 'position' && name !== 'normal') geom.deleteAttribute(name)
    geom.setAttribute('color', new T.BufferAttribute(rgb, 3))
    geometries.push(geom)
  })
  const merged = mergeGeometries(geometries)
  root.clear()
  root.add(new T.Mesh(merged, smooth ? smoothPaint : paint))
  for (const g of geometries) g.dispose()
}
