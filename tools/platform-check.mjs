import { launchGameBrowser } from './browser.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const b = await launchGameBrowser()
const report = { events: [], errors: [] }
try {
  const p = await b.newPage()
  p.setDefaultTimeout(120000)
  p.on('console', (m) => {
    if (/loading|gameplay|rewarded/i.test(m.text())) report.events.push(m.text().slice(0, 300))
  })
  p.on('pageerror', (e) => report.errors.push(e.message))
  p.on('requestfailed', (r) => report.errors.push(r.url() + ' ' + r.failure()?.errorText))
  await p.goto('http://127.0.0.1:5186/?menu&telemetry&platform=crazygames&muteAudio=true', {
    waitUntil: 'commit',
  })
  await p.getByText('Quick race', { exact: true }).waitFor()
  report.environment = await p.evaluate(() => window.CrazyGames?.SDK.environment)
  report.muted = await p.evaluate(() => window.CrazyGames?.SDK.game.settings.muteAudio)
  await p.getByText('Quick race', { exact: true }).click()
  await p.waitForFunction(() => window.raceTelemetry?.mode === 'race')
  await p.getByRole('button', { name: 'Pause', exact: true }).click()
  report.dataRoundTrip = await p.evaluate(() => {
    const data = window.CrazyGames.SDK.data,
      k = 'pmm-local-sdk-probe'
    data.setItem(k, 'round-trip')
    const valid = data.getItem(k) === 'round-trip'
    data.removeItem(k)
    return valid
  })
  assert.equal(report.environment, 'local')
  assert.equal(report.muted, true)
  assert.equal(report.dataRoundTrip, true)
  await p.waitForFunction(() => window.raceTelemetry?.mode === 'pause')
  await p.waitForTimeout(200)
  assert.ok(
    report.events.some((e) => /gameplay.*start/i.test(e)) &&
      report.events.some((e) => /gameplay.*stop/i.test(e)),
  )
} finally {
  writeFileSync('reports/platform-local.json', JSON.stringify(report, null, 2))
  await b.close()
}
