// Garage stat bar + phone nitro check (2026-12-11): the parts panel with a
// part preview (gain in a second flat colour on one continuous bar), and a
// portrait-phone race with nitro held (edge glow, no streaks, no text).
// Usage: GAME_URL=http://127.0.0.1:5191 node tools/garage-bar-nitro-check.mjs
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5191')
const out = 'screenshots/parts-minimap'
mkdirSync(out, { recursive: true })
const browser = await launchGameBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-TW' })
  page.setDefaultTimeout(240000)
  const url = new URL(base)
  url.searchParams.set('menu', 'parts')
  await page.goto(url.href, { waitUntil: 'commit' })
  await page.locator('.part-card').first().waitFor()
  await page.locator('.part-card').nth(1).click()
  await page.waitForTimeout(800)
  const box = page.locator('.compare-box')
  await box.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await box.screenshot({ path: `${out}/stats-gain.png` })
  await page.close()
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' })
  phone.setDefaultTimeout(240000)
  await phone.addInitScript(() => localStorage.setItem('pmm.landscapeHint', 'off'))
  const u = new URL(base)
  u.searchParams.set('menu', '1')
  u.searchParams.set('telemetry', '1')
  await phone.goto(u.href, { waitUntil: 'commit' })
  await phone.getByText('Quick race', { exact: true }).waitFor()
  await phone.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Quick race'))?.click())
  await phone.waitForFunction(() => window.raceTelemetry?.mode === 'race')
  await phone.keyboard.down('ArrowUp')
  await phone.waitForTimeout(2500)
  await phone.keyboard.down('ShiftLeft')
  await phone.waitForTimeout(800)
  const s = await phone.evaluate(() => ({ streaks: document.querySelector('.dash-fx')?.classList.contains('with-streaks'), dash: getComputedStyle(document.querySelector('.dash-fx')).opacity, boost: window.raceTelemetry.boost }))
  await phone.screenshot({ path: `${out}/nitro-phone-css.png` })
  console.log(JSON.stringify(s))
} finally {
  await browser.close()
}
