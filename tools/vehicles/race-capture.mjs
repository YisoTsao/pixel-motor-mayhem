// In-race stills of a V2.0 lab car (`?labCar=`) on the real courses, player on
// autopilot: grid, drift, nitro, cockpit and chase. Serves the production
// build with `vite preview` (run `npm run build` first).
//   CAR=V05 TRACKS=motorville,moonlit node tools/vehicles/race-capture.mjs
// Stills: screenshots/vehicles/race/<car>-<track>-<shot>.png
// Report: reports/vehicles-race-<car>.json (telemetry per shot, page errors).
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launchGameBrowser } from '../browser.mjs'

const car = process.env.CAR || 'V05'
const tracks = (process.env.TRACKS || 'motorville,moonlit').split(',')
const port = 5196
const out = 'screenshots/vehicles/race'
mkdirSync(out, { recursive: true })
const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'pipe' })
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('vite preview did not start')), 60000)
  server.stdout.on('data', (d) => String(d).includes('Local') && (clearTimeout(t), resolve()))
})
const report = { car, date: new Date().toISOString(), tracks: {} }
const browser = await launchGameBrowser()
try {
  for (const track of tracks) {
    const r = (report.tracks[track] = { errors: [], shots: [] })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.on('pageerror', (e) => r.errors.push(String(e)))
    page.on('response', (x) => x.status() >= 400 && !x.url().endsWith('favicon.ico') && r.errors.push(`${x.status()} ${x.url()}`))
    await page.goto(`http://127.0.0.1:${port}/?track=${track}&menu&telemetry&autopilot&labCar=${car}`, { waitUntil: 'commit' })
    await page.evaluate(() => localStorage.setItem('pmm.settings', JSON.stringify({ quality: 'high', effects: true, outlines: true, autoThrottle: false })))
    await page.reload({ waitUntil: 'commit' })
    await page.waitForFunction(
      () => ['grid', 'race'].includes(window.raceTelemetry?.mode) || [...document.querySelectorAll('button')].some((b) => /Quick race|快速比賽/.test(b.textContent || '')),
      null,
      { timeout: 300000 },
    )
    const quick = page.getByRole('button', { name: /Quick race|快速比賽/ })
    if (await quick.isVisible().catch(() => false)) {
      await page.screenshot({ path: `${out}/${car}-${track}-menu.png` })
      await quick.click({ timeout: 120000, noWaitAfter: true })
    }
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', null, { timeout: 180000 })
    const until = (t) => page.waitForFunction((t) => window.raceTelemetry.time >= t, t, { timeout: 120000, polling: 50 })
    const shot = async (name) => {
      const file = `${out}/${car}-${track}-${name}.png`
      await page.screenshot({ path: file })
      const s = await page.evaluate(() => {
        const t = window.raceTelemetry
        return { t: +t.time.toFixed(2), speed: +t.speed.toFixed(1), slip: +t.slip.toFixed(2), frameMs: t.frameMs, drawCalls: t.drawCalls, triangles: t.triangles, botLods: t.botLods }
      })
      r.shots.push({ name, file, ...s })
      console.log(track, name, JSON.stringify(s))
    }
    const k = page.keyboard
    await until(3)
    await shot('start')
    await until(12)
    const left = await page.evaluate(() => window.raceTelemetry.guide?.turn > 0)
    await k.down('Space')
    await k.down(left ? 'KeyA' : 'KeyD')
    await until(13)
    await shot('drift')
    await k.up(left ? 'KeyA' : 'KeyD')
    await k.up('Space')
    await until(18)
    await k.down('ShiftLeft')
    await until(19)
    await shot('nitro')
    await k.up('ShiftLeft')
    // Camera views: chase -> ... cycle with C until the cockpit shows.
    for (let i = 0; i < 4; i++) {
      await k.press('KeyC')
      await page.waitForTimeout(400)
      await shot('view' + (i + 1))
    }
    await page.close()
  }
} finally {
  await browser.close()
  server.kill()
}
writeFileSync(`reports/vehicles-race-${car}.json`, JSON.stringify(report, null, 1) + '\n')
for (const [t, r] of Object.entries(report.tracks)) console.log(t, 'page errors:', r.errors.length ? r.errors.join(' | ') : 0)
