// M14 sprint check: autopilot from the summit start to the finish at the
// foot; logs progress every 15 s and the finish time (or where it stalled).
// Needs a preview build: GAME_URL=http://127.0.0.1:5191 node tools/sprint-check.mjs
import { launchGameBrowser } from './browser.mjs'
import { writeFileSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5191')
const browser = await launchGameBrowser()
const log = []
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, locale: 'en-US' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(400000)
  const url = new URL(base)
  url.searchParams.set('telemetry', '1')
  url.searchParams.set('autopilot', '1')
  url.searchParams.set('track', 'moonlit')
  await page.goto(url.href, { waitUntil: 'commit' })
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'race')
  const t0 = Date.now()
  let last
  while (Date.now() - t0 < Number(process.env.LIMIT_S || 1500) * 1000) {
    await page.waitForTimeout(15000)
    const r = await page.evaluate(() => {
      const t = window.raceTelemetry
      return { mode: t.mode, time: +t.time.toFixed(1), lap: t.lap, gate: t.nextGate, speed: +(t.speed * 3.6).toFixed(0), resets: t.resets, x: +t.position.x.toFixed(0), z: +t.position.z.toFixed(0), y: +t.position.y.toFixed(0) }
    })
    log.push(r)
    console.log(JSON.stringify(r))
    if (r.mode !== 'race') break
    if (last && Math.hypot(r.x - last.x, r.z - last.z) < 2 && r.speed < 3) console.log('stalled?')
    last = r
  }
  writeFileSync('reports/m14-sprint.json', JSON.stringify({ log, errors }, null, 2))
  console.log('errors', errors)
} finally {
  await browser.close()
}
