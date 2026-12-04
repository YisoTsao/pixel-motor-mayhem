// Relative frame cost per picture tier (shadows, post pass, effects) with vsync off.
// Usage: GAME_URL=http://127.0.0.1:5186/ node tools/fx-cost.mjs [label]
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const base = process.env.GAME_URL ?? 'http://127.0.0.1:5186/'
const args = ['--disable-gpu-vsync', '--disable-frame-rate-limit']
if (process.env.PMM_RENDERER === 'software') args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader')
const b = await chromium.launch({ executablePath: process.env.CHROME_BIN, args })
const result = {}
try {
  for (const [quality, fx] of [
    ['low', false],
    ['low', true],
    ['standard', false],
    ['standard', true],
    ['high', true],
  ]) {
      const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
      await p.goto(base + '?menu&telemetry')
      await p.evaluate(
        ([q, on]) =>
          localStorage.setItem('pmm.settings', JSON.stringify({ quality: q, effects: on, outlines: on })),
        [quality, fx],
      )
      await p.reload()
      await p.getByRole('button', { name: 'Quick race', exact: true }).click()
      await p.waitForFunction(() => window.raceTelemetry?.mode === 'race')
      await p.keyboard.down('KeyW')
      await p.waitForTimeout(2500)
      const frames = await p.evaluate(
        () =>
          new Promise((done) => {
            const out = []
            let last = performance.now()
            const tick = (now) => {
              out.push(now - last)
              last = now
              if (out.length < 240) requestAnimationFrame(tick)
              else done(out)
            }
            requestAnimationFrame(tick)
          }),
      )
      frames.sort((a, c) => a - c)
      result[quality + (fx ? ' fx on' : ' fx off')] = {
        median: +frames[120].toFixed(2),
        p95: +frames[228].toFixed(2),
        drawCalls: await p.evaluate(() => window.raceTelemetry.drawCalls),
        triangles: await p.evaluate(() => window.raceTelemetry.triangles),
        shadows: await p.evaluate(() => window.raceTelemetry.shadows),
      }
      await p.close()
    }
} finally {
  await b.close()
}
console.log(JSON.stringify(result, null, 2))
if (process.argv[2]) writeFileSync('reports/fx-cost-' + process.argv[2] + '.json', JSON.stringify(result, null, 2))
