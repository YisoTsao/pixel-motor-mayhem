import {launchGameBrowser} from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const browser=await launchGameBrowser()
const address = new URL(process.env.GAME_URL || 'http://127.0.0.1:5184')
address.searchParams.set('menu', '1')
const url = address.href
mkdirSync('screenshots', { recursive: true })
mkdirSync('reports', { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(150000)
  await page.goto(url, { waitUntil: 'commit' })
  await page.getByText('Quick race', { exact: true }).waitFor()
  const shot = async (name) => page.screenshot({ path: 'screenshots/' + name + '.png' })
  await page.waitForTimeout(350)
  await shot('home')
  await page.getByText('Quick race', { exact: true }).click()
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', {}, { timeout: 90000 })
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.raceTelemetry.speed > 11)
  await shot('chase')
  await page.keyboard.press('c')
  await shot('isometric')
  await page.keyboard.press('c')
  await shot('cockpit')
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  const pause = await page.evaluate(() => window.raceTelemetry.time)
  await page.waitForTimeout(250)
  assert.equal(await page.evaluate(() => window.raceTelemetry.time), pause)
  await page.getByText('Resume', { exact: true }).click()
  await page.keyboard.press('r')
  const samples = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const data = []
        function sample() {
          data.push(window.raceTelemetry)
          if (data.length === 120) resolve(data)
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      }),
  )
  const quantile = (field, q) =>
    samples.map((s) => s[field]).sort((a, b) => a - b)[Math.floor((samples.length - 1) * q)]
  const metrics = {
    renderer:await page.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl2');const ext=gl.getExtension('WEBGL_debug_renderer_info');return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)}),
    chrome: browser.version(),
    size: [1280, 720],
    samples: 120,
    frameMedian: quantile('frameMs', 0.5),
    frameP95: quantile('frameMs', 0.95),
    physicsFrameP95: quantile('physicsMs', 0.95),
    physicsStepP95:quantile('stepMs',.95),
    last: samples.at(-1),
    errors,
  }
  await page.close()
  const mobile = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  })
  const m = await mobile.newPage()
  m.setDefaultTimeout(150000)
  await m.goto(url, { waitUntil: 'commit' })
  await m.getByText('Quick race', { exact: true }).tap()
  // Touch now defaults to a manual gas pedal: hold it with one finger.
  const pedal = await m.locator('.pedals .gas').boundingBox()
  const touchClient = await mobile.newCDPSession(m)
  await touchClient.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: pedal.x + pedal.width / 2, y: pedal.y + pedal.height / 2 }],
  })
  await m.waitForFunction(() => window.raceTelemetry?.speed > 4, {}, { timeout: 90000 })
  await m.getByRole('button', { name: 'View · C', exact: true }).tap()
  await m.screenshot({ path: 'screenshots/mobile.png' })
  metrics.touchCamera = await m.evaluate(() => window.raceTelemetry.cam)
  assert.equal(metrics.touchCamera, 1)
  assert.deepEqual(errors, [])
  writeFileSync('reports/browser.json', JSON.stringify(metrics, null, 2))
  console.log(metrics)
} finally {
  await browser.close()
}
