// Screenshots a factory GLB in real WebGL (Chrome + Three.js), served from the
// project root. Usage: node tools/vehicles/webgl/capture.mjs <slug> [outDir]
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { launchGameBrowser } from '../../browser.mjs'

const root = process.cwd()
const slug = process.argv[2] ?? 'midnight-tofu'
const out = process.argv[3] ?? `art/vehicles/${slug}`
const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json' }
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let body
  try {
    body = await readFile(join(root, path))
  } catch {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })
  res.end(body)
}).listen(0)
const port = server.address().port
const browser = await launchGameBrowser()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/favicon.ico') && errors.push(`${r.status()} ${r.url()}`))
const glb = `/public/assets/vehicles/${slug}.glb`
const shots = [
  ['webgl-hero', `view=hero`],
  ['webgl-side', `view=side`],
  ['webgl-rear', `view=rear`],
  ['webgl-hero-open', `view=hero&open=1`],
  ['webgl-lod1', `view=hero&lod=1`],
  ['webgl-lod2', `view=hero&lod=2`],
  ['webgl-lineup', `view=three&with=/public/assets/cherry-smooth.glb`],
]
for (const [name, query] of shots) {
  await page.goto(`http://127.0.0.1:${port}/tools/vehicles/webgl/preview.html?glb=${glb}&${query}`)
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 })
  await page.screenshot({ path: `${out}/${name}.png` })
  console.log('shot', name)
}
console.log(errors.length ? 'page errors:\n' + errors.join('\n') : 'page errors: 0')
await browser.close()
server.close()
