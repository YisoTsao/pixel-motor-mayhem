// 3D course in-game capture (TRACK=pinewood|harbor|caldera|moonlit): starts the GP
// with the autopilot, saves chase stills at timed points and renderer stats.
// Output: screenshots/<track>/race-*.png and reports/<track>-race.json.
// Needs `npm run dev` or a preview build (GAME_URL).
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5184')
const shots = (process.env.SHOTS || '3,20,40,60,80,100').split(',').map(Number)
const track = process.env.TRACK || 'pinewood'
mkdirSync('screenshots/' + track, { recursive: true })
const browser = await launchGameBrowser()
const rows = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text() + ' @ ' + (m.location()?.url || '?')))
  // Name the resource behind any "status of 404" console error.
  const missing = []
  page.on('response', (r) => r.status() >= 400 && missing.push(r.status() + ' ' + new URL(r.url()).pathname))
  page.setDefaultTimeout(400000)
  const url = new URL(base)
  url.searchParams.set('telemetry', '1')
  url.searchParams.set('autopilot', '1')
  url.searchParams.set('track', track)
  const t0 = Date.now()
  await page.goto(url.href, { waitUntil: 'commit' })
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'race')
  const loadMs = Date.now() - t0
  let last = 0
  for (const s of shots) {
    await page.waitForTimeout((s - last) * 1000)
    last = s
    await page.screenshot({ path: `screenshots/${track}/race-${String(s).padStart(3, '0')}s.png` })
    const t = await page.evaluate(() => {
      const r = window.raceTelemetry
      return { speed: r.speed, drawCalls: r.drawCalls, triangles: r.triangles, frameMs: r.frameMs, tier: r.tier, lap: r.lap, place: r.place, index: r.index }
    })
    rows.push({ s, ...t })
    console.log(s, JSON.stringify(t))
  }
  writeFileSync(`reports/${track}-race.json`, JSON.stringify({ loadMs, rows, errors, missing }, null, 2))
  console.log('load ms', loadMs, 'errors', errors, 'missing', missing)
} finally {
  await browser.close()
}
