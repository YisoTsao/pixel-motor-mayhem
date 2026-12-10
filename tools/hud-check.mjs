// Racing HUD V9 layout check: starts a race at several viewports (desktop,
// phone portrait and landscape with touch), measures the HUD elements and
// reports overlaps and elements off screen. Screenshots + report:
// screenshots/hud-v9/<w>x<h>.png and reports/hud-v9.json.
// Needs a preview build: GAME_URL=http://127.0.0.1:5191 node tools/hud-check.mjs
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5191')
const out = 'screenshots/hud-v9' + (process.env.WARP ? '-pit' : '')
mkdirSync(out, { recursive: true })
const sizes = [
  [1280, 720, false],
  [1920, 1080, false],
  [390, 844, true],
  [360, 740, true],
  [844, 390, true],
  [740, 360, true],
]
// HUD parts that must not overlap each other.
const parts = {
  rank: '.hud.rank',
  minimap: '.minimap',
  speed: '.speed',
  buttons: '#ui .controls .icon-button',
  pitCards: '.pit-cards:not([hidden])',
  stick: '.touch .stick-zone > *, .touch .steer',
  pedals: '.touch .pedals button',
}
const browser = await launchGameBrowser()
const report = []
try {
  for (const [w, h, touch] of sizes) {
    const ctx = await browser.newContext(
      touch
        ? { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }
        : { viewport: { width: w, height: h }, locale: 'en-US' },
    )
    const page = await ctx.newPage()
    page.setDefaultTimeout(300000)
    const url = new URL(base)
    url.searchParams.set('telemetry', '1')
    url.searchParams.set('autopilot', '1')
    url.searchParams.set('track', process.env.TRACK || 'pinewood')
    await page.goto(url.href, { waitUntil: 'commit' })
    const hint = page.locator('dialog.landscape-hint .choices button:nth-child(2)')
    await Promise.race([
      page.waitForFunction(() => window.raceTelemetry?.mode === 'race'),
      hint.waitFor({ timeout: 300000 }).then(() => hint.evaluate((b) => b.click())).catch(() => {}),
    ])
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race')
    // WARP=i puts the player before the pit lane so the upgrade cards show.
    if (process.env.WARP) await page.evaluate((i) => window.raceWarp(i), Number(process.env.WARP))
    await page.waitForTimeout(2500)
    const rects = await page.evaluate((sel) => {
      const outR = {}
      for (const [name, s] of Object.entries(sel)) {
        const list = [...document.querySelectorAll(s)].filter((e) => {
          const r = e.getBoundingClientRect(),
            cs = getComputedStyle(e)
          return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('[hidden]')
        })
        if (list.length)
          outR[name] = list.map((e) => {
            const r = e.getBoundingClientRect()
            return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]
          })
      }
      return { rects: outR, vw: innerWidth, vh: innerHeight }
    }, parts)
    const problems = []
    const names = Object.keys(rects.rects)
    const hit = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1
    for (let i = 0; i < names.length; i++)
      for (let j = i + 1; j < names.length; j++)
        for (const a of rects.rects[names[i]]) for (const b of rects.rects[names[j]]) if (hit(a, b)) problems.push(`${names[i]} overlaps ${names[j]}`)
    for (const [name, list] of Object.entries(rects.rects))
      for (const r of list) if (r[0] < -1 || r[1] < -1 || r[2] > rects.vw + 1 || r[3] > rects.vh + 1) problems.push(`${name} off screen`)
    await page.screenshot({ path: `${out}/${w}x${h}.png` })
    const row = { size: `${w}x${h}`, touch, rects: rects.rects, problems: [...new Set(problems)] }
    report.push(row)
    console.log(row.size, row.problems.length ? row.problems.join('; ') : 'ok', JSON.stringify(row.rects))
    await ctx.close()
  }
  writeFileSync(process.env.WARP ? 'reports/hud-v9-pit.json' : 'reports/hud-v9.json', JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
