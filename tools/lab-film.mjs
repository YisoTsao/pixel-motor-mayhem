import { launchGameBrowser } from './browser.mjs'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const encoder = process.env.FFMPEG_BIN || 'ffmpeg'
execFileSync(encoder, ['-version'], { stdio: 'ignore' })
const browser = await launchGameBrowser(),
  summary = [],
  scratch = mkdtempSync(join(tmpdir(), 'motorville-film-'))
mkdirSync('reports/footage', { recursive: true })
try {
  for (const [cam, name] of ['chase', 'isometric', 'cockpit'].entries()) {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
    page.setDefaultTimeout(120000)
    await page.addInitScript(() => {
      let stamp = performance.now(),
        n = 0
      const callbacks = new Map()
      window.requestAnimationFrame = (cb) => {
        callbacks.set(++n, cb)
        return n
      }
      window.cancelAnimationFrame = (id) => callbacks.delete(id)
      window.testFrame = () => {
        stamp += 100
        const jobs = [...callbacks.values()]
        callbacks.clear()
        for (const cb of jobs) cb(stamp)
      }
      window.testKey = (code, on) =>
        document.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }))
    })
    await page.goto('http://127.0.0.1:5186/?menu&telemetry', { waitUntil: 'load' })
    await page.getByRole('button', { name: 'Garage', exact: true }).dispatchEvent('click')
    await page.getByRole('button', { name: 'Test drive', exact: true }).dispatchEvent('click')
    for (let i = 0; i < cam; i++)
      await page.getByRole('button', { name: 'View · C' }).dispatchEvent('click')
    let jumped = false,
      landed = false,
      drift = false,
      boost = false,
      maxHeight = 0
    const folder = join(scratch, name)
    mkdirSync(folder)
    for (let i = 0; i < 155; i++) {
      if (i === 60) {
        await page.getByRole('button', { name: 'Tune', exact: true }).dispatchEvent('click')
        if (cam === 0) await page.screenshot({ path: 'screenshots/tuning.png' })
        await page.getByRole('button', { name: '15° ramp', exact: true }).dispatchEvent('click')
      }
      const t = await page.evaluate((i) => {
        window.testKey('KeyW', true)
        window.testKey('KeyA', i >= 34 && i < 53)
        window.testKey('Space', i >= 34 && i < 53)
        window.testKey('ShiftLeft', i >= 52 && i < 60)
        window.testFrame()
        return window.raceTelemetry
      }, i)
      assert.equal(t.cam, cam)
      const path = join(folder, String(i).padStart(3, '0') + '.png')
      await page.screenshot({ path })
      if (cam === 0 && !drift && i < 52 && Math.abs(t.slip) > 0.21) {
        copyFileSync(path, 'screenshots/drift.png')
        drift = true
      }
      if (cam === 0 && !boost && t.boost) {
        copyFileSync(path, 'screenshots/turbo.png')
        boost = true
      }
      if (i > 75 && t.position.z > -140) {
        maxHeight = Math.max(maxHeight, t.position.y)
        if (t.contacts === 0) {
          jumped = true
          if (cam === 0) copyFileSync(path, 'screenshots/jump.png')
        }
        if (jumped && !landed && t.contacts >= 2) {
          landed = true
          if (cam === 0) copyFileSync(path, 'screenshots/landing.png')
        }
      }
    }
    console.log(name, { jumped, landed, maxHeight })
    assert.ok(jumped && landed, name + ' failed to leave and recover contact')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export', exact: true }).dispatchEvent('click')
    const json = JSON.parse(readFileSync(await (await download).path(), 'utf8'))
    assert.ok(json.frames.length > 600)
    assert.ok(json.frames.some((f) => f.contacts === 0))
    assert.ok(json.frames.at(-1).contacts >= 2)
    summary.push({
      name,
      ticks: json.ticks,
      jumped,
      landed,
      maxHeight,
      frameRate: 10,
      final: json.frames.at(-1),
    })
    if (cam === 0)
      writeFileSync('reports/footage/inputs.json', JSON.stringify(json.frames.map((f) => f.input)))
    execFileSync(encoder, [
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      '10',
      '-i',
      join(folder, '%03d.png'),
      '-pix_fmt',
      'yuv420p',
      '-c:v',
      'libx264',
      '-crf',
      '20',
      'reports/footage/' + name + '.mp4',
    ])
    await page.close()
  }
  writeFileSync('reports/footage/summary.json', JSON.stringify(summary, null, 2))
} finally {
  await browser.close()
  rmSync(scratch, { recursive: true, force: true })
}
