// Driftfizz V4 race-screen capture: HUD while driving, then the pause menu.
// TAG=wip SIZES=1920x1080,390x844 node tools/v4-race-capture.mjs
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { launchGameBrowser } from './browser.mjs'

const tag = process.env.TAG || 'wip'
const sizes = (process.env.SIZES || '1920x1080').split(',').map((s) => s.split('x').map(Number))
const out = `references/redesign-v4/review/${tag}`
mkdirSync(out, { recursive: true })
let origin = process.env.ORIGIN, server
if (!origin) {
  origin = 'http://127.0.0.1:5314'
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5314', '--strictPort'], { stdio: 'ignore' })
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(origin)).ok) break
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 150))
  }
}
const browser = await launchGameBrowser()
const errors = []
try {
  for (const [width, height] of sizes) {
    const touch = width < 1000
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 })
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(`${width}x${height}: ${e}`))
    page.on('console', (m) => m.type() === 'error' && errors.push(`${width}x${height} console: ${m.text()}`))
    await page.goto(origin + '/?telemetry')
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', null, { timeout: 60000 })
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(7000)
    await page.screenshot({ path: `${out}/race-hud-${width}x${height}.png` })
    await page.keyboard.up('KeyW')
    if (touch) await page.locator('button.pause, [aria-label="Pause"], [aria-label="暫停"]').first().click({ timeout: 5000 }).catch(() => page.keyboard.press('Escape'))
    else await page.keyboard.press('Escape')
    await page.waitForTimeout(800)
    await page.screenshot({ path: `${out}/race-pause-${width}x${height}.png` })
    console.log(`${out}/race-{hud,pause}-${width}x${height}.png`)
    await context.close()
  }
} finally {
  await browser.close()
  server?.kill()
}
console.log('errors:', errors.length, errors.slice(0, 5).join('\n'))
