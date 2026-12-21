import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const executablePath = process.env.CHROME_BIN
const browser = await chromium.launch({
  executablePath,
  args: [
    '--autoplay-policy=document-user-activation-required',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ],
})
mkdirSync('screenshots/road-qa', { recursive: true })
try {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  })
  page.on('pageerror', console.error)
  // Simulate a context that only unlocks on touchend.
  await page.addInitScript(() => {
    window.clips = []
    let tapped = false
    document.addEventListener(
      'touchend',
      () => {
        tapped = true
      },
      true,
    )
    const Native = window.AudioContext
    window.AudioContext = class extends Native {
      constructor() {
        super()
        this.suspend()
      }
      resume() {
        return tapped ? super.resume() : Promise.resolve()
      }
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.clips.push([
        this.context.state,
        this.buffer.duration,
        window.raceTelemetry?.mode,
        window.raceTelemetry?.time,
        performance.now(),
      ])
      return start.apply(this, args)
    }
  })
  await page.goto('http://127.0.0.1:5184/?touch=1&telemetry')
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'grid', null, { timeout: 90000 })
  await page.waitForTimeout(3500)
  console.log(
    await page.evaluate(() => [
      window.raceTelemetry.mode,
      document.querySelector('.count')?.textContent,
      window.clips,
    ]),
  )
  await page.screenshot({ path: 'screenshots/road-qa/tap.png' })
  if (!(await page.locator('.count').textContent()).includes('Tap to start'))
    throw Error('missing tap prompt')
  await page.touchscreen.tap(422, 40)
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', null, { timeout: 90000 })
  await page.waitForTimeout(450)
  const clips = await page.evaluate(() => window.clips.filter(([state]) => state === 'running'))
  console.log(clips)
  assert.equal(
    clips.filter(([, length, mode]) => mode === 'grid' && Math.abs(length - 0.45) < 0.01).length,
    3,
  )
  const go = clips.find(([, length, mode]) => mode === 'race' && Math.abs(length - 0.9) < 0.01)
  const music = clips.find(([, length, mode]) => mode === 'race' && length > 100)
  assert.ok(go && music && music[4] - go[4] < 250, 'race loop should start with GO')
  await page.screenshot({ path: 'screenshots/road-qa/go.png' })
  await page.waitForFunction(() => window.raceTelemetry.time > 2, null, { timeout: 90000 })
  await page.screenshot({ path: 'screenshots/road-qa/chase.png' })
} finally {
  await browser.close()
}
