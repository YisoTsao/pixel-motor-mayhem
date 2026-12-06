import { launchGameBrowser } from './browser.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const browser = await launchGameBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  page.setDefaultTimeout(180000)
  // Accelerate the render clock. Rapier continues at 60 Hz. Every player action
  // goes through the production keyboard handler. Render every simulated frame.
  await page.addInitScript(() => {
    const nativeFrame = requestAnimationFrame.bind(window)
    let stamp = performance.now(),
      last = -1,
      error = 0
    const held = new Set()
    window.requestAnimationFrame = (fn) =>
      nativeFrame((real) => {
        if (real !== last) {
          stamp += 100
          last = real
        }
        const tele = window.raceTelemetry
        if (tele?.mode === 'race') {
          const guide = tele.guide
          error += guide.turn
          const pulse = Math.abs(error) > 0.5 ? Math.sign(error) : 0
          error -= pulse
          for (const [code, on] of [
            ['KeyW', guide.gas > 0],
            ['KeyS', guide.brake > 0.1],
            ['KeyA', pulse > 0],
            ['KeyD', pulse < 0],
          ]) {
            if (held.has(code) !== on) {
              if (on) held.add(code)
              else held.delete(code)
              document.dispatchEvent(
                new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }),
              )
            }
          }
        }
        fn(stamp)
      })
  })
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5186/?telemetry&menu', {
    waitUntil: 'commit',
  })
  const isCrown = process.argv.includes('--crown')
  const isRush = process.argv.includes('--checkpoint')
  const isMountain = process.argv.includes('--mountain')
  const isSeabreeze = process.argv.includes('--seabreeze')
  const touring = isMountain || isSeabreeze
  if (isSeabreeze) {
    await page.getByText('Events', { exact: true }).click()
    await page.getByRole('button', { name: 'Seabreeze Boardwalk', exact: true }).click()
    await page.getByRole('button', { name: 'Start race', exact: true }).click()
    await page.waitForFunction(() => window.raceTelemetry?.time > 4)
    await page.screenshot({ path: 'screenshots/seabreeze-start.png' })
    await page.waitForFunction(() => {
      const p = window.raceTelemetry.position
      return p.x > 100 && p.z > 20
    })
    await page.screenshot({ path: 'screenshots/seabreeze-lighthouse.png' })
  } else if (isMountain) {
    await page.getByText('Events', { exact: true }).click()
    await page.getByRole('button', { name: 'Cactus County', exact: true }).click()
    await page.getByRole('button', { name: 'Start race', exact: true }).click()
    await page.waitForFunction(() => window.raceTelemetry?.time > 4)
    await page.screenshot({ path: 'screenshots/cactus-mountain.png' })
    await page.keyboard.press('c')
    await page.screenshot({ path: 'screenshots/cactus-isometric.png' })
    await page.keyboard.press('c')
    await page.waitForFunction(() => {
      const p = window.raceTelemetry.position
      return p.x > 55 && p.x < 81 && p.z > 31 && p.z < 48
    })
    await page.screenshot({ path: 'screenshots/cactus-arch.png' })
    await page.keyboard.press('c')
  } else if (isCrown || isRush) {
    await page.getByText('Events', { exact: true }).click()
    await page.getByRole('button', { name: isRush ? 'Checkpoint Rush' : 'Crown Chase', exact: true }).click()
    await page.getByRole('button', { name: 'Start race', exact: true }).click()
    await page.waitForFunction(() => window.raceTelemetry.time > 4)
    await page.screenshot({
      path: isRush ? 'screenshots/checkpoint-rush.png' : 'screenshots/crown-chase.png',
    })
  } else await page.getByText('Quick race', { exact: true }).click()
  await page.waitForFunction(() => window.raceTelemetry?.mode === 'results', null, {
    timeout: 360000,
  })
  const text = await page.locator('.poster').innerText()
  assert.ok(!text.includes('Finish window closed'), text)
  await page.screenshot({
    path: isSeabreeze
      ? 'screenshots/seabreeze-results.png'
      : isMountain
      ? 'screenshots/cactus-results.png'
      : isRush
        ? 'screenshots/checkpoint-results.png'
        : isCrown
          ? 'screenshots/crown-results.png'
          : 'screenshots/results.png',
  })
  const profile = await page.evaluate(() =>
    JSON.parse((window.CrazyGames?.SDK.data ?? localStorage).getItem('motorville.profile.1')),
  )
  assert.ok(
    profile.tokens >= 30 &&
      (touring || isRush || isCrown || profile.best > 0) &&
      (!isSeabreeze || profile.seabreezeBest > 0) &&
      profile.races === 1,
  )
  let rewarded = false
  if (await page.getByText('Watch ad · +10 garage tokens', { exact: true }).isVisible()) {
    await page.getByText('Watch ad · +10 garage tokens', { exact: true }).click()
    await page.getByText(/Bonus claimed/).waitFor()
    rewarded = true
  }
  await page.getByText('Garage', { exact: true }).click()
  await page.getByText('Seafoam · 30', { exact: true }).click()
  await page.getByRole('button', { name: 'Buy · 30 tokens', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Buy · 30 tokens', exact: true }).click()
  await page.screenshot({ path: 'screenshots/garage.png' })
  await page.reload({ waitUntil: 'commit' })
  if (!touring) await page.getByText('Garage', { exact: true }).click()
  assert.ok(await page.getByText('Seafoam ✓', { exact: true }).isDisabled())
  writeFileSync(
    isSeabreeze
      ? 'reports/seabreeze-flow.json'
      : isMountain
      ? 'reports/cactus-flow.json'
      : isRush
        ? 'reports/checkpoint-flow.json'
        : isCrown
          ? 'reports/crown-flow.json'
          : 'reports/finish-flow.json',
    JSON.stringify(
      {
        profile,
        rewarded,
        result: text,
        purchaseSurvivesReload: true,
        method: 'production input handlers, accelerated RAF (~6 fixed ticks per frame)',
      },
      null,
      2,
    ),
  )
  console.log(text)
} finally {
  await browser.close()
}
