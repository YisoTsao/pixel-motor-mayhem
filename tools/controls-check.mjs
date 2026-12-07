import { launchGameBrowser } from './browser.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const browser = await launchGameBrowser(),
  report = {}
try {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  })
  const p = await context.newPage()
  p.setDefaultTimeout(90000)
  await p.goto('http://127.0.0.1:5186/?menu&telemetry')
  const btn = (name) => p.getByRole('button', { name, exact: true })
  // Steering is a strip of two halves, the pedals are buttons.
  const control = (name) =>
    name === '◀' || name === '▶' ? p.locator('.steer b').nth(name === '◀' ? 0 : 1) : btn(name)
  await btn('Settings').tap()
  await p.getByLabel('Pixel resolution').selectOption('high')
  // V5.0: this check drives the older arrow pads with a manual gas pedal;
  // the analog stick has its own check (tools/analog-controls-check.mjs).
  await p.getByLabel('Throttle').selectOption('manual')
  await p.getByLabel('Touch steering').selectOption('buttons')
  await p.getByLabel('Club music').uncheck()
  await p.screenshot({ path: 'screenshots/settings.png' })
  await btn('Back').tap()
  await p.reload()
  await btn('Settings').tap()
  assert.equal(await p.getByLabel('Pixel resolution').inputValue(), 'high')
  assert.equal(await p.getByLabel('Throttle').inputValue(), 'manual')
  assert.equal(await p.getByLabel('Touch steering').inputValue(), 'buttons')
  assert.equal(await p.getByLabel('Club music').isChecked(), false)
  await p.getByLabel('Pixel resolution').selectOption('low')
  await btn('Back').tap()
  // Seed garage tokens so the performance shop can sell two parts (40 each).
  await p.evaluate(() => {
    const key = 'motorville.profile.1',
      saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    localStorage.setItem(key, JSON.stringify({ ...saved, version: 1, tokens: 100 }))
  })
  await p.reload()
  await btn('Garage').tap()
  await btn('Performance').tap()
  await p.getByLabel('engine').selectOption('E02')
  await p.getByLabel('rear').selectOption('R02')
  report.tokensAfterShop = await p.evaluate(
    () => JSON.parse(localStorage.getItem('motorville.profile.1')).tokens,
  )
  assert.equal(report.tokensAfterShop, 20)
  await p.screenshot({ path: 'screenshots/workbench.png' })
  await btn('Test drive').tap()
  await p.waitForFunction(() => window.raceTelemetry.time > 1.2)
  report.practiceKit = await p.evaluate(() => window.raceTelemetry.kit)
  assert.equal(report.practiceKit.engine, 'E02')
  assert.equal(report.practiceKit.rear, 'R02')
  assert.equal(await p.evaluate(() => window.raceTelemetry.throttle), 0)
  const client = await context.newCDPSession(p)
  async function touch(label, field, threshold) {
    const b = await control(label).boundingBox()
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }],
    })
    await p.waitForFunction(([k, t]) => Math.abs(window.raceTelemetry[k]) > t, [field, threshold])
    await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await p.waitForFunction((k) => Math.abs(window.raceTelemetry[k]) < 0.01, field)
  }
  await touch('Gas', 'throttle', 0.55)
  await touch('◀', 'steer', 0.3)
  await touch('Brake', 'braking', 0.3)
  // Sliding the left thumb across the strip switches direction without lifting.
  const left = await control('◀').boundingBox(),
    right = await control('▶').boundingBox()
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: left.x + left.width / 2, y: left.y + left.height / 2 }],
  })
  await p.waitForFunction(() => window.raceTelemetry.steer > 0.3)
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: right.x + right.width / 2, y: right.y + right.height / 2 }],
  })
  await p.waitForFunction(() => window.raceTelemetry.steer < -0.3)
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForFunction(() => Math.abs(window.raceTelemetry.steer) < 0.01)
  report.slideSteer = true
  const points = []
  for (const label of ['Gas', '▶', 'Drift']) {
    const box = await control(label).boundingBox()
    points.push({ id: points.length + 1, x: box.x + box.width / 2, y: box.y + box.height / 2 })
  }
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: points.slice(0, 1),
  })
  await p.waitForFunction(() => window.raceTelemetry.speed > 12)
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
  await p.waitForFunction(() => window.raceTelemetry.drift > 0.4)
  await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await p.waitForFunction(
    () => window.raceTelemetry.drift < 0.01 && window.raceTelemetry.throttle < 0.01,
  )
  await touch('Turbo', 'boost', 0)
  report.canceledInputs = ['gas', 'steering', 'brake', 'drift', 'turbo']
  report.preferencesSurvivedReload = true
  await btn('Tune').tap()
  await btn('Leave test drive').tap()
  await btn('Quick race').tap()
  report.raceKit = await p.evaluate(() => window.raceTelemetry.kit)
  // Garage parts carry into every race (DECISION_LOG 2026-12-04).
  assert.deepEqual(report.raceKit, { engine: 'E02', tires: 'T01', suspension: 'S01', rear: 'R02' })
  writeFileSync('reports/touch-workbench.json', JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
