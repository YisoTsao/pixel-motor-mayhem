"""Driftfizz V4 garage pixel atlas (docs/redesign-v4/GARAGE_ENVIRONMENT_SPEC.md).

Paints one 512×512 RGBA atlas of original pixel art for the garage kit:
row 0–1 are 32 flat palette swatches (props sample the swatch centre), the
rest are tiling surfaces, posters, signs and screens. Every pixel is drawn
here from code; nothing is cut from the master images.

Output: art-source/garage-v4/garage-atlas.png and garage-atlas.json (cell map).
Usage:  python3 tools/garage_v4/atlas.py
"""
import json
import math
import os
import random

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'art-source', 'garage-v4')
SIZE = 512
CELL = 32
rng = random.Random(7)

PALETTE = [
    ('navy', '#16263A'), ('cream', '#FFF1D6'), ('orange', '#FF5935'), ('gold', '#FFC53D'),
    ('teal', '#47A99A'), ('floor', '#F4EFE5'), ('gray', '#D6D0C4'), ('platform', '#85898B'),
    ('red', '#D3362E'), ('red_dark', '#8E2420'), ('chrome', '#D5DCE0'), ('steel', '#6E7880'),
    ('rubber', '#2E3238'), ('wood', '#C08A52'), ('wood_dark', '#7A4F2C'), ('white', '#FFFFFF'),
    ('leaf', '#5FAE4B'), ('leaf_dark', '#3D7F3B'), ('pot', '#D07247'), ('cone', '#FF7A2A'),
    ('pink', '#FF4FA3'), ('purple', '#6B4BB8'), ('sky', '#8FD3F5'), ('brass', '#F0B640'),
    ('silver', '#DCE0E4'), ('beam', '#9B3B2E'), ('lamp', '#FFE6A8'), ('charcoal', '#3A4048'),
    ('stripe', '#F2C230'), ('teal_dark', '#2F8073'), ('cream_shadow', '#CDBB9E'), ('ink', '#121417'),
]


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def shade(c, f):
    return tuple(max(0, min(255, int(round(v * f)))) for v in c)


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


img = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
px = img.load()
cells = {}


def put(x, y, c, a=255):
    if 0 <= x < SIZE and 0 <= y < SIZE:
        px[x, y] = (c[0], c[1], c[2], a)


def rect(x, y, w, h, c, a=255):
    for j in range(y, y + h):
        for i in range(x, x + w):
            put(i, j, c, a)


def region(name, cx, cy, cw=1, ch=1):
    """Reserve cells (cx, cy) .. and return the pixel origin and size."""
    x, y, w, h = cx * CELL, cy * CELL, cw * CELL, ch * CELL
    cells[name] = [x, y, w, h]
    return x, y, w, h


# --- palette swatches -------------------------------------------------------
for i, (name, hexc) in enumerate(PALETTE):
    x, y, w, h = region('sw_' + name, i % 16, i // 16)
    rect(x, y, w, h, rgb(hexc))

# --- tiling surfaces --------------------------------------------------------


def wall_tiles(name, cx, cy, base, grout, rows=4, cols=2):
    """Glazed subway tiles: 2 across × 4 high per cell, offset rows, 1px grout, top-left glint."""
    x0, y0, w, h = region(name, cx, cy)
    rect(x0, y0, w, h, grout)
    th = h // rows
    tw = w // cols
    for r in range(rows):
        off = (tw // 2) if r % 2 else 0
        for c in range(-1, cols + 1):
            tx = c * tw + off
            for j in range(1, th):
                for i in range(1, tw):
                    xx = tx + i
                    if 0 <= xx < w:
                        f = 1.0
                        if j == 1 or i == 1:
                            f = 1.07
                        if j == th - 1 or i == tw - 1:
                            f = 0.93
                        n = 1 + (rng.random() - 0.5) * 0.03
                        put(x0 + xx, y0 + r * th + j, shade(base, f * n))
            # glint
            gx = tx + 3
            if 0 <= gx < w:
                put(x0 + gx, y0 + r * th + 2, shade(base, 1.18))
                if gx + 1 < w:
                    put(x0 + gx + 1, y0 + r * th + 2, shade(base, 1.12))


wall_tiles('wall_white', 0, 2, rgb('#F7F1E6'), rgb('#D9D0C1'))
wall_tiles('wall_teal', 1, 2, rgb('#4AAE9E'), rgb('#2F8073'))


def floor_tile(name, cx, cy, base):
    """One 60 cm floor tile: 1px grout, bevelled rim, faint speckle, sheen streak."""
    x0, y0, w, h = region(name, cx, cy)
    grout = shade(base, 0.82)
    for j in range(h):
        for i in range(w):
            c = base
            if i == 0 or j == 0:
                c = grout
            elif i == 1 or j == 1:
                c = shade(base, 1.04)
            elif i == w - 1 or j == h - 1:
                c = shade(base, 0.94)
            else:
                c = shade(base, 1 + (rng.random() - 0.5) * 0.025)
                # diagonal soft sheen
                d = abs((i - j) - 6)
                if d < 3:
                    c = mix(c, (255, 255, 255), 0.18 * (1 - d / 3))
            put(x0 + i, y0 + j, c)


floor_tile('floor_a', 2, 2, rgb('#F6F1E8'))
floor_tile('floor_b', 3, 2, rgb('#DCD6CB'))


def pegboard(cx, cy):
    x0, y0, w, h = region('pegboard', cx, cy)
    base = rgb('#5E6B78')
    rect(x0, y0, w, h, base)
    for j in range(2, h, 4):
        for i in range(2, w, 4):
            put(x0 + i, y0 + j, shade(base, 0.55))
            put(x0 + i + 1, y0 + j, shade(base, 1.15))


pegboard(4, 2)


def wood(cx, cy):
    x0, y0, w, h = region('wood', cx, cy)
    base = rgb('#C08A52')
    for j in range(h):
        plank = j // 8
        for i in range(w):
            f = 1 + 0.05 * math.sin(i * 0.7 + plank * 2.1) + (rng.random() - 0.5) * 0.04
            if j % 8 == 7:
                f = 0.72
            if j % 8 == 0:
                f *= 1.08
            put(x0 + i, y0 + j, shade(base, f))


wood(5, 2)


def checker(cx, cy, n=4):
    x0, y0, w, h = region('checker', cx, cy)
    s = w // n
    for j in range(h):
        for i in range(w):
            put(x0 + i, y0 + j, rgb('#16263A') if ((i // s) + (j // s)) % 2 else rgb('#FFF4DD'))


checker(6, 2)


def drawers(cx, cy):
    x0, y0, w, h = region('drawers', cx, cy)
    red = rgb('#D3362E')
    rect(x0, y0, w, h, shade(red, 0.7))
    for k in range(4):
        dy = y0 + k * 8
        rect(x0 + 1, dy + 1, w - 2, 6, red)
        rect(x0 + 1, dy + 1, w - 2, 1, shade(red, 1.2))
        rect(x0 + 10, dy + 3, 12, 2, rgb('#D5DCE0'))
        rect(x0 + 10, dy + 4, 12, 1, rgb('#8E979E'))


drawers(7, 2)


def tread(cx, cy):
    x0, y0, w, h = region('tread', cx, cy)
    base = rgb('#2E3238')
    rect(x0, y0, w, h, base)
    for j in range(0, h, 4):
        for i in range(w):
            if (i + (j // 4) * 3) % 6 < 3:
                put(x0 + i, y0 + j + 1, shade(base, 0.7))
                put(x0 + i, y0 + j + 2, shade(base, 0.7))


tread(8, 2)


def grille(cx, cy):
    x0, y0, w, h = region('grille', cx, cy)
    rect(x0, y0, w, h, rgb('#3A2A4E'))
    for j in range(h):
        for i in range(w):
            if i % 4 == 0:
                put(x0 + i, y0 + j, rgb('#F0B640'))
            elif (i % 4 == 2) and j % 3 == 0:
                put(x0 + i, y0 + j, rgb('#FF4FA3'))


grille(9, 2)


def metal(cx, cy):
    x0, y0, w, h = region('metal', cx, cy)
    base = rgb('#8C9398')
    for j in range(h):
        for i in range(w):
            f = 1 + 0.06 * math.sin((i + j * 0.3) * 0.5) + (rng.random() - 0.5) * 0.03
            put(x0 + i, y0 + j, shade(base, f))
    # diamond plate dots
    for j in range(3, h, 6):
        for i in range(3 + (j // 6 % 2) * 3, w, 6):
            put(x0 + i, y0 + j, shade(base, 1.25))
            put(x0 + i + 1, y0 + j + 1, shade(base, 0.8))


metal(10, 2)

# --- turntable deck (64×64 ring-ready texture: brushed grey with checker band)


def deck(cx, cy):
    x0, y0, w, h = region('deck', cx, cy, 4, 4)
    base = rgb('#8A9094')
    for j in range(h):
        for i in range(w):
            u, v = (i + 0.5) / w - 0.5, (j + 0.5) / h - 0.5
            r = math.hypot(u, v) * 2
            a = math.atan2(v, u)
            f = 1 + 0.018 * math.sin(r * 40) + (rng.random() - 0.5) * 0.02 + 0.06 * (0.5 - r)
            c = shade(base, f)
            if 0.86 < r < 0.96:
                c = rgb('#FFF4DD') if int((a + math.pi) / (2 * math.pi) * 48) % 2 else rgb('#16263A')
            elif r >= 0.96:
                c = rgb('#5B6166')
            put(x0 + i, y0 + j, c)


deck(0, 7)

# --- skylight sky and window view (64×64) -----------------------------------


def sky(name, cx, cy, trees=False):
    x0, y0, w, h = region(name, cx, cy, 2, 2)
    top, bottom = rgb('#5FB8F0'), rgb('#BFE8FF')
    for j in range(h):
        for i in range(w):
            put(x0 + i, y0 + j, mix(top, bottom, j / (h - 1)))
    # pixel clouds: stacked rounded rows
    for (cx0, cy0, cw) in ([10, 14, 18], [40, 8, 14], [30, 30, 20], [6, 44, 12], [50, 40, 10]):
        if trees and cy0 > 34:
            continue
        for k, (dx, ww) in enumerate([(4, cw - 8), (2, cw - 4), (0, cw), (1, cw - 2)]):
            yy = cy0 + k
            for i in range(ww):
                c = rgb('#FFFFFF') if k < 3 else rgb('#DDEFFA')
                put(x0 + (cx0 + dx + i) % w, y0 + yy, c)
    if trees:
        for j in range(h):
            for i in range(w):
                hill = 40 + int(5 * math.sin(i * 0.2) + 3 * math.sin(i * 0.53 + 1))
                if j > hill:
                    c = rgb('#4E9B45') if (i * 7 + j * 3) % 11 else rgb('#3D7F3B')
                    if j > 54:
                        c = rgb('#8BC36A')
                    put(x0 + i, y0 + j, c)


sky('sky', 0, 3)
sky('window_view', 2, 3, trees=True)

# --- posters (64×64) --------------------------------------------------------


def poster_sunset(cx, cy):
    x0, y0, w, h = region('poster_sunset', cx, cy, 2, 2)
    rect(x0, y0, w, h, rgb('#FFF1D6'))
    for j in range(4, h - 4):
        t = (j - 4) / (h - 8)
        c = mix(rgb('#FF8A3D'), rgb('#FFD36A'), t) if t < 0.55 else rgb('#3B6E8F')
        for i in range(4, w - 4):
            put(x0 + i, y0 + j, c)
    for j in range(16, 36):
        for i in range(4, w - 4):
            if (i - 32) ** 2 + (j - 32) ** 2 < 100:
                put(x0 + i, y0 + j, rgb('#FFF4DD'))
    # road and a red coupe silhouette
    rect(x0 + 4, y0 + 40, w - 8, 6, rgb('#2E3238'))
    rect(x0 + 18, y0 + 34, 28, 5, rgb('#D3362E'))
    rect(x0 + 24, y0 + 30, 14, 4, rgb('#D3362E'))
    rect(x0 + 26, y0 + 31, 10, 2, rgb('#8FD3F5'))
    rect(x0 + 21, y0 + 38, 5, 4, rgb('#121417'))
    rect(x0 + 38, y0 + 38, 5, 4, rgb('#121417'))
    rect(x0 + 4, y0 + h - 12, w - 8, 8, rgb('#16263A'))
    for i in range(8, w - 8, 3):
        put(x0 + i, y0 + h - 8, rgb('#FFC53D'))


poster_sunset(4, 3)

# 5×7 pixel font (original glyphs) for signs and posters.
FONT = {
    'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    'B': ['11110', '10001', '11110', '10001', '10001', '10001', '11110'],
    'C': ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
    'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
    'E': ['11111', '10000', '11110', '10000', '10000', '10000', '11111'],
    'F': ['11111', '10000', '11110', '10000', '10000', '10000', '10000'],
    'G': ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
    'I': ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
    'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
    'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
    'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
    'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
    'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
    'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
    'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    'B2': [],
    'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
    ' ': ['00000'] * 7,
    '.': ['00000', '00000', '00000', '00000', '00000', '00000', '00100'],
}


def text(x0, y0, s, c, scale=1, italic=0, outline=None, shadow=None):
    """Draw text; italic shears rows right by `italic` px per row from the bottom."""
    pen = 0
    pts = []
    for ch in s:
        g = FONT.get(ch, FONT[' '])
        for r, row in enumerate(g):
            for k, bit in enumerate(row):
                if bit == '1':
                    sh = int((6 - r) * italic)
                    for a in range(scale):
                        for b in range(scale):
                            pts.append((x0 + pen + k * scale + a + sh, y0 + r * scale + b))
        pen += 6 * scale
    if shadow:
        for (x, y) in pts:
            put(x + scale, y + scale, shadow)
    if outline:
        for (x, y) in pts:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                put(x + dx, y + dy, outline)
    for (x, y) in pts:
        put(x, y, c)
    return pen


def width(s, scale=1):
    return len(s) * 6 * scale - scale


def poster_df(cx, cy):
    x0, y0, w, h = region('poster_df', cx, cy, 2, 2)
    rect(x0, y0, w, h, rgb('#FFF1D6'))
    rect(x0 + 4, y0 + 4, w - 8, h - 8, rgb('#16263A'))
    for i in range(4, w - 4):
        for j in range(4, 10):
            put(x0 + i, y0 + j, rgb('#FFF4DD') if ((i // 3) + (j // 3)) % 2 else rgb('#121417'))
    text(x0 + 13, y0 + 16, 'DF', rgb('#FF5935'), scale=3, italic=0.6, outline=rgb('#FFF4DD'))
    text(x0 + 10, y0 + 44, 'MOTOR', rgb('#FFC53D'))
    text(x0 + 13, y0 + 53, 'CLUB', rgb('#FFF4DD'))


poster_df(6, 3)


def arcade_screen(cx, cy):
    x0, y0, w, h = region('arcade_screen', cx, cy, 2, 2)
    rect(x0, y0, w, h, rgb('#2A1D5A'))
    for j in range(h):
        for i in range(w):
            if j > 30:
                # perspective road
                mid = 32
                half = (j - 30) * 1.0
                if abs(i - mid) < half:
                    c = rgb('#3A4048')
                    if abs(i - mid) < 1 and (j // 3) % 2:
                        c = rgb('#FFC53D')
                    if abs(abs(i - mid) - half) < 1.5:
                        c = rgb('#FF4FA3')
                    put(x0 + i, y0 + j, c)
                else:
                    put(x0 + i, y0 + j, rgb('#3FA06A') if (i + j) % 4 else rgb('#2F8050'))
            elif j > 22:
                put(x0 + i, y0 + j, mix(rgb('#FF8A3D'), rgb('#FF4FA3'), (j - 22) / 8))
    rect(x0 + 26, y0 + 50, 12, 6, rgb('#D3362E'))
    rect(x0 + 28, y0 + 47, 8, 3, rgb('#D3362E'))
    text(x0 + 4, y0 + 4, 'DRIFT', rgb('#FFC53D'), outline=rgb('#16263A'))


arcade_screen(8, 3)


def sign_garage(cx, cy):
    """Back-wall sign: checker ends, DRIFTFIZZ in cream/orange, GARAGE ribbon."""
    x0, y0, w, h = region('sign_garage', cx, cy, 5, 2)  # 160×64
    for j in range(h):
        for i in range(w):
            if i < 20 or i >= w - 20:
                c = rgb('#FFF4DD') if ((i // 6) + (j // 6)) % 2 else rgb('#121417')
                if j < 8 or j > 40:
                    continue
                put(x0 + i, y0 + j, c)
    rect(x0 + 20, y0 + 6, w - 40, 36, rgb('#16263A'))
    rect(x0 + 20, y0 + 6, w - 40, 2, rgb('#FFC53D'))
    rect(x0 + 20, y0 + 40, w - 40, 2, rgb('#FFC53D'))
    s1 = 'DRIFT'
    s2 = 'FIZZ'
    tw = width(s1 + s2, 2)
    sx = x0 + (w - tw) // 2 - 3
    p = text(sx, y0 + 11, s1, rgb('#FFF4DD'), scale=2, italic=0.5, shadow=rgb('#A92F25'))
    text(sx + p, y0 + 11, s2, rgb('#FF5935'), scale=2, italic=0.5, shadow=rgb('#A92F25'))
    rect(x0 + 44, y0 + 44, w - 88, 14, rgb('#D3362E'))
    rect(x0 + 44, y0 + 44, w - 88, 1, rgb('#FF8A6A'))
    g = 'GARAGE'
    text(x0 + (w - width(g)) // 2, y0 + 47, g, rgb('#FFF4DD'))


sign_garage(10, 3)


def neon(name, cx, cy, cw, ch, lines, color, glow):
    """Neon tube lettering on transparent background (alpha-tested in Three.js)."""
    x0, y0, w, h = region(name, cx, cy, cw, ch)
    rect(x0, y0, w, h, (0, 0, 0), 0)
    for (s, ox, oy, scale) in lines:
        pts = []
        pen = 0
        for chh in s:
            gl = FONT.get(chh, FONT[' '])
            for r, row in enumerate(gl):
                for k, bit in enumerate(row):
                    if bit == '1':
                        sh = int((6 - r) * 0.6 * scale / 2)
                        for a in range(scale):
                            for b in range(scale):
                                pts.append((x0 + ox + pen + k * scale + a + sh, y0 + oy + r * scale + b))
            pen += 6 * scale
        for (x, y) in pts:
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    put(x + dx, y + dy, glow, 255)
        for (x, y) in pts:
            put(x, y, color)


neon('neon_garage', 0, 5, 4, 2, [('DRIFTFIZZ', 6, 8, 2), ('GARAGE', 30, 36, 2)], rgb('#FFE3F1'), rgb('#FF4FA3'))
neon('neon_club', 4, 5, 4, 1, [('MOTOR CLUB', 6, 9, 2)], rgb('#FFE3F1'), rgb('#FF4FA3'))


def banner(cx, cy):
    x0, y0, w, h = region('banner', cx, cy, 1, 2)
    rect(x0, y0, w, h, (0, 0, 0), 0)
    for j in range(h):
        span = w if j < h - 10 else w - 2 * (j - (h - 10)) * 1.6
        for i in range(w):
            if abs(i - w / 2) < span / 2:
                put(x0 + i, y0 + j, rgb('#D3362E') if j > 3 else rgb('#8E2420'))
    for j in range(18, 38):
        for i in range(8, 24):
            put(x0 + i, y0 + j, rgb('#FFF4DD') if ((i // 4) + (j // 4)) % 2 else rgb('#121417'))
    rect(x0 + 4, y0 + 42, 24, 2, rgb('#FFC53D'))


banner(8, 5)


def jukebox(cx, cy):
    x0, y0, w, h = region('jukebox', cx, cy, 2, 2)
    rect(x0, y0, w, h, rgb('#3A2A4E'))
    for j in range(h):
        for i in range(w):
            u = (i - w / 2) / (w / 2)
            v = j / h
            arch = 0.3 * (1 - math.sqrt(max(0.0, 1 - u * u)))
            if v < arch:
                put(x0 + i, y0 + j, (0, 0, 0), 0)
                continue
            if v < arch + 0.06:
                c = rgb('#FF4FA3')
            elif v < arch + 0.12:
                c = rgb('#FFC53D')
            elif 0.34 < v < 0.52 and abs(u) < 0.7:
                c = rgb('#8FD3F5') if (i + j) % 5 else rgb('#FFFFFF')
            elif 0.56 < v < 0.9 and abs(u) < 0.62:
                c = rgb('#F0B640') if i % 4 == 0 else rgb('#5C3A7A')
            elif abs(u) > 0.82:
                c = rgb('#FF4FA3') if (j // 3) % 2 else rgb('#FFC53D')
            else:
                c = rgb('#D3362E')
            put(x0 + i, y0 + j, c)


jukebox(9, 5)


def drum(cx, cy):
    x0, y0, w, h = region('drum', cx, cy, 2, 1)
    rect(x0, y0, w, h, rgb('#F2C230'))
    rect(x0, y0 + 3, w, 2, shade(rgb('#F2C230'), 0.8))
    rect(x0, y0 + h - 5, w, 2, shade(rgb('#F2C230'), 0.8))
    rect(x0 + 18, y0 + 8, 28, 16, rgb('#FFF4DD'))
    text(x0 + 23, y0 + 11, 'DF', rgb('#16263A'), scale=1)
    text(x0 + 22, y0 + 17, 'OIL', rgb('#D3362E'), scale=1)


drum(11, 5)


def marquee(cx, cy):
    x0, y0, w, h = region('marquee', cx, cy, 2, 1)
    rect(x0, y0, w, h, rgb('#16263A'))
    rect(x0, y0, w, 2, rgb('#FF4FA3'))
    rect(x0, y0 + h - 2, w, 2, rgb('#FF4FA3'))
    s = 'DRIFTFIZZ'
    text(x0 + (w - width(s)) // 2, y0 + 12, s, rgb('#FFC53D'), outline=rgb('#D3362E'))


marquee(13, 5)


def glow_cells():
    # Warm lamp face with hot centre; amber turntable lamp; window light.
    x0, y0, w, h = region('glow_lamp', 12, 2)
    for j in range(h):
        for i in range(w):
            r = math.hypot(i - w / 2 + 0.5, j - h / 2 + 0.5) / (w / 2)
            put(x0 + i, y0 + j, mix(rgb('#FFFFFF'), rgb('#FFD27A'), min(1, r)))
    x0, y0, w, h = region('glow_amber', 13, 2)
    rect(x0, y0, w, h, rgb('#FFB43A'))
    rect(x0 + 6, y0 + 6, w - 12, h - 12, rgb('#FFE08A'))
    rect(x0 + 11, y0 + 11, w - 22, h - 22, rgb('#FFF6D8'))
    x0, y0, w, h = region('glow_screen', 14, 2)
    rect(x0, y0, w, h, rgb('#FFF2C4'))


glow_cells()


def floor_glow(cx, cy):
    """Soft radial glow (alpha) for fake floor bounce under the turntable lamps."""
    x0, y0, w, h = region('floor_glow', cx, cy, 2, 2)
    for j in range(h):
        for i in range(w):
            r = math.hypot(i - w / 2 + 0.5, j - h / 2 + 0.5) / (w / 2)
            a = max(0.0, 1 - r) ** 2
            put(x0 + i, y0 + j, rgb('#FFC870'), int(255 * a))


floor_glow(4, 7)


def plant_leaf(cx, cy):
    x0, y0, w, h = region('leaf_tex', cx, cy)
    rect(x0, y0, w, h, (0, 0, 0), 0)
    for j in range(h):
        for i in range(w):
            u = (i - w / 2) / (w / 2)
            v = j / h
            if abs(u) < math.sin(v * math.pi) * 0.9:
                c = rgb('#5FAE4B') if abs(u) > 0.08 else rgb('#8FD06A')
                if u > 0.3:
                    c = rgb('#3D7F3B')
                put(x0 + i, y0 + j, c)


plant_leaf(15, 2)

os.makedirs(OUT, exist_ok=True)
img.save(os.path.join(OUT, 'garage-atlas.png'))
with open(os.path.join(OUT, 'garage-atlas.json'), 'w') as f:
    json.dump({'size': SIZE, 'cell': CELL, 'cells': cells, 'palette': dict(PALETTE)}, f, indent=1)
print('atlas cells', len(cells))
