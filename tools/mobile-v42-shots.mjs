// Driftfizz V4.2 page screenshots. One page load per touch / desktop context,
// then every page is visited at every size (the page survives each resize).
// Output: references/redesign-v4/review/mobile-v42/<TAG>/<page>-<w>x<h>.png
// Usage:  npm run build && TAG=after SIZES=390x844,844x390 PAGES=garage,shop-parts node tools/mobile-v42-shots.mjs
import { mkdirSync } from 'node:fs'
import { openGame, pages, serve } from './mobile-v42-lib.mjs'

const list = (process.env.SIZES || '390x844,844x390').split(',').map((s) => s.split('x').map(Number))
const wanted = (process.env.PAGES || Object.keys(pages).join(',')).split(',')
const out = process.env.OUT || 'references/redesign-v4/review/mobile-v42/' + (process.env.TAG || 'after')
mkdirSync(out, { recursive: true })
const server = await serve()
const errors = []
try {
  for (const touch of [true, false]) {
    const sizes = list.filter(([w, h]) => Math.min(w, h) < 800 === touch)
    if (!sizes.length) continue
    const { page, browser } = await openGame(server.origin, { size: sizes[0], touch, errors })
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      for (const name of wanted) {
        await pages[name](page)
        await page.waitForTimeout(500)
        await page.screenshot({ path: `${out}/${name}-${width}x${height}.png` })
      }
      console.log(width + 'x' + height, 'done')
    }
    await browser.close()
  }
} finally {
  server.close()
}
console.log('page errors:', errors.length, errors)
