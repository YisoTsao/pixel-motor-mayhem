// P0-2 / P0-3 / P0-4: watches whole races frame by frame. For each course:
// places (always 1..8, tags = list = HUD), the player's picture (in frame, how
// much a nearer car covers it), cars outside the rails, resets, bunching.
// node tools/qa/race-watch.mjs [dist] [track ...]   env: STEP (ms per frame), OUT, W, H, LAPS, EXTRA
import { mkdirSync, writeFileSync } from 'node:fs'
import { serve, launch, fastClock, shot, useSdk } from './lib.mjs'
const [dist = 'dist', ...picked] = process.argv.slice(2)
const tracks = picked.length ? picked : ['motorville', 'pinewood', 'harbor', 'caldera', 'fjord']
const out = process.env.OUT ?? 'screenshots/qa-race'
const W = Number(process.env.W ?? 1280), H = Number(process.env.H ?? 720)
mkdirSync(out, { recursive: true })
mkdirSync('reports', { recursive: true })
const site = await serve(dist)
function watcher() {
  const w = (window.__watch = { frames: 0, badPlaces: [], tagMismatch: [], hudMismatch: [], outside: {}, stuck: {}, resets: [], cover: [], frame: [], touching: 0, packed: 0, hints: 0, wait: '', want: {} })
  const area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1])
  const native = window.requestAnimationFrame
  const still = Array(8).fill(0), prev = Array(8).fill(0)
  let lastTime = 0
  const look = () => {
    native(look)
    if (window.__step === 0) return
    const f = window.raceField
    if (!f || (f.mode !== 'grid' && f.mode !== 'race') || !f.cars[0].box) return
    w.frames++
    const step = Math.max(0, f.time - lastTime)
    lastTime = f.time
    const places = f.cars.map((c) => c.place)
    if ([...places].sort().join() !== '1,2,3,4,5,6,7,8') w.badPlaces.push([f.time, places.join()])
    f.cars.forEach((c) => { if (c.tag !== null && Number(c.tag) !== c.place) w.tagMismatch.push([f.time, c.name, c.tag, c.place]) })
    if (f.hud !== null && Number(f.hud) !== places[0]) w.hudMismatch.push([f.time, f.hud, places[0]])
    if (f.hint) w.hints++
    const v = [0, 0, innerWidth, innerHeight], me = f.cars[0].box
    const seen = [Math.max(me[0], 0), Math.max(me[1], 0), Math.min(me[2], v[2]), Math.min(me[3], v[3])]
    const inside = area(seen) / area(me)
    let cover = 0
    if (inside > 0) f.cars.forEach((c, i) => {
      if (!i || !c.box || c.far > f.cars[0].far) return
      const b = c.box
      cover = Math.max(cover, area([Math.max(b[0], me[0]), Math.max(b[1], me[1]), Math.min(b[2], me[2]), Math.min(b[3], me[3])]) / area(me))
    })
    w.frame.push([+f.time.toFixed(2), +inside.toFixed(2), +(((me[0] + me[2]) / 2) / innerWidth).toFixed(2), +(me[3] / innerHeight).toFixed(2), +((me[2] - me[0]) / innerWidth).toFixed(2), +cover.toFixed(2)])
    if (f.mode === 'race') {
      f.cars.forEach((c, i) => {
        if (Math.abs(c.side) > (window.__rail ?? 24) || c.y < -2) (w.outside[c.name] ??= []).push([+f.time.toFixed(1), c.index, +c.side.toFixed(1)])
        still[i] = Math.abs(c.speed) < 1 && !c.finish && f.time > 3 ? still[i] + step : 0
        if (still[i] > 4) w.stuck[c.name] = Math.max(w.stuck[c.name] ?? 0, +still[i].toFixed(1))
        if (c.resets > prev[i]) w.resets.push([+f.time.toFixed(1), c.name, c.index])
        prev[i] = c.resets
      })
      let near = 0
      for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
        const a = f.cars[i], b = f.cars[j]
        if (Math.hypot(a.x - b.x, a.z - b.z) < 3) near++
      }
      if (near) w.touching += step
      if (near >= 4) w.packed += step
    }
  }
  native(look)
}
async function run(track) {
  const browser = await launch()
  const result = { track, errors: [] }
  try {
    const context = await browser.newContext({ viewport: { width: W, height: H }, locale: 'en-US' })
    await useSdk(context)
    await context.addInitScript(fastClock, Number(process.env.STEP ?? 50))
    await context.addInitScript(() => localStorage.setItem('pmm.hasDriven', '1'))
    const page = await context.newPage()
    page.setDefaultTimeout(170000)
    page.on('pageerror', (e) => result.errors.push(e.message))
    await page.goto(`http://127.0.0.1:${site.port}/?telemetry&autopilot&track=${track}&laps=${process.env.LAPS ?? 3}${process.env.EXTRA ?? ''}`, { waitUntil: 'commit' })
    if (track === 'motorville') await page.locator('.df-home .df-cta').click()
    await page.evaluate(watcher)
    const at = async (name, test) => {
      await page.waitForFunction(test, null, { polling: 'raf' })
      await shot(page, `${out}/${track}-${name}.png`)
    }
    await at('1-countdown', () => window.raceField?.mode === 'grid' && window.raceField.count < 2)
    await at('2-go', () => window.raceField.mode === 'race' && window.raceField.time > 0.3)
    await at('3-first-corner', () => window.raceField.time > 6)
    await at('4-mid', () => window.raceField.time > 32)
    await page.waitForFunction(() => window.raceField.cars[0].finish > 0 || window.raceField.mode === 'results')
    result.finish = await page.evaluate(() => window.raceField.cars.map((c) => [c.place, c.name, +c.finish.toFixed(2)]))
    await page.waitForFunction(() => window.raceField.mode === 'results')
    await shot(page, `${out}/${track}-5-results.png`)
    const w = await page.evaluate(() => window.__watch)
    const q = (k, p) => { const a = w.frame.map((f) => f[k]).sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))] }
    Object.assign(result, {
      frames: w.frames, badPlaces: w.badPlaces.length, tagMismatch: w.tagMismatch.length, hudMismatch: w.hudMismatch.length,
      outside: w.outside, stuck: w.stuck, resets: w.resets, touchingSeconds: +w.touching.toFixed(1), packedSeconds: +w.packed.toFixed(1), hintFrames: w.hints,
      player: { worstInFrame: q(1, 0), centreX: [q(2, 0), q(2, 1)], bottom: q(3, 1), width: [q(4, 0), q(4, 1)], coveredOver40: +(w.frame.filter((f) => f[5] > 0.4).length / w.frame.length).toFixed(3) },
      worst: w.frame.filter((f) => f[1] < 0.97 || f[4] > 0.4).slice(0, 12), coverSamples: w.frame.filter((f) => f[5] > 0.4).filter((_, i) => i % 10 === 0).slice(0, 12),
    })
  } catch (error) {
    result.failure = String(error).slice(0, 500)
  } finally {
    await browser.close()
  }
  return result
}
const queue = [...tracks], report = {}
await Promise.all([0, 1, 2].map(async () => {
  for (let t; (t = queue.shift()); ) {
    report[t] = await run(t)
    console.log(JSON.stringify(report[t]))
  }
}))
writeFileSync(process.env.REPORT ?? 'reports/qa-race.json', JSON.stringify(report, null, 2) + '\n')
site.close()
process.exit(0)
