// P0-1: every storage situation must reach the menu, race, finish and keep its
// progress over a reload. node tools/qa/save-check.mjs [dist] [case ...]
import { mkdirSync, writeFileSync } from 'node:fs'
import { serve, gamePort, launch, fastClock, shot, useSdk } from './lib.mjs'
import { portalPage } from './portal.mjs'
const [dist = 'dist-crazygames', ...only] = process.argv.slice(2)
const out = process.env.OUT ?? 'screenshots/qa-save'
mkdirSync(out, { recursive: true })
mkdirSync('reports', { recursive: true })
const site = await serve(dist, {}, gamePort)
const host = await serve(dist, { '/portal': portalPage(`http://game.driftfizz.test:${site.port}/`) }, gamePort + 1)
const blockLocal = () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Access is denied for this document.', 'SecurityError') } })
const blockAll = () => {
  for (const name of ['localStorage', 'sessionStorage'])
    Object.defineProperty(window, name, { get() { throw new DOMException('Access is denied for this document.', 'SecurityError') } })
}
const cases = {
  'a-signed-in': { portal: 'user' },
  'b-guest': { portal: 'guest' },
  'b2-data-module-off': { portal: 'disabled' },
  'c-sdk-blocked': { noSdk: true },
  'c2-sdk-hangs': { hang: true },
  'd-localstorage-blocked': { init: blockLocal },
  'd2-all-storage-blocked': { init: blockAll },
  'd3-portal-guest-all-blocked': { portal: 'guest', init: blockAll },
}
async function run(name, c) {
  const browser = await launch()
  const result = { errors: [], sdkLog: [] }
  try {
    const context = await browser.newContext({ viewport: { width: 907, height: 510 }, locale: 'en-US' })
    if (c.noSdk) await context.route('https://sdk.crazygames.com/**', (r) => r.abort())
    else if (c.hang) await context.route('https://sdk.crazygames.com/**', () => {})
    else await useSdk(context)
    await context.addInitScript(fastClock)
    if (c.init) await context.addInitScript(`if (location.pathname !== '/portal') (${c.init})()`)
    const page = await context.newPage()
    page.on('pageerror', (e) => result.errors.push(e.message))
    page.on('console', (m) => {
      const line = m.text().match(/(Get|Set|Remove|Clear|Requesting|initialized|handler).{0,90}/)
      if (/CrazyGames|SDK/.test(m.text()) && line) result.sdkLog.push(line[0].slice(0, 110))
    })
    const query = '?telemetry&autopilot'
    const open = () => page.goto(c.portal ? `http://www.driftfizz.test:${host.port}/portal?kind=${c.portal}&q=${encodeURIComponent(query)}` : `http://127.0.0.1:${site.port}/${query}`, { waitUntil: 'commit' })
    const game = async () => {
      if (!c.portal) return page
      for (;;) {
        const f = page.frames().find((x) => x !== page.mainFrame() && x.url().includes('telemetry'))
        if (f) return f
        await page.waitForTimeout(50)
      }
    }
    const state = (f) => f.waitForFunction(() => window.raceTelemetry, null, { timeout: 60000, polling: 100 })
    const t0 = Date.now()
    await open()
    let f = await game()
    await state(f)
    await f.waitForFunction(() => window.raceTelemetry.mode === 'race', null, { timeout: 60000, polling: 100 })
    result.firstRaceMs = Date.now() - t0
    // Leave the opening race for the menu, then race from Quick race.
    await f.getByRole('button', { name: 'Pause', exact: true }).click()
    await f.getByRole('button', { name: 'Home', exact: true }).click()
    await f.getByRole('button', { name: 'Leave', exact: true }).click()
    await f.locator('.df-home .df-cta').waitFor()
    await shot(page, `${out}/${name}-1-menu.png`, f)
    await f.locator('.df-home .df-cta').click()
    await f.waitForFunction(() => window.raceTelemetry.mode === 'race' && window.raceTelemetry.time > 2, null, { timeout: 60000, polling: 100 })
    await shot(page, `${out}/${name}-2-race.png`, f)
    await f.waitForFunction(() => document.querySelector('.finish-banner'), null, { timeout: 150000, polling: 200 })
    await f.getByRole('button', { name: 'Results', exact: true }).click()
    await f.locator('.club-results').waitFor()
    await shot(page, `${out}/${name}-3-results.png`, f)
    result.total = await f.locator('.reward .total').textContent()
    result.notice = await f.locator('.save-notice p').textContent({ timeout: 500 }).catch(() => null)
    await f.getByRole('button', { name: 'Home', exact: true }).click()
    // A setting change must last too.
    await f.getByRole('button', { name: 'Settings', exact: true }).first().click()
    const slider = f.locator('input[type=range]').first()
    await slider.waitFor()
    await slider.fill('0.4')
    // Reload the game itself (in the portal: the iframe, as its Reload button does).
    if (c.portal) {
      await f.evaluate(() => location.reload())
      await page.waitForTimeout(400)
      f = await game()
    } else await page.reload({ waitUntil: 'commit' })
    await state(f)
    await f.locator('.df-home .df-cta').waitFor({ timeout: 60000 })
    result.tokensAfterReload = (await f.locator('.df-chip, .df-coins').first().textContent({ timeout: 1000 }).catch(() => ''))?.trim()
    await shot(page, `${out}/${name}-4-reloaded.png`, f)
    await f.getByRole('button', { name: 'Settings', exact: true }).first().click()
    result.volumeAfterReload = await f.locator('input[type=range]').first().inputValue()
    if (c.portal) {
      const log = await page.evaluate(() => window.portalLog)
      result.portal = Object.fromEntries([...new Set(log)].map((k) => [k, log.filter((x) => x === k).length]))
    }
    result.balance = result.total?.match(/Balance (\d+)/)?.[1]
    result.ok = result.errors.length === 0 && Number(result.balance) > 0 && result.tokensAfterReload.includes(result.balance) && result.volumeAfterReload === '0.4'
  } catch (error) {
    result.failure = String(error).slice(0, 600)
    result.ok = false
  } finally {
    await browser.close()
  }
  return result
}
const names = Object.keys(cases).filter((n) => !only.length || only.some((o) => n.startsWith(o)))
const report = {}
// Two browsers at a time: each one software-renders its pictures.
const queue = [...names]
await Promise.all([0, 1, 2].map(async () => {
  for (let n; (n = queue.shift()); ) {
    report[n] = await run(n, cases[n])
    const brief = { ...report[n], sdkLog: undefined }
    console.log(n, JSON.stringify(brief))
  }
}))
writeFileSync(process.env.REPORT ?? 'reports/qa-save.json', JSON.stringify(report, null, 2) + '\n')
site.close()
host.close()
process.exit(Object.values(report).every((r) => r.ok) ? 0 : 1)
