/**
 * Driftfizz brand constants and logo (docs/redesign-v4/BRAND_IDENTITY.md).
 *
 * Public names live here; internal identifiers (storage keys `pmm.*`, the
 * package name, SDK ids, car and track ids) stay as they are.
 *
 * The logo (UI01 / A01) is rebuilt as an original SVG after the UI_ART_001
 * composition: italic heavy lettering, cream DRIFT and orange FIZZ, a navy
 * outline over a dark-red extrusion, gold speed streaks on the left, a
 * checkered flag on the right and the tagline on a navy ribbon. Lettering uses
 * Barlow Condensed Black Italic (SIL OFL 1.1, src/fonts/OFL.txt).
 */
export const BRAND = {
  name: 'Driftfizz',
  wordmark: 'DRIFTFIZZ',
  short: 'DF',
  tagline: 'Drift. Boost. Repeat.',
  garage: 'Driftfizz Garage',
  club: 'Driftfizz Motor Club',
} as const

let uid = 0

/** The full logo as inline SVG. `tagline` false drops the ribbon (compact bars). */
export function logoSVG(options: { tagline?: boolean; title?: string } = {}) {
  const id = 'dfl' + uid++
  const tagline = options.tagline ?? true
  const h = tagline ? 132 : 96
  const word = (x: number, text: string, fill: string) => `
    <g font-family="'DF Display', 'Barlow Condensed', 'Arial Narrow', sans-serif" font-weight="900" font-style="italic" font-size="78" letter-spacing="-1">
      <text x="${x + 5}" y="78" fill="#8E2420" stroke="#8E2420" stroke-width="10" stroke-linejoin="round">${text}</text>
      <text x="${x + 2.5}" y="75.5" fill="#A92F25" stroke="#A92F25" stroke-width="10" stroke-linejoin="round">${text}</text>
      <text x="${x}" y="73" fill="${fill}" stroke="#16263A" stroke-width="9" stroke-linejoin="round" paint-order="stroke">${text}</text>
      <text x="${x}" y="73" fill="url(#${id}-shine)" opacity="0.55">${text}</text>
    </g>`
  const checker = (() => {
    let cells = ''
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 4; i++)
        cells += `<rect x="${i * 9}" y="${j * 9}" width="9" height="9" fill="${(i + j) % 2 ? '#16263A' : '#FFF4DD'}"/>`
    return `<g transform="translate(360 14) skewX(-14) rotate(-6)"><rect x="-3" y="-3" width="42" height="51" rx="3" fill="#16263A"/>${cells}</g>`
  })()
  return `<svg class="df-logo" viewBox="0 0 410 ${h}" role="img" aria-label="${options.title ?? BRAND.name + ' — ' + BRAND.tagline}">
  <defs>
    <linearGradient id="${id}-fizz" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFC53D"/><stop offset="0.55" stop-color="#FF8A2A"/><stop offset="1" stop-color="#FF5935"/>
    </linearGradient>
    <linearGradient id="${id}-shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.9"/><stop offset="0.38" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <g transform="skewX(-4)">
    <path d="M6 40 L70 30 L64 40 L2 50 Z" fill="#FF5935" stroke="#16263A" stroke-width="3" stroke-linejoin="round"/>
    <path d="M14 56 L66 48 L62 57 L8 65 Z" fill="#FFC53D" stroke="#16263A" stroke-width="3" stroke-linejoin="round"/>
    <path d="M24 70 L62 65 L59 72 L20 77 Z" fill="#FFE19A" stroke="#16263A" stroke-width="3" stroke-linejoin="round"/>
  </g>
  ${checker}
  ${word(52, 'DRIFT', '#FFF4DD')}
  ${word(203, 'FIZZ', `url(#${id}-fizz)`)}
  ${
    tagline
      ? `<g transform="translate(96 92) rotate(-3)">
    <path d="M10 0 H300 L290 30 H0 Z" fill="#16263A" stroke="#FFC53D" stroke-width="3" stroke-linejoin="round"/>
    <text x="150" y="22" text-anchor="middle" font-family="'DF Display', 'Barlow Condensed', 'Arial Narrow', sans-serif" font-weight="900" font-style="italic" font-size="21" letter-spacing="2" fill="#FFF4DD">${BRAND.tagline.toUpperCase()}</text>
  </g>`
      : ''
  }
</svg>`
}
