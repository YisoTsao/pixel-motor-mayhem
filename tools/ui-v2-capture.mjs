import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launchGameBrowser } from './browser.mjs'

const port = process.argv.includes('--race') ? 5195 : process.argv.includes('--views') ? 5196 : 5194
const origin = process.env.GAME_URL || 'http://127.0.0.1:' + port
const server = process.env.GAME_URL
  ? undefined
  : spawn(
      process.execPath,
      [
        'node_modules/vite/bin/vite.js',
        'preview',
        '--host',
        '127.0.0.1',
        '--port',
        String(port),
        '--strictPort',
      ],
      { stdio: 'inherit' },
    )
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(origin)).ok) break
  } catch {
    /* Server is starting. */
  }
  await new Promise((resolve) => setTimeout(resolve, 100))
}
const out = 'screenshots/ui-v2'
mkdirSync(out, { recursive: true })
const browser = await launchGameBrowser()
const click = (target) => target.evaluate((element) => element.click())
const waitFor = (page, selector) =>
  page.waitForFunction((selector) => !!document.querySelector(selector), selector, {
    polling: 125,
    timeout: 90000,
  })
const results = { layouts: [], race: [], errors: [] }
async function races() {
  const summary = []
  for (const [name, query] of [
    ['hero', ''],
    ['legacy', '&vehicleArt=legacy'],
  ]) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      locale: 'en-US',
    })
    await context.addInitScript(() => {
      localStorage.setItem(
        'pmm.settings',
        JSON.stringify({ language: 'en', quality: 'low', music: false }),
      )
    })
    if (name === 'hero')
      await context.addInitScript(() => {
        const raf = requestAnimationFrame.bind(window)
        let fast = 0,
          last = 0
        window.requestAnimationFrame = (fn) =>
          raf((real) => {
            if (!window.pmmRaceFast) {
              fn(real)
              return
            }
            if (real !== last) {
              fast += 100
              last = real
            }
            fn(fast)
          })
        window.enablePmmRaceFast = () => {
          fast = performance.now()
          window.pmmRaceFast = true
        }
      })
    const page = await context.newPage()
    page.on('pageerror', (error) => results.errors.push(error.message))
    await page.goto(origin + '/?menu&telemetry&autopilot' + query, { waitUntil: 'commit' })
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          const timer = setInterval(() => {
            const button = document.querySelector('.club-home nav button')
            if (!button) return
            clearInterval(timer)
            button.click()
            resolve()
          }, 100)
        }),
    )
    await page.waitForFunction(() => window.raceTelemetry?.mode === 'race', null, {
      timeout: 45000,
    })
    const sample = await page.evaluate(async () => {
      const rows = []
      for (let i = 0; i < 45; i++) {
        await new Promise(requestAnimationFrame)
        const { frameMs, drawCalls, triangles } = window.raceTelemetry
        rows.push({ frameMs, drawCalls, triangles })
      }
      const p = (key, quantile) =>
        rows.map((row) => row[key]).sort((a, b) => a - b)[Math.floor(rows.length * quantile)]
      return {
        frames: rows.length,
        p50Ms: p('frameMs', 0.5),
        p95Ms: p('frameMs', 0.95),
        drawCalls: p('drawCalls', 0.5),
        triangles: p('triangles', 0.5),
      }
    })
    await page.screenshot({ path: out + '/race-' + name + '.png' })
    summary.push({ name, ...sample })
    writeFileSync('reports/vehicle-v3-race.json', JSON.stringify(summary, null, 2))
    if (name === 'hero') {
      await page.evaluate(() => window.enablePmmRaceFast())
      await page.waitForFunction(() => window.raceTelemetry?.mode === 'results', null, {
        timeout: 420000,
      })
      assert.equal(await page.locator('.standings li').count(), 8)
      summary[0].result = await page.locator('.results').innerText()
      for (const [width, height] of [
        [1280, 720],
        [390, 844],
        [844, 390],
      ]) {
        await page.setViewportSize({ width, height })
        await page.screenshot({ path: out + '/results-' + width + 'x' + height + '.png' })
      }
      writeFileSync('reports/vehicle-v3-race.json', JSON.stringify(summary, null, 2))
    }
    await context.close()
  }
}
try {
  if (process.argv.includes('--views')) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      localStorage.setItem('pmm.settings', JSON.stringify({ quality: 'low', language: 'en' }))
    })
    for (const [menu, name, selector] of [
      ['1', 'home', '.club-home'],
      ['events', 'events', '.club-events'],
      ['parts', 'garage', '.shop'],
      ['garage&vehicleArt=legacy', 'legacy', '.garage'],
      ['garage&vehicleWire', 'wireframe', '.garage'],
    ]) {
      await page.goto(origin + '/?menu=' + menu, { waitUntil: 'commit' })
      for (let i = 0; i < 75; i++) {
        if (await page.evaluate((selector) => Boolean(document.querySelector(selector)), selector)) break
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
      assert.equal(await page.evaluate((selector) => Boolean(document.querySelector(selector)), selector), true)
      console.log('Capturing', name)
      await page.screenshot({ path: out + '/' + name + '-1280x720.png', timeout: 90000 })
    }
  } else if (process.argv.includes('--race')) {
    await races()
    console.log('Race comparison written to reports/vehicle-v3-race.json')
  } else {
    const context = await browser.newContext({
      locale: 'en-US',
      viewport: { width: 1280, height: 720 },
      reducedMotion: 'reduce',
    })
    await context.addInitScript(() => {
      const raf = requestAnimationFrame.bind(window)
      const pending = new Map()
      let serial = -1
      window.requestAnimationFrame = (callback) => {
        const id = serial--
        pending.set(
          id,
          setTimeout(() => {
            pending.delete(id)
            raf(callback)
          }, 50),
        )
        return id
      }
      const cancel = cancelAnimationFrame.bind(window)
      window.cancelAnimationFrame = (id) => {
        if (id >= 0) cancel(id)
        else clearTimeout(pending.get(id))
        pending.delete(id)
      }
      if (!localStorage.getItem('motorville.profile.1')) {
        localStorage.setItem(
          'pmm.settings',
          JSON.stringify({ language: 'en', quality: 'standard' }),
        )
        localStorage.setItem(
          'motorville.profile.1',
          JSON.stringify({
            version: 1,
            tokens: 600,
            unlocked: [0],
            cars: ['V01'],
            vehicle: 'V01',
          }),
        )
      }
    })
    const page = await context.newPage()
    page.setDefaultTimeout(60000)
    page.on('response', (response) => {
      if (response.status() >= 400) console.log(response.status(), response.url())
    })
    page.on('pageerror', (error) => {
      results.errors.push(error.message)
      console.log(error.message)
    })
    page.on('console', (line) => {
      if (line.type() === 'error') console.log(line.text())
    })
    const btn = (label) => page.locator('button').and(page.getByText(label, { exact: true }))
    const shot = async (label) => {
      await new Promise((done) => setTimeout(done, 200))
      await page.screenshot({ path: out + '/' + label + '.png' })
    }
    const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('motorville.profile.1')))
    const go = (query = '') =>
      page.goto(origin + '/?menu&telemetry&' + query, { waitUntil: 'commit' })
    await go()
    console.log('Committed', page.url())
    await page.waitForLoadState('domcontentloaded')
    console.log(
      'Loaded',
      await page.title(),
      await page.locator('#ui').textContent({ timeout: 60000 }),
    )
    for (const [width, height] of [
      [1280, 720],
      [390, 844],
      [844, 390],
      [768, 1024],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      console.log('Layout', width, height)
      const suffix = width + 'x' + height
      try {
        await waitFor(page, '.club-home nav button')
      } catch (error) {
        console.log(
          'UI at timeout',
          await page.locator('#ui').innerText(),
          await page.locator('button').allTextContents(),
        )
        await page.screenshot({ path: out + '/diagnostic.png' })
        throw error
      }
      await shot('home-' + suffix)
      await click(btn('Events'))
      await click(btn('Saltwater Harbor'))
      assert.match(await page.locator('.course-detail h2').textContent(), /Saltwater Harbor/)
      await page.locator('.course-detail img').evaluate((img) => img.decode())
      const bounds = await page
        .locator('.club-events')
        .evaluate((el) => ({ client: el.clientWidth, scroll: el.scrollWidth }))
      assert.ok(bounds.scroll <= bounds.client + 2, JSON.stringify(bounds))
      await btn('Start race').evaluate((element) => element.scrollIntoView({ block: 'nearest' }))
      await shot('events-' + suffix)
      await click(btn('Back'))
      await click(btn('Garage'))
      await click(btn('Parts shop'))
      await click(btn('Style'))
      await click(btn('rims'))
      await shot('garage-' + suffix)
      await click(btn('Back'))
      await click(btn('Home'))
      results.layouts.push(suffix)
      writeFileSync('reports/ui-v2-browser.json', JSON.stringify(results, null, 2))
    }
    await page.setViewportSize({ width: 1280, height: 720 })
    for (let i = 0; i < 10; i++) {
      await click(btn('Events'))
      await click(btn('Back'))
      await click(btn('Garage'))
      await click(btn('Home'))
    }
    await click(btn('Garage'))
    for (const [label, name] of [
      ['Front', 'front'],
      ['Side', 'side'],
      ['Rear', 'rear'],
    ]) {
      await click(btn(label))
      await shot('cherry-' + name)
    }
    await click(btn('Reset view'))
    await shot('cherry-three-quarter')
    const box = await page.locator('.club-viewer').boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.33)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height * 0.33 + 24, { steps: 6 })
    await page.mouse.up()
    await click(btn('Zoom in'))
    await shot('cherry-manual')
    const photo = page.waitForEvent('download')
    await click(btn('Photo'))
    await (await photo).saveAs(out + '/cherry-photo.png')
    await click(btn('Parts shop'))
    if (!(await btn('rear').isVisible())) await click(btn('Performance'))
    await click(btn('rear'))
    const gt = page.locator('.part-card').filter({ hasText: 'GT wing' })
    await click(gt)
    const balance = (await save()).tokens
    await shot('cherry-preview')
    await click(btn('Show fitted setup'))
    await shot('cherry-fitted-same-angle')
    await click(btn('Show preview'))
    await click(page.locator('.shop footer .primary'))
    await click(btn('Cancel'))
    assert.equal((await save()).tokens, balance)
    await click(page.locator('.shop footer .primary'))
    await click(page.getByRole('dialog').getByRole('button', { name: /^Buy/ }))
    await page.waitForFunction(
      (balance) => JSON.parse(localStorage.getItem('motorville.profile.1')).tokens < balance,
      balance,
    )
    const bought = await save()
    assert.equal(bought.kits.V01.rear, 'R04')
    const paid = bought.tokens
    await click(btn('Stock setup'))
    await click(gt)
    await click(page.locator('.shop footer .primary'))
    assert.equal((await save()).tokens, paid)
    await page.reload({ waitUntil: 'commit' })
    await click(btn('Garage'))
    await click(btn('Parts shop'))
    if (!(await btn('rear').isVisible())) await click(btn('Performance'))
    await click(btn('rear'))
    assert.match(await gt.textContent(), /Fitted/)
    await click(btn('Test drive'))
    await click(page.locator('button[aria-label=Pause]'))
    await click(btn('Leave test drive'))
    await waitFor(page, '.shop')
    await go('vehicleArt=legacy')
    await click(btn('Garage'))
    await click(btn('Reset view'))
    await shot('cherry-legacy')
    await go('vehicleWire')
    await click(btn('Garage'))
    await shot('cherry-wireframe')
    results.purchase = { balance, paid, restored: (await save()).kits.V01.rear }
    assert.deepEqual(results.errors, [])
    console.log(JSON.stringify(results))
  }
} finally {
  mkdirSync('reports', { recursive: true })
  if (!process.argv.includes('--race') && !process.argv.includes('--views'))
    writeFileSync('reports/ui-v2-browser.json', JSON.stringify(results, null, 2))
  await browser.close()
  server?.kill()
}
