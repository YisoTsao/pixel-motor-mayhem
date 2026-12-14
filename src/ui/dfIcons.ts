/**
 * Driftfizz V4 pixel icons (UI_ART_011 icon set, A02/A03). Original 16×16
 * multicolour pixel art drawn from shapes in code, with a navy outline traced
 * automatically so every icon shares one weight. Rendered as crisp inline SVG
 * (one <path> per colour), so they scale cleanly at 24/32/48 px.
 */
const C = {
  k: '#16263A', // navy outline
  n: '#28384F', // navy raised (holes, tyres)
  y: '#FFC53D', // gold
  Y: '#FFE19A', // gold light
  d: '#C98A1B', // gold shade
  o: '#FF5935', // racing orange
  r: '#D3362E', // red
  R: '#8E2420', // red shade
  w: '#FFF4DD', // cream
  W: '#FFFFFF',
  g: '#A9B0B6', // steel light
  s: '#6E7880', // steel
  b: '#8FD3F5', // glass
  t: '#47A99A', // teal
  l: '#58B368', // green
} as const
type Ink = keyof typeof C

const N = 18 // 16 px art + 1 px outline margin each side
type Grid = (Ink | '')[][]

function grid(): Grid {
  return Array.from({ length: N }, () => Array<Ink | ''>(N).fill(''))
}
function rect(g: Grid, x: number, y: number, w: number, h: number, c: Ink) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (g[j]?.[i] !== undefined) g[j][i] = c
}
function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, c: Ink) {
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) if (((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cy) / ry) ** 2 <= 1) g[j][i] = c
}
function ring(g: Grid, cx: number, cy: number, r: number, w: number, c: Ink) {
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy)
      if (d <= r && d >= r - w) g[j][i] = c
    }
}
function poly(g: Grid, pts: [number, number][], c: Ink) {
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = i + 0.5,
        y = j + 0.5
      let inside = false
      for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
        const [xa, ya] = pts[a],
          [xb, yb] = pts[b]
        if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside
      }
      if (inside) g[j][i] = c
    }
}
function clear(g: Grid, x: number, y: number, w: number, h: number) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (g[j]?.[i] !== undefined) g[j][i] = ''
}
/** Navy outline around every filled pixel (8-neighbourhood). */
function outline(g: Grid) {
  const out = g.map((row) => row.slice())
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      if (g[j][i]) continue
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++)
          if (g[j + dj]?.[i + di] && g[j + dj][i + di] !== 'k') {
            out[j][i] = 'k'
          }
    }
  return out
}

const draw: Record<string, (g: Grid) => void> = {
  trophy(g) {
    rect(g, 4, 2, 10, 2, 'y')
    ellipse(g, 9, 4, 5, 6, 'y')
    clear(g, 0, 0, N, 2)
    rect(g, 2, 3, 2, 1, 'y')
    rect(g, 1, 4, 1, 3, 'y')
    rect(g, 2, 7, 2, 1, 'y')
    rect(g, 14, 3, 2, 1, 'y')
    rect(g, 16, 4, 1, 3, 'y')
    rect(g, 14, 7, 2, 1, 'y')
    rect(g, 6, 3, 2, 5, 'Y')
    rect(g, 8, 10, 2, 3, 'd')
    rect(g, 5, 13, 8, 2, 'd')
    rect(g, 4, 15, 10, 1, 'R')
    rect(g, 6, 13, 6, 1, 'y')
  },
  car(g) {
    // Front three-quarter coupe, gold like the master's nav icon.
    rect(g, 2, 9, 14, 4, 'y')
    rect(g, 4, 6, 10, 3, 'y')
    rect(g, 5, 7, 8, 2, 'b')
    rect(g, 3, 10, 2, 2, 'W')
    rect(g, 13, 10, 2, 2, 'W')
    rect(g, 6, 11, 6, 1, 'd')
    rect(g, 2, 13, 3, 3, 'n')
    rect(g, 13, 13, 3, 3, 'n')
    rect(g, 4, 9, 10, 1, 'Y')
  },
  carSide(g) {
    rect(g, 1, 9, 16, 4, 'r')
    rect(g, 5, 5, 8, 4, 'r')
    rect(g, 6, 6, 3, 3, 'b')
    rect(g, 10, 6, 2, 3, 'b')
    rect(g, 1, 10, 16, 1, 'w')
    rect(g, 16, 9, 1, 1, 'y')
    ellipse(g, 5, 13, 2.2, 2.2, 'n')
    ellipse(g, 13, 13, 2.2, 2.2, 'n')
    rect(g, 4, 12, 2, 2, 'g')
    rect(g, 12, 12, 2, 2, 'g')
  },
  club(g) {
    ellipse(g, 4, 6, 2.2, 2.2, 'd')
    ellipse(g, 14, 6, 2.2, 2.2, 'd')
    rect(g, 1, 10, 6, 5, 'd')
    rect(g, 11, 10, 6, 5, 'd')
    ellipse(g, 9, 5, 3, 3, 'y')
    rect(g, 4, 10, 10, 6, 'y')
    ellipse(g, 9, 11, 5, 3, 'y')
    rect(g, 7, 3, 2, 2, 'Y')
  },
  shop(g) {
    rect(g, 1, 2, 3, 1, 'y')
    rect(g, 3, 3, 1, 2, 'y')
    poly(g, [[3, 5], [16, 5], [14, 11], [5, 11]], 'y')
    rect(g, 5, 7, 10, 1, 'd')
    rect(g, 8, 5, 1, 6, 'd')
    rect(g, 11, 5, 1, 6, 'd')
    rect(g, 5, 12, 10, 1, 'y')
    rect(g, 5, 14, 2, 2, 'y')
    rect(g, 12, 14, 2, 2, 'y')
  },
  flag(g) {
    rect(g, 2, 2, 2, 15, 'g')
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) rect(g, 4 + i * 2, 3 + j * 2, 2, 2, (i + j) % 2 ? 'n' : 'W')
  },
  gear(g) {
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4
      rect(g, Math.round(9 + Math.cos(ang) * 6) - 1, Math.round(9 + Math.sin(ang) * 6) - 1, 2, 2, 'w')
    }
    ellipse(g, 9, 9, 5.6, 5.6, 'w')
    ellipse(g, 9, 9, 2.2, 2.2, 'n')
  },
  book(g) {
    rect(g, 1, 4, 8, 11, 'w')
    rect(g, 9, 4, 8, 11, 'w')
    rect(g, 8, 3, 2, 13, 'y')
    for (const y of [7, 9, 11]) {
      rect(g, 3, y, 4, 1, 'g')
      rect(g, 11, y, 4, 1, 'g')
    }
  },
  info(g) {
    ellipse(g, 9, 9, 7.5, 7.5, 'w')
    rect(g, 8, 4, 2, 2, 'n')
    rect(g, 8, 7, 2, 6, 'n')
    rect(g, 7, 12, 4, 1, 'n')
  },
  coin(g) {
    ellipse(g, 9, 9, 7.5, 7.5, 'd')
    ellipse(g, 8.5, 8.5, 6.6, 6.6, 'y')
    ring(g, 9, 9, 5, 1, 'd')
    rect(g, 8, 5, 2, 8, 'd')
    rect(g, 5, 5, 2, 3, 'Y')
  },
  back(g) {
    poly(g, [[2, 9], [9, 2], [9, 6], [16, 6], [16, 12], [9, 12], [9, 16]], 'y')
    rect(g, 9, 7, 6, 1, 'Y')
  },
  stats(g) {
    rect(g, 2, 10, 3, 6, 'y')
    rect(g, 7, 6, 3, 10, 'y')
    rect(g, 12, 2, 3, 14, 'y')
    rect(g, 2, 10, 1, 6, 'Y')
    rect(g, 7, 6, 1, 10, 'Y')
    rect(g, 12, 2, 1, 14, 'Y')
  },
  paint(g) {
    rect(g, 6, 6, 7, 10, 'r')
    rect(g, 7, 3, 5, 3, 'w')
    rect(g, 9, 1, 2, 2, 'g')
    rect(g, 6, 9, 7, 3, 'w')
    rect(g, 7, 6, 1, 10, 'o')
    rect(g, 2, 2, 1, 1, 't')
    rect(g, 4, 1, 1, 1, 't')
    rect(g, 1, 4, 1, 1, 't')
    rect(g, 3, 4, 1, 1, 't')
  },
  parts(g) {
    rect(g, 3, 6, 12, 7, 'r')
    rect(g, 4, 3, 10, 3, 'g')
    for (const x of [5, 8, 11]) rect(g, x, 7, 2, 2, 'g')
    rect(g, 1, 8, 2, 3, 's')
    rect(g, 15, 8, 2, 3, 's')
    rect(g, 4, 13, 10, 3, 's')
    rect(g, 3, 6, 12, 1, 'o')
  },
  looks(g) {
    rect(g, 2, 8, 14, 5, 'w')
    rect(g, 4, 4, 10, 4, 'w')
    rect(g, 5, 5, 8, 3, 'b')
    rect(g, 2, 9, 3, 2, 'y')
    rect(g, 13, 9, 3, 2, 'y')
    rect(g, 6, 10, 6, 2, 'g')
    rect(g, 2, 13, 3, 3, 'n')
    rect(g, 13, 13, 3, 3, 'n')
  },
  speed(g) {
    ellipse(g, 9, 11, 8, 8, 'w')
    clear(g, 0, 13, N, 5)
    for (const [x, y] of [[3, 9], [5, 6], [9, 4], [13, 6], [15, 9]] as const) rect(g, x - 1, y, 2, 1, 'n')
    poly(g, [[8, 12], [10, 12], [14, 5]], 'o')
    rect(g, 8, 10, 3, 3, 'n')
  },
  accel(g) {
    for (const ox of [0, 7])
      poly(g, [[2 + ox, 3], [6 + ox, 3], [11 + ox, 9], [6 + ox, 15], [2 + ox, 15], [7 + ox, 9]], 'y')
  },
  handling(g) {
    ring(g, 9, 9, 7.6, 2.2, 'w')
    rect(g, 2, 8, 14, 2, 'w')
    rect(g, 8, 9, 2, 7, 'w')
    ellipse(g, 9, 9, 2.4, 2.4, 'y')
  },
  brake(g) {
    ellipse(g, 9, 9, 7.5, 7.5, 'g')
    ellipse(g, 9, 9, 2.5, 2.5, 'n')
    for (const [x, y] of [[5, 5], [12, 5], [5, 12], [12, 12]] as const) rect(g, x, y, 1, 1, 's')
    rect(g, 13, 2, 4, 7, 'r')
  },
  offroad(g) {
    poly(g, [[1, 16], [7, 4], [10, 9], [12, 6], [17, 16]], 's')
    poly(g, [[5.5, 7], [7, 4], [8.6, 7], [7.6, 6.4], [6.6, 7.4]], 'W')
    rect(g, 1, 15, 16, 1, 'd')
  },
  nitro(g) {
    poly(g, [[10, 1], [3, 10], [8, 10], [6, 17], [15, 7], [10, 7], [12, 1]], 'y')
    rect(g, 9, 3, 1, 3, 'Y')
  },
  lock(g) {
    ring(g, 9, 7, 5, 2, 'g')
    clear(g, 0, 8, N, 10)
    rect(g, 4, 7, 2, 2, 'g')
    rect(g, 12, 7, 2, 2, 'g')
    rect(g, 3, 8, 12, 8, 'y')
    rect(g, 8, 10, 2, 4, 'n')
    rect(g, 3, 8, 12, 1, 'Y')
  },
  check(g) {
    poly(g, [[2, 9], [5, 6], [8, 9], [14, 3], [17, 6], [8, 15]], 'W')
  },
  star(g) {
    poly(g, [[9, 1], [11, 7], [17, 7], [12, 11], [14, 17], [9, 13], [4, 17], [6, 11], [1, 7], [7, 7]], 'y')
  },
  play(g) {
    poly(g, [[4, 2], [16, 9], [4, 16]], 'W')
  },
  prev(g) {
    poly(g, [[13, 2], [4, 9], [13, 16]], 'y')
  },
  next(g) {
    poly(g, [[5, 2], [14, 9], [5, 16]], 'y')
  },
  wrench(g) {
    poly(g, [[3, 14], [11, 6], [13, 8], [5, 16]], 'g')
    ellipse(g, 13, 5, 4, 4, 'g')
    rect(g, 13, 2, 3, 3, '' as Ink)
    clear(g, 13, 1, 4, 4)
    ellipse(g, 5, 14, 1, 1, 's')
  },
  monitor(g) {
    rect(g, 1, 3, 16, 10, 'w')
    rect(g, 3, 5, 12, 6, 'b')
    rect(g, 7, 13, 4, 2, 'g')
    rect(g, 5, 15, 8, 1, 'g')
  },
  grid4(g) {
    for (const [x, y] of [[2, 2], [10, 2], [2, 10], [10, 10]] as const) rect(g, x, y, 6, 6, 'w')
  },
  sound(g) {
    poly(g, [[2, 7], [5, 7], [10, 2], [10, 16], [5, 11], [2, 11]], 'w')
    rect(g, 12, 6, 1, 6, 'y')
    rect(g, 14, 4, 1, 10, 'y')
  },
  gamepad(g) {
    poly(g, [[2, 6], [16, 6], [17, 13], [14, 15], [11, 12], [7, 12], [4, 15], [1, 13]], 'w')
    rect(g, 4, 8, 4, 1, 'n')
    rect(g, 5, 7, 2, 3, 'n')
    rect(g, 12, 7, 2, 2, 'r')
    rect(g, 14, 9, 2, 2, 'y')
  },
  globe(g) {
    ellipse(g, 9, 9, 7.5, 7.5, 't')
    rect(g, 2, 8, 14, 1, 'w')
    ring(g, 9, 9, 4, 1, 'w')
    rect(g, 8, 2, 1, 14, 'w')
  },
  rotate(g) {
    ring(g, 9, 9, 7, 2.4, 'w')
    clear(g, 9, 0, 9, 7)
    poly(g, [[7, 0], [14, 4], [7, 8]], 'y')
  },
  photo(g) {
    rect(g, 1, 5, 16, 11, 'w')
    rect(g, 5, 3, 6, 2, 'w')
    ellipse(g, 9, 10, 3.5, 3.5, 'n')
    ellipse(g, 9, 10, 2, 2, 'b')
  },
}

export type DfIconName = keyof typeof draw
const cache = new Map<string, string>()

/** Inline SVG markup for a V4 pixel icon. */
export function dfIcon(name: DfIconName, className = 'df-icon') {
  const key = name + '|' + className
  const hit = cache.get(key)
  if (hit) return hit
  const g = grid()
  draw[name](g)
  const out = outline(g)
  const paths = new Map<string, string>()
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const c = out[j][i]
      if (!c) continue
      paths.set(c, (paths.get(c) ?? '') + `M${i} ${j}h1v1h-1z`)
    }
  let body = ''
  for (const [c, d] of paths) body += `<path fill="${C[c as Ink]}" d="${d}"/>`
  const svg = `<svg class="${className}" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${body}</svg>`
  cache.set(key, svg)
  return svg
}

export const dfIconNames = Object.keys(draw) as DfIconName[]
