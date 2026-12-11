// Racing VFX before/after capture (docs/vfx/RACING_VFX_SPEC.md §10).
// Drives the player car with a scripted input sequence from the same warp
// point on each course and saves stills of drift smoke + tire marks, nitro
// and a wall scrape, plus the VFX counters when the build exposes them.
//   GAME_URL=http://127.0.0.1:5190/ LABEL=before node tools/vfx/race-capture.mjs
//   TRACKS=motorville,moonlit  NITRO=N03  MOBILE=portrait|landscape  QUALITY=high
import { launchGameBrowser } from '../browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'

const base = process.env.GAME_URL || 'http://127.0.0.1:5190/'
const label = process.env.LABEL || 'after'
const tracks = (process.env.TRACKS || 'motorville,pinewood,harbor,caldera,moonlit').split(',')
const nitro = process.env.NITRO || 'N01'
const quality = process.env.QUALITY || 'high'
const mobile = process.env.MOBILE || ''
const warp = { motorville: 60, pinewood: 40, harbor: 40, caldera: 40, moonlit: 60 }
const out = `screenshots/vfx/${label}`
mkdirSync(out, { recursive: true })
const browser = await launchGameBrowser()
const report = { label, date: new Date().toISOString(), base, nitro, quality, mobile, tracks: {} }
const viewport =
  mobile === 'portrait'
    ? {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      }
    : mobile === 'landscape'
      ? {
          viewport: { width: 844, height: 390 },
          deviceScaleFactor: 2,
          isMobile: true,
          hasTouch: true,
        }
      : { viewport: { width: 1280, height: 720 } }
const pre = mobile ? mobile + '-' : ''
try {
  for (const track of tracks) {
    const r = (report.tracks[track] = { errors: [], shots: [], stats: [] })
    const page = await browser.newPage(viewport)
    page.on('pageerror', (e) => r.errors.push(e.message))
    await page.goto(`${base}?track=${track}&menu&telemetry`, { waitUntil: 'commit' })
    await page.evaluate(
      ([q, n]) => {
        localStorage.setItem(
          'pmm.settings',
          JSON.stringify({ quality: q, effects: true, outlines: true, autoThrottle: false }),
        )
        const p = JSON.parse(localStorage.getItem('motorville.profile.1') || 'null') || {
          version: 1,
        }
        p.version = 1
        p.parts = [...new Set([...(p.parts || []), 'N02', 'N03', 'N04'])]
        p.kits = { ...(p.kits || {}), V01: { ...(p.kits?.V01 || {}), nitro: n } }
        localStorage.setItem('motorville.profile.1', JSON.stringify(p))
      },
      [quality, nitro],
    )
    await page.reload({ waitUntil: 'commit' })
    // M01 opens the menu; the touring courses (M11-M14) start their race directly.
    await page.waitForFunction(
      () =>
        ['grid', 'race'].includes(window.raceTelemetry?.mode) ||
        [...document.querySelectorAll('button')].some((b) =>
          /Quick race|快速比賽/.test(b.textContent || ''),
        ),
      null,
      { timeout: 240000 },
    )
    await page.evaluate(() =>
      [...document.querySelectorAll('button')]
        .find((b) => /Quick race|快速比賽/.test(b.textContent || ''))
        ?.click(),
    )
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', null, {
      timeout: 120000,
    })
    await page.evaluate((i) => window.raceWarp(i), warp[track] ?? 40)
    const shot = async (name) => {
      const file = `${out}/${pre}${track}-${name}.png`
      await page.screenshot({ path: file })
      const t = await page.evaluate(() => ({
        ...window.raceTelemetry,
        guide: undefined,
        input: undefined,
        kit: undefined,
        vfx: window.raceVfx?.(),
      }))
      r.shots.push({
        name,
        file,
        speed: +t.speed.toFixed(1),
        slip: +t.slip.toFixed(2),
        boost: t.boost,
        frameMs: +t.frameMs.toFixed(1),
        drawCalls: t.drawCalls,
        vfx: t.vfx,
      })
    }
    const k = page.keyboard
    await k.down('KeyW')
    await page.waitForTimeout(2600)
    await k.down('KeyD')
    await k.down('Space')
    await page.waitForTimeout(1100)
    await shot('drift')
    await page.waitForTimeout(500)
    await k.up('Space')
    await k.up('KeyD')
    await page.waitForTimeout(400)
    await shot('marks')
    await k.down('ShiftLeft')
    await page.waitForTimeout(450)
    await shot('nitro')
    await k.up('ShiftLeft')
    // Steer into the barrier for a scrape / impact.
    await k.down('KeyA')
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(220)
      const hit = await page.evaluate(() => window.raceVfx?.().sparks ?? 0)
      if (hit > 0) break
    }
    await shot('impact')
    await k.up('KeyA')
    await k.up('KeyW')
    // Steady frame times while driving (vsync-bound in a normal browser).
    await k.down('KeyW')
    const frames = await page.evaluate(
      () =>
        new Promise((done) => {
          const f = []
          let last = performance.now()
          const tick = (now) => {
            f.push(now - last)
            last = now
            if (f.length < 180) requestAnimationFrame(tick)
            else done(f)
          }
          requestAnimationFrame(tick)
        }),
    )
    await k.up('KeyW')
    frames.sort((a, b) => a - b)
    r.frames = { median: +frames[90].toFixed(2), p95: +frames[171].toFixed(2) }
    console.log(track, JSON.stringify(r.frames), r.errors.length ? r.errors : '')
    await page.close()
  }
} finally {
  await browser.close()
}
writeFileSync(
  `reports/vfx-capture-${label}${mobile ? '-' + mobile : ''}.json`,
  JSON.stringify(report, null, 2),
)
