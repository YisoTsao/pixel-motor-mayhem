import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { devices } from 'playwright'
import { launchGameBrowser } from './browser.mjs'

// Serve the repository root on port 5186 after npm run build:platform.
const url = new URL(process.env.PLATFORM_URL ?? 'http://127.0.0.1:5186/dist-crazygames/')
url.searchParams.set('telemetry', '1')
url.searchParams.set('muteAudio', 'true')
const shots = 'screenshots/crazygames'
mkdirSync(shots, { recursive: true })
mkdirSync('reports', { recursive: true })
const report = {}
const sdkUrl = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'
const probeKey = 'pmm.qa.dataModule'

async function check(name, options, { touch = false, blocked = false } = {}) {
  const browser = await launchGameBrowser()
  const context = await browser.newContext({ locale: 'en-US', ...options })
  const page = await context.newPage()
  page.setDefaultTimeout(180000)
  const result = (report[name] = { events: [], errors: [] })
  const target = new URL(url)
  if (blocked) await page.route(sdkUrl, (route) => route.abort())
  console.log(`${name}: opening build`)
  let firstPlay
  page.on('console', (message) => {
    const value = message.text()
    if (message.type() === 'error' && !value.startsWith('Failed to load resource:'))
      result.errors.push(value)
    if (!/loading|gameplay/i.test(value)) return
    result.events.push(value.slice(0, 300))
    if (!firstPlay && /requesting gameplay start/i.test(value)) firstPlay = page.evaluate(() => {
      const loaded = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
      return {
        elapsedMs: Math.round(performance.now()),
        localBytes: loaded.filter((entry) => new URL(entry.name).origin === location.origin)
          .reduce((total, entry) => total + entry.encodedBodySize, 0),
      }
    })
  })
  page.on('pageerror', (error) => result.errors.push(error.message))
  page.on('requestfailed', (request) => {
    if (!(blocked && request.url() === sdkUrl))
      result.errors.push(request.url() + ' ' + request.failure()?.errorText)
  })
  page.on('response', (response) => {
    if (response.status() >= 400 && new URL(response.url()).pathname !== '/favicon.ico')
      result.errors.push(response.status() + ' ' + response.url())
  })
  try {
    await page.goto(target.href, { waitUntil: 'commit' })
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', null, { polling: 150 })
    console.log(`${name}: reached gameplay`)
    assert.equal(await page.locator('.landscape-hint, .df-home').count(), 0)
    assert.equal(await page.locator('.race-guide small').textContent(), touch ? 'Steer' : 'Accelerate')
    if (!blocked) {
      result.environment = await page.evaluate(() => window.CrazyGames.SDK.environment)
      result.muted = await page.evaluate(() => window.CrazyGames.SDK.game.settings.muteAudio)
      result.device = await page.evaluate(() => window.CrazyGames.SDK.user.systemInfo.device.type)
      assert.equal(result.environment, 'local')
      assert.equal(result.muted, true)
      assert.equal(result.device, touch ? 'mobile' : 'desktop')
      assert.ok(firstPlay, 'missing SDK gameplayStart on direct launch')
      result.firstPlay = await firstPlay
      assert.ok(result.firstPlay.localBytes <= (touch ? 20_000_000 : 50_000_000), 'first play exceeds the local download budget')
    }
    if (touch) {
      assert.ok(await page.locator('.touch .brake').isVisible())
      await page.waitForFunction(() => window.raceTelemetry.speed > 3)
    } else {
      assert.ok(await page.locator('.race-guide').isVisible())
      await page.keyboard.down('KeyW')
      await page.waitForFunction(() => window.raceTelemetry.speed > 3)
      await page.keyboard.up('KeyW')
    }
    if (!blocked) await page.screenshot({ path: `${shots}/${name}.png` })
    await page.getByRole('button', { name: 'Pause', exact: true }).click()
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'pause')
    if (!blocked) {
      if (!result.events.some((event) => /gameplay.*stop/i.test(event)))
        await page.waitForEvent('console', {
          predicate: (message) => /gameplay.*stop/i.test(message.text()),
          timeout: 3000,
        })
      assert.equal(await page.evaluate(() => window.CrazyGames.SDK.data.getItem('pmm.hasDriven')), '1')
      await page.evaluate((key) => window.CrazyGames.SDK.data.setItem(key, 'round-trip'), probeKey)
      // The SDK rate-limits consecutive gameplayStart calls to one per second.
      await page.waitForTimeout(1100)
      const resumed = page.waitForEvent('console', {
        predicate: (message) => /requesting gameplay start/i.test(message.text()),
        timeout: 6000,
      })
      await page.getByRole('button', { name: 'Resume', exact: true }).click()
      await resumed
    }
    await page.reload({ waitUntil: 'commit' })
    await page.waitForFunction(() => Boolean(window.raceTelemetry), null, { polling: 150 })
    assert.equal(await page.evaluate(() => window.raceTelemetry.mode), 'home')
    await page.locator('.df-home .df-cta').waitFor()
    if (!blocked) {
      result.dataRoundTrip = await page.evaluate((key) => {
        const data = window.CrazyGames.SDK.data
        const persisted = data.getItem(key) === 'round-trip'
        data.removeItem(key)
        return { persisted, removed: data.getItem(key) === null }
      }, probeKey)
      assert.deepEqual(result.dataRoundTrip, { persisted: true, removed: true })
    }
    assert.deepEqual(result.errors, [])
    console.log(`${name}: passed`, result.firstPlay ?? 'using local storage')
  } catch (error) {
    result.failure = String(error)
    if (!page.isClosed()) result.boot = await page.locator('#loading').textContent({ timeout: 2000 }).catch(() => null)
    throw error
  } finally {
    await browser.close()
  }
}

try {
  await check('desktop', { viewport: { width: 1077, height: 606 } })
  await check('mobile-portrait', devices['iPhone 13'], { touch: true })
  await check('sdk-blocked', { viewport: { width: 1077, height: 606 } }, { blocked: true })
} finally {
  writeFileSync('reports/platform-local.json', JSON.stringify(report, null, 2) + '\n')
}
