// American club UI check (2026-12-09): home, garage, events, club and its
// sub-pages on desktop (1280×720) and a portrait phone (390×844), with a
// played-in profile so the records have values. Output: SHOTS (screenshots/club-ui).
// GAME_URL defaults to vite preview (run `npm run build` and `vite preview` first).
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const browser = await launchGameBrowser()
const address = new URL(process.env.GAME_URL || 'http://127.0.0.1:4173')
const shots = process.env.SHOTS || 'screenshots/club-ui'
mkdirSync(shots, { recursive: true })
const profile = {
  version: 1, tokens: 345, races: 17, wins: 9, best: 69.98, lapBest: 19.77, crownBest: 32.1, driftSeconds: 40,
  unlocked: [0, 1, 2, 3, 4], paint: 0, vehicle: 'V01', cars: ['V01', 'V02'], parts: [], kits: {},
  completed: ['debut', 'podium'], claimed: ['debut'], bests: { pinewood: 151.2 },
}
const report = { errors: [], shots: [] }
const click = (page, text) =>
  page.evaluate((label) => {
    const target = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(label))
    target?.click()
    return !!target
  }, text)
try {
  for (const [device, viewport, mobile] of [
    ['desktop', { width: 1280, height: 720 }, false],
    ['phone', { width: 390, height: 844 }, true],
  ]) {
    const page = await browser.newPage({ viewport, locale: 'zh-TW', hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 })
    page.on('pageerror', (e) => report.errors.push(`${device}: ${e.message}`))
    page.setDefaultTimeout(240000)
    await page.addInitScript((p) => {
      localStorage.setItem('motorville.profile.1', JSON.stringify(p))
      localStorage.setItem('pmm.settings', JSON.stringify({ quality: 'standard', language: 'zh-TW' }))
      localStorage.setItem('pmm.hasDriven', '1')
    }, profile)
    const shot = async (name) => {
      await page.waitForTimeout(1200)
      const path = `${shots}/${device}-${name}.png`
      await page.screenshot({ path })
      report.shots.push(path)
    }
    const url = new URL(address)
    url.searchParams.set('menu', '1')
    await page.goto(url.href, { waitUntil: 'commit' })
    await page.locator('.club-panel').waitFor()
    await shot('home')
    url.searchParams.set('menu', 'garage')
    await page.goto(url.href, { waitUntil: 'commit' })
    await page.locator('.club-panel').waitFor()
    await shot('garage')
    // Side close-up through the glass: the driver must read as a person.
    if (device === 'desktop') {
      for (const label of ['側面', '放大', '放大']) await click(page, label)
      await shot('garage-closeup')
    }
    url.searchParams.set('menu', 'events')
    await page.goto(url.href, { waitUntil: 'commit' })
    await page.locator('.club-events').waitFor()
    await shot('events')
    url.searchParams.set('menu', '1')
    await page.goto(url.href, { waitUntil: 'commit' })
    await page.locator('.club-panel').waitFor()
    await click(page, '俱樂部')
    await page.locator('.club-records').waitFor()
    await shot('club')
    for (const [label, name, selector] of [
      ['挑戰', 'awards', '.club-awards'],
      ['操作說明', 'controls', '.club-help'],
      ['製作名單', 'credits', '.club-credits'],
    ]) {
      // Sub-pages have no bottom nav: Back returns to the club page.
      if (!(await page.locator('.club-records').count())) await click(page, '返回')
      await page.locator('.club-records').waitFor()
      await click(page, label)
      await page.locator(selector).waitFor()
      await shot(name)
    }
    await page.close()
  }
} catch (e) {
  report.errors.push(String(e).split('\n')[0])
} finally {
  writeFileSync(`${shots}/report.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
console.log(JSON.stringify(report, null, 2))
if (report.errors.length) process.exit(1)
