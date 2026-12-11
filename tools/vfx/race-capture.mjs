// Racing VFX race captures (docs/vfx/RACING_VFX_SPEC.md §10.5): the player
// car on autopilot (bot driver on the racing line, `?autopilot`) in a full
// 8-car race on each course, with the drift and nitro keys pressed at fixed
// race times, so the same moments repeat before and after a change.
//   GAME_URL=http://127.0.0.1:5190/ LABEL=after node tools/vfx/race-capture.mjs
//   TRACKS=motorville,moonlit  NITRO=N03  MOBILE=portrait|landscape  QUALITY=high
// Stills: screenshots/vfx/<label>/[mobile-]<track>-{contact,start,drift,marks,nitro,late}.png
// Report: reports/vfx-capture-<label>[-mobile].json (VFX counters, frame times).
import { launchGameBrowser } from '../browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'

const base = process.env.GAME_URL || 'http://127.0.0.1:5190/'
const label = process.env.LABEL || 'after'
const tracks = (process.env.TRACKS || 'motorville,pinewood,harbor,caldera,moonlit').split(',')
const nitro = process.env.NITRO || 'N01'
const quality = process.env.QUALITY || 'high'
const mobile = process.env.MOBILE || ''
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
    const r = (report.tracks[track] = { errors: [], shots: [], peak: {} })
    if (process.env.VERBOSE) console.log('track', track)
    const page = await browser.newPage(viewport)
    page.on('pageerror', (e) => r.errors.push(e.message))
    await page.goto(`${base}?track=${track}&menu&telemetry&autopilot`, { waitUntil: 'commit' })
    await page.evaluate(
      ([q, n]) => {
        // Portrait phones: skip the "play in landscape" hint (the game's own
        // "do not remind me again" choice).
        localStorage.setItem('pmm.landscapeHint', 'off')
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
    const quick = page.getByRole('button', { name: /Quick race|快速比賽/ })
    if (await quick.isVisible().catch(() => false)) await quick.click()
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', null, {
      timeout: 120000,
    })
    const sample = () =>
      page.evaluate(() => {
        const t = window.raceTelemetry
        return {
          t: t.time,
          mode: t.mode,
          speed: t.speed,
          slip: t.slip,
          boost: t.boost,
          frameMs: t.frameMs,
          drawCalls: t.drawCalls,
          vfx: window.raceVfx?.(),
        }
      })
    const shot = async (name) => {
      const file = `${out}/${pre}${track}-${name}.png`
      await page.screenshot({ path: file })
      const s = await sample()
      r.shots.push({
        name,
        file,
        t: +s.t.toFixed(2),
        speed: +s.speed.toFixed(1),
        slip: +s.slip.toFixed(2),
        boost: s.boost,
        drawCalls: s.drawCalls,
        vfx: s.vfx,
      })
    }
    const until = (t) =>
      page.waitForFunction((t) => window.raceTelemetry.time >= t, t, {
        timeout: 60000,
        polling: 50,
      })
    const peak = (s) => {
      if (!s.vfx) return
      for (const k of ['smoke', 'sparks', 'skidLive', 'flames', 'cpuMs'])
        r.peak[k] = Math.max(r.peak[k] ?? 0, s.vfx[k])
      r.peak.sparkBursts = s.vfx.sparkBursts
      r.peak.sparkSuppressed = s.vfx.sparkSuppressed
    }
    // Pack start: bots and the player jostle off the grid (contacts).
    let contact = false
    for (let i = 0; i < 60; i++) {
      const s = await sample()
      peak(s)
      if (!contact && s.vfx && s.vfx.sparks > 4) {
        await shot('contact')
        contact = true
      }
      if (s.t > 5) break
      await page.waitForTimeout(80)
    }
    await shot('start')
    const k = page.keyboard
    // Drift: at race time 12 s (pack spread out) hold drift plus a full steer toward the
    // autopilot's current turn (physics +turn = left) for up to 1.1 s; the
    // autopilot takes the car back to the line afterwards.
    await until(12)
    let slideAt = 0
    try {
      const left = await page.evaluate(() => window.raceTelemetry.guide.turn > 0)
      const steerKey = left ? 'KeyA' : 'KeyD'
      await k.down('Space')
      await k.down(steerKey)
      slideAt = (await sample()).t
      // Shoot once the rear tyres slide past 10 m/s (smoke well under way)
      // or after 1.1 s, whichever comes first.
      await page
        .waitForFunction(
          (end) =>
            Math.abs(window.raceVfx?.()?.playerRear?.[0] ?? 0) > 10 ||
            window.raceTelemetry.time > end,
          slideAt + 0.8,
          { timeout: 20000, polling: 30 },
        )
        .catch(() => {})
      await until(Math.min(slideAt + 1.1, (await sample()).t + 0.3))
      await shot('drift')
      peak(await sample())
      await k.up(steerKey)
    } catch {
      r.noSlide = true
    }
    await k.up('Space')
    const now = (await sample()).t
    await until(now + 0.6)
    await shot('marks')
    peak(await sample())
    // Nitro for 0.6 s.
    await k.down('ShiftLeft')
    await until(now + 1.2)
    await shot('nitro')
    peak(await sample())
    await k.up('ShiftLeft')
    // Steady frame time over 3 s of racing (vsync-bound browser).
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
    frames.sort((a, b) => a - b)
    r.frames = { median: +frames[90].toFixed(2), p95: +frames[171].toFixed(2) }
    for (let i = 0; i < 20; i++) {
      peak(await sample())
      await page.waitForTimeout(150)
    }
    // Pause freezes every effect in place; resuming continues them.
    const before = await sample()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(700)
    const paused = await sample()
    await page.waitForTimeout(700)
    const paused2 = await sample()
    r.pause = {
      mode: paused.mode,
      raceTime: [+paused.t.toFixed(3), +paused2.t.toFixed(3)],
      smoke: [before.vfx?.smoke, paused.vfx?.smoke, paused2.vfx?.smoke],
      sparks: [paused.vfx?.sparks, paused2.vfx?.sparks],
    }
    await page.keyboard.press('Escape')
    await page.waitForTimeout(1500)
    await shot('late')
    console.log(
      track,
      JSON.stringify({
        frames: r.frames,
        peak: r.peak,
        pause: r.pause,
        errors: r.errors.slice(0, 3),
      }),
    )
    await page.close()
  }
} finally {
  await browser.close()
}
writeFileSync(
  `reports/vfx-capture-${label}${mobile ? '-' + mobile : ''}.json`,
  JSON.stringify(report, null, 2),
)
