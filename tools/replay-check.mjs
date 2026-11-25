import {launchGameBrowser} from './browser.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const browser=await launchGameBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
  page.setDefaultTimeout(120000)
  await page.addInitScript(() => {
    const pending = new Map()
    let id = 0,
      stamp = 0
    window.requestAnimationFrame = (fn) => {
      pending.set(++id, fn)
      return id
    }
    window.cancelAnimationFrame = (k) => pending.delete(k)
    window.frame = (delta = 1000 / 60) => {
      stamp = (stamp || performance.now()) + delta
      const jobs = [...pending.values()]
      pending.clear()
      for (const fn of jobs) fn(stamp)
    }
  })
  const ends = []
  for (const change of [false, true]) {
    await page.goto('http://127.0.0.1:5186/?telemetry&menu', { waitUntil: 'load' })
    await page.getByText('Quick race', { exact: true }).waitFor()
    const result = await page.evaluate((c) => {
      function key(code, on) {
        document.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }))
      }
      window.frame(50)
      const origin = window.raceTelemetry.position
      document.querySelector('.primary').click()
      let peak = 0
      for (let i = 0; i < 120 && window.raceTelemetry.mode === 'grid'; i++) window.frame(50)
      key('KeyW', true)
      for (let i = 0; i < 100; i++) {
        if (c && i % 5 === 0) {
          key('KeyC', true)
          key('KeyC', false)
        }
        if (i === 35) key('KeyD', true)
        if (i === 42) key('KeyD', false)
        if (i === 64) key('ShiftLeft', true)
        if (i === 80) key('ShiftLeft', false)
        window.frame(50)
        peak = Math.max(peak, window.raceTelemetry.speed)
      }
      return { ...window.raceTelemetry, origin, peak }
    }, change)
    ends.push(result)
  }
  const [a, b] = ends
  const distance = Math.hypot(
    a.position.x - b.position.x,
    a.position.y - b.position.y,
    a.position.z - b.position.z,
  )
  assert.ok(distance <= 0.01)
  assert.equal(a.energy, b.energy)
  assert.equal(a.nextGate, b.nextGate)
  assert.ok(a.peak > 10, JSON.stringify(ends))
  writeFileSync(
    'reports/camera-replay.json',
    JSON.stringify({ switches: 20, distance, ends }, null, 2),
  )
} finally {
  await browser.close()
}
