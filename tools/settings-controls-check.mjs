// Control settings check (V5.0): screenshot of Settings → Controls, then
// change steering mode + sensitivity, reload, confirm they persisted, and
// confirm 'Reset controls' restores defaults. Run after `npm run build`.
import { spawn } from 'node:child_process'
import { launchGameBrowser } from './browser.mjs'
const port = 5296, origin = 'http://127.0.0.1:' + port + '/'
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
for (let i = 0; i < 100; i++) { try { if ((await fetch(origin)).ok) break } catch { /* starting */ } await new Promise((r) => setTimeout(r, 100)) }
const browser = await launchGameBrowser()
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-TW' })
await context.addInitScript(() => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); localStorage.setItem('pmm.settings', JSON.stringify({ language: 'zh-TW', quality: 'low', music: false, sound: false })); localStorage.setItem('pmm.hasDriven', '1') })
const page = await context.newPage()
await page.goto(origin + '?menu=1&touch=1')
await page.waitForSelector('.club-home .cta')
await page.getByRole('button', { name: '設定' }).first().click()
await page.waitForSelector('.control-settings')
await page.locator('.control-settings').scrollIntoViewIfNeeded()
await page.screenshot({ path: 'screenshots/mobile-controls/settings-controls-390x844.png' })
await page.getByLabel('觸控轉向').selectOption('buttons')
await page.getByLabel('轉向靈敏度').fill('1.3')
await page.reload()
await page.waitForSelector('.club-home .cta')
await page.getByRole('button', { name: '設定' }).first().click()
const persisted = [await page.getByLabel('觸控轉向').inputValue(), await page.getByLabel('轉向靈敏度').inputValue()]
if (persisted.join() !== 'buttons,1.3') { console.error('not persisted', persisted); process.exitCode = 1 }
console.log('persisted', await page.getByLabel('觸控轉向').inputValue(), await page.getByLabel('轉向靈敏度').inputValue())
await page.getByRole('button', { name: '恢復預設操作' }).click()
const after = [await page.getByLabel('觸控轉向').inputValue(), await page.getByLabel('轉向靈敏度').inputValue()]
if (after.join() !== 'joystick,1') { console.error('reset failed', after); process.exitCode = 1 }
console.log('reset', await page.getByLabel('觸控轉向').inputValue(), await page.getByLabel('轉向靈敏度').inputValue())
await browser.close(); server.kill()
