// Driftfizz V4.3 viewport check (npm run test:viewport). At each size and page:
// the shell fills the window, the canvas covers it, camera and buffer match the
// canvas, nothing overflows and the top-right keys are fully on screen. Also:
// rotation, hidden-tab return, the faulty iPhone Chrome layout rebuilt from the
// user's screenshot, an iframe, and the desktop garage / shop camera (no zoom,
// no jump between products).
// ENGINE=webkit uses Playwright WebKit. That is NOT iOS Safari or iOS Chrome.
// Usage: npm run build && PMM_RENDERER=gpu node tools/viewport-check.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { webkit } from 'playwright'
import { launchGameBrowser } from './browser.mjs'
import { openGame, pages, serve } from './mobile-v42-lib.mjs'

const engine = process.env.ENGINE || 'chrome'
const out = 'references/redesign-v4/review/viewport-v43/' + engine
mkdirSync(out, { recursive: true })
mkdirSync('reports', { recursive: true })
const server = await serve()
const launch = () => (engine === 'webkit' ? webkit.launch() : launchGameBrowser())
const errors = [], bad = [], rows = []
const note = (where, list) => {
  for (const b of list) bad.push(where + ': ' + b)
  console.log(list.length ? 'FAIL' : 'ok  ', where, list.join(' | '))
}
const path = '?menu=1&debugViewport=1'

/** Reads the debug panel plus the real boxes; `right` = last visible px. */
const probe = (page, right, race, frame) =>
  page.evaluate(([right, race, frame]) => {
    const text = document.querySelector('#viewport-debug pre').textContent,
      get = (k) => text.split('\n').find((l) => l.startsWith(k + ':')).slice(k.length + 2)
    const [W, H] = frame ?? [innerWidth, innerHeight], R = right ?? W, bad = []
    const box = (s) => document.querySelector(s)?.getBoundingClientRect()
    const ui = box('#ui'), c = document.querySelector('#world'), cr = c.getBoundingClientRect(), d = document.documentElement
    if (Math.abs(ui.height - H) > 1 || ui.top) bad.push('shell height ' + ui.height + ' of ' + H)
    if (R === W && Math.abs(ui.width - W) > 1) bad.push('shell width ' + ui.width + ' of ' + W)
    if (cr.left > 0 || cr.top > 0 || cr.right < W - 1 || cr.bottom < H - 1) bad.push('canvas leaves a gap')
    if (!frame && (d.scrollWidth > W || d.scrollHeight > H)) bad.push('page overflows ' + d.scrollWidth + 'x' + d.scrollHeight)
    if (scrollX || scrollY) bad.push('page moved ' + scrollX + ',' + scrollY)
    const four = document.querySelector('#ui > :is(.df-garage, .df-parts, .df-shop, .df-club, .df-events) > .df-sidenav')
    if (four && (W > H) === !!four.getBoundingClientRect().width) bad.push(W > H ? 'side keys shown' : 'bottom bar missing')
    if (Math.abs(c.width / c.height - cr.width / cr.height) > 0.02) bad.push('buffer aspect ' + c.width + 'x' + c.height)
    // The garage camera follows the canvas only while a menu shows it.
    for (const a of get('Camera aspect race / garage').split(' / ').slice(0, race ? 1 : 2)) if (Math.abs(a - cr.width / cr.height) > 0.02) bad.push('camera aspect ' + a)
    for (const e of document.querySelectorAll('#ui .df-top-right :is(button, .df-chip), #ui > .df-shell > .df-top .df-chip, #ui .df-mainnav button, #ui .df-sidenav button, ' + (race ? '#ui .speed, #ui .steer, #ui .controls, #ui button' : '#ui .no-such-key'))) {
      const r = e.getBoundingClientRect()
      if (!r.width || getComputedStyle(e).visibility === 'hidden') continue
      if (r.left < -1 || r.top < -1 || r.right > R + 1 || r.bottom > H + 1) bad.push('cut: ' + (e.ariaLabel || e.textContent).trim().slice(0, 18) + ' right ' + Math.round(r.right))
    }
    return { bad, inner: W + 'x' + H, shell: get('Game shell L,T,W,H'), canvas: get('Canvas L,T,W,H'), buffer: get('Drawing buffer'), aspect: get('Camera aspect race / garage'), layout: get('Layout / density') }
  }, [right, race, frame])
const settle = (page) => page.waitForTimeout(750)
const shot = async (page, name) => {
  await page.evaluate(() => (document.querySelector('#viewport-debug').style.display = 'none'))
  await page.screenshot({ path: `${out}/${name}.png` })
  await page.evaluate(() => (document.querySelector('#viewport-debug').style.display = ''))
}
const look = async (page, name, right, frame) => {
  await settle(page)
  const r = await probe(page, right, name.startsWith('race'), frame)
  rows.push({ name, ...r })
  note(name, r.bad)
}
const region = (page) => page.evaluate(() => { const r = document.querySelector('.club-viewer').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join() })

try {
  // 1. Sizes x pages, on one page load per input kind.
  const menus = ['home', 'garage', 'garage-parts', 'shop-parts', 'shop-parts-picked', 'events', 'club', 'settings']
  for (const [touch, sizes] of [
    [true, [[390, 844], [390, 664], [320, 568], [844, 390], [844, 331], [776, 328], [740, 300], [750, 260], [820, 1180], [1180, 820]]],
    [false, [[1280, 600], [1366, 768], [1440, 900], [1920, 1080]]],
  ]) {
    const { page, browser } = await openGame(server.origin, { size: sizes[0], touch, errors, browser: await launch(), path })
    await page.evaluate(() => { window.__canvas = document.querySelector('#world'); window.__lost = 0; window.__canvas.addEventListener('webglcontextlost', () => window.__lost++) })
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      for (const name of menus) {
        await pages[name](page)
        await look(page, `${name}-${width}x${height}`)
        if (['home', 'garage', 'shop-parts-picked'].includes(name)) await shot(page, `${name}-${width}x${height}`)
      }
    }
    // Return from another tab, then an unchanged viewport must not redraw sizes.
    const changes = () => page.evaluate(() => document.querySelector('#viewport-debug pre').textContent.match(/\(#(\d+)\)/)[1])
    const before = await changes()
    await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('orientationchange')); dispatchEvent(new PageTransitionEvent('pageshow')) })
    await page.waitForTimeout(2400)
    note((touch ? 'touch' : 'desktop') + ' no change, no resize', (await changes()) === before ? [] : ['resized without a change'])
    note((touch ? 'touch' : 'desktop') + ' same canvas and context', await page.evaluate(() => (window.__canvas === document.querySelector('#world') && !window.__lost ? [] : ['canvas rebuilt'])))
    if (!touch) {
      // 2. Desktop camera: fixed box across products, wheel and +/- do nothing.
      for (const [width, height] of [[1280, 600], [1366, 768], [1440, 900], [1920, 1080]]) {
        await page.setViewportSize({ width, height })
        const seen = new Set()
        for (const name of ['shop-cars', 'shop-parts', 'shop-parts-picked', 'shop-paint-picked', 'shop-looks']) {
          await pages[name](page)
          seen.add(await region(page))
        }
        await pages['shop-cars'](page)
        for (const i of [1, 3, 5, 9]) {
          await page.locator(`.df-pgrid .df-pcard:nth-child(${i})`).evaluate((b) => b.click())
          await page.waitForTimeout(150)
          seen.add(await region(page))
        }
        await shot(page, `shop-tallest-car-${width}x${height}`)
        note(`shop view fixed ${width}x${height} [${[...seen]}]`, seen.size === 1 ? [] : ['preview box moved'])
        await pages.garage(page)
        const cars = new Set()
        for (const i of [1, 2, 3]) {
          await page.locator(`.df-strip .df-vcard:nth-child(${i})`).evaluate((b) => b.click())
          cars.add(await region(page))
        }
        note(`garage view fixed ${width}x${height} [${[...cars]}]`, cars.size === 1 ? [] : ['preview box moved'])
      }
      // Camera position and lens before and after zoom input.
      const view = () => page.evaluate(() => document.querySelector('#viewport-debug pre').textContent.match(/Garage camera: (.*)/)[1])
      for (const name of ['garage', 'shop-cars']) {
        await pages[name](page)
        await page.waitForTimeout(800)
        const a = await view(), r = (await region(page)).split(',').map(Number)
        await page.mouse.move(r[0] + r[2] / 2, r[1] + r[3] / 2)
        for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 400)
        await page.locator('.club-viewer').evaluate((e) => { for (const key of ['-', '-', '-']) e.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
        await page.waitForTimeout(800)
        note('desktop zoom input changes nothing: ' + name, a === (await view()) ? [] : [a + ' became ' + (await view())])
      }
    }
    // 3. Racing HUD across a rotation.
    await page.setViewportSize(touch ? { width: 844, height: 390 } : { width: 1440, height: 900 })
    await pages.home(page)
    await page.locator('.df-home .df-cta').first().evaluate((b) => b.click())
    // Motorville may ask about the screen direction first: answer "keep".
    await page.waitForFunction(() => {
      document.querySelector('dialog.landscape-hint .choices button:nth-child(2)')?.click()
      return document.querySelector('#ui .speed')?.getBoundingClientRect().width
    }, null, { timeout: 60000 })
    await page.waitForTimeout(4500)
    for (const [w, h] of touch ? [[844, 390], [750, 260], [390, 844]] : [[1440, 900], [1280, 600]]) {
      await page.setViewportSize({ width: w, height: h })
      await look(page, `race-${w}x${h}`)
      await shot(page, `race-${w}x${h}`)
    }
    await browser.close()
  }

  // 4. The fault in the user's screenshot: an iPhone (390x844) whose Chrome
  // gives the page 750x260 and hides its last 21 px under the side bar.
  const browser = await launch()
  const context = await browser.newContext({
    viewport: { width: 750, height: 260 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'zh-TW',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/150.0.0.0 Mobile/15E148 Safari/604.1',
  })
  await context.addInitScript(() => localStorage.setItem('pmm.hasDriven', '1'))
  // isMobile emulation makes screen follow the viewport in some engines.
  await context.addInitScript(() => { for (const [k, v] of [['width', 390], ['height', 844]]) Object.defineProperty(screen, k, { get: () => v }) })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(server.origin + path)
  await page.waitForSelector('.df-home .df-cta', { timeout: 180000 })
  for (const name of ['home', 'garage', 'shop-parts', 'events', 'club', 'settings']) {
    await pages[name](page)
    await look(page, 'ios26-chrome-fault-' + name, 776, [776, 328])
  }
  // The same corrected frame, drawn whole.
  for (const [w, h] of [[776, 328], [729, 328]]) {
    await page.setViewportSize({ width: w, height: h })
    for (const name of ['home', 'garage', 'shop-parts', 'events', 'club', 'settings']) {
      await pages[name](page)
      await look(page, `ios26-chrome-${w}-${name}`, 776, [776, 328])
      await shot(page, `ios26-chrome-${w}-${name}`)
    }
  }
  // A page that was moved comes back, with and without a reported offset.
  await page.evaluate(() => { document.documentElement.style.width = '1000px'; scrollTo(60, 0) })
  await page.waitForTimeout(200)
  note('a moved page returns to the edge', await page.evaluate(() => { document.documentElement.style.width = ''; return scrollX ? ['still at ' + scrollX] : [] }))
  // Upright -> sideways (late, short layout) -> upright.
  for (const [w, h] of [[390, 664], [750, 260], [390, 664], [776, 328], [390, 664]]) {
    await page.setViewportSize({ width: w, height: h })
    await pages.home(page)
    await look(page, `ios26-chrome-turn-${w}x${h}`, undefined, w > h ? [776, 328] : undefined)
  }
  // Before iOS 26 the web view itself is smaller: keep clear of the bar only.
  const old = await context.newPage()
  await old.addInitScript(() => { CSS.supports = () => false })
  await old.setViewportSize({ width: 750, height: 260 })
  await old.goto(server.origin + path)
  await old.waitForSelector('.df-home .df-cta', { timeout: 180000 })
  for (const name of ['home', 'garage']) {
    await pages[name](old)
    await look(old, 'ios18-chrome-fault-' + name, 729)
  }
  await old.close()

  // Fingers: no drag or pinch moves the page; lists still scroll.
  if (engine !== 'webkit') {
    const { page, browser: own } = await openGame(server.origin, { size: [776, 328], touch: true, errors, path: '?menu=1' })
    const cdp = await page.context().newCDPSession(page)
    const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
    const drag = async (from, to) => {
      await send('touchStart', from)
      for (let i = 1; i <= 8; i++) {
        await send('touchMove', from.map(([x, y], n) => [x + ((to[n][0] - x) * i) / 8, y + ((to[n][1] - y) * i) / 8]))
        await page.waitForTimeout(16)
      }
      await send('touchEnd', [])
      await page.waitForTimeout(250)
    }
    const at = () => page.evaluate(() => { const v = visualViewport; return [scrollX, scrollY, v.offsetLeft, v.offsetTop, v.scale].map((n) => Math.round(n * 100) / 100).join() })
    for (const name of ['home', 'garage', 'shop-parts', 'events', 'club', 'settings']) {
      await pages[name](page)
      // Room to pan, as the scroll insets give on the phone.
      await page.evaluate(() => { const d = document.documentElement; d.style.overflow = document.body.style.overflow = 'auto'; d.style.width = '900px'; d.style.height = '420px' })
      const seen = []
      // While the finger is still down the lock must already hold.
      await page.evaluate(() => { window.__moved = 0; addEventListener('scroll', () => window.__moved++) })
      for (const [x, y] of [[60, 20], [120, 200], [600, 160]]) {
        for (const [dx, dy] of [[-90, 0], [90, 0], [0, -90], [0, 90]]) {
          await drag([[x, y]], [[x + dx, y + dy]])
          seen.push(await at())
        }
      }
      await drag([[300, 160], [360, 160]], [[150, 160], [520, 160]])
      seen.push(await at())
      const moved = await page.evaluate(() => { const d = document.documentElement; d.style.overflow = document.body.style.overflow = d.style.width = d.style.height = ''; return window.__moved })
      note('drag and pinch leave the page still: ' + name, seen.every((v) => v === '0,0,0,0,1') && !moved ? [] : [[...new Set(seen)].join(' ; ') + ' moved ' + moved])
    }
    for (const [name, list] of [['shop-parts', '.df-pgrid'], ['club', '.df-clubsheet'], ['settings', '.df-setgroups']]) {
      await pages[name](page)
      const b = await page.locator(list).boundingBox()
      await drag([[b.x + b.width / 2, b.y + b.height * 0.8]], [[b.x + b.width / 2, b.y + b.height * 0.1]])
      const top = await page.locator(list).evaluate((e) => e.scrollTop)
      note('list still scrolls: ' + name + ' ' + top, top > 20 ? [] : ['list did not scroll'])
    }
    await own.close()
  }

  // 5. Embedded, as on a portal.
  for (const [w, h] of [[1077, 606], [800, 450], [667, 340]]) {
    const host = await browser.newPage({ viewport: { width: w + 160, height: h + 120 } })
    await host.route('**/host.html', (r) => r.fulfill({ contentType: 'text/html', body: `<body style="margin:40px"><iframe src="${path}" width="${w}" height="${h}" style="border:0"></iframe>` }))
    await host.addInitScript(() => localStorage.setItem('pmm.hasDriven', '1'))
    await host.goto(server.origin + 'host.html')
    const frame = host.frames()[1]
    await frame.waitForSelector('.df-home .df-cta', { timeout: 180000 })
    // The garage camera gets its aspect with the first drawn frame.
    await frame.waitForFunction(() => !/garage: [\d.]+ \/ 1\.0000/.test(document.querySelector('#viewport-debug pre')?.textContent ?? 'garage: 1 / 1.0000'), null, { timeout: 60000 })
    await look(frame, `iframe-home-${w}x${h}`)
    await host.close()
  }
  await browser.close()
} finally {
  server.close()
}
note('page errors', errors)
writeFileSync(`reports/viewport-v43-${engine}.json`, JSON.stringify({ engine, bad, rows }, null, 1))
console.log(bad.length ? bad.length + ' problems' : 'PASS', rows.length, 'states')
process.exit(bad.length ? 1 : 0)
