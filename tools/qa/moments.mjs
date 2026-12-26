// P0-3 / P1-1 / P1-4 / P1-5 stills and checks from the real build.
// node tools/qa/moments.mjs <dist> <case ...>   cases: guide touch views hit overtaken pages sizes mute   env: OUT
import { mkdirSync, writeFileSync } from 'node:fs'
import { serve, launch, fastClock, shot, useSdk } from './lib.mjs'
const [dist = 'dist-crazygames', ...picked] = process.argv.slice(2)
const out = process.env.OUT ?? 'screenshots/qa-moments'
mkdirSync(out, { recursive: true })
const site = await serve(dist)
async function open(browser, { query = '', first = false, touch = false, size = [1280, 720], lang = 'en-US', save, step = 50 } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, locale: lang, ...(touch ? { hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' } : {}) })
  await useSdk(context)
  await context.addInitScript(fastClock, step)
  if (!first) await context.addInitScript(() => localStorage.setItem('pmm.hasDriven', '1'))
  if (save) await context.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v) }, save)
  const page = await context.newPage()
  page.setDefaultTimeout(60000)
  await page.goto(`http://127.0.0.1:${site.port}/?telemetry${query}`, { waitUntil: 'commit' })
  return page
}
const until = (page, test, arg) => page.waitForFunction(test, arg, { polling: 'raf' })
const racing = (page, after = 0) => until(page, (t) => window.raceField?.mode === 'race' && window.raceField.time > t, after)
const start = async (page) => { await page.locator('.df-home .df-cta').click(); await racing(page) }
const snap = (page, name) => shot(page, `${out}/${name}.png`)
const guide = (page) => page.evaluate(() => document.querySelector('.race-guide')?.textContent ?? null)
/** Holds A / D like a player keeping to the road; with __drift also Space while turning. */
function keepToRoad() {
  const held = {}
  const key = (code, on) => {
    if (!!held[code] === on) return
    held[code] = on
    document.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }))
  }
  let last = 0
  setInterval(() => {
    const { side } = window.raceField.cars[0], aim = side + (side - last) * 12
    last = side
    key('KeyD', aim > 1)
    key('KeyA', aim < -1)
    key('Space', !!window.__drift && Math.abs(aim) > 1)
  }, 30)
}
const cases = {
  /** New save: accelerate, steer, drift, nitro; each hint goes when it is used. An old save shows none. */
  async guide(browser) {
    const seen = []
    const page = await open(browser, { first: true })
    const step = async (name, wait) => {
      await until(page, (s) => document.querySelector('.race-guide')?.dataset.step === s, name)
      seen.push([name, await guide(page)])
      await snap(page, `guide-${seen.length}-${name}`)
      await wait?.()
    }
    await racing(page)
    await step('accelerate', () => page.keyboard.down('KeyW'))
    await step('steer', () => page.evaluate(keepToRoad))
    await step('drift', () => page.evaluate(() => (window.__drift = true)))
    await step('boost', async () => { await page.evaluate(() => (window.__drift = false)); await page.keyboard.press('ShiftLeft', { delay: 300 }) })
    await until(page, () => !document.querySelector('.race-guide'))
    const old = await open(browser)
    await start(old)
    return { seen, goneAfterNitro: true, oldSave: await guide(old) }
  },
  /** Touch: the same with the on-screen controls. */
  async touch(browser) {
    const page = await open(browser, { first: true, touch: true, size: [844, 390] })
    await until(page, () => document.querySelector('.race-guide')?.dataset.step === 'steer')
    await page.touchscreen.tap(420, 120)
    await racing(page, 1.5)
    await snap(page, 'touch-guide')
    const speed = await page.evaluate(() => window.raceField.cars[0].speed)
    return { text: await guide(page), speed, controls: await page.evaluate(() => [...document.querySelectorAll('.touch button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)) }
  },
  /** The three views, all with the car's own marker or cockpit. */
  async views(browser) {
    const page = await open(browser, { query: '&autopilot' })
    await start(page)
    await racing(page, 9)
    const list = []
    for (const name of ['chase', 'top', 'cockpit']) {
      await snap(page, `view-${name}`)
      list.push(await page.evaluate(() => ({ cam: window.raceField.cam, you: getComputedStyle(document.querySelector('.name-tag.own')).visibility })))
      await page.keyboard.press('KeyC')
      await page.waitForTimeout(500)
    }
    return list
  },
  /** Held against the rail: the hint shows, goes with a reset and stays away. */
  async hit(browser) {
    const page = await open(browser)
    await start(page)
    await page.keyboard.down('KeyW')
    await racing(page, 0.3)
    await page.keyboard.down('KeyD')
    await until(page, () => Math.abs(window.raceField.cars[0].side) > 8.5)
    await snap(page, 'hit-rail')
    await page.waitForFunction(() => window.raceField.hint, null, { polling: 'raf', timeout: 15000 }).catch(() => null)
    const shown = await page.evaluate(() => window.raceField.hint)
    await snap(page, 'hit-hint')
    await page.keyboard.up('KeyD')
    await page.keyboard.up('KeyW')
    await page.keyboard.press('KeyR')
    const t = await page.evaluate(() => window.raceField.time)
    await racing(page, t + 4)
    await snap(page, 'hit-after-reset')
    return { shown, afterReset: await page.evaluate(() => ({ hint: window.raceField.hint, speed: window.raceField.cars[0].speed })) }
  },
  /** Standing still while the field drives past. */
  async overtaken(browser) {
    const page = await open(browser)
    await start(page)
    await page.keyboard.down('KeyW')
    await racing(page, 3)
    await page.keyboard.up('KeyW')
    await until(page, () => window.raceField.cars[0].place >= 3)
    await snap(page, 'overtaken')
    return page.evaluate(() => window.raceField.cars.map((c) => [c.name, c.place, c.tag]))
  },
}
Object.assign(cases, (await import('./moments-pages.mjs').catch(() => ({ cases: () => ({}) }))).cases({ open, start, racing, until, snap }))
const report = {}
const queue = picked.length ? picked : Object.keys(cases)
await Promise.all([0, 1].map(async () => {
  for (let name; (name = queue.shift()); ) {
    const browser = await launch()
    report[name] = await cases[name](browser).catch((e) => ({ failure: String(e).slice(0, 400) }))
    console.log(name, JSON.stringify(report[name]))
    await browser.close()
  }
}))
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2))
site.close()
