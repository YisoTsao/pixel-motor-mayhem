// Pixel Comic A/B capture: same start grid in Original and Pixel Comic, then
// a boost on the straight in chase, isometric and cockpit views.
// GAME_URL defaults to the dev server; output goes to screenshots/comic-*.png.
import { launchGameBrowser } from './browser.mjs'
import { writeFileSync } from 'node:fs'
const browser = await launchGameBrowser()
const address = new URL(process.env.GAME_URL || 'http://127.0.0.1:5184')
address.searchParams.set('menu', '1')
address.searchParams.set('comicLab', '1')
address.searchParams.set('telemetry', '1')
const size = { width: 1280, height: 720 }
try {
  const page = await browser.newPage({ viewport: size, locale: 'en-US' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(120000)
  await page.goto(address.href, { waitUntil: 'commit' })
  await page.getByText('Quick race', { exact: true }).waitFor()
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'screenshots/comic-home.png' })
  await page.getByText('Quick race', { exact: true }).click()
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'grid' || window.raceTelemetry?.mode === 'race')
  await page.waitForTimeout(800)
  const toggle = page.locator('.comic-toggle')
  await page.screenshot({ path: 'screenshots/comic-grid.png' })
  await toggle.click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'screenshots/comic-grid-original.png' })
  await toggle.click()
  await page.waitForFunction(() => window.raceTelemetry.mode === 'race')
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.raceTelemetry.speed > 14)
  // Software frames are slow; hold any card at its settled pose for the still.
  await page.addStyleTag({ content: '.pow{animation-delay:-0.45s!important;animation-play-state:paused!important}' })
  await page.keyboard.down('Shift')
  await page.waitForFunction(() => window.raceTelemetry.boost)
  await page.locator('.pow.boost').waitFor()
  await page.screenshot({ path: 'screenshots/comic-boost.png' })
  await page.keyboard.up('Shift')
  await page.keyboard.press('c')
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'screenshots/comic-isometric.png' })
  await page.keyboard.press('c')
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'screenshots/comic-cockpit.png' })
  await page.keyboard.press('c')
  const t = await page.evaluate(() => {
    const r = window.raceTelemetry
    return { comic: r.comic, speed: r.speed, drawCalls: r.drawCalls, triangles: r.triangles, tier: r.tier, frameMs: r.frameMs }
  })
  await page.keyboard.up('w')
  // Other tracks: one chase still each after a short run.
  for (const [track, label] of [
    ['pinewood', 'Pinewood Summit'],
    ['harbor', 'Saltwater Harbor'],
    ['caldera', 'Emberfall Caldera'],
  ]) {
    await page.goto(address.href, { waitUntil: 'commit' })
    await page.getByText('Events', { exact: true }).click()
    await page.getByText(label, { exact: true }).click()
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race')
    await page.keyboard.down('w')
    await page.waitForFunction(() => window.raceTelemetry.speed > 14)
    await page.screenshot({ path: `screenshots/comic-${track}.png` })
    await page.keyboard.up('w')
  }
  // Landscape phone: touch pads, dial and cards must leave the road visible.
  const phone = await browser.newPage({
    viewport: { width: 844, height: 390 },
    locale: 'en-US',
    hasTouch: true,
    isMobile: true,
  })
  phone.on('pageerror', (e) => errors.push(e.message))
  phone.setDefaultTimeout(120000)
  await phone.goto(address.href, { waitUntil: 'commit' })
  await phone.getByText('Quick race', { exact: true }).click()
  await phone.waitForFunction(() => window.raceTelemetry?.mode === 'race')
  await phone.addStyleTag({ content: '.pow{animation-delay:-0.45s!important;animation-play-state:paused!important}' })
  await phone.keyboard.down('w')
  await phone.waitForFunction(() => window.raceTelemetry.speed > 12)
  await phone.keyboard.down('Space')
  await phone.keyboard.down('a')
  await phone.waitForFunction(() => document.querySelector('.pow.drift'), {}, { timeout: 30000 }).catch(() => {})
  await phone.screenshot({ path: 'screenshots/comic-mobile.png' })
  await phone.keyboard.up('a')
  await phone.keyboard.up('Space')
  await phone.keyboard.up('w')
  writeFileSync('reports/comic-capture.json', JSON.stringify({ errors, telemetry: t }, null, 2))
  console.log(JSON.stringify({ errors, telemetry: t }))
} finally {
  await browser.close()
}
