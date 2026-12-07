import test from 'node:test'
import assert from 'node:assert/strict'
import { densityFor, hudScaleValue, uiScaleValue } from '../src/uiDensity'

const v = (width: number, height: number, inset = { top: 0, right: 0, bottom: 0, left: 0 }) => ({ width, height, inset })

test('density follows orientation and usable height, not width alone', () => {
  for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932]]) assert.equal(densityFor(v(w, h)), 'compact', w + 'x' + h)
  for (const [w, h] of [[667, 375], [844, 390], [932, 430], [760, 300], [760, 260]]) assert.equal(densityFor(v(w, h)), 'ultra', w + 'x' + h)
  for (const [w, h] of [[1280, 720], [1920, 1080]]) assert.equal(densityFor(v(w, h)), 'comfortable', w + 'x' + h)
  // Same width, different height: a short wide window is ultra, a tall one is not.
  assert.equal(densityFor(v(1100, 500)), 'ultra')
  assert.equal(densityFor(v(1100, 800)), 'comfortable')
  // Safe-area insets count: 600 px tall with a 70 px notch area is short.
  assert.equal(densityFor(v(1000, 600, { top: 0, right: 0, bottom: 70, left: 0 })), 'ultra')
})

test('UI and HUD sizes are separate and keep a sane range', () => {
  assert.equal(uiScaleValue('standard', 'ultra'), 1)
  assert.ok(uiScaleValue('small', 'compact') < uiScaleValue('large', 'compact'))
  assert.equal(hudScaleValue('standard', 'compact'), 1)
  assert.ok(hudScaleValue('auto', 'compact') < 1)
  for (const s of ['auto', 'small', 'compact', 'standard', 'large'] as const) {
    const x = uiScaleValue(s, 'compact')
    assert.ok(x >= 0.85 && x <= 1.15, s)
  }
})
