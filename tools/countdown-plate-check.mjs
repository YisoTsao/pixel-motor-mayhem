// 起跑倒數框檢查（2026-12-18）：各裝置尺寸下，倒數框不得蓋住起跑格上的車，
// 也不得與頂部 HUD（名次、小地圖、暫停鍵等）重疊。
// 用法：先開 dev server，再 GAME_URL=http://127.0.0.1:5173 node tools/countdown-plate-check.mjs
// 輸出 reports/countdown-plate.json 與 screenshots/countdown-plate/<名稱>.png
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'

const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5173')
base.searchParams.set('menu', '1')
const devices = [
  ['desktop-1920x1080', 1920, 1080, false],
  ['desktop-1440x900', 1440, 900, false],
  ['desktop-1280x720', 1280, 720, false],
  ['desktop-1024x640', 1024, 640, false],
  ['tablet-land-1180x820', 1180, 820, true],
  ['tablet-port-820x1180', 820, 1180, true],
  ['tablet-port-768x1024', 768, 1024, true],
  ['phone-land-844x390', 844, 390, true],
  ['phone-land-667x375', 667, 375, true],
  ['phone-port-390x844', 390, 844, true],
  ['phone-port-375x667', 375, 667, true],
]
const only = process.argv[2]
mkdirSync('screenshots/countdown-plate', { recursive: true })
mkdirSync('reports', { recursive: true })
const browser = await launchGameBrowser()
const results = []
try {
  for (const [name, width, height, touch] of devices) {
    if (only && !name.includes(only)) continue
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, locale: 'zh-TW' })
    await context.addInitScript(() => {
      localStorage.setItem('pmm.settings', JSON.stringify({ language: 'zh-TW', quality: 'low', musicVolume: 0, soundVolume: 0 }))
      localStorage.setItem('pmm.hasDriven', '1')
    })
    const page = await context.newPage()
    page.setDefaultTimeout(120000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(base.href)
    const quick = page.locator('.df-cta').first()
    await quick.waitFor()
    // Upright screens ask to turn the device (on the home screen and again
    // at the race); keep playing upright.
    const upright = page.getByText('繼續直式遊玩', { exact: true })
    const keepUpright = async () => {
      await page.waitForTimeout(800)
      if (await upright.isVisible().catch(() => false)) await upright.tap()
    }
    await keepUpright()
    await (touch ? quick.tap() : quick.click())
    await keepUpright()
    try {
      await page.waitForFunction(() => window.raceTelemetry?.mode === 'grid', {}, { timeout: 60000 })
    } catch {
      await page.screenshot({ path: `screenshots/countdown-plate/${name}-FAILED.png` })
      console.log(name, 'never reached the grid; see screenshot')
      await context.close()
      continue
    }
    // Let the "3" punch settle, then read the plate on "2" (no animation).
    await page.waitForFunction(() => document.querySelector('#ui .count')?.dataset.v === '2')
    await page.waitForTimeout(500)
    const probe = await page.evaluate(() => {
      const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)] }
      const plateEl = document.querySelector('#ui .count')
      const plate = r(plateEl)
      const hud = [...document.querySelectorAll('#ui > *')]
        .filter((e) => e !== plateEl && !e.hidden && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden')
        .map((e) => ({ cls: e.className, box: r(e) }))
        .filter(({ box }) => box[2] > box[0] && box[3] > box[1])
        // Full-screen layers (touch control host, overlays) are not HUD pieces.
        .filter(({ box }) => (box[2] - box[0]) * (box[3] - box[1]) < innerWidth * innerHeight * 0.3)
      return { plate, hud, cars: window.raceTelemetry.carsOnScreen }
    })
    const hit = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
    // Covered share of each car's on-screen box (the player's own car included).
    const cars = probe.cars
      .map((box, i) => (box ? { i, cover: +(hit(probe.plate, box) / ((box[2] - box[0]) * (box[3] - box[1]))).toFixed(2) } : null))
      .filter((c) => c && c.cover > 0)
    const hudHits = probe.hud.filter((h) => hit(probe.plate, h.box) > 0).map((h) => h.cls)
    const worst = Math.max(0, ...cars.map((c) => c.cover))
    // Room for the plate: under the top HUD in its column, above every car.
    const inView = probe.cars.filter((b) => b && b[3] > 0 && b[1] < height && b[2] > 0 && b[0] < width)
    const carsTop = Math.min(...inView.map((b) => b[1]))
    const hudBottom = Math.max(0, ...probe.hud.filter((h) => h.box[1] < height * 0.4 && h.box[0] < probe.plate[2] + 20 && h.box[2] > probe.plate[0] - 20).map((h) => h.box[3]))
    const row = { name, width, height, carsTop, hudBottom, plate: probe.plate, carsCovered: cars, worstCover: worst, hudOverlap: hudHits, errors }
    results.push(row)
    console.log(`${name.padEnd(22)} hud↓${String(hudBottom).padStart(4)} cars↑${String(carsTop).padStart(4)} plate ${probe.plate.join(',').padEnd(18)} worst car cover ${(worst * 100).toFixed(0).padStart(3)}%  hud overlap: ${hudHits.join(' | ') || '-'}${errors.length ? '  ERR ' + errors[0] : ''}`)
    await page.screenshot({ path: `screenshots/countdown-plate/${name}.png` })
    await context.close()
  }
} finally {
  await browser.close()
}
writeFileSync('reports/countdown-plate.json', JSON.stringify(results, null, 2))
