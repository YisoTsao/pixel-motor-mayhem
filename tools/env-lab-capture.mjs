// Environment Quality Lab capture (Environment Art V7 Phase 3). Needs a
// preview build: LAB_URL=http://127.0.0.1:5191/envlab.html node tools/env-lab-capture.mjs
// Every preset at 1280x720 (desktop) -> screenshots/env-lab/<atlas>-<preset>.png,
// plus renderer stats -> screenshots/env-lab/<atlas>-report.json.
// ATLAS=legacy captures the same plot with the old pixel atlas.
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const url = new URL(process.env.LAB_URL || 'http://127.0.0.1:5191/envlab.html')
const atlas = process.env.ATLAS || 'hi'
url.searchParams.set('envArt', atlas)
const out = 'screenshots/env-lab'
mkdirSync(out, { recursive: true })
const browser = await launchGameBrowser()
const report = { date: new Date().toISOString(), atlas, presets: {}, errors: [] }
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => report.errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && report.errors.push(m.text()))
  page.setDefaultTimeout(300000)
  await page.goto(url.href, { waitUntil: 'commit' })
  await page.waitForFunction(() => window.envLab?.ready)
  const presets = await page.evaluate(() => window.envLab.presets)
  for (const name of presets) {
    await page.evaluate((n) => window.envLab.setPreset(n), name)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${out}/${atlas}-${name}.png` })
    report.presets[name] = await page.evaluate(() => ({ ...window.envLab.stats }))
    console.log(name, JSON.stringify(report.presets[name]))
  }
} finally {
  writeFileSync(`${out}/${atlas}-report.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
console.log('errors', report.errors.length)
