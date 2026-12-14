// Driftfizz V4 garage cost: WebGL draw calls and triangles per frame, and the
// frame rate over 5 s on the home page, for the V4 garage and ?legacyGarage.
// Serves dist/ (run `npm run build` first). node tools/v4-perf.mjs
import { spawn } from 'node:child_process'
import { launchGameBrowser } from './browser.mjs'

const port = 5316
const origin = `http://127.0.0.1:${port}/`
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch(origin)).ok) break
  } catch {
    // starting
  }
  await new Promise((r) => setTimeout(r, 100))
}
const browser = await launchGameBrowser()
const results = {}
try {
  for (const [label, query] of [
    ['v4', '?menu=home'],
    ['legacy', '?menu=home&legacyGarage'],
  ]) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
    await page.addInitScript(() => {
      localStorage.setItem('pmm.hasDriven', '1')
      const stats = (window.__glStats = { calls: 0, tris: 0, frames: 0 })
      const wrap = (proto) => {
        for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
          const native = proto[name]
          if (!native) continue
          proto[name] = function (mode, a, b, c, d) {
            stats.calls++
            const count = name.startsWith('drawElements') ? a : b
            const instances = name.endsWith('Instanced') ? (name === 'drawElementsInstanced' ? d : c) : 1
            if (mode === 4) stats.tris += (count / 3) * instances
            return native.apply(this, arguments)
          }
        }
      }
      wrap(WebGL2RenderingContext.prototype)
      const raf = requestAnimationFrame.bind(window)
      const tick = () => {
        stats.frames++
        raf(tick)
      }
      raf(tick)
    })
    await page.goto(origin + query)
    await page.waitForSelector('.df-home .df-cta', { timeout: 180000 })
    await page.waitForTimeout(4000)
    const sample = await page.evaluate(async () => {
      const s = window.__glStats
      const start = { ...s },
        t0 = performance.now()
      await new Promise((r) => setTimeout(r, 5000))
      const frames = s.frames - start.frames
      return {
        fps: +(frames / ((performance.now() - t0) / 1000)).toFixed(1),
        drawCallsPerFrame: Math.round((s.calls - start.calls) / frames),
        trianglesPerFrame: Math.round((s.tris - start.tris) / frames),
      }
    })
    results[label] = sample
    console.log(label, sample)
    await page.close()
  }
} finally {
  await browser.close()
  server.kill()
}
