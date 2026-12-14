// Name tags during a race and the post-finish spectator mode (2026-12-12):
// quick race on M01 with the player on autopilot; shots mid-race, at the
// finish, after the banner docks, and after switching to two other cars.
// Run `npm run build` first. Shots: screenshots/vehicles/spectate/.
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launchGameBrowser } from '../browser.mjs'

const port = 5198,
  out = 'screenshots/vehicles/spectate'
mkdirSync(out, { recursive: true })
const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'pipe' })
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('vite preview did not start')), 60000)
  server.stdout.on('data', (d) => String(d).includes('Local') && (clearTimeout(t), resolve()))
})
const report = { errors: [], shots: [] }
const browser = await launchGameBrowser()
try {
  // VIEW=844x390 runs as a touch phone (landscape race layout).
  const [w, h] = (process.env.VIEW || '1280x720').split('x').map(Number),
    phone = !!process.env.VIEW
  const context = await browser.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, locale: process.env.LOCALE || 'zh-TW' })
  const page = await context.newPage()
  page.on('pageerror', (e) => report.errors.push(String(e)))
  await page.goto(`http://127.0.0.1:${port}/?menu&telemetry&autopilot&labCar=${process.env.CAR || 'V05'}`, { waitUntil: 'commit' })
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /Quick race|快速比賽/.test(b.textContent || '')), null, { timeout: 300000 })
  await page.getByRole('button', { name: /Quick race|快速比賽/ }).click({ timeout: 120000, noWaitAfter: true })
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', null, { timeout: 180000 })
  const shot = async (name) => {
    const file = `${out}/${process.env.VIEW ? process.env.VIEW + '-' : ''}${name}.png`
    await page.screenshot({ path: file })
    const s = await page.evaluate(() => ({
      t: +window.raceTelemetry.time.toFixed(1),
      lap: window.raceTelemetry.lap,
      tags: [...document.querySelectorAll('.name-tag')].filter((e) => e.style.visibility === 'visible').map((e) => e.textContent),
      watching: document.querySelector('.spectate b')?.textContent ?? null,
      banner: document.querySelector('.finish-banner')?.className ?? null,
      timer: document.querySelector('.finish-timer')?.textContent ?? null,
    }))
    report.shots.push({ name, ...s })
    console.log(name, JSON.stringify(s))
  }
  await page.waitForFunction(() => window.raceTelemetry.time >= 6, null, { timeout: 300000 })
  await shot('race-tags')
  await page.waitForFunction(() => window.raceTelemetry.lap > 3, null, { timeout: 900000, polling: 250 })
  await page.waitForTimeout(800)
  await shot('finish')
  await page.waitForTimeout(3500)
  await shot('docked')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(1500)
  await shot('watch-next')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(1500)
  await shot('watch-next2')
  await page.locator('.spectate button').first().click()
  await page.waitForTimeout(1500)
  await shot('watch-prev-button')
} finally {
  await browser.close()
  server.kill()
}
writeFileSync('reports/vehicles-spectate.json', JSON.stringify(report, null, 1) + '\n')
console.log('page errors:', report.errors.length, report.errors.slice(0, 3))
