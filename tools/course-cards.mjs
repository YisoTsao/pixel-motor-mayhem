// Course card stills without the race HUD (2026-12-07, mobile UI V3):
// starts each course on autopilot, hides #ui, and saves a chase-camera still
// as public/assets/courses/<id>.webp (864×486). Needs `npm run build` first.
// Usage: node tools/course-cards.mjs [id,id,...]   (CARDS_OUT=dir to write elsewhere)
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { launchGameBrowser } from './browser.mjs'
const ids = (process.argv[2] || 'motorville,pinewood,harbor,caldera,fjord,moonlit').split(',')
const out = process.env.CARDS_OUT || 'public/assets/courses'
mkdirSync(out, { recursive: true })
const port = 5297
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
for (let i = 0; i < 100; i++) {
  try { if ((await fetch('http://127.0.0.1:' + port)).ok) break } catch { /* starting */ }
  await new Promise((r) => setTimeout(r, 100))
}
const browser = await launchGameBrowser()
try {
  for (const id of ids) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
    page.setDefaultTimeout(240000)
    await page.addInitScript(() => localStorage.setItem('pmm.settings', JSON.stringify({ language: 'en', quality: 'high', music: false, sound: false })))
    const url = new URL('http://127.0.0.1:' + port + '/')
    url.searchParams.set('telemetry', '1')
    url.searchParams.set('autopilot', '1')
    if (id === 'motorville') url.searchParams.set('menu', '1')
    else url.searchParams.set('track', id)
    await page.goto(url.href, { waitUntil: 'commit' })
    if (id === 'motorville') {
      // Click from the page: a busy software-rendered frame stalls Playwright's click.
      await page.getByText('Quick race', { exact: true }).waitFor()
      await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Quick race'))?.click())
    }
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race')
    await page.waitForTimeout(Number(process.env.DRIVE_MS || 7000))
    await page.addStyleTag({ content: '#ui,.name-tags,.name-tags *{visibility:hidden!important}' })
    await page.waitForTimeout(400)
    const png = out + '/' + id + '.png'
    await page.screenshot({ path: png })
    // Not isolated (-I): PIL lives in the user site-packages; the input is our own screenshot.
    execFileSync('python3', ['-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGB").resize((864,486),Image.LANCZOS);im.save(sys.argv[2],"WEBP",quality=82)', png, png.replace(/\.png$/, '.webp')])
    execFileSync('rm', [png])
    console.log('card', id)
    await page.close()
  }
} finally {
  await browser.close()
  server.kill()
}
