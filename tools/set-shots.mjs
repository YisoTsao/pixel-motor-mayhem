// Fixed-camera stills from the real game (Environment Art V7 acceptance):
// starts the course's race on autopilot, optionally warps the player car to
// a centreline index, holds the camera at a fixed eye / target through
// window.raceShot (main.ts, ?telemetry only) and saves a still per shot.
// A shot without eye / target keeps the chase camera (after the warp).
// Usage: TRACK=motorville SHOTS_FILE=tools/shots/motorville.json \
//        GAME_URL=http://127.0.0.1:5191 node tools/set-shots.mjs
// Shot file: [{ "name": "...", "warp": 12, "eye": [x,y,z], "target": [x,y,z],
//   "fov": 50, "backdrop": false, "fog": 0.2, "wait": 1500, "viewport": [390, 844],
//   "query": "envArt=lo" }]   (backdrop false hides the sky rings, fog scales the density)
// Output: OUT (default screenshots/<track>-shots)/<name>.png + shots.json.
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:5191')
const track = process.env.TRACK || 'motorville'
const shots = JSON.parse(readFileSync(process.env.SHOTS_FILE || `tools/shots/${track}.json`, 'utf8'))
const outDir = process.env.OUT || `screenshots/${track}-shots`
mkdirSync(outDir, { recursive: true })
const browser = await launchGameBrowser()
const rows = []
const pages = new Map()
async function open(viewport, query) {
  const key = viewport.join('x') + '|' + (query || '')
  if (pages.has(key)) return pages.get(key)
  const phone = viewport[0] < 900 && viewport[1] > viewport[0] ? true : viewport[0] < 900
  const page = await browser.newPage(
    phone
      ? { viewport: { width: viewport[0], height: viewport[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }
      : { viewport: { width: viewport[0], height: viewport[1] }, locale: 'en-US' },
  )
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(400000)
  const url = new URL(base)
  url.searchParams.set('telemetry', '1')
  url.searchParams.set('autopilot', '1')
  for (const [k, v] of new URLSearchParams(query || '')) url.searchParams.set(k, v)
  if (track === 'motorville') url.searchParams.set('menu', '1')
  else url.searchParams.set('track', track)
  await page.goto(url.href, { waitUntil: 'commit' })
  if (track === 'motorville') {
    await page.getByText('Quick race', { exact: true }).waitFor()
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Quick race'))?.click())
  }
  // Portrait phones offer landscape once: keep playing in portrait.
  const hint = page.locator('dialog.landscape-hint .choices button:nth-child(2)')
  await Promise.race([
    page.waitForFunction(() => window.raceTelemetry?.mode === 'race'),
    hint.waitFor({ timeout: 400000 }).then(() => hint.evaluate((b) => b.click())).catch(() => {}),
  ])
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'race')
  await page.waitForTimeout(3000)
  // Warps skip checkpoints: hide the "missed checkpoint" banner in stills.
  await page.addStyleTag({ content: '.pit{visibility:hidden!important}' })
  const entry = { page, errors }
  pages.set(key, entry)
  return entry
}
try {
  for (const shot of shots) {
    const { page, errors } = await open(shot.viewport || [1280, 720], shot.query)
    if (shot.warp !== undefined) await page.evaluate((i) => window.raceWarp(i), shot.warp)
    await page.evaluate((s) => window.raceShot(s.eye ? { eye: s.eye, target: s.target, fov: s.fov, backdrop: s.backdrop, fog: s.fog } : undefined), shot)
    await page.waitForTimeout(shot.wait ?? 1500)
    await page.screenshot({ path: `${outDir}/${shot.name}.png` })
    const t = await page.evaluate(() => {
      const r = window.raceTelemetry
      return { drawCalls: r.drawCalls, triangles: r.triangles, tier: r.tier, render: r.render }
    })
    rows.push({ name: shot.name, ...t, errors: [...errors] })
    console.log(shot.name, JSON.stringify(t), errors.length ? errors : '')
  }
  writeFileSync(`${outDir}/shots.json`, JSON.stringify({ track, date: new Date().toISOString(), rows }, null, 2))
} finally {
  await browser.close()
}
