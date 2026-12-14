// Carnival daylight check (2026-12-14): the garage and M01 Motorville from a
// few line points. GAME_URL defaults to the dev server; output goes to SHOTS.
// Usage: node tools/carnival-capture.mjs [garage] [race] [track=pinewood]
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync } from 'node:fs'

const origin = process.env.GAME_URL || 'http://127.0.0.1:5190/'
const shots = process.env.SHOTS || 'screenshots/carnival'
const quality = process.env.QUALITY || 'high'
const args = process.argv.slice(2)
const want = (k) => args.length === 0 || args.includes(k)
const trackArg = args.find((a) => a.startsWith('track='))?.slice(6)
const points = (process.env.POINTS || '0,12,30,60,95,130,170').split(',').map(Number)
mkdirSync(shots, { recursive: true })
const browser = await launchGameBrowser()
const errors = []
async function open(params, mobile = false, fresh = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'zh-TW',
  })
  page.setDefaultTimeout(180000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(([q, fresh]) => {
    localStorage.setItem('pmm.settings', JSON.stringify({ quality: q, music: false, sound: false, language: 'zh-TW' }))
    if (!fresh) localStorage.setItem('pmm.hasDriven', '1')
    localStorage.setItem('pmm.landscapeHint', 'off')
  }, [quality, fresh])
  const url = new URL(origin)
  url.searchParams.set('telemetry', '1')
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  await page.goto(url.href, { waitUntil: 'commit' })
  return page
}
try {
  if (want('garage')) {
    const page = await open({ menu: '1' })
    await page.locator('.club-panel').waitFor()
    await page.waitForTimeout(3000)
    await page.screenshot({ path: `${shots}/garage.png` })
    console.log(`${shots}/garage.png`)
    await page.close()
  }
  if (want('race') || trackArg) {
    const page = await open(trackArg ? { track: trackArg } : {}, false, true)
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'grid' || window.raceTelemetry?.mode === 'race')
    await page.waitForTimeout(1500)
    const tag = trackArg || 'm01'
    await page.screenshot({ path: `${shots}/${tag}-grid.png` })
    console.log(`${shots}/${tag}-grid.png`)
    for (const i of points) {
      await page.evaluate((k) => window.raceWarp(k), i)
      await page.waitForTimeout(1200)
      await page.screenshot({ path: `${shots}/${tag}-${i}.png` })
      console.log(`${shots}/${tag}-${i}.png`)
    }
    console.log(JSON.stringify(await page.evaluate(() => {
      const r = window.raceTelemetry
      return { drawCalls: r.drawCalls, triangles: r.triangles, tier: r.tier }
    })))
    await page.close()
  }
} catch (e) {
  errors.push(String(e).split('\n')[0])
} finally {
  await browser.close()
  if (errors.length) console.log('errors', JSON.stringify(errors.slice(0, 10)))
}
