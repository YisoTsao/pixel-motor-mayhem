// P0-4: pictures all along a course (eye 3 m above the road, looking ahead to
// one side), to find floating, clipping or broken scenery; or named stills.
// node --import ./tools/<track>-test-location.mjs --import tsx tools/qa/survey.ts <dist> <out>
//   env: STEP (line points between pictures), SHOTS "name:x,y,z:x,y,z[:fov] ..." for named stills,
//   or "name@index,side,height@index,side,height" in course coordinates.
import { mkdirSync } from 'node:fs'
// @ts-expect-error plain JS helpers
import { serve, launch, fastClock, shot, useSdk } from './lib.mjs'
import { hidden, line, roadHeight, trackId, trackPoint } from '../../src/track'
const [dist = 'dist', out = 'screenshots/survey'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
type V = [number, number, number]
const at = (index: number, side: number, height: number): V => {
  const i = ((Math.round(index) % line.length) + line.length) % line.length,
    p = trackPoint(i, side)
  return [p.x, roadHeight(p.z, p.x) + height, p.z]
}
const views: { name: string; eye: V; target: V; fov?: number }[] = []
if (process.env.SHOTS)
  for (const s of process.env.SHOTS.split(' ')) {
    if (s.includes('@')) {
      const [name, eye, target] = s.split('@')
      views.push({ name, eye: at(...(eye.split(',').map(Number) as V)), target: at(...(target.split(',').map(Number) as V)) })
    } else {
      const [name, eye, target, fov] = s.split(':')
      views.push({ name, eye: eye.split(',').map(Number) as V, target: target.split(',').map(Number) as V, fov: fov ? Number(fov) : undefined })
    }
  }
else {
  const step = Number(process.env.STEP ?? 12)
  for (let i = 0; i < line.length; i += step)
    if (!hidden(i)) for (const side of [-1, 1]) views.push({ name: `${String(i).padStart(3, '0')}-${side < 0 ? 'L' : 'R'}`, eye: at(i, 0, 3), target: at(i + 5, side * 22, 3) })
}
interface QaWindow {
  raceField?: { mode: string; time: number }
  raceShot(shot: { eye: V; target: V; fov: number }): void
  __step: number
  __pace: number
}
const site = await serve(dist),
  browser = await launch()
const big = !!process.env.SHOTS
const context = await browser.newContext({ viewport: big ? { width: 1280, height: 720 } : { width: 640, height: 360 }, locale: 'en-US' })
await useSdk(context)
await context.addInitScript(fastClock, 50)
await context.addInitScript(() => localStorage.setItem('pmm.hasDriven', '1'))
const page = await context.newPage()
page.setDefaultTimeout(170000)
await page.goto(`http://127.0.0.1:${site.port}/?telemetry&autopilot&track=${trackId}`, { waitUntil: 'commit' })
if (trackId === 'motorville') await page.locator('.df-home .df-cta').click()
await page.waitForFunction(() => (window as unknown as QaWindow).raceField?.mode === 'race' && (window as unknown as QaWindow).raceField.time > 3, null, { polling: 'raf' })
await page.addStyleTag({ content: '#ui,.name-tag{visibility:hidden!important}' })
await page.evaluate(() => ((window as unknown as QaWindow).__step = 0))
for (const v of views) {
  await page.evaluate((s) => (window as unknown as QaWindow).raceShot(s), { eye: v.eye, target: v.target, fov: v.fov ?? 60 })
  await page.evaluate(() => ((window as unknown as QaWindow).__pace = 0))
  await shot(page, `${out}/${v.name}.png`)
}
await browser.close()
site.close()
