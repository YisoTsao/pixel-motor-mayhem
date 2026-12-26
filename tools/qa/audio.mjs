// P1-2: what the build really plays per screen, and that the platform mute silences it.
// node tools/qa/audio.mjs <dist>   Prints RMS in dBFS of the final output (null = digital silence).
import { serve, launch, fastClock, useSdk, gamePort } from './lib.mjs'
import { portalPage } from './portal.mjs'
const site = await serve(process.argv[2] ?? 'dist-crazygames', {}, gamePort),
  host = await serve('.', { '/portal': portalPage(`http://game.driftfizz.test:${site.port}/`) }, 5192)
function tap() {
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination && !window.__tap) {
      const node = (window.__tap = this.context.createAnalyser())
      node.fftSize = 32768
      connect.call(this, node)
    }
    return connect.call(this, to, ...rest)
  }
}
async function run(mute) {
  const browser = await launch(),
    context = await browser.newContext({ viewport: { width: 640, height: 360 }, locale: 'en-US' })
  await useSdk(context)
  await context.addInitScript(fastClock, 50)
  await context.addInitScript(tap)
  await context.addInitScript(() => localStorage.setItem('pmm.hasDriven', '1'))
  const page = await context.newPage()
  page.setDefaultTimeout(60000)
  await page.goto(`http://www.driftfizz.test:5192/portal?kind=guest${mute ? '&mute' : ''}&q=${encodeURIComponent('?telemetry&autopilot')}`, { waitUntil: 'commit' })
  let f
  while (!(f = page.frames().find((x) => x.url().includes('telemetry') && x !== page.mainFrame()))) await page.waitForTimeout(50)
  const out = { mute }
  const level = async (name) => {
    await page.waitForTimeout(2500)
    out[name] = await f.evaluate(() => {
      const data = new Float32Array(window.__tap.fftSize)
      window.__tap.getFloatTimeDomainData(data)
      const rms = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length)
      return rms > 1e-7 ? +(20 * Math.log10(rms)).toFixed(1) : null
    })
  }
  await f.locator('.df-home .df-cta').waitFor()
  await page.mouse.click(5, 200)
  await level('menu')
  await f.getByRole('button', { name: /^Garage/ }).first().click()
  await level('garage')
  await f.getByRole('button', { name: 'Back', exact: true }).first().click()
  await f.locator('.df-home .df-cta').click()
  await f.waitForFunction(() => window.raceField?.mode === 'race' && window.raceField.time > 2, null, { polling: 100 })
  await level('race')
  await page.evaluate((m) => window.setMute(!m), mute)
  await level('race, mute switched')
  await page.evaluate((m) => window.setMute(m), mute)
  await level('race, switched back')
  await f.waitForFunction(() => document.querySelector('.finish-banner'), null, { timeout: 90000, polling: 200 })
  await f.getByRole('button', { name: 'Results', exact: true }).click()
  await f.locator('.club-results').waitFor()
  await level('results')
  await browser.close()
  return out
}
for (const mute of [false, true]) console.log(JSON.stringify(await run(mute).catch((e) => ({ mute, failure: String(e).slice(0, 300) }))))
site.close()
host.close()
process.exit(0)
