// Driftfizz V4.2 acceptance (docs/redesign-v4/VISUAL_QA_REPORT.md). Serves dist/.
// Part 1, every size: nothing overlaps, the navigation answers, the last list
// item can be reached. Part 2: touch, rotation, previews, purchase, toolbar
// height, safe area, iframe and a paused race.
// Usage: npm run build && node tools/mobile-v42-check.mjs   (SIZES=… ENGINE=webkit LAYOUT_ONLY=1)
// Output: reports/mobile-v42.json
import { writeFileSync } from 'node:fs'
import { webkit } from 'playwright'
import { openGame, pages, save, serve } from './mobile-v42-lib.mjs'

const sizes = (process.env.SIZES || '320x568,360x640,390x664,390x844,430x932,820x1180,568x320,667x375,844x390,932x430,667x300,844x280,1024x768,1440x900,1920x1080')
  .split(',').map((s) => s.split('x').map(Number))
const engine = process.env.ENGINE || 'chrome'
const launch = () => (engine === 'webkit' ? webkit.launch({ executablePath: process.env.WEBKIT_BIN || undefined }) : undefined)
const server = await serve(5319)
const report = { date: new Date().toISOString(), engine, layout: {}, functions: {}, errors: [] }
const isPhone = ([w, h]) => (w < h ? w <= 1199 : h <= 500)

/** Runs in the page: layout problems of the open page. */
const audit = async (phone) => {
  const bad = []
  const W = innerWidth, H = innerHeight
  const shell = document.querySelector('.df-shell')
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 18)
  const hit = (e) => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && (e === t || e.contains(t)) }
  const inside = (e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= W + 1 && r.bottom <= H + 1 }
  if (document.documentElement.scrollWidth > W + 1) bad.push('page scrolls sideways')
  if (!phone) return bad
  if (shell.scrollHeight > shell.clientHeight + 1) bad.push('shell content taller than the screen by ' + (shell.scrollHeight - shell.clientHeight))
  const nav = [...shell.querySelectorAll('.df-sidenav button, .df-mainnav button')].filter(shown)
  // The garage, shop, club and events pages have no side keys held sideways.
  const keyless = W > H && shell.matches('.df-garage, .df-parts, .df-shop, .df-club, .df-events')
  if (nav.length !== (keyless ? 0 : 4)) bad.push('navigation keys: ' + nav.length)
  const keys = [...nav, ...shell.querySelectorAll('.df-top button, .df-tabs button, .df-shopcats button, .df-slotpicker, .df-actions button, .df-buybox button, .df-detail button, .viewer-controls button, .settings-actions button, .df-cta')].filter(shown)
  for (const k of keys) {
    const r = k.getBoundingClientRect()
    if (!inside(k)) bad.push('outside the screen: ' + name(k))
    else if (!k.disabled && !hit(k)) bad.push('covered: ' + name(k))
    if (r.height < 43.5 || r.width < 39.5) bad.push('small key ' + name(k) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))
    if (k.scrollWidth > k.clientWidth + 2) bad.push('text leaves its key: ' + name(k))
  }
  // The car's region: nothing but its own keys may lie on top.
  const viewer = shell.querySelector('.stage .club-viewer')
  if (viewer && shown(viewer) && !shell.matches('.df-club, .df-home, .df-settings')) {
    const r = viewer.getBoundingClientRect()
    for (const fx of [0.03, 0.25, 0.5, 0.75, 0.97]) for (const fy of [0.04, 0.3, 0.6, 0.96]) {
      const t = document.elementFromPoint(r.x + r.width * fx, r.y + r.height * fy)
      if (t && !viewer.contains(t)) bad.push('car region covered by ' + t.className)
    }
    if (r.height < 84) bad.push('car region only ' + Math.round(r.height) + ' tall')
  }
  // One vertical scroller for the page content (the settings category column
  // and the landscape rail are navigation), and its last item is reachable.
  const scrollers = [...shell.querySelectorAll('*')].filter((e) => shown(e) && /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2 && !e.matches('.df-sidenav, .df-catnav, .df-typepills, .df-shopfilters'))
  if (scrollers.length > 1) bad.push('vertical scrollers: ' + scrollers.map((e) => e.className).join(' | '))
  for (const s of scrollers) {
    const keep = s.scrollTop
    s.scrollTop = 1e6
    const last = [...s.querySelectorAll('button, .df-stat, input, select, .record-board > *')].filter(shown).at(-1) ?? s.lastElementChild
    const r = last.getBoundingClientRect(), b = s.getBoundingClientRect()
    if (r.bottom > b.bottom + 1 || r.top < b.top - 1) bad.push('last item cut: ' + name(last))
    else if (!hit(last)) bad.push('last item covered: ' + name(last))
    if (b.height < 70) bad.push('list only ' + Math.round(b.height) + ' tall')
    s.scrollTop = keep
  }
  for (const v of shell.querySelectorAll('.df-value, .df-changes > span')) {
    if (!shown(v)) continue
    const r = v.getBoundingClientRect()
    if (r.right > W + 1 || v.scrollWidth > v.clientWidth + 3) bad.push('number cut: ' + v.textContent)
  }
  return [...new Set(bad)]
}

const check = (key, ok, detail) => {
  report.functions[key] = { ok: !!ok, detail }
  console.log(ok ? 'ok  ' : 'FAIL', key, detail ?? '')
}
try {
  for (const touch of [true, false]) {
    const list = sizes.filter((s) => isPhone(s) === touch)
    if (!list.length) continue
    const browser = await launch()
    const game = await openGame(server.origin, { size: list[0], touch, errors: report.errors, browser, settings: { uiScale: process.env.UI_SCALE || 'auto', language: process.env.LANG_UI || 'zh-TW' } })
    for (const [width, height] of list) {
      await game.page.setViewportSize({ width, height })
      const found = {}
      for (const [name, open] of Object.entries(pages)) {
        await open(game.page)
        await game.page.waitForTimeout(120)
        const bad = await game.page.evaluate(audit, touch)
        if (bad.length) found[name] = bad
      }
      report.layout[width + 'x' + height] = found
      console.log(width + 'x' + height, Object.keys(found).length ? JSON.stringify(found, null, 1) : 'ok')
    }
    await game.browser.close()
  }
  if (!process.env.LAYOUT_ONLY && engine === 'chrome') {
    const { page, context, browser } = await openGame(server.origin, { size: [390, 844], touch: true, errors: report.errors })
    const cdp = await context.newCDPSession(page)
    // A full device rotation: setViewportSize alone keeps the old screen size
    // and orientation, and Chrome then drops swipes that start near an edge.
    const turn = async (width, height) => {
      await page.setViewportSize({ width, height })
      const type = width > height ? 'landscapePrimary' : 'portraitPrimary'
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, screenWidth: width, screenHeight: height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type, angle: width > height ? 90 : 0 } })
      await page.waitForTimeout(250)
    }
    const stored = () => page.evaluate(() => localStorage.getItem('motorville.profile.1'))
    const box = (sel) => page.locator(sel).first().boundingBox()
    const swipe = async (x, y, dx, dy) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      for (let i = 1; i <= 12; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 12, y: y + (dy * i) / 12 }] })
        await page.waitForTimeout(16)
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await page.waitForTimeout(350)
    }
    const middle = (b) => [b.x + b.width / 2, b.y + b.height / 2]
    // <dialog> reports its close event a moment later.
    const settle = () => page.waitForTimeout(250)
    const top = (sel) => page.locator(sel).first().evaluate((e) => Math.round(e.scrollTop))
    const picture = async (sel) => (await page.screenshot({ clip: await box(sel) })).toString('base64')
    await page.evaluate(() => { window.__canvas = document.querySelector('#world') })
    for (const [w, h] of [[390, 844], [844, 390]]) {
      const tag = w + 'x' + h + ' '
      await turn(w, h)
      await page.waitForTimeout(500)
      await pages['shop-parts'](page)
      const list = await box('.df-pgrid')
      await swipe(list.x + list.width / 2, list.y + list.height - 20, 0, -160)
      check(tag + 'list scrolls with a finger', (await top('.df-pgrid')) > 60, await top('.df-pgrid'))
      check(tag + 'swipe did not pick a product', (await page.locator('.df-detail.empty').count()) === 1)
      // Stop the turntable, then drag the car: the picture changes, the list stays.
      if ((await page.locator('.spin').getAttribute('aria-pressed')) === 'true') await page.locator('.spin').tap()
      await page.waitForTimeout(250)
      const still = await picture('.club-viewer'), at = await top('.df-pgrid')
      await page.waitForTimeout(300)
      const steady = (await picture('.club-viewer')) === still
      const [cx, cy] = middle(await box('.club-viewer'))
      await swipe(cx, cy, 90, 30)
      check(tag + 'dragging turns the car, list stays', (await picture('.club-viewer')) !== still && (await top('.df-pgrid')) === at, { steadyBefore: steady })
      const row = await box(h < 740 ? '.df-shopfilters' : '.df-typepills')
      await swipe(row.x + row.width - 30, row.y + row.height / 2, -170, 0)
      check(tag + 'type pills slide', (await page.locator(h < 740 ? '.df-shopfilters' : '.df-typepills').evaluate((e) => e.scrollLeft)) > 60)
      await pages.settings(page)
      // Phones on their side list every group in one scroll (no category keys).
      if (await page.locator('.df-catnav button').nth(3).isVisible()) {
        await page.locator('.df-catnav button').nth(3).tap()
        await page.waitForTimeout(700)
      }
      const slider = page.locator('.df-slider input').first()
      await slider.scrollIntoViewIfNeeded()
      const s = await slider.boundingBox(), was = await slider.inputValue()
      await swipe(s.x + s.width * 0.4, s.y + s.height / 2, s.width * (Number(was) > 1.2 ? -0.35 : 0.35), 0)
      check(tag + 'slider follows the finger', (await slider.inputValue()) !== was, was + ' -> ' + (await slider.inputValue()))
      for (const n of [1, 2, 3, 4]) {
        const key = page.locator('.df-sidenav button').nth(n - 1)
        if (!(await key.isVisible())) await page.locator('.df-top .df-iconbtn--round').tap()
        await ((await key.count()) && (await key.isVisible()) ? key : page.locator('.df-mainnav button').nth(n - 1)).tap()
      }
      check(tag + 'navigation reached the shop by taps', (await page.locator('.df-shop').count()) === 1)
      // Parts: bottom sheet picks the type, preview never saves.
      await pages['garage-parts'](page)
      const before = await stored()
      await page.locator('.df-slotpicker').tap()
      const groups = await page.locator('.df-sheetbox .df-subhead').count()
      await page.keyboard.press('Escape')
      await settle()
      const closed = (await page.locator('.df-sheetbox').count()) === 0 && (await page.locator('.df-parts').count()) === 1
      check(tag + 'part sheet opens, Escape closes it', groups === 3 && closed, { groups })
      await page.locator('.df-slotpicker').tap()
      await page.locator('.df-slotkey').nth(5).tap()
      await settle()
      const slotName = await page.locator('.df-slotpicker b').textContent()
      check(tag + 'sheet changes the part type', (await page.locator('.df-sheetbox').count()) === 0 && slotName !== '引擎', slotName)
      await page.locator('.df-slotpicker').tap()
      await page.locator('.df-slotkey').first().tap()
      await page.locator('.df-prow').nth(1).tap()
      const chips = await page.locator('.df-changes > span').allTextContents()
      check(tag + 'preview shows changed stats only, save untouched', chips.length === 2 && (await stored()) === before, chips)
      await page.locator('.df-brief .df-iconbtn').last().tap()
      check(tag + 'six stats in the sheet', (await page.locator('.df-sheetbox .df-stat').count()) === 6)
      await page.locator('.df-sheetbox-close').tap()
      // Turn the phone: preview, slot and the WebGL canvas survive.
      await turn(h, w)
      await page.waitForTimeout(400)
      check(tag + 'rotation keeps the part preview and canvas', (await page.locator('.df-buybox.previewing').count()) === 1 && (await page.evaluate(() => window.__canvas === document.querySelector('#world') && document.querySelectorAll('canvas#world').length === 1 && !window.__canvas.getContext('webgl2').isContextLost())))
      await turn(w, h)
      await pages['shop-paint-picked'](page)
      await turn(h, w)
      await page.waitForTimeout(400)
      check(tag + 'rotation keeps the picked product', (await page.locator('.df-pcard[aria-selected="true"]').count()) === 1 && (await stored()) === before)
      await turn(w, h)
    }
    await turn(390, 844)
    // Preview size keys.
    await pages.garage(page)
    const tall = async () => Math.round((await box('.stage')).height)
    const normal = await tall()
    await page.locator('.preview-size--down').tap()
    const large = await tall()
    const crowded = []
    for (const [w, h] of [[320, 568], [390, 664], [390, 844]]) {
      await turn(w, h)
      await page.waitForTimeout(250)
      for (const n of ['garage', 'garage-parts-preview', 'shop-parts-picked', 'shop-looks']) {
        await pages[n](page)
        crowded.push(...(await page.evaluate(audit, true)).map((b) => w + 'x' + h + ' ' + n + ': ' + b))
      }
    }
    await pages.garage(page)
    check('large preview still leaves a usable list', !crowded.length, crowded)
    await page.locator('.preview-size--up').tap()
    await page.locator('.preview-size--up').tap()
    const small = await tall()
    await page.locator('.preview-size--down').tap()
    check('preview shrinks and grows', small < normal && normal < large && normal >= 150 && normal <= 210, { small, normal, large })
    // Safari-like toolbar: the visible height changes while the page is open.
    const heights = []
    for (const height of [844, 745, 664, 745]) {
      await turn(390, height)
      await page.waitForTimeout(250)
      const nav = await box('.df-sidenav')
      heights.push(height - Math.round(nav.y + nav.height))
    }
    check('navigation follows the visible height', heights.every((d) => d === 0), heights)
    await turn(390, 844)
    // Install an owned part, then buy a finish once.
    await pages['garage-parts-preview'](page)
    await page.locator('.df-buybox .df-btn--primary').tap()
    check('install fits the owned part, no tokens spent', JSON.parse(await stored()).kits.V01.engine === 'E02' && JSON.parse(await stored()).tokens === save.tokens)
    await pages['shop-paint'](page)
    await page.locator('.df-pcard:not(.owned)').first().tap()
    await page.locator('.df-detail-actions .df-btn--primary').tap()
    await page.locator('.purchase-dialog button.primary').tap()
    await page.locator('.df-bought').waitFor()
    const paid = JSON.parse(await stored())
    check('purchase charges once and does not repaint the car', paid.tokens === save.tokens - 30 && paid.unlocked.length === save.unlocked.length + 1 && paid.paint === 0, { tokens: paid.tokens })
    await page.locator('.df-bought button').last().tap()
    // Safe areas (notch, home indicator), both ways round.
    for (const [w, h, insets] of [[390, 844, { top: 59, bottom: 34 }], [844, 390, { left: 59, right: 59, bottom: 21 }]]) {
      await page.setViewportSize({ width: w, height: h })
      try {
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
        const found = []
        for (const n of ['garage', 'garage-parts-preview', 'shop-parts-picked', 'events', 'settings']) {
          await pages[n](page)
          await page.waitForTimeout(150)
          found.push(...(await page.evaluate(audit, true)))
          found.push(...(await page.evaluate(({ top = 0, bottom = 0, left = 0, right = 0 }) => [...document.querySelectorAll('.df-shell button')].flatMap((b) => {
            const r = b.getBoundingClientRect()
            if (!r.width || b.closest('.df-pgrid, .df-plist, .df-scroll, .df-typepills, .df-shopfilters, .df-course-list, .df-setgroups')) return []
            return r.top < top - 1 || r.bottom > innerHeight - bottom + 1 || r.left < left - 1 || r.right > innerWidth - right + 1 ? ['in the unsafe area: ' + (b.ariaLabel || b.textContent)] : []
          }), insets)))
        }
        await page.screenshot({ path: `references/redesign-v4/review/mobile-v42/safe-area-${w}x${h}.png` })
        check('safe area ' + w + 'x' + h, !found.length, found)
      } catch (e) {
        check('safe area ' + w + 'x' + h, false, String(e))
      }
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} }).catch(() => {})
    }
    // Settings from a paused race: no menu navigation, and back to the pause.
    await page.setViewportSize({ width: 390, height: 844 })
    await pages.home(page)
    await page.locator('.df-cta').tap()
    const hint = page.locator('dialog.landscape-hint .choices button:nth-child(2)')
    if (await hint.isVisible().catch(() => false)) await hint.tap()
    await page.waitForSelector('.touch .pedals')
    await page.waitForTimeout(4500)
    await page.locator('.pause-button').first().tap()
    await page.locator('.poster.modal').waitFor()
    await page.screenshot({ path: 'references/redesign-v4/review/mobile-v42/race-pause-390x844.png' })
    const key = page.locator('.poster.modal button', { hasText: '設定' })
    if (await key.count()) {
      await key.first().tap()
      const bare = (await page.locator('.df-settings.df-nonav').count()) === 1 && (await page.locator('.df-sidenav').count()) === 0
      await page.locator('.settings-actions button').first().tap()
      await settle()
      check('race: settings without navigation, back to the race', bare && (await page.locator('.touch .pedals').count()) === 1)
    } else check('race starts and pauses', true, 'no settings key in the pause menu')
    await browser.close()
    // Iframe host (CrazyGames style): the game follows the frame, not the window.
    const frameGame = await openGame(server.origin, { size: [1280, 800], touch: false, errors: report.errors })
    await frameGame.page.route('**/host.html', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><iframe id="f" src="/?menu=1" style="border:0;width:390px;height:640px"></iframe>' }))
    await frameGame.page.goto(server.origin + 'host.html')
    const frame = await (await frameGame.page.waitForSelector('#f')).contentFrame()
    await frame.waitForSelector('.df-home .df-cta', { timeout: 180000 })
    const found = {}
    for (const [w, h] of [[390, 640], [390, 520], [800, 450], [667, 340], [1000, 620]]) {
      await frameGame.page.evaluate(([w, h]) => { const f = document.getElementById('f'); f.style.width = w + 'px'; f.style.height = h + 'px' }, [w, h])
      for (const n of ['garage', 'garage-parts-preview', 'shop-parts-picked', 'events']) {
        await pages[n](frame)
        await frame.waitForTimeout(200)
        const bad = await frame.evaluate(audit, isPhone([w, h]))
        if (bad.length) found[w + 'x' + h + ' ' + n] = bad
      }
      await frameGame.page.locator('#f').screenshot({ path: `references/redesign-v4/review/mobile-v42/iframe-${w}x${h}.png` })
    }
    check('iframe sizes', !Object.keys(found).length, found)
    await frameGame.browser.close()
  }
} finally {
  server.close()
  writeFileSync(process.env.REPORT || 'reports/mobile-v42.json', JSON.stringify(report, null, 2) + '\n')
}
const failed = Object.values(report.layout).some((p) => Object.keys(p).length) || Object.values(report.functions).some((f) => !f.ok) || report.errors.length
console.log(failed ? 'FAIL' : 'PASS', report.errors)
process.exitCode = failed ? 1 : 0
