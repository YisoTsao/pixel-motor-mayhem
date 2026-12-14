// Driftfizz V4 visual QA capture (docs/redesign-v4/VISUAL_QA_CHECKLIST.md).
// Starts the Vite dev server (or uses ORIGIN), opens each menu page through
// the `?menu=` query and saves real game screenshots per viewport.
// Output: references/redesign-v4/review/<TAG>/<page>-<w>x<h>.png and
//         references/redesign-v4/review/<TAG>/report.json
// Usage:  TAG=after PAGES=home,garage SIZES=1920x1080 node tools/v4-capture.mjs
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launchGameBrowser } from './browser.mjs'

const tag = process.env.TAG || 'after'
const sizes = (process.env.SIZES || '1920x1080,1440x900,1280x720,390x844,844x390').split(',').map((s) => s.split('x').map(Number))
const pages = (process.env.PAGES || 'home,garage,paint,parts,looks,settings,events,club').split(',')
const port = Number(process.env.PORT || 5311)
let origin = process.env.ORIGIN
let server
if (!origin) {
  origin = 'http://127.0.0.1:' + port + '/'
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(origin)).ok) break
    } catch {
      /* starting */
    }
    await new Promise((r) => setTimeout(r, 150))
  }
}
const out = 'references/redesign-v4/review/' + tag
mkdirSync(out, { recursive: true })
const browser = await launchGameBrowser()
const report = { tag, origin, date: new Date().toISOString(), shots: [], errors: [] }
for (const [w, h] of sizes) {
  const touch = w < 1000
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch })
  // Skip the first-visit auto race so the menu pages open.
  await context.addInitScript(() => {
    try {
      localStorage.setItem('pmm.hasDriven', '1')
    } catch {
      /* private */
    }
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => report.errors.push(w + 'x' + h + ' ' + String(e)))
  for (const name of pages) {
    const t0 = Date.now()
    await page.goto(origin + '?menu=' + name, { waitUntil: 'load' })
    await page.waitForFunction(() => !document.getElementById('boot') || document.getElementById('boot').hidden || getComputedStyle(document.getElementById('boot')).display === 'none' || document.getElementById('boot').dataset.done, null, { timeout: 60000 }).catch(() => {})
    await page.waitForTimeout(Number(process.env.SETTLE || 2500))
    const file = out + '/' + name + '-' + w + 'x' + h + '.png'
    await page.screenshot({ path: file })
    const stats = await page.evaluate(() => {
      const doc = document.documentElement
      return { scrollW: doc.scrollWidth, scrollH: doc.scrollHeight, info: window.__pmmRenderInfo?.() ?? null }
    })
    report.shots.push({ page: name, size: [w, h], file, ms: Date.now() - t0, ...stats, overflowX: stats.scrollW > w + 1 })
    console.log(file, stats.scrollW > w + 1 ? 'OVERFLOW-X' : '')
  }
  await context.close()
}
await browser.close()
server?.kill()
writeFileSync(out + '/report.json', JSON.stringify(report, null, 2))
console.log('errors:', report.errors.length)
