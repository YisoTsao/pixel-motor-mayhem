// Mechanism capture: on each circuit, waits for the timed closure, parks the
// player car before the closed stretch and saves a chase and an overhead
// still. Output: screenshots/mechanism-<id>-{chase,iso}.png.
import { launchGameBrowser } from './browser.mjs'
const browser = await launchGameBrowser()
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5184')
const ids = (process.env.TRACKS || 'metro,alpine,jungle,airfield,pier,maple,works').split(',')
try {
  for (const id of ids) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
    page.setDefaultTimeout(240000)
    const url = new URL(base)
    url.searchParams.set('telemetry', '1')
    url.searchParams.set('track', id)
    await page.goto(url.href, { waitUntil: 'commit' })
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race' && window.raceTelemetry.crossing)
    await page.waitForFunction(() => window.raceTelemetry.crossing.phase === 'warning')
    const span = await page.evaluate(() => window.raceTelemetry.crossing.span)
    await page.evaluate((i) => window.raceWarp(i), span[0] - 4)
    await page.waitForFunction(() => window.raceTelemetry.crossing.phase === 'closed' && window.raceTelemetry.crossing.progress > 0.4)
    await page.screenshot({ path: `screenshots/mechanism-${id}-chase.png` })
    await page.keyboard.press('c')
    await page.waitForTimeout(400)
    await page.screenshot({ path: `screenshots/mechanism-${id}-iso.png` })
    console.log(id, 'captured')
    await page.close()
  }
} finally {
  await browser.close()
}
