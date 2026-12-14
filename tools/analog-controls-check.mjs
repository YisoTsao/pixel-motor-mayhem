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

const port = Number(process.env.PORT ?? 5297)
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
const screenshots = process.env.SHOTS || 'screenshots/mobile-controls'
const reportDir = process.env.REPORTS || 'reports'
mkdirSync(screenshots, { recursive: true })
mkdirSync(reportDir, { recursive: true })
const report = { checks: [], errors: [] }
const pass = (name, detail) => {
  report.checks.push({ name, ok: true, detail })
  console.log('ok  ', name, detail === undefined ? '' : JSON.stringify(detail))
}
process.env.PMM_RENDERER ??= 'software'
const browser = await launchGameBrowser()

async function race(width, height, settings = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, locale: 'zh-TW' })
  await context.addInitScript((settings) => {
    localStorage.setItem('pmm.settings', JSON.stringify({
      language: 'zh-TW', quality: 'low', outlines: false, effects: false, music: false, sound: false, ...settings,
    }))
    localStorage.setItem('pmm.hasDriven', '1')
    localStorage.setItem('pmm.landscapeHint', 'off')
  }, settings)
  const page = await context.newPage()
  page.on('pageerror', (e) => report.errors.push(width + 'x' + height + ': ' + e.message))
  page.setDefaultTimeout(90000)
  console.log('opening touch race', width + '×' + height)
  await page.goto(origin + '?menu=1&telemetry&touch=1', { waitUntil: 'commit' })
  await page.evaluate(() => new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      const button = document.querySelector('.df-home .df-cta, .club-home .cta')
      if (!button) return
      clearInterval(timer)
      clearTimeout(deadline)
      button.click()
      resolve()
    }, 100)
    const deadline = setTimeout(() => {
      clearInterval(timer)
      reject(new Error('Quick race button did not appear'))
    }, 180000)
  }))
  console.log('quick race started, waiting for countdown')
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'race' && window.raceTelemetry.time > 1, undefined, { polling: 100 })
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
  const wait = async (ms) => {
    const target = await page.evaluate((ms) => window.raceTelemetry.time + ms / 1000, ms)
    await page.waitForFunction((time) => window.raceTelemetry.time >= time, target, { polling: 100 })
  }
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
    const knob = () => page.locator('.stick .knob').evaluate((el) => {
      const transform = new DOMMatrix(getComputedStyle(el).transform)
      return { x: transform.m41, y: transform.m42 }
    })
    await finger.move(1, stick.x, stick.y - r * 0.8)
    await wait(150)
    assert.ok((await knob()).y < -r * 0.7)
    assert.equal((await input()).turn, 0)
    pass('vertical deflection moves the knob and keeps steering centred')
    await finger.move(1, stick.x + r * 0.3, stick.y)
    await wait(200)
    const small = (await input()).turn
    assert.ok(small < -0.01 && small > -0.4, 'small deflection gives a small right turn: ' + small)
    pass('small right deflection → partial steer', small)
    await finger.move(1, stick.x - r * 0.6, stick.y + r * 0.8)
    await wait(200)
    const left = (await input()).turn
    const diagonal = await knob()
    assert.ok(left > 0.04 && left < 0.8 && diagonal.x < 0 && diagonal.y > 0)
    assert.ok(Math.hypot(diagonal.x, diagonal.y) <= r + 1)
    pass('diagonal deflection follows both axes and steers proportionally', { left, ...diagonal })
    await page.screenshot({ path: screenshots + '/landscape-diagonal-reset.png' })
    await finger.move(1, stick.x + r * 1.2, stick.y)
    await wait(500)
    const samples = []
    for (let i = 0; i < 6; i++) {
      samples.push((await page.evaluate(() => window.raceTelemetry.steer)))
      await wait(250)
    }
    assert.ok(samples.every((s) => s >= -1.0001 && s < -0.5), 'held full lock stays bounded: ' + samples)
    pass('held full right for 1.5 s: wheel target stays bounded', samples.map((s) => +s.toFixed(3)))
    // Second thumb: brake, then drift and nitro while steering.
    const brake = await box('.touch .brake'),
      drift = await box('.touch .drift'),
      boost = await box('.touch .boost')
    await finger.down(2, brake.x, brake.y)
    await wait(150)
    let i = await input()
    assert.equal(i.brake, 1)
    assert.ok(i.turn < -0.5)
    pass('brake with the right thumb while steering', i)
    await finger.up(2)
    await finger.down(3, drift.x, drift.y)
    await wait(150)
    i = await input()
    assert.equal(i.drift, true)
    assert.ok(i.turn < -0.5)
    pass('drift while steering', { turn: i.turn, drift: i.drift })
    await finger.up(3)
    await finger.down(4, boost.x, boost.y)
    await wait(150)
    i = await input()
    assert.equal(i.boost, true)
    assert.ok(i.turn < -0.5)
    pass('nitro while steering', { turn: i.turn, boost: i.boost })
    await page.screenshot({ path: screenshots + '/landscape-steer-nitro-844x390.png' })
    await finger.up(4)
    // Slide the steering thumb far outside the stick zone: still steering.
    await finger.move(1, stick.x + 420, stick.y - 250)
    await wait(150)
    assert.ok((await input()).turn < -0.35)
    const outside = await knob()
    assert.ok(Math.abs(Math.hypot(outside.x, outside.y) - r) < 1)
    pass('thumb slides out of the stick zone: steering continues')
    await finger.up(1)
    const t0 = Date.now()
    await page.waitForFunction(() => window.raceTelemetry.input.turn === 0, undefined, { polling: 100 })
    assert.deepEqual(await knob(), { x: 0, y: 0 })
    pass('release: steering returns to 0', { ms: Date.now() - t0 })
    const beforeReset = await page.evaluate(() => {
      const { resets, lap, nextGate } = window.raceTelemetry
      return { resets, lap, nextGate }
    })
    const reset = await box('.controls .reset-car')
    assert.equal(await page.locator('.controls .reset-car').getAttribute('aria-label'), '重置車輛')
    await finger.down(5, reset.x, reset.y)
    await finger.up(5)
    await page.waitForFunction((resets) => window.raceTelemetry.resets > resets, beforeReset.resets, { polling: 100 })
    const afterReset = await page.evaluate(() => {
      const { resets, lap, nextGate, gear } = window.raceTelemetry
      return { resets, lap, nextGate, gear }
    })
    assert.deepEqual(afterReset, { ...beforeReset, resets: beforeReset.resets + 1, gear: 1 })
    pass('touch Reset recovers the car and preserves lap and checkpoint progress', afterReset)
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
    report.emulatedFrame = await page.evaluate(() => {
      const { frameMs, stepMs, drawCalls, tier } = window.raceTelemetry
      return { frameMs, stepMs, drawCalls, tier }
    })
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
    await page.screenshot({ path: screenshots + '/portrait-steer-gas-390x844.png' })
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
  // Stuck stick (iPhone report 2026-12-09): a touch whose pointerup never
  // arrives must not lock the stick or the buttons.
  {
    const { context, page, finger, input, wait, box } = await race(390, 844)
    const stick = await box('.touch .stick')
    const r = stick.w * 0.42
    // A "ghost" pointer: pointerdown with no real finger, so no pointerup.
    await page.locator('.touch .stick-zone').evaluate((zone, [x, y]) => {
      zone.setPointerCapture = () => {}
      zone.hasPointerCapture = () => false
      zone.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 991, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }))
      zone.dispatchEvent(new PointerEvent('pointermove', { pointerId: 991, pointerType: 'touch', clientX: x + 80, clientY: y, bubbles: true }))
    }, [stick.x, stick.y])
    await wait(200)
    assert.ok((await input()).turn < -0.5, 'ghost pointer steers right')
    // A new thumb on the stick takes over and steers the other way.
    await finger.down(1, stick.x, stick.y)
    await finger.move(1, stick.x - r * 1.2, stick.y)
    await wait(250)
    assert.ok((await input()).turn > 0.5, 'new thumb takes over the stuck stick: ' + (await input()).turn)
    pass('stuck stick: a new thumb takes it over')
    // Tap Pause with a second finger while steering. iOS sends no click for
    // that tap; CDP cannot lift one of two fingers, so the second finger's
    // pointer events are dispatched directly (isPrimary false, no click).
    await page.locator('.controls button:nth-child(3)').evaluate((b) => {
      const box = b.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2
      for (const type of ['pointerdown', 'pointerup'])
        b.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', isPrimary: false, clientX: x, clientY: y, bubbles: true }))
    })
    await page.waitForFunction(() => window.raceTelemetry.mode === 'pause', undefined, { timeout: 3000 })
    pass('second-finger tap on Pause while steering pauses the race')
    await finger.up(1)
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => window.raceTelemetry.mode === 'race', undefined, { timeout: 3000 })
    // Ghost again, then lift every real finger: the stick must let go.
    await page.locator('.touch .stick-zone').evaluate((zone, [x, y]) => {
      zone.setPointerCapture = () => {}
      zone.hasPointerCapture = () => false
      zone.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 992, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }))
      zone.dispatchEvent(new PointerEvent('pointermove', { pointerId: 992, pointerType: 'touch', clientX: x + 80, clientY: y, bubbles: true }))
    }, [stick.x, stick.y])
    await wait(200)
    assert.ok((await input()).turn < -0.5)
    await finger.down(3, 200, 300)
    await finger.up(3)
    await wait(250)
    assert.equal((await input()).turn, 0, 'no finger on screen: stick released')
    assert.equal(await page.locator('.touch .stick.on').count(), 0)
    pass('stuck stick: lifting every finger releases it')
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
  writeFileSync(reportDir + '/mobile-controls.json', JSON.stringify(report, null, 2))
  await browser.close()
  server.kill()
}
