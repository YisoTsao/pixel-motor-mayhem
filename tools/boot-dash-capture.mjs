// Boot loader and nitro dash check (2026-12-11).
// 1. Loader: throttled network (CDP), samples the bar every 250 ms until it
//    fades, saves stills at the first sample past 0 / 25 / 50 / 75 %, and
//    checks the percentage never goes backwards.
// 2. Nitro: quick race on desktop, phone portrait and phone landscape, holds
//    throttle and Shift (nitro), stills with the post-pass streaks and with
//    outlines off (post pass off: CSS streaks); checks no .pow text card.
// Usage: GAME_URL=http://127.0.0.1:5191 node tools/boot-dash-capture.mjs
// Output: screenshots/boot-dash/*.png, reports/boot-dash.json
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5191')
const out = 'screenshots/boot-dash'
mkdirSync(out, { recursive: true })
const browser = await launchGameBrowser()
const report = { date: new Date().toISOString(), loader: [], nitro: [] }
const phone = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const views = {
  desktop: { viewport: { width: 1280, height: 720 } },
  portrait: phone(390, 844),
  landscape: phone(844, 390),
}
try {
  // ---- loader
  for (const [name, opts] of [['desktop', views.desktop], ['portrait', views.portrait]]) {
    const page = await browser.newPage({ ...opts, locale: name === 'portrait' ? 'zh-TW' : 'en-US' })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Network.enable')
    // ≈ 16 Mbit/s with 40 ms latency, so the stages are visible.
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 2_000_000, uploadThroughput: 500_000 })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const url = new URL(base)
    url.searchParams.set('menu', '1')
    await page.goto(url.href, { waitUntil: 'commit' })
    const samples = []
    const marks = [0, 25, 50, 75]
    const t0 = Date.now()
    while (Date.now() - t0 < 240000) {
      const s = await page.evaluate(() => {
        const b = document.getElementById('boot')
        if (!b) return null
        return { pct: Number(b.getAttribute('aria-valuenow') || b.querySelector('.boot-pct')?.textContent?.replace('%', '') || 0), stage: b.querySelector('.boot-stage')?.textContent ?? '', done: b.classList.contains('done') }
      })
      if (!s || s.done) break
      samples.push({ t: Date.now() - t0, ...s })
      while (marks.length && s.pct > marks[0]) {
        await page.screenshot({ path: `${out}/loader-${name}-${String(marks[0]).padStart(2, '0')}.png`, timeout: 90000 }).catch(() => console.log('loader shot skipped', name, marks[0]))
        marks.shift()
      }
      await page.waitForTimeout(250)
    }
    let backwards = 0
    for (let k = 1; k < samples.length; k++) if (samples[k].pct < samples[k - 1].pct) backwards++
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${out}/loader-${name}-after.png` })
    const gone = await page.evaluate(() => !document.getElementById('boot'))
    report.loader.push({ name, ms: samples.at(-1)?.t ?? 0, samples: samples.length, last: samples.at(-1), backwards, removed: gone, stages: [...new Set(samples.map((s) => s.stage))], errors })
    console.log('loader', name, JSON.stringify(report.loader.at(-1)))
    await page.close()
  }
  // ---- nitro
  for (const [name, opts] of Object.entries(views))
    for (const post of [true, false]) {
      const page = await browser.newPage({ ...opts, locale: 'en-US' })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.addInitScript((outlines) => {
        localStorage.setItem('pmm.settings', JSON.stringify({ outlines }))
        localStorage.setItem('pmm.landscapeHint', 'off')
      }, post)
      const url = new URL(base)
      url.searchParams.set('menu', '1')
      url.searchParams.set('telemetry', '1')
      page.setDefaultTimeout(240000)
      await page.goto(url.href, { waitUntil: 'commit' })
      await page.getByText('Quick race', { exact: true }).waitFor()
      await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Quick race'))?.click())
      const hint = page.locator('dialog.landscape-hint .choices button:nth-child(2)')
      await Promise.race([
        page.waitForFunction(() => window.raceTelemetry?.mode === 'race'),
        hint.waitFor().then(() => hint.evaluate((b) => b.click())).catch(() => {}),
      ])
      await page.waitForFunction(() => window.raceTelemetry?.mode === 'race')
      await page.keyboard.down('ArrowUp')
      await page.waitForTimeout(2500)
      await page.keyboard.down('ShiftLeft')
      await page.waitForTimeout(140)
      await page.screenshot({ path: `${out}/nitro-${name}-${post ? 'post' : 'css'}-kick.png` })
      await page.waitForTimeout(700)
      const state = await page.evaluate(() => {
        const d = document.querySelector('.dash-fx')
        return {
          boosting: window.raceTelemetry?.boost ?? null,
          dash: d ? Number(getComputedStyle(d).opacity) : -1,
          on: d?.classList.contains('on') ?? false,
          streaks: d?.classList.contains('with-streaks') ?? false,
          powCards: document.querySelectorAll('.pow').length,
        }
      })
      await page.screenshot({ path: `${out}/nitro-${name}-${post ? 'post' : 'css'}.png` })
      await page.keyboard.up('ShiftLeft')
      await page.waitForTimeout(1500)
      const after = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.dash-fx')).opacity))
      report.nitro.push({ name, post, ...state, afterRelease: after, errors })
      console.log('nitro', name, post ? 'post' : 'css', JSON.stringify(report.nitro.at(-1)))
      await page.close()
    }
  writeFileSync('reports/boot-dash.json', JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
