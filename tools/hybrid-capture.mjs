// Hybrid style A/B capture (2026-12-09): the same garage and race chase in
// the hybrid picture (default) and the pixel picture setting.
// GAME_URL defaults to vite preview; output goes to SHOTS (screenshots/hybrid).
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const browser = await launchGameBrowser()
const address = new URL(process.env.GAME_URL || 'http://127.0.0.1:4173')
address.searchParams.set('menu', '1')
address.searchParams.set('telemetry', '1')
const shots = process.env.SHOTS || 'screenshots/hybrid'
mkdirSync(shots, { recursive: true })
const report = { errors: [], looks: {} }
try {
  for (const look of ['hybrid', 'pixel']) {
    for (const [device, viewport] of [
      ['desktop', { width: 1280, height: 720 }],
      ['phone', { width: 390, height: 844 }],
    ]) {
      const page = await browser.newPage({ viewport, locale: 'zh-TW', deviceScaleFactor: device === 'phone' ? 3 : 1 })
      page.on('pageerror', (e) => report.errors.push(`${look}/${device}: ${e.message}`))
      page.setDefaultTimeout(120000)
      await page.addInitScript((pixel) => {
        localStorage.setItem('pmm.settings', JSON.stringify({ pixel, quality: 'high' }))
        localStorage.setItem('pmm.hasDriven', '1')
      }, look === 'pixel')
      await page.goto(address.href, { waitUntil: 'commit' })
      await page.locator('.club-panel').waitFor()
      await page.waitForTimeout(1500)
      await page.screenshot({ path: `${shots}/${look}-${device}-home.png` })
      if (device === 'desktop') {
        await page.goto(address.href.replace('menu=1', 'menu=garage'), { waitUntil: 'commit' })
        await page.locator('.club-panel').waitFor()
        await page.waitForTimeout(1500)
        await page.screenshot({ path: `${shots}/${look}-${device}-garage.png` })
        await page.goto(address.href, { waitUntil: 'commit' })
        await page.locator('.club-panel').waitFor()
      }
      await page.getByText('快速比賽', { exact: false }).first().click()
      await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', null, { timeout: 120000 })
      await page.keyboard.down('w')
      await page.waitForFunction(() => window.raceTelemetry.speed > 14)
      await page.screenshot({ path: `${shots}/${look}-${device}-race.png` })
      await page.keyboard.up('w')
      report.looks[`${look}-${device}`] = await page.evaluate(() => {
        const r = window.raceTelemetry
        return { pixel: r.pixel, render: r.render, tier: r.tier, shadows: r.shadows, drawCalls: r.drawCalls, triangles: r.triangles }
      })
      await page.close()
    }
  }
} finally {
  writeFileSync(`${shots}/report.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
console.log(JSON.stringify(report, null, 2))
if (report.errors.length) process.exit(1)
