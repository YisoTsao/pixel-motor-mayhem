// Race screen check (2026-12-11, user: pause modal style, pit cards block the
// view, dark shadow on the car nose, phone nitro without a dash feel).
// Phone portrait and landscape with touch: cockpit and chase stills, nitro,
// pit offer near the pit lane, pause and discard modals; desktop for nitro.
// Also the countdown plate (2026-12-11).
// Usage: GAME_URL=http://127.0.0.1:5191 TRACK=pinewood OUT=screenshots/race-screen node tools/race-screen-check.mjs
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5191')
const out = process.env.OUT || 'screenshots/race-screen'
const track = process.env.TRACK || 'pinewood'
const warp = Number(process.env.WARP || 240)
mkdirSync(out, { recursive: true })
const sizes = (process.env.SIZES || '390x664t,844x390t,1280x720').split(',')
const browser = await launchGameBrowser()
const report = []
try {
  for (const size of sizes) {
    const touch = size.endsWith('t')
    const [w, h] = size.replace('t', '').split('x').map(Number)
    const ctx = await browser.newContext(
      touch
        ? { viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'zh-TW' }
        : { viewport: { width: w, height: h }, locale: 'zh-TW' },
    )
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(400000)
    const url = new URL(base)
    url.searchParams.set('telemetry', '1')
    url.searchParams.set('track', track)
    await page.goto(url.href, { waitUntil: 'commit' })
    const hint = page.locator('dialog.landscape-hint .choices button:nth-child(2)')
    const countdown = () => page.waitForSelector('#ui .count b', { timeout: 400000 })
    await Promise.race([
      countdown(),
      hint
        .waitFor({ timeout: 400000 })
        .then(async () => {
          await page.waitForTimeout(400)
          await page.screenshot({ path: `${out}/${w}x${h}-landscape-hint.png` })
          await hint.evaluate((b) => b.click())
        })
        .catch(() => {}),
    ])
    const tag = `${w}x${h}`
    // Countdown plate (2026-12-11 HUD unify): shot just after the punch-in.
    await countdown()
      .then(async () => {
        await page.waitForTimeout(500)
        await page.screenshot({ path: `${out}/${tag}-countdown.png` })
      })
      .catch(() => {})
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race')
    await page.keyboard.down('w')
    await page.waitForTimeout(3000)
    await page.screenshot({ path: `${out}/${tag}-chase.png` })
    // chase -> isometric -> cockpit
    await page.keyboard.press('c')
    await page.keyboard.press('c')
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${out}/${tag}-cockpit.png` })
    await page.keyboard.down('a')
    await page.waitForTimeout(700)
    await page.screenshot({ path: `${out}/${tag}-cockpit-left.png` })
    await page.keyboard.up('a')
    await page.keyboard.down('ShiftLeft')
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/${tag}-cockpit-nitro.png` })
    await page.keyboard.press('c')
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${out}/${tag}-chase-nitro.png` })
    const nitro = await page.evaluate(() => ({
      dash: document.querySelector('.dash-fx')?.classList.contains('on'),
      boosting: window.raceTelemetry?.boosting,
    }))
    await page.keyboard.up('ShiftLeft')
    await page.evaluate((i) => window.raceWarp?.(i), warp)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${out}/${tag}-pit.png` })
    const pit = await page.evaluate(() => {
      const box = document.querySelector('.pit-cards:not([hidden])')
      if (!box) return null
      const r = box.getBoundingClientRect()
      return { x: r.x, y: r.y, w: r.width, h: r.height, cards: box.children.length }
    })
    await page.keyboard.up('w')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${out}/${tag}-pause.png` })
    await page.evaluate(() => [...document.querySelectorAll('#ui button')].find((b) => /重新開始|Restart/.test(b.textContent))?.click())
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/${tag}-confirm.png` })
    report.push({ size, nitro, pit, errors })
    await ctx.close()
  }
} finally {
  writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report))
  await browser.close()
}
