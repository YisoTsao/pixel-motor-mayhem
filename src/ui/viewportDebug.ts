/**
 * Viewport debug panel, only with ?debugViewport=1 (loaded on demand by
 * main.ts). It reads sizes and never writes any: it sits on <body> over the
 * game and takes no space in the layout. "Copy" puts the report on the
 * clipboard so a phone's numbers can be sent back.
 */
import type { ViewportManager } from '../viewport'

export interface RenderInfo {
  buffer: [number, number]
  renderScale: number
  raceAspect: number
  viewAspect: number
  view: string
}

const box = (e: Element | null) => {
  if (!e) return 'none'
  const r = e.getBoundingClientRect()
  return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(', ')
}

export function viewportReport(viewport: ViewportManager, info: RenderInfo) {
  const doc = document.documentElement,
    vv = window.visualViewport,
    s = viewport.state,
    sa = s.safeAreaInsets,
    css = getComputedStyle(doc),
    canvas = document.querySelector<HTMLCanvasElement>('#world')
  const rows: [string, unknown][] = [
    ['window.inner', innerWidth + ' x ' + innerHeight],
    ['documentElement.client', doc.clientWidth + ' x ' + doc.clientHeight],
    ['document.scroll', doc.scrollWidth + ' x ' + doc.scrollHeight],
    ['visualViewport', vv ? Math.round(vv.width * 10) / 10 + ' x ' + Math.round(vv.height * 10) / 10 : 'none'],
    ['visualViewport offset T/L', vv ? vv.offsetTop + ' / ' + vv.offsetLeft : 'none'],
    ['visualViewport.scale', vv?.scale ?? 'none'],
    ['screen', screen.width + ' x ' + screen.height],
    ['window.outer', outerWidth + ' x ' + outerHeight],
    ['devicePixelRatio', devicePixelRatio],
    ['Game shell L,T,W,H', box(document.querySelector('#ui'))],
    ['Page L,T,W,H', box(document.querySelector('#ui > *'))],
    ['Car region L,T,W,H', box(document.querySelector('.club-viewer'))],
    ['Canvas L,T,W,H', box(canvas)],
    ['Drawing buffer', info.buffer.join(' x ')],
    ['Render scale', info.renderScale.toFixed(3)],
    ['Camera aspect race / garage', info.raceAspect.toFixed(4) + ' / ' + info.viewAspect.toFixed(4)],
    ['Garage camera', info.view],
    ['UI scale / panel zoom / HUD', ['--ui-scale', '--df-zoom', '--hud-scale'].map((n) => css.getPropertyValue(n)).join(' / ')],
    ['Safe area T/R/B/L', [sa.top, sa.right, sa.bottom, sa.left].join(' / ')],
    ['Page scroll X/Y', scrollX + ' / ' + scrollY],
    ['Chrome iOS frame', s.frame ? JSON.stringify(s.frame) : 'none'],
    ['Hidden side (iOS Chrome)', s.hiddenSide],
    ['Layout / density', s.layoutMode + ' / ' + doc.dataset.density],
    ['Orientation', s.orientation + ' / ' + (screen.orientation?.angle ?? 'none')],
    ['Fullscreen / iframe', s.fullscreen + ' / ' + s.embedded],
    ['Last change', viewport.lastChange.source + ' ' + new Date(viewport.lastChange.at).toISOString() + ' (#' + viewport.changes + ')'],
    ['User agent', navigator.userAgent],
  ]
  return rows.map(([name, value]) => name + ': ' + value).join('\n')
}

export function mountViewportDebug(viewport: ViewportManager, info: () => RenderInfo) {
  const panel = document.createElement('details')
  panel.id = 'viewport-debug'
  panel.open = true
  panel.style.cssText =
    'position:fixed;z-index:99;left:50%;top:0;transform:translateX(-50%);max-width:min(430px,86%);max-height:80%;overflow:auto;' +
    'background:rgb(10 16 24/.9);color:#d8f5d0;font:11px/1.35 ui-monospace,Menlo,monospace;pointer-events:auto;touch-action:pan-y;user-select:text;-webkit-user-select:text'
  const title = document.createElement('summary')
  title.style.cssText = 'padding:6px 10px;cursor:pointer'
  const copy = document.createElement('button')
  copy.type = 'button'
  copy.textContent = 'Copy debug information'
  copy.style.cssText = 'margin:0 8px 6px;min-height:44px;font:700 13px/1 Arial,sans-serif'
  const text = document.createElement('pre')
  text.style.cssText = 'margin:0;padding:0 10px 10px;white-space:pre-wrap;word-break:break-word'
  panel.append(title, copy, text)
  const update = () => {
    title.textContent = 'viewport ' + innerWidth + 'x' + innerHeight
    if (panel.open && String(getSelection() ?? '') === '') text.textContent = viewportReport(viewport, info())
  }
  copy.onclick = async () => {
    text.textContent = viewportReport(viewport, info())
    try {
      await navigator.clipboard.writeText(text.textContent)
      copy.textContent = 'Copied'
    } catch {
      // No clipboard permission: select the text for the system copy menu.
      getSelection()?.selectAllChildren(text)
      copy.textContent = 'Selected: use Copy'
    }
    setTimeout(() => (copy.textContent = 'Copy debug information'), 2000)
  }
  document.body.append(panel)
  update()
  setInterval(update, 500)
}
