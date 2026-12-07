// Mobile Analog Control V5.0 interaction check (docs/MOBILE_CONTROL_QA.md).
// Serves dist/ (run `npm run build` first) and drives real touch events through
// Chrome DevTools: analog stick, multi-touch with brake/drift/nitro, slide-off,
// release-to-centre, rotation/blur/pause clearing, arrow-button mode and the
// keyboard. Reads the per-tick VehicleInput from window.raceTelemetry.
// Output: reports/mobile-controls.json + screenshots/mobile-controls/*.png
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { launchGameBrowser } from './browser.mjs'

const port = 5297
const origin = 'http://127.0.0.1:' + port + '/'
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch(origin)).ok) break
  } catch {
    /* starting */
  }
  await new Promise((r) => setTimeout(r, 100))
}
mkdirSync('screenshots/mobile-controls', { recursive: true })
mkdirSync('reports', { recursive: true })
const report = { checks: [], errors: [] }
const pass = (name, detail) => {
  report.checks.push({ name, ok: true, detail })
  console.log('ok  ', name, detail === undefined ? '' : JSON.stringify(detail))
}
const browser = await launchGameBrowser()

async function race(width, height, settings = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-TW' })
  await context.addInitScript((settings) => {
    localStorage.setItem('pmm.settings', JSON.stringify({ language: 'zh-TW', quality: 'low', music: false, sound: false, ...settings }))
    localStorage.setItem('pmm.hasDriven', '1')
    localStorage.setItem('pmm.landscapeHint', 'off')
  }, settings)
  const page = await context.newPage()
  page.on('pageerror', (e) => report.errors.push(width + 'x' + height + ': ' + e.message))
  page.setDefaultTimeout(90000)
  await page.goto(origin + '?menu=1&telemetry&touch=1')
  await page.waitForSelector('.club-home .cta')
  await page.locator('.club-home .cta').first().click()
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'race' && window.raceTelemetry.time > 1)
  const cdp = await context.newCDPSession(page)
  const fingers = new Map()
  const send = (type) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers].map(([id, [x, y]]) => ({ id, x, y })) })
  const finger = {
    async down(id, x, y) {
      fingers.set(id, [x, y])
      await send('touchStart')
    },
    async move(id, x, y) {
      fingers.set(id, [x, y])
      await send('touchMove')
    },
    async up(id) {
      const point = fingers.get(id)
      fingers.delete(id)
      // CDP diffs against the previous set: a missing point is a lifted finger.
      await send(fingers.size ? 'touchMove' : 'touchEnd')
      return point
    },
  }
  const input = () => page.evaluate(() => window.raceTelemetry.input)
  const wait = (ms) => page.waitForTimeout(ms)
  const box = async (sel) => {
    const b = await page.locator(sel).first().boundingBox()
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }
  }
  return { context, page, finger, input, wait, box }
}

try {
  // Landscape, analog stick (default floating), auto accelerate.
  {
    const { context, page, finger, input, wait, box } = await race(844, 390)
    assert.equal(await page.locator('.touch .gas').count(), 0, 'auto accelerate hides the gas pedal')
    assert.equal((await input()).gas, 1)
    pass('landscape: auto accelerate on by default, no gas pedal')
    const stick = await box('.touch .stick')
    const r = stick.w * 0.42
    await finger.down(1, stick.x, stick.y)
    await wait(150)
    assert.equal((await input()).turn, 0)
    pass('dead zone: thumb at centre gives 0')
    await finger.move(1, stick.x + r * 0.3, stick.y)
    await wait(200)
    const small = (await input()).turn
    assert.ok(small < -0.01 && small > -0.4, 'small deflection gives a small right turn: ' + small)
    pass('small right deflection → partial steer', small)
    await finger.move(1, stick.x - r * 0.6, stick.y + 40)
    await wait(200)
    const left = (await input()).turn
    assert.ok(left > 0.1 && left < 0.8, 'left 60% gives partial left: ' + left)
    pass('60% left deflection (with vertical travel) → partial left, vertical ignored', left)
    await finger.move(1, stick.x + r * 1.2, stick.y)
    await wait(500)
    const samples = []
    for (let i = 0; i < 6; i++) {
      samples.push((await page.evaluate(() => window.raceTelemetry.steer)))
      await wait(250)
    }
    assert.ok(samples.every((s) => s >= -1.0001 && s <= -0.97), 'held full lock stays at the target, no accumulation: ' + samples)
    pass('held full right for 1.5 s: wheel target stays at -1 (no accumulation)', samples.map((s) => +s.toFixed(3)))
    // Second thumb: brake, then drift and nitro while steering.
    const brake = await box('.touch .brake'),
      drift = await box('.touch .drift'),
      boost = await box('.touch .boost')
    await finger.down(2, brake.x, brake.y)
    await wait(150)
    let i = await input()
    assert.equal(i.brake, 1)
    assert.ok(i.turn < -0.95)
    pass('brake with the right thumb while steering', i)
    await finger.up(2)
    await finger.down(3, drift.x, drift.y)
    await wait(150)
    i = await input()
    assert.equal(i.drift, true)
    assert.ok(i.turn < -0.95)
    pass('drift while steering', { turn: i.turn, drift: i.drift })
    await finger.up(3)
    await finger.down(4, boost.x, boost.y)
    await wait(150)
    i = await input()
    assert.equal(i.boost, true)
    assert.ok(i.turn < -0.95)
    pass('nitro while steering', { turn: i.turn, boost: i.boost })
    await page.screenshot({ path: 'screenshots/mobile-controls/landscape-steer-nitro-844x390.png' })
    await finger.up(4)
    // Slide the steering thumb far outside the stick zone: still steering.
    await finger.move(1, stick.x + 420, stick.y - 250)
    await wait(150)
    assert.ok((await input()).turn < -0.95)
    pass('thumb slides out of the stick zone: steering continues')
    await finger.up(1)
    const t0 = Date.now()
    let back = 1
    while (Date.now() - t0 < 1000) {
      back = (await input()).turn
      if (back === 0) break
      await wait(16)
    }
    assert.equal(back, 0)
    pass('release: steering returns to 0', { ms: Date.now() - t0 })
    // Orientation change / blur while held clears everything.
    await finger.down(1, stick.x, stick.y)
    await finger.move(1, stick.x + r, stick.y)
    await finger.down(2, brake.x, brake.y)
    await wait(120)
    await page.evaluate(() => dispatchEvent(new Event('orientationchange')))
    await wait(150)
    i = await input()
    assert.equal(i.turn, 0)
    assert.equal(i.brake, 0)
    pass('orientationchange with two fingers down: no stuck steer or brake')
    await finger.up(2)
    await finger.up(1)
    await finger.down(1, stick.x, stick.y)
    await finger.move(1, stick.x - r, stick.y)
    await wait(120)
    await page.evaluate(() => document.dispatchEvent(new Event('fullscreenchange')))
    await wait(120)
    assert.equal((await input()).turn, 0)
    pass('fullscreenchange while steering: input cleared')
    await finger.up(1)
    await context.close()
  }
  // Fixed stick, manual throttle, portrait.
  {
    const { context, page, finger, input, wait, box } = await race(390, 844, { stickType: 'fixed', autoThrottle: false })
    assert.equal(await page.locator('.touch .gas').count(), 1)
    assert.equal((await input()).gas, 0)
    const stick = await box('.touch .stick'),
      gas = await box('.touch .gas')
    await finger.down(2, gas.x, gas.y)
    await finger.down(1, stick.x, stick.y)
    await finger.move(1, stick.x - stick.w * 0.3, stick.y)
    await wait(250)
    const i = await input()
    assert.equal(i.gas, 1)
    assert.ok(i.turn > 0.2)
    pass('portrait fixed stick + manual gas pedal', i)
    await page.screenshot({ path: 'screenshots/mobile-controls/portrait-steer-gas-390x844.png' })
    await finger.up(1)
    await finger.up(2)
    await context.close()
  }
  // Older arrow buttons still work; keyboard still works.
  {
    const { context, page, finger, input, wait, box } = await race(844, 390, { touchSteer: 'buttons' })
    const arrows = await box('.touch .steer')
    await finger.down(1, arrows.x - arrows.w / 4, arrows.y)
    await wait(120)
    assert.equal((await input()).turn, 1)
    await finger.move(1, arrows.x + arrows.w / 4, arrows.y)
    await wait(120)
    assert.equal((await input()).turn, -1)
    await finger.up(1)
    await wait(120)
    assert.equal((await input()).turn, 0)
    pass('arrow-button mode: left, slide right, release')
    await page.keyboard.down('KeyA')
    await wait(120)
    assert.equal((await input()).turn, 1)
    await page.keyboard.up('KeyA')
    await wait(120)
    assert.equal((await input()).turn, 0)
    pass('keyboard A still steers left with touch UI present')
    // Pause with a finger down: input cleared, nothing left after resume.
    await finger.down(1, arrows.x + arrows.w / 4, arrows.y)
    await wait(100)
    await page.keyboard.press('Escape')
    await finger.up(1)
    await page.keyboard.press('Escape')
    await wait(200)
    assert.equal((await input()).turn, 0)
    pass('pause while steering and resume: no residual steer')
    await context.close()
  }
  assert.deepEqual(report.errors, [])
  report.ok = true
} catch (error) {
  report.ok = false
  report.failure = String(error)
  console.error(error)
  process.exitCode = 1
} finally {
  writeFileSync('reports/mobile-controls.json', JSON.stringify(report, null, 2))
  await browser.close()
  server.kill()
}
