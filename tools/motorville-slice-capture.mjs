import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { launchGameBrowser } from './browser.mjs'

const origin = process.env.GAME_URL ?? 'http://127.0.0.1:5189/'
const browser = await launchGameBrowser()
const rows = []
const quality = process.env.PMM_CAPTURE_QUALITY ?? 'standard'

try {
  if (process.argv.includes('--asset')) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
    const url = new URL('inspect.html?asset=station', origin)
    const modelResponse = page.waitForResponse(
      (response) => response.url().endsWith('motorville-soda-station.glb'),
      { timeout: 120000 },
    )
    await page.goto(url.href, { waitUntil: 'domcontentloaded' })
    assert.equal((await modelResponse).status(), 200)
    await page.getByRole('button', { name: 'Quarter' }).waitFor({ timeout: 120000 })
    await page.screenshot({ path: 'screenshots/motorville-blender-station.png' })
    console.log('screenshots/motorville-blender-station.png')
  } else {
    for (const [name, camera, original, mobile] of [
      ['blender-chase', 0, false, false],
      ['baked-chase', 0, true, false],
      ['blender-isometric', 1, false, false],
      ['blender-cockpit', 2, false, false],
      ['blender-mobile', 0, false, true],
    ]) {
      const page = await browser.newPage({
        viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
        isMobile: mobile,
        hasTouch: mobile,
        locale: 'en-US',
      })
      const errors = []
      const assetResponses = []
      page.setDefaultTimeout(120000)
      await page.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }))
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error' || message.text().includes('Using baked Motorville station'))
          errors.push(message.text())
      })
      page.on('response', (response) => {
        if (response.url().endsWith('motorville-soda-station.glb'))
          assetResponses.push(response.status())
      })
      await page.addInitScript(
        (quality) =>
          localStorage.setItem(
            'pmm.settings',
            JSON.stringify({
              quality,
              sound: false,
              music: false,
              effects: false,
              language: 'en',
            }),
          ),
        quality,
      )
      const url = new URL(origin)
      url.searchParams.set('telemetry', '1')
      url.searchParams.set('autopilot', '1')
      if (original) url.searchParams.set('originalScenery', '1')
      await page.goto(url.href, { waitUntil: 'domcontentloaded' })
      await page.waitForFunction(
        () =>
          window.raceTelemetry ||
          document.body.innerText.includes('The fairgrounds could not open'),
        null,
        { polling: 250 },
      )
      assert.ok(
        await page.evaluate(() => !!window.raceTelemetry),
        await page.locator('body').innerText(),
      )
      console.log(name, 'loaded')
      for (let i = 0; i < camera; i++) await page.keyboard.press('c')
      await page.waitForFunction(
        () => {
          const race = window.raceTelemetry
          return race?.mode === 'race' && race.time >= 2 && race.speed >= 10
        },
        null,
        { polling: 250, timeout: 90000 },
      )
      const file = `screenshots/motorville-${name}.png`
      await page.screenshot({ path: file })
      const stats = await page.evaluate(() => {
        const { time, cam, position, speed, tier, drawCalls, triangles } = window.raceTelemetry
        return { time, cam, position, speed, tier, drawCalls, triangles }
      })
      assert.equal(stats.cam, camera)
      assert.deepEqual(assetResponses, original ? [] : [200])
      assert.deepEqual(errors, [])
      rows.push({ file, ...stats, assetResponses, errors })
      console.log(file, JSON.stringify(stats))
      await page.close()
    }
    writeFileSync('reports/motorville-slice-capture.json', JSON.stringify(rows, null, 2) + '\n')
  }
} finally {
  await browser.close()
}
