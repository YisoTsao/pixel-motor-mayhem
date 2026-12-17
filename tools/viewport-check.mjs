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
const probe = (page, right, race) =>
  page.evaluate(([right, race]) => {
    const text = document.querySelector('#viewport-debug pre').textContent,
      get = (k) => text.split('\n').find((l) => l.startsWith(k + ':')).slice(k.length + 2)
    const W = innerWidth, H = innerHeight, R = right ?? W, bad = []
    const box = (s) => document.querySelector(s)?.getBoundingClientRect()
    const ui = box('#ui'), c = document.querySelector('#world'), cr = c.getBoundingClientRect(), d = document.documentElement
    if (Math.abs(ui.height - H) > 1 || ui.top) bad.push('shell height ' + ui.height + ' of ' + H)
    if (R === W && Math.abs(ui.width - W) > 1) bad.push('shell width ' + ui.width + ' of ' + W)
    if (cr.left > 0 || cr.top > 0 || cr.right < W - 1 || cr.bottom < H - 1) bad.push('canvas leaves a gap')
    if (d.scrollWidth > W || d.scrollHeight > H) bad.push('page overflows ' + d.scrollWidth + 'x' + d.scrollHeight)
    if (Math.abs(c.width / c.height - cr.width / cr.height) > 0.02) bad.push('buffer aspect ' + c.width + 'x' + c.height)
    // The garage camera follows the canvas only while a menu shows it.
    for (const a of get('Camera aspect race / garage').split(' / ').slice(0, race ? 1 : 2)) if (Math.abs(a - cr.width / cr.height) > 0.02) bad.push('camera aspect ' + a)
    for (const e of document.querySelectorAll('#ui .df-top-right :is(button, .df-chip), #ui > .df-shell > .df-top .df-chip, #ui .df-mainnav button, #ui .df-sidenav button, ' + (race ? '#ui .speed, #ui .steer, #ui .controls, #ui button' : '#ui .no-such-key'))) {
      const r = e.getBoundingClientRect()
      if (!r.width || getComputedStyle(e).visibility === 'hidden') continue
      if (r.left < -1 || r.top < -1 || r.right > R + 1 || r.bottom > H + 1) bad.push('cut: ' + (e.ariaLabel || e.textContent).trim().slice(0, 18) + ' right ' + Math.round(r.right))
    }
    return { bad, inner: W + 'x' + H, shell: get('Game shell L,T,W,H'), canvas: get('Canvas L,T,W,H'), buffer: get('Drawing buffer'), aspect: get('Camera aspect race / garage'), layout: get('Layout / density') }
  }, [right, race])
const settle = (page) => page.waitForTimeout(750)
const shot = async (page, name) => {
  await page.evaluate(() => (document.querySelector('#viewport-debug').style.display = 'none'))
  await page.screenshot({ path: `${out}/${name}.png` })
  await page.evaluate(() => (document.querySelector('#viewport-debug').style.display = ''))
}
const look = async (page, name, right) => {
  await settle(page)
  const r = await probe(page, right, name.startsWith('race'))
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
  for (const name of ['home', 'garage', 'shop-parts', 'settings']) {
    await pages[name](page)
    await look(page, 'ios-chrome-fault-' + name, 729)
    await shot(page, 'ios-chrome-fault-' + name)
  }
  await page.setViewportSize({ width: 729, height: 328 })
  await pages.home(page)
  await look(page, 'ios-chrome-correct-home')
  await shot(page, 'ios-chrome-correct-home')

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
