// Shared pieces for the CrazyGames resubmission checks (2026-12-26).
// `serve` hosts a build; `openGame` opens it with a fast clock: every animation
// frame advances the game 100 ms and WebGL draws are skipped (mipmaps are not: distant textures would turn black) until `draw(page)`
// asks for a picture, so a full race takes seconds on a machine without a GPU.
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync, readFileSync } from 'node:fs'
import { join, extname, normalize } from 'node:path'
import { chromium } from 'playwright'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' }
export const gamePort = 5191
export function serve(root, extra = {}, port = 0) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (extra[path]) return res.writeHead(200, { 'content-type': 'text/html' }).end(extra[path])
    const file = join(root, normalize(path === '/' ? '/index.html' : path))
    if (!file.startsWith(normalize(root)) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end()
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size })
    createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ port: server.address().port, close: () => server.close() })))
}
export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROME_BIN || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined),
    args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--unsafely-treat-insecure-origin-as-secure=http://game.driftfizz.test:5191,http://www.driftfizz.test:5192', '--host-resolver-rules=MAP *.driftfizz.test 127.0.0.1'],
  })
/** Runs inside the page before any script. */
export function fastClock(step = 100) {
  const native = requestAnimationFrame.bind(window)
  let stamp = performance.now(), last = -1
  window.__step = step
  window.__draw = false
  window.requestAnimationFrame = (fn) =>
    native((real) => {
      if (real !== last) {
        stamp += window.__step
        last = real
      }
      fn(stamp)
    })
  for (const kind of ['WebGL2RenderingContext', 'WebGLRenderingContext'])
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear', 'clearBufferfv', 'clearBufferfi', 'blitFramebuffer']) {
      const real = window[kind]?.prototype[name]
      if (real) window[kind].prototype[name] = function (...a) { if (window.__draw) return real.apply(this, a) }
    }
}
/** Freezes game time, draws a couple of real frames and takes the picture. */
export async function shot(page, path, frame = page) {
  await frame.evaluate(async () => {
    window.__pace = window.__step || window.__pace
    window.__step = 0
    window.__draw = true
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r))
  })
  await page.screenshot({ path, timeout: 120000 })
  await frame.evaluate(() => { window.__draw = false; window.__step = window.__pace })
}
export async function useSdk(context) {
  const cache = process.env.SDK_FILE
  if (cache) await context.route('https://sdk.crazygames.com/**', (r) => r.fulfill({ body: readFileSync(cache, 'utf8'), contentType: 'text/javascript' }))
}
