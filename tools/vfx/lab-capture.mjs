// Racing VFX Lab stills and frame timing (docs/vfx/QA_REPORT.md).
//   LAB_URL=http://127.0.0.1:5190/vfxlab.html node tools/vfx/lab-capture.mjs [shots...]
// Each shot: scenario, car, nitro, exhaust, view, night, quality, seconds of
// simulation before the still. Output: screenshots/vfx/lab/*.png and
// reports/vfx-lab.json (VFX counters per shot + steady frame times).
import { launchGameBrowser } from '../browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const url = process.env.LAB_URL || 'http://127.0.0.1:5190/vfxlab.html'
const out = 'screenshots/vfx/lab'
mkdirSync(out, { recursive: true })
const all = {
  'drift-day': { scenario: 'drift', view: 'chase', t: 5.2 },
  'drift-side': { scenario: 'drift', view: 'side', t: 5.6 },
  'drift-night': { scenario: 'drift', view: 'chase', night: true, t: 5.2 },
  'drift-v02': { scenario: 'drift', car: 'V02', view: 'side', t: 5.6 },
  'drift-v03': { scenario: 'drift', car: 'V03', view: 'side', t: 5.6 },
  'marks-top': { scenario: 'drift', view: 'top', t: 9 },
  'nitro-N01': { scenario: 'nitro', nitro: 'N01', view: 'side', t: 2.1 },
  'nitro-N02': { scenario: 'nitro', nitro: 'N02', view: 'side', t: 2.1 },
  'nitro-N03': { scenario: 'nitro', nitro: 'N03', view: 'side', t: 2.1 },
  'nitro-N04': { scenario: 'nitro', nitro: 'N04', view: 'side', t: 2.1 },
  'nitro-chase-night': { scenario: 'nitro', nitro: 'N01', view: 'chase', night: true, t: 2.1 },
  'nitro-X04-night': {
    scenario: 'nitro',
    nitro: 'N03',
    exhaust: 'X04',
    view: 'side',
    night: true,
    t: 2.1,
  },
  'nitro-v03': { scenario: 'nitro', car: 'V03', nitro: 'N02', view: 'side', t: 2.1 },
  scrape: { scenario: 'scrape', view: 'chase', t: 2.4, until: 10 },
  'scrape-wall': { scenario: 'scrape', view: 'wall', t: 2.4, until: 10 },
  'impact-light': { scenario: 'light', t: 1.3, until: 8 },
  'impact-heavy': { scenario: 'heavy', t: 0.8, until: 20 },
  'impact-heavy-night': { scenario: 'heavy', night: true, t: 0.8, until: 20 },
  'pack-night': { scenario: 'pack', view: 'top', night: true, t: 6 },
}
const pick = process.argv.slice(2)
const shots = Object.entries(all).filter(([k]) => !pick.length || pick.some((p) => k.startsWith(p)))
const b = await launchGameBrowser()
const report = { date: new Date().toISOString(), url, shots: {}, errors: [] }
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => report.errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && report.errors.push(m.text()))
  await page.goto(url)
  await page.waitForFunction(() => window.vfxLab?.ready, null, { timeout: 120000 })
  await page.evaluate(() => document.body.classList.add('capture'))
  for (const [name, s] of shots) {
    await page.evaluate((s) => {
      const l = window.vfxLab
      l.setPaused(true)
      l.setNight(!!s.night)
      l.setQuality(s.quality || 'high')
      l.setView(s.view || 'chase')
      l.setScenario(s.scenario)
      if (s.car) l.setVehicle(s.car)
      else l.setVehicle('V01')
      l.setNitro(s.nitro || 'N01')
      l.setExhaust(s.exhaust || 'X01')
      // Fixed-step simulation (physics, camera and effects step together),
      // then a frozen frame: stills are repeatable.
      l.advance(s.t)
      // Collision stills: step on until the burst is in the air.
      for (let i = 0; s.until && i < 120 && l.stats().sparks < s.until; i++) l.advance(1 / 60)
      if (s.until) l.advance(2 / 60)
    }, s)
    await page.waitForTimeout(150)
    await page.screenshot({ path: `${out}/${name}.png` })
    const st = await page.evaluate(() => {
      const s = window.vfxLab.stats()
      delete s.frames
      return s
    })
    report.shots[name] = st
    console.log(name, JSON.stringify(st))
  }
  // Steady frame time with the 8-car pack, VFX on and off (vsync-bound).
  for (const on of [false, true]) {
    await page.evaluate((on) => {
      const l = window.vfxLab
      l.setScenario('pack')
      l.setView('chase')
      l.setEnabled(on)
      l.setPaused(false)
    }, on)
    await page.waitForTimeout(4000)
    const st = await page.evaluate(() => window.vfxLab.stats())
    const f = st.frames.slice(-180).sort((a, c) => a - c)
    report['pack-' + (on ? 'vfx-on' : 'vfx-off')] = {
      median: +f[90].toFixed(2),
      p95: +f[171].toFixed(2),
      drawCalls: st.drawCalls,
      vfxMs: st.vfxMs,
      smoke: st.smoke,
      sparks: st.sparks,
      skidLive: st.skidLive,
    }
  }
} finally {
  await b.close()
}
writeFileSync('reports/vfx-lab.json', JSON.stringify(report, null, 2))
console.log('errors', report.errors)
