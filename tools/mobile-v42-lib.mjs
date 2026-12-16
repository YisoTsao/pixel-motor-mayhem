// Shared helpers for the V4.2 mobile tools: static server, a seeded save and
// one opener per page. Everything goes through the real UI (clicks), no hooks.
import { spawn } from 'node:child_process'
import { launchGameBrowser } from './browser.mjs'

export async function serve(port = Number(process.env.PORT || 5317)) {
  const origin = 'http://127.0.0.1:' + port + '/'
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin)).ok) break
    } catch {
      /* starting */
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  return { origin, close: () => child.kill() }
}

/** A mid-game save: tokens to spend, three cars, some parts and finishes. */
export const save = {
  version: 1, completed: ['debut'], claimed: [], driftSeconds: 3, crownBest: 0, lapBest: 41.2, tokens: 640,
  wins: 2, races: 7, best: 151.3, unlocked: [0, 1, 4, 7], paint: 0, lastEvent: '', vehicle: 'V01',
  cars: ['V01', 'V02', 'V04'], paintBy: {}, paint2By: {}, parts: ['E02', 'E03', 'T02', 'S02'], kits: {}, bests: {},
}

export async function openGame(origin, { size, touch, errors = [], profile = save, settings = {}, browser, path = '?menu=1' }) {
  const own = browser ?? (await launchGameBrowser())
  const context = await own.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch, locale: 'zh-TW' })
  await context.addInitScript(([p, s]) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('pmm.settings', JSON.stringify({ language: 'zh-TW', quality: 'low', music: false, sound: false, ...s }))
    localStorage.setItem('pmm.hasDriven', '1')
    if (p) localStorage.setItem('motorville.profile.1', JSON.stringify(p))
  }, [profile, settings])
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(Number(process.env.STEP_MS || 20000))
  await page.goto(origin + path, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.df-home .df-cta', { timeout: Number(process.env.BOOT_MS || 180000) })
  await page.waitForFunction(() => !document.querySelector('#boot') || getComputedStyle(document.querySelector('#boot')).opacity === '0', null, { timeout: 60000 })
  return { page, context, browser: own }
}

/** Presses an element through its own click handler (works on hidden keys too). */
const press = async (page, selector) => {
  await page.waitForSelector(selector, { state: 'attached' })
  await page.locator(selector).first().evaluate((b) => b.click())
  await page.waitForTimeout(120)
}
const home = async (page) => {
  if (await page.locator('.df-settings').count()) await press(page, '.settings-actions button:first-child')
  for (let i = 0; i < 3 && !(await page.locator('.df-home').count()); i++) await press(page, '.df-shell .df-top .df-iconbtn--round')
}
const section = (n) => async (page) => {
  await home(page)
  await press(page, `.df-mainnav button:nth-child(${n})`)
}
const events = section(1), garage = section(2), club = section(3), shop = section(4)
const tab = (n) => async (page) => {
  await garage(page)
  await press(page, `.df-tabs button:nth-child(${n})`)
}
const cat = (n) => async (page) => {
  await shop(page)
  await press(page, `.df-shopcats button:nth-child(${n})`)
}
const pick = (open, selector) => async (page) => {
  await open(page)
  // A second press on a picked card closes it again.
  if (!(await page.locator(selector + '[aria-selected="true"]').count())) await press(page, selector)
}
export const pages = {
  home,
  garage,
  'garage-paint': tab(2),
  'garage-parts': tab(3),
  'garage-parts-preview': pick(tab(3), '.df-plist .df-prow:nth-child(2)'),
  'garage-looks': tab(4),
  'shop-featured': cat(1),
  'shop-cars': cat(2),
  'shop-parts': cat(3),
  'shop-parts-picked': pick(cat(3), '.df-pgrid .df-pcard:nth-child(3)'),
  'shop-paint': cat(4),
  'shop-paint-picked': pick(cat(4), '.df-pgrid .df-pcard:nth-child(3)'),
  'shop-looks': cat(5),
  events,
  club,
  settings: pick(home, '.df-home .df-top-right button'),
}
