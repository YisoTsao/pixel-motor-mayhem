// P0-5: what a cold start downloads and how long it takes, on a limited line.
// node tools/qa/load.mjs [dist]   env: MBPS (default 20), LATENCY ms (default 40)
import { serve, launch, useSdk } from './lib.mjs'
const site = await serve(process.argv[2] ?? 'dist-crazygames'),
  mbps = Number(process.env.MBPS ?? 20)
async function run(returning) {
  const browser = await launch(),
    context = await browser.newContext({ viewport: { width: 907, height: 510 }, locale: 'en-US' })
  await useSdk(context)
  if (returning) await context.addInitScript(() => localStorage.setItem('pmm.hasDriven', '1'))
  const page = await context.newPage()
  page.setDefaultTimeout(100000)
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: Number(process.env.LATENCY ?? 40), downloadThroughput: (mbps * 1e6) / 8, uploadThroughput: 1e6 })
  const got = new Map(), names = new Map()
  cdp.on('Network.responseReceived', (e) => names.set(e.requestId, e.response.url))
  cdp.on('Network.dataReceived', (e) => got.set(e.requestId, (got.get(e.requestId) ?? 0) + e.dataLength))
  const sum = () => {
    let bytes = 0, files = 0
    for (const [id, n] of got) {
      if (!names.get(id)?.startsWith(`http://127.0.0.1:${site.port}/`)) continue
      bytes += n
      files++
    }
    return { MB: +(bytes / 1e6).toFixed(2), files }
  }
  const begin = Date.now(), out = { returning, mbps }
  const mark = (name) => (out[name] = { seconds: +((Date.now() - begin) / 1000).toFixed(1), ...sum() })
  await page.goto(`http://127.0.0.1:${site.port}/?telemetry`, { waitUntil: 'commit' })
  if (returning) {
    await page.locator('.df-home .df-cta').waitFor()
    mark('menu')
    await page.locator('.df-home .df-cta').click()
  }
  await page.waitForFunction(() => ['grid', 'race'].includes(window.raceField?.mode))
  mark('grid')
  await page.waitForFunction(() => window.raceField.mode === 'race')
  mark('driving')
  out.largest = [...got].filter(([id]) => names.get(id)?.includes('/assets/')).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => names.get(id).split('/assets/')[1] + ' ' + n)
  await browser.close()
  return out
}
for (const returning of [false, true]) console.log(JSON.stringify(await run(returning), null, 1))
site.close()
