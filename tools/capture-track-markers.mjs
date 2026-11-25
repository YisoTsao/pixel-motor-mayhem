import assert from 'node:assert/strict'
import { launchGameBrowser } from './browser.mjs'

const mobile = process.argv.includes('--mobile')
const browser = await launchGameBrowser()
try {
  const page = await browser.newPage({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile,
    isMobile: mobile,
  })
  await page.addInitScript((touch) => {
    if (touch) localStorage.setItem('pmm.settings', JSON.stringify({ autoThrottle: false }))
    let stamp = performance.now()
    let nextId = 0
    const pending = new Map()
    window.requestAnimationFrame = (fn) => {
      pending.set(++nextId, fn)
      return nextId
    }
    window.cancelAnimationFrame = (id) => pending.delete(id)
    window.advanceFrame = (delta = 1000 / 60) => {
      stamp += delta
      const callbacks = [...pending.values()]
      pending.clear()
      for (const callback of callbacks) callback(stamp)
    }
    window.sendKey = (code, pressed) => {
      document.dispatchEvent(
        new KeyboardEvent(pressed ? 'keydown' : 'keyup', { code, bubbles: true }),
      )
    }
  }, mobile)
  await page.goto(process.env.GAME_URL ?? 'http://127.0.0.1:5186/?menu&telemetry')
  await page.getByRole('button', { name: 'Quick race' }).click()
  await page.evaluate(() => {
    let steerError = 0
    window.driveTo = ({ x, z, radius }) => {
      for (let frame = 0; frame < 3200; frame++) {
        const { mode, guide, position } = window.raceTelemetry
        if (Math.hypot(position.x - x, position.z - z) <= radius) return true
        if (mode === 'race') {
          steerError += guide.turn
          const pulse = Math.abs(steerError) > 0.5 ? Math.sign(steerError) : 0
          steerError -= pulse
          for (const [code, pressed] of [
            ['KeyW', !!guide.gas],
            ['KeyS', guide.brake > 0.1],
            ['KeyA', pulse > 0],
            ['KeyD', pulse < 0],
          ])
            window.sendKey(code, pressed)
        }
        window.advanceFrame()
      }
      return false
    }
  })
  for (const [segment, target] of [
    ['west-bends-entry', { x: -94, z: 64, radius: 6 }],
    ['west-bends-exit', { x: -114, z: 16, radius: 5 }],
    ['jump-approach', { x: 103, z: 36, radius: 5 }],
    ['pit-approach', { x: 47, z: 87, radius: 5 }],
  ]) {
    assert.ok(await page.evaluate((point) => window.driveTo(point), target), segment)
    for (const [cam, name] of ['chase', 'isometric', 'cockpit'].entries()) {
      assert.equal(await page.evaluate(() => window.raceTelemetry.cam), cam)
      if (
        mobile
          ? segment === 'west-bends-entry' && cam === 2
          : cam === 0 || segment.startsWith('west-bends')
      ) {
        const suffix = mobile ? '-mobile' : ''
        await page.screenshot({ path: 'screenshots/' + segment + '-' + name + suffix + '.png' })
      }
      await page.evaluate(() => {
        window.sendKey('KeyC', true)
        window.sendKey('KeyC', false)
        window.advanceFrame(0)
      })
    }
  }
} finally {
  await browser.close()
}
