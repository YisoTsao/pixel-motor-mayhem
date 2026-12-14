// Driftfizz V4 UI kit (development page, uikit.html): every shared component
// of src/ui/driftfizz.css in its states, on the same warm garage backdrop, for
// component-level visual QA against UI_ART_011_COMPONENTS.
import './ui/driftfizz.css'
import { dfIcon, dfIconNames } from './ui/dfIcons'
import { logoSVG } from './ui/brand'

const kit = document.getElementById('kit')!
document.body.style.cssText = 'margin:0;background:#f4efe5;font-family:var(--df-body)'
kit.className = 'df-shell df-kit'
kit.style.cssText = 'position:static;display:block;padding:28px;max-width:1500px;margin:auto;overflow:visible;height:auto'

const section = (title: string, en: string, html: string, cream = false) => {
  const s = document.createElement('section')
  s.className = 'df-panel' + (cream ? ' df-panel--cream' : '')
  s.style.cssText = 'margin:0 0 22px;padding:18px 20px'
  s.innerHTML = `<h2 class="df-panel-head" style="margin:0 0 14px"><span class="df-label"><b>${title}</b><small class="df-en">${en}</small></span></h2>${html}`
  kit.append(s)
}
const row = (html: string) => `<div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin:0 0 14px">${html}</div>`
const label = (zh: string, en: string) => `<span class="df-label"><b>${zh}</b><small class="df-en">${en}</small></span>`

kit.insertAdjacentHTML('beforeend', `<div class="df-brand" style="width:460px;margin:0 0 18px">${logoSVG({ tagline: true })}</div>`)

const swatch = (name: string, hex: string) =>
  `<div style="display:grid;gap:4px;justify-items:center;font:800 12px var(--df-condensed)"><i style="width:72px;height:48px;border-radius:8px;border:3px solid #0e1a28;background:${hex}"></i>${name}<small>${hex}</small></div>`
section('色票', 'UI01 Tokens', row(
  [['Navy', '#16263A'], ['Navy deep', '#0E1A28'], ['Raised', '#28384F'], ['Cream', '#FFF1D6'], ['Cream light', '#FFF4DD'], ['Gold', '#FFC53D'], ['Orange red', '#FF5935'], ['Red deep', '#A92F25'], ['Teal', '#47A99A'], ['Floor', '#F4EFE5'], ['Platform', '#85898B']]
    .map(([n, h]) => swatch(n, h)).join(''),
))
section('按鈕', 'UI02–UI05 Buttons', row(
  `<button class="df-btn">${dfIcon('flag')}${label('預設', 'Default')}</button>
   <button class="df-btn df-btn--primary">${dfIcon('wrench')}${label('主要', 'Primary')}</button>
   <button class="df-btn df-btn--gold">${dfIcon('star')}${label('金色', 'Gold')}</button>
   <button class="df-btn df-btn--cream">${label('米色', 'Cream')}</button>
   <button class="df-btn df-btn--danger">${label('危險', 'Danger')}</button>
   <button class="df-btn df-btn--primary" disabled>${label('停用', 'Disabled')}</button>`,
) + row(
  `<button class="df-iconbtn df-iconbtn--round" aria-label="back">${dfIcon('back')}</button>
   <button class="df-iconbtn" aria-label="settings">${dfIcon('gear')}</button>
   <span class="df-chip df-num">${dfIcon('coin')}1,250</span>
   <span class="df-badge">全能型 · ALL-ROUNDER</span>
   <span class="df-price">${dfIcon('coin')}<b>120</b></span>
   <span class="df-delta up">+6</span><span class="df-delta down">-3</span><span class="df-delta same">—</span>`,
))
section('導覽', 'UI10–UI13 Navigation', row(
  ['trophy:賽事:Events', 'car:車庫:Garage', 'club:俱樂部:Motor club', 'shop:商店:Shop']
    .map((s, i) => { const [g, z, e] = s.split(':'); return `<button class="df-navbtn" style="width:240px" ${i === 1 ? 'aria-current="page"' : ''}>${dfIcon(g as never)}${label(z, e)}</button>` }).join(''),
) + `<nav class="df-tabs" role="tablist" style="max-width:720px;margin:0 0 14px">${['stats:性能:Stats', 'paint:塗裝:Paint', 'parts:零件改裝:Parts', 'looks:外觀:Looks']
  .map((s, i) => { const [g, z, e] = s.split(':'); return `<button class="df-tab" role="tab" aria-selected="${i === 0}">${dfIcon(g as never)}${label(z, e)}</button>` }).join('')}</nav>`
  + row(['動力', '抓地', '車身', '外觀', '加裝'].map((z, i) => `<button class="df-chipbtn" aria-pressed="${i === 0}">${z}</button>`).join('')
    + ['gear:設定:Settings', 'book:教學:Tutorial'].map((s) => { const [g, z, e] = s.split(':'); return `<button class="df-tile">${dfIcon(g as never)}${label(z, e)}</button>` }).join('')))
const stat = (g: string, z: string, e: string, now: number, after = now) =>
  `<div class="df-stat${after > now ? ' gain' : after < now ? ' loss' : ''}">${dfIcon(g as never)}<dt>${label(z, e)}</dt><dd><span class="df-meter"><i class="fill" style="width:${Math.min(now, after)}%"></i>${after !== now ? `<i class="delta ${after > now ? 'up' : 'down'}" style="left:${Math.min(now, after)}%;width:${Math.abs(after - now)}%"></i>` : ''}</span><b class="df-value">${after}</b></dd></div>`
section('性能條', 'UI15–UI17 Stats', `<dl class="df-stats" style="max-width:720px">${stat('speed', '極速', 'Top speed', 70)}${stat('accel', '加速', 'Acceleration', 40, 52)}${stat('handling', '操控', 'Handling', 63, 55)}${stat('nitro', '氮氣', 'Nitro', 60)}</dl>`)
section('設定控制', 'UI23–UI27 Settings controls', `<div class="df-setrows" style="max-width:820px">
  <label class="df-setrow"><span>像素解析度</span><span class="df-select"><select><option>依裝置自動</option></select></span></label>
  <label class="df-check df-setrow"><input type="checkbox" checked />漫畫風格</label>
  <label class="df-check df-setrow"><input type="checkbox" />像素畫面</label>
  <label class="df-slider df-setrow"><span>轉向靈敏度</span><input type="range" min="0" max="100" value="45" style="--pct:45%" /><output>100%</output></label>
</div>`, true)
section('像素圖示', 'Pixel icons (16×16, navy outline)', row(dfIconNames.map((n) => `<span title="${n}" style="display:grid;justify-items:center;gap:4px;width:64px;font:700 11px var(--df-condensed)">${dfIcon(n, 'df-icon').replace('class="df-icon"', 'class="df-icon" style="width:40px;height:40px"')}${n}</span>`).join('')))
