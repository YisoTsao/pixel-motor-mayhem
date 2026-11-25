import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
// Opaque toy parts share lighting. Bake their base colors into vertices.
const paint = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
export function combinePaintedParts(root: T.Group) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const geometries: T.BufferGeometry[] = []
  root.traverse((item) => {
    if (!(item instanceof T.Mesh)) return
    const geom = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone()
    geom.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, item.matrixWorld))
    const { r, g, b } = item.material.color
    const rgb = new Float32Array(geom.getAttribute('position').count * 3)
    for (let i = 0; i < rgb.length; i += 3) {
      rgb[i] = r
      rgb[i + 1] = g
      rgb[i + 2] = b
    }
    for (const name of Object.keys(geom.attributes))
      if (name !== 'position' && name !== 'normal') geom.deleteAttribute(name)
    geom.setAttribute('color', new T.BufferAttribute(rgb, 3))
    geometries.push(geom)
  })
  const merged = mergeGeometries(geometries)
  root.clear()
  root.add(new T.Mesh(merged, paint))
  for (const g of geometries) g.dispose()
}
