// Start-grid view check: the player's car and road must not be covered by the
// car behind. Stills from the countdown to 3 s after GO on desktop, phone
// portrait and phone landscape, driving off and standing still.
// Needs `npm run dev` or a preview build (GAME_URL). OUT=dir, TRACK=id.
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5184')
const track = process.env.TRACK || 'motorville'
const out = process.env.OUT || 'screenshots/grid-camera'
mkdirSync(out, { recursive: true })
const screens = {
  desktop: { viewport: { width: 1077, height: 606 } },
  portrait: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  landscape: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
}
const browser = await launchGameBrowser()
try {
  for (const [name, options] of Object.entries(screens))
    for (const drive of process.env.DRIVE ? [process.env.DRIVE] : ['go', 'idle']) {
      const context = await browser.newContext({ locale: 'en-US', ...options })
      const page = await context.newPage()
      page.setDefaultTimeout(180000)
      page.on('pageerror', (e) => console.log(name, drive, 'page error', e.message))
      const url = new URL(base)
      url.searchParams.set('telemetry', '1')
      if (name !== 'desktop') url.searchParams.set('touch', '1')
      if (drive === 'go') url.searchParams.set('autopilot', '1')
      if (track !== 'motorville') url.searchParams.set('track', track)
      // A standing player: the touch default accelerates by itself.
      if (drive === 'idle')
        await page.addInitScript(() => localStorage.setItem('pmm.settings', JSON.stringify({ autoThrottle: false })))
      await page.goto(url.href, { waitUntil: 'commit' })
      await page.waitForFunction(() => window.raceTelemetry?.mode === 'grid')
      await page.waitForTimeout(600)
      await page.screenshot({ path: `${out}/${track}-${name}-${drive}-grid.png` })
      for (const at of [0.5, 2, 3.5]) {
        await page.waitForFunction((t) => window.raceTelemetry.mode === 'race' && window.raceTelemetry.time >= t, at)
        await page.screenshot({ path: `${out}/${track}-${name}-${drive}-${at}.png` })
      }
      await context.close()
      console.log(name, drive, 'done')
    }
} finally {
  await browser.close()
}
