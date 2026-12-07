// Compact Mobile UI V4.0 metrics (2026-12-07): measures the same viewports on
// a built dist/ so before/after builds can be compared with numbers.
// Usage: node tools/compact-metrics.mjs [distDir] [out.json]
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { launchGameBrowser } from './browser.mjs'
const dist = process.argv[2] || 'dist', out = process.argv[3] || 'reports/compact-metrics.json'
const sizes = (process.env.SIZES || '320x568,375x667,390x844,430x932,667x375,844x390,932x430,760x300,760x260,1280x720,1920x1080').split(',').map((s) => s.split('x').map(Number))
const port = 5299, origin = 'http://127.0.0.1:' + port + '/'
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--outDir', dist, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
for (let i = 0; i < 100; i++) { try { if ((await fetch(origin)).ok) break } catch { /* starting */ } await new Promise((r) => setTimeout(r, 100)) }
const browser = await launchGameBrowser()
const rows = []
const measure = (page) => page.evaluate(() => {
  const area = innerWidth * innerHeight
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null }
  const top = box('.shell-top') || box('.course-side header')
  const stage = box('.shell .stage') || box('.course-detail figure img') || box('.course-list [aria-pressed="true"] img')
  const buttons = [...document.querySelectorAll('.shell .actions button, .course-detail footer .primary, .club-home .cta')].map((b) => b.getBoundingClientRect()).filter((r) => r.height)
  const cut = buttons.filter((r) => r.bottom > innerHeight + 1 || r.top < -1).length
  return {
    header: top ? Math.round(top.height) : null,
    showcase: stage ? Math.round(((stage.width * stage.height) / area) * 100) : null,
    primary: buttons.length ? Math.round(Math.max(...buttons.map((r) => r.height))) : null,
    cut,
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
  }
})
try {
  for (const [width, height] of sizes) {
    const phone = width <= 932 && height <= 932
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, locale: 'zh-TW' })
    await context.addInitScript(() => localStorage.setItem('pmm.settings', JSON.stringify({ language: 'zh-TW', quality: 'low', music: false, sound: false })))
    const page = await context.newPage()
    page.setDefaultTimeout(90000)
    const row = { size: width + 'x' + height }
    for (const [name, menu] of [['home', ''], ['garage', 'garage'], ['events', 'events']]) {
      await page.goto(origin + '?menu=' + (menu || '1'))
      await page.waitForSelector(menu === 'events' ? '.course-list button' : '.shell-top button', { state: 'attached' })
      await page.waitForTimeout(1200)
      row[name] = await measure(page)
    }
    rows.push(row)
    console.log(JSON.stringify(row))
    await context.close()
  }
} finally {
  writeFileSync(out, JSON.stringify(rows, null, 2) + '\n')
  await browser.close()
  server.kill()
}
