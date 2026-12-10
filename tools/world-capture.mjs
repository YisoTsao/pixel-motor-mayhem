// PixelEnvironmentLab capture (VISUAL_VALIDATION.md) for one 3D course
// (TRACK=pinewood|harbor|caldera|moonlit, default pinewood). Loads lab.html, then
//  1. every camera preset in Pixel Comic 3D            -> screenshots/<track>/preset-*.png
//  2. the same camera in all four render modes         -> screenshots/<track>/compare-<preset>-<mode>.png
//     and one 2 x 2 sheet per preset                   -> screenshots/<track>/compare-<preset>.png
//  3. Retro / Pixel Comic / HD at the master camera    -> screenshots/<track>/quality-*.png
//  4. steady-state frame times per mode and quality    -> reports/<track>-lab.json
// Needs the dev server (npm run dev -- --port 5184, the default URL) or
// a preview build: LAB_URL=http://127.0.0.1:5191/lab.html node tools/world-capture.mjs
// MOBILE=1 emulates a 390 x 844 phone viewport (layout and render size only;
// it does not reproduce a phone GPU).
import { launchGameBrowser } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const url = new URL(process.env.LAB_URL || 'http://127.0.0.1:5184/lab.html')
const track = process.env.TRACK || 'pinewood'
url.searchParams.set('track', track)
const mobile = !!process.env.MOBILE
const out = 'screenshots/' + track
mkdirSync(out, { recursive: true })
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const browser = await launchGameBrowser()
const report = { date: new Date().toISOString(), track, mobile, url: url.href, presets: [], modes: [], qualities: [], errors: [] }
try {
  const page = await browser.newPage(
    mobile
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
      : { viewport: { width: 1280, height: 720 } },
  )
  page.on('pageerror', (e) => report.errors.push(e.message))
  const t0 = Date.now()
  await page.goto(url.href, { waitUntil: 'commit' })
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 300000 })
  report.loadMs = Date.now() - t0
  report.build = await page.evaluate(() => ({ ms: window.lab.buildMs, baked: window.lab.baked, stats: window.lab.stats }))
  await page.evaluate(() => document.querySelector('#panel').classList.add('hidden'))
  // Warm every program once so the timings are steady state.
  for (const m of ['original', 'texture', 'pixelated', 'comic']) {
    await page.evaluate((m) => window.lab.setMode(m), m)
    await page.waitForTimeout(1200)
  }
  // PRESETS=Overview,Bridge limits the stills; QUICK=1 skips the mode,
  // quality and drive passes (art iteration).
  const only = process.env.PRESETS?.split(',')
  const presets = (await page.evaluate(() => window.lab.presets)).filter((n) => !only || only.some((o) => n.startsWith(o)))
  const pre = mobile ? 'mobile-' : ''
  for (const name of presets) {
    await page.evaluate((n) => window.lab.setPreset(n), name)
    await page.waitForTimeout(900)
    const file = `${out}/${pre}preset-${slug(name)}.png`
    await page.screenshot({ path: file })
    report.presets.push({ name, file })
    console.log('preset', name)
  }
  if (process.env.QUICK) {
    writeFileSync(`reports/${track}-lab-quick.json`, JSON.stringify(report, null, 2))
    console.log('load', report.loadMs, 'ms; errors', report.errors)
    process.exit(0)
  }
  const defaults = {
    pinewood: 'Master,2 Forest,4 Waterfall,5 Summit',
    harbor: 'Master,1 Start,4 Bridge,Container',
    caldera: 'Master,2 Cliff,4 Rope,5 Crater',
    moonlit: 'Master,3 Hairpin,Lake torii,Onsen town',
  }
  const compare = (process.env.COMPARE || defaults[track]).split(',')
  for (const name of compare) {
    await page.evaluate((n) => window.lab.setPreset(n), name)
    const files = []
    for (const m of ['original', 'texture', 'pixelated', 'comic']) {
      await page.evaluate((m) => window.lab.setMode(m), m)
      await page.waitForTimeout(900)
      const file = `${out}/${pre}compare-${slug(name)}-${m}.png`
      await page.screenshot({ path: file })
      files.push(file)
      if (name === compare[0]) {
        const t = await page.evaluate(() => window.lab.measure(3000))
        report.modes.push({ mode: m, ...t })
        console.log(m, JSON.stringify(t))
      }
    }
    // 2 x 2 sheet with labels.
    const imgs = await Promise.all(files.map((f) => loadImage(f)))
    const w = imgs[0].width / 2,
      h = imgs[0].height / 2
    const sheet = createCanvas(w * 2, h * 2),
      ctx = sheet.getContext('2d')
    ctx.imageSmoothingEnabled = false
    const labels = ['Original', '3D Pixel Texture', 'Pixelated 3D', 'Pixel Comic 3D']
    imgs.forEach((img, i) => {
      ctx.drawImage(img, (i % 2) * w, Math.floor(i / 2) * h, w, h)
      ctx.fillStyle = 'rgba(16,19,26,0.8)'
      ctx.fillRect((i % 2) * w + 8, Math.floor(i / 2) * h + 8, 170, 24)
      ctx.fillStyle = '#f5f1e6'
      ctx.font = 'bold 15px sans-serif'
      ctx.fillText(labels[i], (i % 2) * w + 16, Math.floor(i / 2) * h + 26)
    })
    writeFileSync(`${out}/${pre}compare-${slug(name)}.png`, sheet.toBuffer('image/png'))
  }
  await page.evaluate(() => window.lab.setMode('comic'))
  await page.evaluate(() => window.lab.setPreset('Master'))
  for (const q of ['retro', 'comic', 'hd']) {
    await page.evaluate((q) => window.lab.setQuality(q), q)
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${out}/${pre}quality-${q}.png` })
    const t = await page.evaluate(() => window.lab.measure(3000))
    report.qualities.push({ quality: q, ...t })
    console.log(q, JSON.stringify(t))
  }
  // Drive the master section for a few seconds (real physics on the 3D road).
  await page.evaluate(() => window.lab.setQuality('comic'))
  await page.evaluate(() => window.lab.setPreset('2 '))
  await page.evaluate(() => window.lab.drive(true))
  await page.keyboard.down('w')
  await page.waitForTimeout(5000)
  await page.screenshot({ path: `${out}/${pre}drive-section-2.png` })
  report.drive = await page.evaluate(() => window.lab.measure(3000))
  await page.keyboard.up('w')
  writeFileSync(`reports/${track}-lab${mobile ? '-mobile' : ''}.json`, JSON.stringify(report, null, 2))
  console.log('load', report.loadMs, 'ms; errors', report.errors)
} finally {
  await browser.close()
}
