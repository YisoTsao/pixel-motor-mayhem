// Garage and parts-shop capture: showroom, shop tabs, part previews on the
// display car, a confirmed purchase. A seeded save gives 600 tokens so the
// confirm step can be exercised. Output: screenshots/garage-*.png and
// reports/garage-capture.json. GAME_URL defaults to the static build server.
import { launchGameBrowser } from './browser.mjs'
import { writeFileSync } from 'node:fs'
const browser = await launchGameBrowser()
const address = new URL(process.env.GAME_URL || 'http://127.0.0.1:5184')
address.searchParams.set('menu', '1')
const shots = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(120000)
  await page.addInitScript(() => {
    if (!localStorage.getItem('motorville.profile.1'))
      localStorage.setItem(
        'motorville.profile.1',
        JSON.stringify({ version: 1, tokens: 600, completed: ['debut'], claimed: ['debut'], unlocked: [0], cars: ['V01'], vehicle: 'V01' }),
      )
  })
  await page.goto(address.href, { waitUntil: 'commit' })
  await page.getByText('Garage', { exact: true }).waitFor()
  await page.waitForTimeout(600)
  const shot = async (name) => {
    await page.waitForTimeout(500)
    await page.screenshot({ path: `screenshots/${name}.png` })
    shots.push(name)
  }
  await page.getByText('Garage', { exact: true }).click()
  await shot('garage-showroom')
  await page.getByText('Parts shop', { exact: true }).click()
  await shot('garage-shop')
  for (const [slot, part, name] of [
    ['rear', 'GT wing', 'garage-preview-wing'],
    ['neon', 'Magenta underglow', 'garage-preview-neon'],
    ['decal', 'Flames', 'garage-preview-flames'],
    ['rims', 'Gold rims', 'garage-preview-rims'],
    ['engine', 'Race V8', 'garage-preview-engine'],
  ]) {
    await page.locator('.shop .tab', { hasText: new RegExp('^' + slot + '$', 'i') }).click()
    await page.locator('.part-card', { hasText: part }).click()
    await shot(name)
  }
  // Confirm buys and fits the previewed part.
  const before = await page.locator('.shop .wallet').textContent()
  await page.locator('.shop footer .primary').click()
  await page.waitForTimeout(300)
  const after = await page.locator('.shop .wallet').textContent()
  await shot('garage-bought')
  writeFileSync('reports/garage-capture.json', JSON.stringify({ shots, errors, before, after }, null, 2))
  console.log(JSON.stringify({ errors, before, after }))
} finally {
  await browser.close()
}
