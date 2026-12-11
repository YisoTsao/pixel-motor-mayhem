// Text wrap check (2026-12-11): visits the menus in Chinese and English at
// phone portrait and landscape sizes (including a Safari-landscape visible
// area) and lists short labels that break onto a second line, any label on
// three or more lines, and single-line labels cut off by their box.
// Paragraphs (<p>) may wrap and are skipped.
//   GAME_URL=http://127.0.0.1:5190/ node tools/text-wrap-check.mjs
//   SIZES=844x390,760x340  LANGS=zh-TW,en
// Output: screenshots/text-wrap/<lang>-<page>-<w>x<h>.png, reports/text-wrap.json
import { mkdirSync, writeFileSync } from 'node:fs'
import { launchGameBrowser } from './browser.mjs'

const origin = process.env.GAME_URL || 'http://127.0.0.1:5190/'
const sizes = (process.env.SIZES || '844x390,760x340,667x375,932x430,390x844,375x667,320x568').split(',').map((s) => s.split('x').map(Number))
const langs = (process.env.LANGS || 'zh-TW,en').split(',')
const out = 'screenshots/text-wrap'
mkdirSync(out, { recursive: true })
mkdirSync('reports', { recursive: true })
const browser = await launchGameBrowser()
const report = { date: new Date().toISOString(), runs: [], errors: [] }
const settle = (page, ms = 800) => page.waitForTimeout(ms)

const audit = (page, label) =>
  page.evaluate((label) => {
    const found = []
    const zh = document.documentElement.lang.startsWith('zh')
    const sel = 'button, b, strong, small, em, span, h1, h2, h3, dt, dd, label, th, td, li, figcaption, .en'
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('p, .touch, .boot')) continue
      // Leaf labels only (an icon beside the text is fine): composite
      // buttons (title + subtitle, Chinese + English) are checked per part.
      if ([...el.children].some((c) => c.tagName !== 'BR' && c.tagName.toLowerCase() !== 'svg')) continue
      const text = el.textContent.replace(/\s+/g, ' ').trim()
      if (!text) continue
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden' || style.display === 'none' || +style.opacity === 0) continue
      // Line count from the text itself (an icon beside it is not a line).
      const tops = new Set()
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const rect of range.getClientRects()) if (rect.width > 1) tops.add(Math.round(rect.top / 4))
      }
      const lines = tops.size
      const limit = zh ? 12 : 22
      const cut = style.whiteSpace === 'nowrap' && el.scrollWidth > el.clientWidth + 1 && style.overflow !== 'visible'
      if ((lines >= 2 && text.length <= limit) || lines >= 3 || cut)
        found.push({ page: label, text: text.slice(0, 40), lines, cut, tag: el.tagName.toLowerCase(), cls: el.className?.baseVal ?? el.className, parent: el.parentElement?.className || el.parentElement?.tagName, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] })
    }
    return found
  }, label)

try {
  for (const lang of langs)
    for (const [width, height] of sizes) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: lang })
      await context.addInitScript((lang) => {
        localStorage.setItem('pmm.settings', JSON.stringify({ language: lang, quality: 'low', music: false, sound: false }))
        localStorage.setItem('pmm.hasDriven', '1')
        localStorage.setItem('pmm.landscapeHint', 'off')
      }, lang)
      const page = await context.newPage()
      page.on('pageerror', (e) => report.errors.push(lang + ' ' + width + 'x' + height + ': ' + e.message))
      page.setDefaultTimeout(60000)
      await page.goto(origin + '?menu=1')
      await page.waitForSelector('.club-home .cta', { timeout: 240000 })
      await settle(page, 2000)
      const tag = width + 'x' + height
      const issues = []
      const shot = async (name) => {
        issues.push(...(await audit(page, name)))
        await page.screenshot({ path: `${out}/${lang}-${name}-${tag}.png` })
      }
      const tap = async (selector) => {
        try {
          await page.locator(selector).first().click({ timeout: 15000 })
        } catch {
          issues.push({ page: 'nav', text: 'could not tap ' + selector, lines: 0 })
        }
        await settle(page)
      }
      await shot('home')
      await tap('.club-home .top-icon')
      await shot('settings')
      await tap('.settings-actions .primary')
      await tap('.bottom-nav button:nth-child(2)')
      await shot('garage')
      await tap('.garage-tabs button:nth-child(2)')
      await shot('garage-paint')
      await tap('.garage-tabs button:nth-child(3)')
      await shot('shop')
      await tap('.shell-top .back')
      await tap('.shell-top .back')
      await tap('.bottom-nav button:nth-child(1)')
      await shot('events-gp')
      await tap('.event-modes button:nth-child(2)')
      await shot('events-cp')
      await tap('.event-modes button:nth-child(3)')
      await shot('events-cc')
      await tap('.course-side .back')
      await tap('.bottom-nav button:nth-child(3)')
      await shot('club')
      report.runs.push({ lang, size: tag, issues })
      console.log(lang, tag, issues.length, issues.slice(0, 12).map((i) => `${i.page}:"${i.text}"(${i.lines}${i.cut ? ',cut' : ''})`).join(' | '))
      await context.close()
    }
} finally {
  await browser.close()
}
writeFileSync('reports/text-wrap.json', JSON.stringify(report, null, 2))
