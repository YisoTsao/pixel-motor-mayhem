// Garage parts view + race minimap check (2026-12-11).
// Parts shop: stills before and after picking a slot and a part (the view
// must not move), with the always-open stats panel. Race: minimap stills on
// M01 and M14 with every car marked, and a no-nitro still at speed (no
// speed lines, no dash overlay).
// Usage: GAME_URL=http://127.0.0.1:5191 node tools/parts-minimap-check.mjs
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5191')
const out = 'screenshots/parts-minimap'
mkdirSync(out, { recursive: true })
const browser = await launchGameBrowser()
const report = {}
try {
  // ---- parts shop
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-TW' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(240000)
  await page.addInitScript(() => localStorage.setItem('pmm.profile.tokens.qa', '1'))
  const url = new URL(base)
  url.searchParams.set('menu', 'parts')
  await page.goto(url.href, { waitUntil: 'commit' })
  await page.locator('.part-card').first().waitFor()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${out}/parts-0-start.png` })
  const tabs = page.locator('.slot-bar .tab')
  await tabs.nth(1).click()
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${out}/parts-1-slot.png` })
  await page.locator('.part-card').nth(1).click()
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${out}/parts-2-pick.png` })
  await page.locator('.part-card').nth(2).click()
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${out}/parts-3-pick.png` })
  report.parts = {
    allStatsOpen: await page.locator('.all-stats .seg-stats > div').count(),
    folded: await page.locator('details.all-stats').count(),
    errors,
  }
  await page.close()
  // ---- race minimap and no-nitro still
  for (const track of ['motorville', 'moonlit']) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
    const errs = []
    p.on('pageerror', (e) => errs.push(e.message))
    p.setDefaultTimeout(400000)
    const u = new URL(base)
    u.searchParams.set('telemetry', '1')
    u.searchParams.set('autopilot', '1')
    if (track === 'motorville') u.searchParams.set('menu', '1')
    else u.searchParams.set('track', track)
    await p.goto(u.href, { waitUntil: 'commit' })
    if (track === 'motorville') {
      await p.getByText('Quick race', { exact: true }).waitFor()
      await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Quick race'))?.click())
    }
    await p.waitForFunction(() => window.raceTelemetry?.mode === 'race')
    await p.waitForTimeout(12000)
    await p.screenshot({ path: `${out}/race-${track}.png` })
    await p.locator('canvas.minimap').screenshot({ path: `${out}/minimap-${track}.png` })
    const state = await p.evaluate(() => ({
      boost: window.raceTelemetry.boost,
      speedKmh: Math.round(window.raceTelemetry.speed * 3.6),
      dash: Number(getComputedStyle(document.querySelector('.dash-fx')).opacity),
      pow: document.querySelectorAll('.pow').length,
    }))
    report[track] = { ...state, errors: errs }
    console.log(track, JSON.stringify(report[track]))
    await p.close()
  }
  writeFileSync('reports/parts-minimap.json', JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report.parts))
} finally {
  await browser.close()
}
