// Hybrid garage check (2026-12-09): every car in the garage, stock and with a
// full set of visible shop parts, plus one race grid with all three cars.
// GAME_URL defaults to vite preview; output goes to SHOTS (screenshots/smooth-garage).
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const browser = await launchGameBrowser()
const address = new URL(process.env.GAME_URL || 'http://127.0.0.1:4173')
address.searchParams.set('telemetry', '1')
const shots = process.env.SHOTS || 'screenshots/smooth-garage'
mkdirSync(shots, { recursive: true })
const cars = ['V01', 'V02', 'V03']
const modded = {
  engine: 'E04', intake: 'I03', exhaust: 'X03', gearbox: 'G04', tires: 'T04', suspension: 'S04',
  brakes: 'B03', rear: 'R04', nitro: 'N04', weight: 'W03', rims: 'M03', neon: 'L02', decal: 'D03',
}
const profile = (vehicle, kit) => ({
  version: 1, tokens: 345, unlocked: [0], paint: 0, vehicle, cars,
  parts: Object.values(modded), kits: kit ? { [vehicle]: kit } : {},
})
const report = { errors: [], shots: [] }
try {
  for (const id of cars)
    for (const [label, kit] of [['stock', null], ['modded', modded]]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-TW' })
      page.on('pageerror', (e) => report.errors.push(`${id}/${label}: ${e.message}`))
      page.setDefaultTimeout(120000)
      await page.addInitScript((p) => {
        localStorage.setItem('motorville.profile.1', JSON.stringify(p))
        localStorage.setItem('pmm.settings', JSON.stringify({ quality: 'high' }))
        localStorage.setItem('pmm.hasDriven', '1')
      }, profile(id, kit))
      const url = new URL(address)
      url.searchParams.set('menu', 'garage')
      await page.goto(url.href, { waitUntil: 'commit' })
      await page.locator('.club-panel').waitFor()
      await page.waitForTimeout(2500)
      const path = `${shots}/garage-${id}-${label}.png`
      await page.screenshot({ path })
      report.shots.push(path)
      await page.close()
    }
  // Race grid: player in a modded Cherry Bomb, bots rotate V02, V03, V01.
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-TW' })
  page.on('pageerror', (e) => report.errors.push(`race: ${e.message}`))
  page.setDefaultTimeout(120000)
  await page.addInitScript((p) => {
    localStorage.setItem('motorville.profile.1', JSON.stringify(p))
    localStorage.setItem('pmm.settings', JSON.stringify({ quality: 'high' }))
    localStorage.setItem('pmm.hasDriven', '1')
  }, profile('V01', modded))
  const url = new URL(address)
  url.searchParams.set('menu', '1')
  await page.goto(url.href, { waitUntil: 'commit' })
  await page.getByText('快速比賽', { exact: false }).first().waitFor()
  // Software frames are slow: click from the page so Playwright does not wait
  // on a busy main thread for the click to settle.
  await page.evaluate(() =>
    [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('快速比賽'))?.click(),
  )
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'grid' || window.raceTelemetry?.mode === 'race')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${shots}/race-grid.png` })
  report.shots.push(`${shots}/race-grid.png`)
  report.race = await page.evaluate(() => {
    const r = window.raceTelemetry
    return { drawCalls: r.drawCalls, triangles: r.triangles, render: r.render, tier: r.tier }
  })
} catch (e) {
  report.errors.push(String(e).split('\n')[0])
} finally {
  writeFileSync(`${shots}/report.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
console.log(JSON.stringify(report, null, 2))
if (report.errors.length) process.exit(1)
