import assert from 'node:assert/strict'
import { launchGameBrowser } from './browser.mjs'
const browser = await launchGameBrowser()
try {
  const page = await browser.newPage()
  await page.addInitScript(() => {
    let time = performance.now(),
      id = 0
    const frames = new Map()
    window.requestAnimationFrame = (fn) => {
      frames.set(++id, fn)
      return id
    }
    window.cancelAnimationFrame = (key) => frames.delete(key)
    window.stepFrames = (count) => {
      for (let i = 0; i < count; i++) {
        time += 1000 / 60
        const pending = [...frames.values()]
        frames.clear()
        for (const fn of pending) fn(time)
      }
      return window.raceTelemetry
    }
  })
  const step = (count) => page.evaluate((n) => window.stepFrames(n), count)
  await page.goto(process.env.GAME_URL ?? 'http://127.0.0.1:5186/?menu&telemetry')
  await page.getByRole('button', { name: 'Garage', exact: true }).dispatchEvent('click')
  await page.getByRole('button', { name: 'Test drive', exact: true }).dispatchEvent('click')
  await page.keyboard.down('w')
  assert.ok((await step(220)).speed > 15)
  await page.keyboard.down('a')
  assert.ok((await step(20)).steer > 0.9)
  await page.keyboard.down('ShiftLeft')
  await page.keyboard.down('d')
  const right = await step(1)
  assert.ok(right.steer < -0.9 && right.boost, JSON.stringify(right))
  await step(19)
  await page.screenshot({ path: 'screenshots/arcade-countersteer.png' })
  await page.keyboard.up('d')
  assert.ok((await step(1)).steer > 0.9)
  await page.keyboard.up('a')
  assert.ok(Math.abs((await step(20)).steer) < 0.05)
  assert.ok(await page.evaluate(() => window.raceTelemetry.contacts >= 2))
  console.log('Gas held: left, overlapping right + turbo, left on release, neutral on release.')
} finally {
  await browser.close()
}
