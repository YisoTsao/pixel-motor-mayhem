import test from 'node:test'
import assert from 'node:assert/strict'
import { densityFor, hudScaleValue, panelZoom, uiScaleValue } from '../src/uiDensity'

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

test('menu panels grow on tablets and large monitors, never on phones', () => {
  for (const [w, h] of [[320, 568], [390, 844], [430, 932], [844, 390], [932, 430]]) assert.equal(panelZoom(v(w, h), 'large', true), 1, w + 'x' + h)
  for (const [w, h] of [[1024, 768], [1280, 720], [1440, 900]]) assert.equal(panelZoom(v(w, h), 'auto', false), 1, w + 'x' + h)
  for (const [w, h] of [[768, 1024], [820, 1180], [1024, 1366], [1920, 1080], [2560, 1440]]) {
    const z = panelZoom(v(w, h), 'auto', false)
    assert.ok(z > 1.1 && z <= 1.7, w + 'x' + h + ' ' + z)
  }
  // The UI size setting applies, but touch keys keep their 44 px.
  assert.equal(panelZoom(v(1280, 720), 'small', false), 0.88)
  assert.equal(panelZoom(v(1180, 820), 'small', true), 1)
})
