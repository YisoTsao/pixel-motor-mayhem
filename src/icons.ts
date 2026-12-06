// Pixel icons for the race HUD and touch pad: 9×9 bitmaps drawn as crisp SVG
// rects in the current text colour, so every icon shares one pixel size.
const bitmaps = {
  left: [
    '....#....',
    '...##....',
    '..###....',
    '.########',
    '#########',
    '.########',
    '..###....',
    '...##....',
    '....#....',
  ],
  lock: [
    '...###...',
    '..#...#..',
    '..#...#..',
    '.#######.',
    '.###.###.',
    '.###.###.',
    '.#######.',
    '.#######.',
    '.........',
  ],
  pause: [
    '.........',
    '.##...##.',
    '.##...##.',
    '.##...##.',
    '.##...##.',
    '.##...##.',
    '.##...##.',
    '.##...##.',
    '.........',
  ],
  camera: [
    '.........',
    '...###...',
    '#########',
    '###...###',
    '##.....##',
    '##.....##',
    '###...###',
    '#########',
    '.........',
  ],
  turbo: [
    '....####.',
    '...####..',
    '..####...',
    '.#######.',
    '....###..',
    '...###...',
    '..###....',
    '.##......',
    '.#.......',
  ],
  drift: [
    '..#####..',
    '.##...##.',
    '##.###.##',
    '#.#...#.#',
    '#.#.#.#.#',
    '#.#...#.#',
    '##.###.##',
    '.##...##.',
    '..#####..',
  ],
  gas: [
    '....#....',
    '...###...',
    '..#####..',
    '.#######.',
    '#########',
    '...###...',
    '...###...',
    '...###...',
    '...###...',
  ],
  brake: [
    '...###...',
    '...###...',
    '...###...',
    '...###...',
    '#########',
    '.#######.',
    '..#####..',
    '...###...',
    '....#....',
  ],
} as const
export type IconName = keyof typeof bitmaps | 'right'

/** Inline SVG for a pixel icon; `right` mirrors `left`. */
export function icon(name: IconName) {
  const rows = bitmaps[name === 'right' ? 'left' : name]
  let rects = ''
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++)
      if (row[x] === '#') rects += `<rect x="${name === 'right' ? 8 - x : x}" y="${y}" width="1" height="1"/>`
  })
  return `<svg class="icon" viewBox="0 0 9 9" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${rects}</svg>`
}
