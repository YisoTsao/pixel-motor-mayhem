// Course capture: starts a Grand Prix on every course, drives a few seconds
// and saves a chase still plus an isometric overview, with renderer stats.
// Output: screenshots/track-<id>-chase.png, -iso.png, reports/tracks-capture.json.
import { launchGameBrowser } from './browser.mjs'
import { writeFileSync } from 'node:fs'
const browser = await launchGameBrowser()
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5184')
const ids = (process.env.TRACKS || 'motorville,cactus,seabreeze,metro,alpine,jungle,airfield').split(',')
const rows = []
try {
  for (const id of ids) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(180000)
    const url = new URL(base)
    url.searchParams.set('telemetry', '1')
    url.searchParams.set('autopilot', '1')
    if (id === 'motorville') url.searchParams.set('menu', '1')
    else url.searchParams.set('track', id)
    await page.goto(url.href, { waitUntil: 'commit' })
    if (id === 'motorville') {
      await page.getByText('Quick race', { exact: true }).click()
    }
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race')
    await page.keyboard.down('w')
    await page.waitForFunction(() => window.raceTelemetry.speed > 20 * 3.6 || window.raceTelemetry.speed > 20, null, { timeout: 60000 }).catch(() => {})
    await page.waitForTimeout(Number(process.env.DRIVE_MS || 6000))
    await page.screenshot({ path: `screenshots/track-${id}-chase.png` })
    const t = await page.evaluate(() => {
      const r = window.raceTelemetry
      return { speed: r.speed, drawCalls: r.drawCalls, triangles: r.triangles, frameMs: r.frameMs, tier: r.tier }
    })
    await page.keyboard.up('w')
    await page.keyboard.press('c')
    await page.waitForTimeout(600)
    await page.screenshot({ path: `screenshots/track-${id}-iso.png` })
    rows.push({ id, ...t, errors })
    console.log(id, JSON.stringify(t), errors.length ? errors : '')
    await page.close()
  }
  writeFileSync('reports/tracks-capture.json', JSON.stringify(rows, null, 2))
} finally {
  await browser.close()
}
