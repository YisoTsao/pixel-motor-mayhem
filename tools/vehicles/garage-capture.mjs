// Garage and shop with the V2.0 cars (spec §17), on the production build
// (`npm run build` first; served with vite preview). Desktop: every new car in
// the garage, buying Sugar Rush, Midnight Tofu's second colour and a body-kit
// preview. Phones (portrait, landscape): garage, paint with the second-colour
// row, Add-ons tab. Shots: screenshots/vehicles/garage/; report:
// reports/vehicles-garage.json (page errors, elements outside the viewport).
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launchGameBrowser } from '../browser.mjs'

const port = 5197
const out = 'screenshots/vehicles/garage'
mkdirSync(out, { recursive: true })
const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'pipe' })
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('vite preview did not start')), 60000)
  server.stdout.on('data', (d) => String(d).includes('Local') && (clearTimeout(t), resolve()))
})
const seed = (vehicle, cars) => ({
  version: 1, tokens: 5000, completed: ['debut'], claimed: ['debut'], unlocked: [...Array(16).keys()],
  cars, vehicle, paintBy: {}, parts: [], kits: {},
})
const runs = [
  { name: 'desktop', viewport: { width: 1280, height: 720 }, save: seed('V05', ['V01', 'V02', 'V03', 'V04', 'V05', 'V06', 'V07', 'V11']), tour: true },
  { name: 'portrait', viewport: { width: 390, height: 844 }, mobile: true, save: seed('V12', ['V01', 'V12']) },
  { name: 'landscape', viewport: { width: 844, height: 390 }, mobile: true, save: seed('V06', ['V01', 'V06']) },
]
const report = { date: new Date().toISOString(), runs: {} }
const browser = await launchGameBrowser()
try {
  for (const run of runs) {
    const r = (report.runs[run.name] = { errors: [], outside: [], shots: [] })
    const context = await browser.newContext({ viewport: run.viewport, isMobile: !!run.mobile, hasTouch: !!run.mobile, locale: 'en-US', deviceScaleFactor: run.mobile ? 2 : 1 })
    const page = await context.newPage()
    page.setDefaultTimeout(180000)
    page.on('pageerror', (e) => r.errors.push(String(e)))
    await page.addInitScript((save) => {
      localStorage.setItem('motorville.profile.1', JSON.stringify(save))
      localStorage.setItem('pmm.landscapeHint', 'off')
    }, run.save)
    await page.goto(`http://127.0.0.1:${port}/?menu=1`, { waitUntil: 'commit' })
    await page.getByText('Garage', { exact: true }).first().click()
    const shot = async (name) => {
      await page.waitForTimeout(700)
      const file = `${out}/${run.name}-${name}.png`
      await page.screenshot({ path: file })
      // Any visible button or heading outside the viewport is a layout fault.
      const outside = await page.evaluate(() => {
        const bad = []
        for (const el of document.querySelectorAll('.club-ui button, .club-ui h2')) {
          const b = el.getBoundingClientRect()
          if (!b.width || getComputedStyle(el).visibility === 'hidden') continue
          if (b.right > innerWidth + 1 || b.left < -1) bad.push(el.textContent.trim().slice(0, 20))
        }
        return bad
      })
      r.outside.push(...outside.map((o) => `${name}: ${o}`))
      r.shots.push(file)
      console.log(run.name, name, outside.length ? 'outside: ' + outside.join(', ') : '')
    }
    // Garage tabs, shop groups and slot tabs are buttons inside their bars (role tab or button).
    const tab = (label) => page.locator('.garage-tabs button, .catalogue-group, .slot-bar button').filter({ hasText: new RegExp('^' + label) }).first().click()
    await shot('garage')
    await tab('Paint')
    await shot('paint')
    // Second colour row (two-tone cars): pick the last owned finish.
    const second = page.locator('.finishes.second button')
    if (await second.count()) {
      await second.last().click()
      await shot('paint2')
    }
    await tab('Looks')
    await tab('Add-ons')
    await shot('addons')
    const kit = page.locator('.slot-bar button').filter({ hasText: /body ?kit/i }).first()
    if (await kit.isVisible().catch(() => false)) {
      await kit.click()
      const card = page.locator('.part-card').nth(1)
      if (await card.count()) await card.click()
      await shot('kit-preview')
    }
    if (run.tour) {
      await page.getByRole('button', { name: 'Back' }).first().click().catch(() => {})
      await page.getByText('Garage', { exact: true }).first().click().catch(() => {})
      for (let i = 0; i < 9; i++) {
        await page.getByRole('button', { name: 'Next car' }).click()
        const title = await page.locator('.picker h2').textContent()
        await shot('car-' + title.replace(/\s+/g, '-').toLowerCase())
        if (title === 'Sugar Rush') {
          await page.getByRole('button', { name: /^Buy/ }).first().click()
          await page.locator('dialog button').filter({ hasText: /^Buy/ }).first().click()
          await shot('bought-sugar-rush')
        }
      }
    }
    await context.close()
  }
} finally {
  await browser.close()
  server.kill()
}
writeFileSync('reports/vehicles-garage.json', JSON.stringify(report, null, 1) + '\n')
for (const [k, r] of Object.entries(report.runs)) console.log(k, 'page errors:', r.errors.length, 'outside:', r.outside.length)
