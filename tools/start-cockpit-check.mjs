// Race start + first-person check (2026-12-11).
// Stills every 0.5 s from the countdown into the first seconds of the race
// (no star burst in the middle of the screen), then cockpit stills while
// driving and steering (wheel visible, no dark cabin).
// Usage: GAME_URL=http://127.0.0.1:5191 TRACK=pinewood node tools/start-cockpit-check.mjs
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5191')
const track = process.env.TRACK || 'motorville'
const out = `screenshots/start-cockpit/${track}`
mkdirSync(out, { recursive: true })
const browser = await launchGameBrowser()
const report = { track, errors: [] }
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-TW' })
  p.on('pageerror', (e) => report.errors.push(e.message))
  p.setDefaultTimeout(400000)
  const u = new URL(base)
  u.searchParams.set('telemetry', '1')
  if (track === 'motorville') u.searchParams.set('menu', '1')
  else u.searchParams.set('track', track)
  await p.goto(u.href, { waitUntil: 'commit' })
  if (track === 'motorville') {
    await p.locator('.club-home .cta').first().waitFor({ timeout: 300000 })
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => /快速|Quick/.test(b.textContent ?? ''))?.click())
  }
  await p.waitForFunction(() => window.raceTelemetry?.mode === 'race')
  await p.keyboard.down('w')
  for (let k = 0; k < 14; k++) {
    await p.screenshot({ path: `${out}/start-${String(k).padStart(2, '0')}.png` })
    await p.waitForTimeout(500)
  }
  // Cockpit view: chase -> isometric -> cockpit.
  await p.keyboard.press('c')
  await p.keyboard.press('c')
  await p.waitForTimeout(1500)
  await p.screenshot({ path: `${out}/cockpit-straight.png` })
  await p.keyboard.down('a')
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${out}/cockpit-left.png` })
  await p.keyboard.up('a')
  await p.keyboard.down('d')
  await p.waitForTimeout(900)
  await p.screenshot({ path: `${out}/cockpit-right.png` })
  await p.keyboard.up('d')
  await p.keyboard.up('w')
  report.telemetry = await p.evaluate(() => ({ speed: window.raceTelemetry.speed, view: window.raceTelemetry.view }))
} finally {
  writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report))
  await browser.close()
}
