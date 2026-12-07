// Race HUD + touch controls capture (Mobile Analog Control V5.0).
// Serves dist/ (run `npm run build` first), starts a quick race with touch
// controls forced on and screenshots the race at phone viewports.
// Output: screenshots/mobile-controls/<label>-<w>x<h>.png
// Usage: LABEL=after node tools/race-controls-capture.mjs  (SIZES=390x844,844x390)
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { launchGameBrowser } from './browser.mjs'

const label = process.env.LABEL || 'after'
const sizes = (process.env.SIZES || '390x844,844x390').split(',').map((s) => s.split('x').map(Number))
const port = 5299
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
const out = 'screenshots/mobile-controls'
mkdirSync(out, { recursive: true })
const browser = await launchGameBrowser()
try {
  for (const [width, height] of sizes) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-TW' })
    await context.addInitScript(() => {
      localStorage.setItem('pmm.settings', JSON.stringify({ language: 'zh-TW', quality: 'low', music: false, sound: false }))
      localStorage.setItem('pmm.hasDriven', '1')
      localStorage.setItem('pmm.landscapeHint', 'off')
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => console.error(width + 'x' + height + ': ' + e.message))
    page.setDefaultTimeout(90000)
    await page.goto(origin + '?menu=1&telemetry&touch=1')
    await page.waitForSelector('.club-home .cta')
    await page.locator('.club-home .cta').first().click()
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race' && window.raceTelemetry.time > 2.5)
    await page.waitForTimeout(400)
    const file = out + '/' + label + '-' + width + 'x' + height + '.png'
    await page.screenshot({ path: file })
    console.log('saved', file)
    await context.close()
  }
} finally {
  await browser.close()
  server.kill()
}
