// More cases for moments.mjs: menu pages and small windows (P1-4, P1-5) and the platform mute (P1-2).
export const cases = ({ open, start, racing, snap }) => ({
  /** Pause card, both confirmations, the tutorial (Back returns where it came from) and the club page. */
  async pages(browser) {
    const page = await open(browser, { query: '&autopilot' }), out = {}
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
    await page.locator('.df-home .df-cta').waitFor()
    await click('Tutorial')
    await page.locator('.df-club-help').waitFor()
    await snap(page, 'page-tutorial')
    out.tutorial = await page.locator('.keycaps').innerText()
    await click('Back')
    out.tutorialBackTo = await page.evaluate(() => (document.querySelector('.df-home') ? 'home' : document.querySelector('#ui > *')?.className))
    await page.getByRole('button', { name: /^Club/ }).first().click()
    await page.locator('.df-club-records').waitFor()
    await snap(page, 'page-club')
    out.recordRows = await page.locator('.record-board b').allInnerTexts()
    await page.goto(page.url())
    await start(page)
    await racing(page, 1)
    await click('Pause')
    await click('Restart')
    out.restart = await page.locator('.modal h2').innerText()
    await snap(page, 'page-restart')
    return out
  },
  /** The iframe sizes CrazyGames uses: smallest text and anything cut off, per page. */
  async sizes(browser) {
    const out = {}
    for (const size of (process.env.SIZES ?? '800x450 821x462 907x510').split(' ').map((s) => s.split('x').map(Number))) {
      const page = await open(browser, { query: '&autopilot', size })
      const check = async (name) => {
        await snap(page, `size-${size[0]}-${name}`)
        out[size[0] + ' ' + name] = await page.evaluate(() => {
          let smallest = [99, ''], cut = []
          const walk = document.createTreeWalker(document.querySelector('#ui'), NodeFilter.SHOW_TEXT)
          for (let n; (n = walk.nextNode()); ) {
            const el = n.parentElement, text = n.textContent.trim()
            if (!text || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue
            const range = document.createRange()
            range.selectNodeContents(n)
            const b = range.getBoundingClientRect()
            if (!b.width || b.height < 3) continue
            const px = parseFloat(getComputedStyle(el).fontSize)
            if (px < smallest[0]) smallest = [px, text.slice(0, 30)]
            const scroller = el.closest('.df-scroll, .modal, .club-results')
            if (!scroller && (b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1)) cut.push(text.slice(0, 30))
          }
          return { smallest, cut }
        })
      }
      await page.locator('.df-home .df-cta').waitFor()
      await check('menu')
      await page.getByRole('button', { name: /^Garage/ }).first().click()
      await page.waitForTimeout(800)
      await check('garage')
      await page.goto(page.url())
      await start(page)
      await racing(page, 4)
      await check('hud')
      await page.waitForFunction(() => document.querySelector('.finish-banner'), null, { timeout: 120000, polling: 200 })
      await page.getByRole('button', { name: 'Results', exact: true }).click()
      await page.locator('.club-results').waitFor()
      await check('results')
      out[size[0] + ' results'].keysInView = await page.evaluate(() => [...document.querySelectorAll('.club-results footer button')].every((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }))
      // The next race really starts from the results page.
      await page.getByRole('button', { name: 'Rematch', exact: true }).click()
      await page.waitForFunction(() => window.raceField?.mode === 'race' && window.raceField.time > 1 && window.raceField.time < 20, null, { timeout: 60000, polling: 100 })
      out[size[0] + ' results'].nextRaceStarts = true
      await page.context().close()
    }
    return out
  },
})
