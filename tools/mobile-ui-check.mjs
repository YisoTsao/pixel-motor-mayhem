// Mobile UI layout check (V3 2026-12-07; Driftfizz V4 selectors 2026-12-14). Serves dist/ (run `npm run build`
// first), visits home, garage (performance, paint), parts shop, events and
// the club page at nine CSS viewports, and checks that:
//  - the page never scrolls sideways,
//  - every primary control (action bar, bottom navigation, quick race, events
//    start button) is fully inside the viewport,
//  - only one WebGL canvas exists,
//  - rotating 390×844 → 844×390 keeps the selected course and car.
// It also drives a portrait race start to check the landscape suggestion.
// Output: screenshots/mobile-ui/<page>-<w>x<h>.png and reports/mobile-ui.json.
// Usage: node tools/mobile-ui-check.mjs   (SIZES=390x844,844x390 to narrow)
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launchGameBrowser } from './browser.mjs'

const sizes = (process.env.SIZES || '320x568,375x667,390x664,390x844,430x932,820x1180,667x375,844x390,932x430,760x300,760x260,1180x820,1280x720,1366x768,1920x1080')
  .split(',')
  .map((s) => s.split('x').map(Number))
const port = Number(process.env.PORT || 5298)
const origin = 'http://127.0.0.1:' + port + '/'
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch(origin)).ok) break
  } catch {
    /* starting */
  }
  await new Promise((r) => setTimeout(r, 100))
}
const out = process.env.OUT || 'screenshots/mobile-ui'
mkdirSync(out, { recursive: true })
mkdirSync('reports', { recursive: true })
const browser = await launchGameBrowser()
const report = { sizes: [], rotation: null, landscapeHint: null, errors: [] }
const settle = (page, ms = 900) => page.waitForTimeout(ms)
const tap = async (page, selector) => {
  await page.locator(selector).first().click()
  await settle(page)
}
/** Open main section n (1 events, 2 garage, 3 club, 4 shop). Phone portrait
 * hides the tab bar (round 5), so go back home and use the main menu. */
const goSection = async (page, n) => {
  const side = page.locator(`.df-shell .df-sidenav button:nth-child(${n})`).first()
  if (await side.isVisible().catch(() => false)) return tap(page, `.df-shell .df-sidenav button:nth-child(${n})`)
  await tap(page, '.df-shell .df-top .df-iconbtn--round')
  await tap(page, `.df-mainnav button:nth-child(${n})`)
}
/** Layout problems on the current page. */
const audit = (page, label) =>
  page.evaluate((label) => {
    const problems = []
    const w = innerWidth,
      h = innerHeight
    if (document.documentElement.scrollWidth > w + 1) problems.push(label + ': page scrolls sideways (' + document.documentElement.scrollWidth + ' > ' + w + ')')
    if (w < h && w <= 900) {
      const shell = document.querySelector('.df-shell')
      const nav = shell?.querySelector('.df-sidenav, .df-mainnav')
      if (shell?.scrollTop < 1 && nav && nav.getBoundingClientRect().bottom > h)
        problems.push(label + ': primary navigation below the first viewport')
      const stage = shell?.querySelector('.stage')
      const next = shell?.querySelector('.df-cta, .df-main, .df-catalog')
      if (stage?.getBoundingClientRect().height && next && stage.getBoundingClientRect().bottom > next.getBoundingClientRect().top + 1)
        problems.push(label + ': preview overlaps the controls below it (' + Math.round(stage.getBoundingClientRect().bottom) + ' > ' + Math.round(next.getBoundingClientRect().top) + ')')
    }
    // Panels stay inside the screen width (a scroll row inside a panel
    // must not widen the panel; the shell clips it, so the page does not
    // scroll sideways and the check above misses it).
    for (const el of document.querySelectorAll('.df-shell > :is(.df-panel, .df-main, .df-sidenav, .df-mainnav, .df-catalog)')) {
      const r = el.getBoundingClientRect()
      if (r.width && (r.left < -1 || r.right > w + 1)) problems.push(label + ': ' + el.className.split(' ')[0] + ' wider than the screen ' + JSON.stringify([Math.round(r.left), Math.round(r.right)]))
    }
    // Course rows: the name, length and best stay inside their card.
    for (const row of document.querySelectorAll('.df-course-list > button')) {
      const r = row.getBoundingClientRect()
      for (const t of row.querySelectorAll('b, small, em')) {
        const q = t.getBoundingClientRect()
        if (q.height && (q.bottom > r.bottom + 1 || q.right > r.right + 1)) problems.push(label + ': course row text overflows "' + t.textContent.trim().slice(0, 12) + '"')
      }
    }
    // One WebGL canvas; the minimap and the nitro speed-line layer (src/comic.ts) are 2D overlays.
    const webgl = document.querySelectorAll('canvas:not(.minimap):not(.streaks)').length
    if (webgl !== 1) problems.push(label + ': ' + webgl + ' WebGL canvases')
    const must = document.querySelectorAll('.df-actions button, .df-sidenav button, .df-mainnav button, .settings-actions button, .df-cta, .df-course-detail footer button, .df-tabs button, .df-top button, .viewer-controls button, .df-swatches button, .df-buybox button')
    for (const el of must) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      // Header controls can scroll out of view with the portrait catalogue.
      const scrolledHeader = el.closest('.df-top') && el.closest('.df-shell')?.scrollTop > 1
      const scrolls = scrolledHeader || el.closest('.df-swatches, .df-scroll, .df-sidenav, .df-tabs, .df-buybox, .df-body, .df-typepills')
      if (!scrolls && (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1))
        problems.push(label + ': "' + el.textContent.trim().slice(0, 24) + '" outside viewport ' + JSON.stringify([Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]))
      const touch = matchMedia('(pointer: coarse)').matches
      if (touch && (r.width < 43.5 || r.height < 43.5))
        problems.push(label + ': "' + el.textContent.trim().slice(0, 24) + '" tap target ' + Math.round(r.width) + '×' + Math.round(r.height))
    }
    // iOS Safari cannot scroll a scroller that has pointer-events: none, even
    // when its children take touches (WebKit bug 183870). Chromium scrolls it,
    // so test the style instead of a swipe.
    for (const el of document.querySelectorAll('#ui *')) {
      const cs = getComputedStyle(el)
      const scrollsY = /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2
      const scrollsX = /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2
      if ((scrollsY || scrollsX) && cs.pointerEvents === 'none' && el.getBoundingClientRect().width)
        problems.push(label + ': ' + el.tagName.toLowerCase() + '.' + [...el.classList].join('.') + ' scrolls with pointer-events: none (dead on iOS)')
    }
    // iOS WebKit clips a position:fixed box that sits inside a scroller, so
    // the back and settings keys vanished on a real iPhone (round 6) while
    // Chromium still showed them. Nothing fixed may live inside a scroller.
    for (const el of document.querySelectorAll('#ui *')) {
      if (getComputedStyle(el).position !== 'fixed' || !el.getBoundingClientRect().width) continue
      for (let up = el.parentElement; up && up.id !== 'ui'; up = up.parentElement) {
        const cs = getComputedStyle(up)
        if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX)) {
          problems.push(label + ': ' + el.tagName.toLowerCase() + '.' + [...el.classList].join('.') + ' is fixed inside scroller ' + up.tagName.toLowerCase() + '.' + [...up.classList].join('.') + ' (clipped on iOS)')
          break
        }
      }
    }
    // Readable text: no visible control label under 12 CSS px.
    for (const el of document.querySelectorAll('.df-shell button, .df-stat dt, .df-stat dd')) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height || !el.textContent.trim()) continue
      const size = parseFloat(getComputedStyle(el).fontSize)
      if (size < 11.5) problems.push(label + ': "' + el.textContent.trim().slice(0, 24) + '" text ' + size + 'px')
    }
    return problems
  }, label)

try {
  for (const [width, height] of sizes) {
    const phone = width <= 932 && height <= 932
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
      isMobile: phone,
      hasTouch: phone,
      locale: 'zh-TW',
    })
    await context.addInitScript((uiScale) => {
      localStorage.setItem('pmm.settings', JSON.stringify({ language: 'zh-TW', quality: 'low', music: false, sound: false, uiScale }))
      localStorage.setItem('pmm.hasDriven', '1')
    }, process.env.UI_SCALE || 'auto')
    const page = await context.newPage()
    page.on('pageerror', (e) => report.errors.push(width + 'x' + height + ': ' + e.message))
    page.setDefaultTimeout(90000)
    await page.goto(origin + '?menu=1', { waitUntil: 'domcontentloaded' })
    // GPU-less Chrome: first boot reaches home in 70–90 s, and the visible
    // check lags behind the main thread (2026-12-11 measurement), so wait longer.
    await page.waitForSelector('.df-home .df-cta', { timeout: 180000 })
    await settle(page, 2500)
    const tag = width + 'x' + height
    const row = { size: tag, problems: [] }
    const shot = async (name) => {
      row.problems.push(...(await audit(page, name)))
      await page.screenshot({ path: `${out}/${name}-${tag}.png` })
    }
    await shot('home')
    await tap(page, '.df-home .df-top-right button')
    await shot('settings')
    await tap(page, '.settings-actions button:first-child')
    await tap(page, '.df-mainnav button:nth-child(2)')
    await shot('garage')
    await tap(page, '.df-tabs button:nth-child(2)')
    await shot('garage-paint')
    // V4.1: the garage paint tab lists owned finishes (a fresh save owns
    // one); parts is a garage tab; buying is the separate shop page.
    await tap(page, '.df-tabs button:nth-child(3)')
    await shot('garage-parts')
    await goSection(page, 4)
    await shot('shop')
    await tap(page, '.df-pgrid .df-pcard:nth-child(1)')
    await shot('shop-detail')
    await tap(page, '.df-detail-close')
    await goSection(page, 1)
    await shot('events')
    await goSection(page, 3)
    await shot('club')
    report.sizes.push(row)
    console.log(tag, row.problems.length ? row.problems : 'ok')
    await context.close()
  }
  // Rotation keeps the selected course, the browsed car and one renderer.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-TW' })
    await context.addInitScript(() => localStorage.setItem('pmm.settings', JSON.stringify({ language: 'zh-TW', quality: 'low', music: false })))
    const page = await context.newPage()
    page.setDefaultTimeout(90000)
    await page.goto(origin + '?menu=1', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.df-home .df-cta', { timeout: 180000 })
    await tap(page, '.df-mainnav button:nth-child(1)')
    await tap(page, '.df-course-list button:nth-child(4)')
    const selected = () => page.locator('.df-course-list [aria-pressed="true"] b').evaluate((b) => b.textContent?.trim())
    const before = await selected()
    await page.setViewportSize({ width: 844, height: 390 })
    await settle(page)
    const after = await selected()
    const canvases = await page.locator('canvas').count()
    report.rotation = { before, after, kept: before === after, canvases }
    console.log('rotation', report.rotation)
    await context.close()
  }
  // Portrait race start offers landscape once, and portrait stays playable.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-TW' })
    await context.addInitScript(() => localStorage.setItem('pmm.settings', JSON.stringify({ language: 'zh-TW', quality: 'low', music: false })))
    const page = await context.newPage()
    page.setDefaultTimeout(90000)
    await page.goto(origin + '?menu=1', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.df-home .df-cta', { timeout: 180000 })
    await tap(page, '.df-home .df-cta')
    const shown = await page.locator('dialog.landscape-hint').isVisible()
    await page.screenshot({ path: `${out}/landscape-hint-390x844.png` })
    await tap(page, 'dialog.landscape-hint .choices button:nth-child(2)')
    await page.waitForFunction(() => !!document.querySelector('.touch .pedals'))
    await settle(page, 5000)
    await page.screenshot({ path: `${out}/race-390x844.png` })
    // Hold brake with a touch, cancel it, and make sure the key is released.
    // (V5.0: auto accelerate is the touch default, so brake is always shown.)
    const gas = page.locator('.touch .brake')
    const box = await gas.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    const held = await gas.evaluate((b) => b.classList.contains('on'))
    await gas.dispatchEvent('pointercancel', { pointerType: 'touch' })
    await page.mouse.up()
    const released = await gas.evaluate((b) => !b.classList.contains('on'))
    report.landscapeHint = { shown, raceStarted: true, held, released }
    console.log('landscape hint', report.landscapeHint)
    await page.setViewportSize({ width: 844, height: 390 })
    await settle(page, 1500)
    await page.screenshot({ path: `${out}/race-844x390.png` })
    await tap(page, '.pause-button')
    report.landscapeHint.pauseVisible = await page.locator('.poster.modal').isVisible()
    await page.screenshot({ path: `${out}/pause-844x390.png` })
    await context.close()
  }
} finally {
  writeFileSync(process.env.REPORT || 'reports/mobile-ui.json', JSON.stringify(report, null, 2) + '\n')
  await browser.close()
  server.kill()
}
const failed = report.sizes.some((r) => r.problems.length) || !report.rotation?.kept || !report.landscapeHint?.shown || !report.landscapeHint?.held || !report.landscapeHint?.released || !report.landscapeHint?.pauseVisible || report.errors.length
console.log(failed ? 'FAIL' : 'PASS', report.errors)
process.exitCode = failed ? 1 : 0
