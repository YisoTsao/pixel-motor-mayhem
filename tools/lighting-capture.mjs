// Lighting stills: underglow and night lights on the race tracks and in the
// garage. Needs `npm run dev` (GAME_URL). OUT=dir, TRACKS=a,b, CAR=V01,
// GLOW=L03, AT=seconds after GO, NITRO=1 holds Shift (boost) from 1 s.
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5184')
const out = process.env.OUT || 'screenshots/lighting'
const tracks = (process.env.TRACKS || 'caldera,moonlit,motorville').split(',')
const car = process.env.CAR || 'V01'
const glow = process.env.GLOW || 'L03'
const times = (process.env.AT || '2.5').split(',').map(Number)
mkdirSync(out, { recursive: true })
const save = {
  version: 1,
  difficulty: 'easy',
  cars: ['V01', car],
  vehicle: car,
  parts: [glow],
  kits: { [car]: { neon: glow } },
}
const browser = await launchGameBrowser()
try {
  for (const track of tracks) {
    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 720 } })
    const page = await context.newPage()
    page.setDefaultTimeout(240000)
    page.on('pageerror', (e) => console.log(track, 'page error', e.message))
    await page.addInitScript((s) => localStorage.setItem('motorville.profile.1', JSON.stringify(s)), save)
    const url = new URL(base)
    url.searchParams.set('telemetry', '1')
    url.searchParams.set('autopilot', '1')
    url.searchParams.set('car', car)
    if (track !== 'motorville') url.searchParams.set('track', track)
    await page.goto(url.href, { waitUntil: 'commit' })
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'grid')
    await page.waitForTimeout(800)
    await page.screenshot({ path: `${out}/${track}-grid.png` })
    if (process.env.NITRO) {
      await page.waitForFunction(() => window.raceTelemetry.mode === 'race' && window.raceTelemetry.time >= 1)
      await page.keyboard.down('Shift')
    }
    for (const at of times) {
      await page.waitForFunction((t) => window.raceTelemetry.mode === 'race' && window.raceTelemetry.time >= t, at)
      await page.screenshot({ path: `${out}/${track}-${at}.png` })
    }
    await context.close()
    console.log(track, 'done')
  }
} finally {
  await browser.close()
}
