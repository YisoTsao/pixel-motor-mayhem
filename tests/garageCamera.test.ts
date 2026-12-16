import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { frameFocal, phonePresets, type CarBox } from '../src/garageViewer'

// Longest, tallest and smallest bodies, m (turning radius, height range).
const cars: CarBox[] = [
  { radius: 2.9, low: 0, high: 1.5 },
  { radius: 2.3, low: -0.05, high: 2.6 },
  { radius: 1.5, low: 0, high: 1 },
]
// Preview regions of the tested phones, CSS px.
const regions = [[320, 136], [390, 88], [390, 202], [430, 390], [820, 378], [240, 150], [308, 270], [404, 344], [404, 110]]

test('phone previews keep the whole car in the region at every turntable angle', () => {
  for (const [name, preset] of Object.entries(phonePresets))
    for (const box of cars)
      for (const [w, h] of regions) {
        const focal = frameFocal(box, w, h, preset.distance, preset.pitch, preset.fill)
        const camera = new T.PerspectiveCamera(T.MathUtils.radToDeg(2 * Math.atan(h / 2 / focal)), w / h, 0.08, 70)
        const aim = new T.Vector3(0, (box.low + box.high) / 2, 0)
        camera.position.set(0, Math.sin(preset.pitch), Math.cos(preset.pitch)).multiplyScalar(preset.distance).add(aim)
        camera.lookAt(aim)
        camera.updateMatrixWorld()
        let most = 0
        for (let a = 0; a < 360; a += 7)
          for (const y of [box.low, box.high]) {
            const r = (a * Math.PI) / 180
            const p = new T.Vector3(Math.cos(r) * box.radius, y, Math.sin(r) * box.radius).project(camera)
            most = Math.max(most, Math.abs(p.x), Math.abs(p.y))
          }
        assert.ok(most <= preset.fill + 0.01, `${name} ${w}x${h}: ${most}`)
        assert.ok(most > 0.8, `${name} ${w}x${h} leaves the car small: ${most}`)
      }
})
