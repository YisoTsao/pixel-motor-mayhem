import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const executablePath = process.env.CHROME_BIN
const browser = await chromium.launch({
  executablePath,
  args: [
    '--autoplay-policy=user-gesture-required',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ],
})
mkdirSync('screenshots/road-qa', { recursive: true })
try {
  // Scan the loaded scene, including near-detail instances outside the frustum.
  const tracks = process.argv.slice(2)
  for (const id of tracks.length
    ? tracks
    : ['motorville', 'pinewood', 'harbor', 'caldera', 'moonlit', 'fjord']) {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
    page.on('pageerror', (e) => console.error(id, e))
    await page.goto('http://127.0.0.1:5184/?telemetry&touch=0&track=' + id)
    await page.waitForFunction(() => window.raceScene, null, { timeout: 150000 })
    const stats = await page.evaluate(async () => {
      const { line, route, hidden, spacing, widthScale, motorville } = await import('/src/track.ts')
      const { roadSurface } = await import('/src/world/layout.ts')
      const scene = window.raceScene
      scene.updateMatrixWorld(true)
      // Use 4 m buckets for the projected triangle tests. Sample every metre
      // along the route and every half metre across it into the kerbs.
      const cells = new Map(),
        samples = []
      const key = (x, z) => x * 100000 + z
      for (let m = 0; m < spacing * line.length; m += 1) {
        const s = m / spacing,
          i = Math.floor(s)
        if (hidden(i)) continue
        const p = route.getPointAt(s / line.length),
          t = route.getTangentAt(s / line.length)
        const half = 7 * widthScale(s) + 0.85
        for (let o = -half + 0.35; o < half; o += 0.5) {
          const x = p.x + t.z * o,
            z = p.z - t.x * o,
            y = motorville ? 0 : roadSurface(s, o)
          const k = key(Math.floor(x / 4), Math.floor(z / 4)),
            q = { x, z, y, i, o, road: false }
          if (!cells.has(k)) cells.set(k, [])
          cells.get(k).push(q)
          samples.push(q)
        }
      }
      const seen = {},
        a = line[0].clone(),
        b = a.clone(),
        c = a.clone(),
        matrix = scene.matrixWorld.clone()
      function scan(obj) {
        if (!obj.isMesh || obj.material.transparent || obj.name.endsWith('-far')) return
        const geo = obj.geometry,
          pos = geo.attributes.position,
          idx = geo.index
        if (!pos) return
        const name = obj.name || obj.parent.name || obj.type
        for (let inst = 0; inst < (obj.isInstancedMesh ? obj.count : 1); inst++) {
          if (obj.isInstancedMesh) {
            obj.getMatrixAt(inst, matrix)
            matrix.premultiply(obj.matrixWorld)
          } else matrix.copy(obj.matrixWorld)
          const read = (v, j) =>
            v.fromBufferAttribute(pos, idx ? idx.getX(j) : j).applyMatrix4(matrix)
          for (let j = 0; j < (idx ? idx.count : pos.count); j += 3) {
            read(a, j)
            read(b, j + 1)
            read(c, j + 2)
            const dx = b.x - a.x,
              dz = b.z - a.z,
              ex = c.x - a.x,
              ez = c.z - a.z,
              det = dx * ez - dz * ex
            if (Math.abs(det) < 1e-8) continue
            const x1 = Math.floor(Math.max(a.x, b.x, c.x) / 4),
              z1 = Math.floor(Math.max(a.z, b.z, c.z) / 4)
            for (let ix = Math.floor(Math.min(a.x, b.x, c.x) / 4); ix <= x1; ix++)
              for (let iz = Math.floor(Math.min(a.z, b.z, c.z) / 4); iz <= z1; iz++) {
                const list = cells.get(key(ix, iz))
                if (!list) continue
                for (const q of list) {
                  const x = q.x - a.x,
                    z = q.z - a.z,
                    u = (x * ez - z * ex) / det,
                    v = (dx * z - dz * x) / det
                  if (u < 0 || v < 0 || u + v > 1) continue
                  const h = a.y + u * (b.y - a.y) + v * (c.y - a.y) - q.y
                  if ((name === 'WorldRoad' || name === 'fairgrounds-baked') && Math.abs(h) < 0.3)
                    q.road = true
                  if (
                    name === 'WorldRoad' ||
                    (motorville && name === 'fairgrounds-baked' && h < 0.105) ||
                    h < 0.085 ||
                    h > 2.6
                  )
                    continue
                  const r = (seen[name] ??= {
                    example: [
                      q.x,
                      q.z,
                      q.o,
                      obj.geometry.type,
                      obj.material.type,
                      a.toArray(),
                      b.toArray(),
                      c.toArray(),
                    ],
                    hits: 0,
                    at: new Set(),
                    max: 0,
                  })
                  r.hits++
                  r.at.add(q.i)
                  r.max = Math.max(r.max, h)
                }
              }
          }
        }
      }
      for (const obj of scene.children)
        if (
          obj.name.startsWith('World-') ||
          obj.name === 'Dressing' ||
          obj.name === 'ProximityScatter' ||
          obj.getObjectByName('fairgrounds-baked')
        )
          obj.traverse(scan)
      const missing = samples.filter((q) => !q.road)
      return {
        samples: samples.length,
        missing: missing.length,
        where: [...new Set(missing.map((q) => q.i))].slice(0, 20),
        seen: JSON.parse(
          JSON.stringify(seen, (_, v) => (v instanceof Set ? [...v].slice(0, 40) : v)),
        ),
      }
    })
    console.log(id, JSON.stringify(stats))
    if (stats.missing || Object.keys(stats.seen).length) process.exitCode = 1
    await page.screenshot({ path: 'screenshots/road-qa/' + id + '.png' })
    await page.close()
  }
} finally {
  await browser.close()
}
