import test from 'node:test'
import assert from 'node:assert/strict'
import { canFollow } from '../src/pageLock'
import { chromeFrame, hiddenSide, layoutModeFor } from '../src/viewport'

test('layout mode follows the box the game has', () => {
  for (const [w, h, touch, mode] of [
    [390, 844, true, 'portrait'], [320, 568, true, 'portrait'], [820, 1180, true, 'tablet'], [1180, 820, true, 'tablet'],
    [844, 390, true, 'landscape'], [750, 260, true, 'landscape-compact'], [800, 350, true, 'landscape-compact'],
    [1440, 900, false, 'desktop'], [1077, 606, false, 'desktop'],
  ] as const) assert.equal(layoutModeFor(w, h, touch), mode, w + 'x' + h)
})

test('the strip under the Chrome iOS side bar is found from the measured fault only', () => {
  const at = (width: number, height: number, iosChrome = true, screenWidth = 390, screenHeight = 844) => hiddenSide({ width, height, screenWidth, screenHeight, iosChrome })
  // User screenshot (844x390 screen): page 750x260, bar 68 wide, 21 covered.
  assert.equal(at(750, 260), 21)
  // Correct Chrome layout beside the bar, portrait, and Safari: nothing to do.
  assert.equal(at(729, 328), 0)
  assert.equal(at(390, 664), 0)
  assert.equal(at(750, 260, false), 0)
  assert.equal(at(844, 331), 0)
  // Larger notch (59 px each side on a 852x393 screen).
  assert.equal(at(734, 263, true, 393, 852), 9)
})

test('Chrome on iOS 26 gets the whole area beside its bar, also after a faulty rotation', () => {
  const at = (width: number, height: number, iosChromeInset = true) => chromeFrame({ width, height, screenWidth: 390, screenHeight: 844, iosChromeInset })
  // User screenshot: 750x260 laid out, 776x328 visible.
  assert.deepEqual(at(750, 260), { width: 776, height: 328, pageWidth: 797, notch: 47 })
  assert.deepEqual(at(776, 328), { width: 776, height: 328, pageWidth: 776, notch: 0 })
  assert.deepEqual(at(729, 328), { width: 776, height: 328, pageWidth: 776, notch: 47 })
  // No side bar, portrait, other browsers.
  assert.equal(at(844, 331), null)
  assert.equal(at(390, 664), null)
  assert.equal(at(750, 260, false), null)
})

test('a list follows the finger only while it has room that way', () => {
  assert.equal(canFollow(10, 0, 100, 300), false)
  assert.equal(canFollow(-10, 0, 100, 300), true)
  assert.equal(canFollow(-10, 200, 100, 300), false)
  assert.equal(canFollow(10, 200, 100, 300), true)
  assert.equal(canFollow(-10, 0, 100, 100), false)
})
