"""Pixel texture atlas for the 3D courses M11–M14 (PIXEL_TEXTURE_SPEC.md).

Hand-placed pixel patterns drawn from one shared palette: no photo
textures, no blur, no per-pixel noise. Every tile is 64 x 64 px drawn to
tile seamlessly (all marks wrap around the edges), then padded by 8 px of
its own wrapped content so nearest and mipmap sampling never bleeds into a
neighbour. Texel density is 16 px per metre, so one tile covers 4 m.

Runs under Blender's Python (imported by tools/pixel_kit.py) or any
Python with numpy. Writes the atlas PNG through the caller, plus JSON
metadata with tile positions and mean colours (used for the far-distance
fade that keeps minified textures from shimmering).
"""
import json
import math as _m
import numpy as np

TILE = 64
PAD = 8
CELL = TILE + 2 * PAD  # 80
COLS = 10
SIZE = 800  # 10 x 10 cells since M14 (2026-12-10); was 9 x 9
TEXELS_PER_METRE = 16

PALETTE = {
    # grass
    'g0': '#2f5a26', 'g1': '#3f7230', 'g2': '#54903a', 'g3': '#74ad48', 'g4': '#9cc95e',
    # forest floor / dirt
    'd0': '#4a3424', 'd1': '#634630', 'd2': '#7d5c3e', 'd3': '#9a7752', 'd4': '#b8956a',
    # rock (cool violet greys, warm light)
    'r0': '#3e3b47', 'r1': '#57535f', 'r2': '#726d78', 'r3': '#8f8a92', 'r4': '#b0aaad', 'r5': '#cfc8c4',
    # asphalt
    'a0': '#2c2e35', 'a1': '#3b3e47', 'a2': '#41444d', 'a3': '#4b4f59', 'a4': '#5d616b',
    # snow
    's0': '#9fb3d4', 's1': '#c3d3ea', 's2': '#e3ecf7', 's3': '#fbfdff',
    # water
    'w0': '#165877', 'w1': '#1f7a9f', 'w2': '#2f9cc2', 'w3': '#62c3dd', 'w4': '#b9ecf5',
    # bark
    'b0': '#2e1d14', 'b1': '#46301f', 'b2': '#61432b', 'b3': '#7c5838',
    # pine foliage
    'f0': '#163a26', 'f1': '#1f4d30', 'f2': '#2a643a', 'f3': '#3a7d45', 'f4': '#5a9a52',
    # wood
    'o0': '#4d2c18', 'o1': '#6b3f22', 'o2': '#8a5530', 'o3': '#a86c3c', 'o4': '#c78d55',
    # roof red / roof green
    'e0': '#5c201b', 'e1': '#7f2c23', 'e2': '#a33a2c', 'e3': '#c4503a',
    'n0': '#203a30', 'n1': '#2e4f40', 'n2': '#3f6853', 'n3': '#58856a',
    # metal / concrete
    'c0': '#6f6b66', 'c1': '#8a8780', 'c2': '#a3a098', 'c3': '#bdb9b0', 'c4': '#d6d2c8',
    'm0': '#4f5a63', 'm1': '#74808a', 'm2': '#9aa6ae', 'm3': '#c4ccd1', 'm4': '#e6ebee',
    'q0': '#4f1c16', 'q1': '#73291f', 'q2': '#963a29', 'q3': '#b8523a',
    # accents
    'red': '#c8402f', 'redd': '#8e2a22', 'white': '#efe9dc', 'whited': '#c9c2b4',
    'blue': '#2b4f8f', 'blued': '#1d3766', 'yellow': '#e8b84d', 'yellowd': '#b8862f', 'ink': '#1a1d26',
    'glass0': '#2a4a6a', 'glass1': '#4a7aa0', 'glass2': '#8cc0dc', 'glass3': '#d8f0f8',
    'lamp0': '#c8782a', 'lamp1': '#f4c04a', 'lamp2': '#fff2b0',
    'sand0': '#a08a64', 'sand1': '#bca57a', 'sand2': '#d4c096', 'sand3': '#e8d8b0',
    'h0': '#1f4a2a', 'h1': '#2c6232', 'h2': '#3f7d3a', 'h3': '#5f9a46', 'h4': '#8ab85a', 'berry': '#b83a48',
    # harbour: plaster, brick, terracotta, slate, container paints, hull
    'p0': '#b9a98c', 'p1': '#d8c9a8', 'p2': '#ece0c2', 'p3': '#f8f0dc',
    'pb0': '#5d86a8', 'pb1': '#7aa4c4', 'pb2': '#9cc2dc',
    'k0': '#6a2b1f', 'k1': '#8d3a26', 'k2': '#ad4d30', 'k3': '#c96a42',
    't0': '#7b3418', 't1': '#a1471f', 't2': '#c4622c', 't3': '#de8446',
    'l0': '#2c3442', 'l1': '#3c4658', 'l2': '#4f5b70', 'l3': '#6a7890',
    'cr0': '#6e1f1a', 'cr1': '#9a2c22', 'cr2': '#bd3b2c',
    'cb0': '#173a63', 'cb1': '#23558a', 'cb2': '#336fae',
    'cy0': '#9a6a12', 'cy1': '#c98e1c', 'cy2': '#e8b23a',
    'cg0': '#1d4a32', 'cg1': '#2b6847', 'cg2': '#3d8a5e',
    'lf0': '#2a5a22', 'lf1': '#3b7a2c', 'lf2': '#559a38', 'lf3': '#7cbc4c',
    # volcano: jungle, ash, basalt, lava, black sand, palm, thatch, bamboo
    'j0': '#14402a', 'j1': '#1d5a32', 'j2': '#2a7a3a', 'j3': '#45984a', 'j4': '#74ba5a',
    'x0': '#3e3a3c', 'x1': '#575153', 'x2': '#726a68', 'x3': '#8e8580', 'x4': '#aaa097',
    'v0': '#1a1820', 'v1': '#2a2730', 'v2': '#3c3844', 'v3': '#544e5c', 'v4': '#706878',
    'lv0': '#8a1a0a', 'lv1': '#c8380c', 'lv2': '#f06a12', 'lv3': '#ffa524', 'lv4': '#ffe070',
    'bs0': '#1e1c22', 'bs1': '#2c2a30', 'bs2': '#3e3b42', 'bs3': '#5a5660',
    'pt0': '#4a3826', 'pt1': '#6a5236', 'pt2': '#8a6e4a', 'pt3': '#a88c62',
    'pl0': '#1d5226', 'pl1': '#2c7330', 'pl2': '#46953c', 'pl3': '#74b850',
    'th0': '#7a5a28', 'th1': '#9e7a38', 'th2': '#c09a4e', 'th3': '#dcbc72',
    'bm0': '#6a7a2a', 'bm1': '#8ea03a', 'bm2': '#b4c45a', 'bm3': '#d4dc84',
    # third version: tree species, landmarks and signs
    'au0': '#7a2e14', 'au1': '#a8461c', 'au2': '#d06a24', 'au3': '#eea040',
    'bl0': '#9a4a6a', 'bl1': '#c46a8c', 'bl2': '#e294b0', 'bl3': '#f6c4d6',
    'ol0': '#3e4f36', 'ol1': '#5a6e4a', 'ol2': '#7c8f66', 'ol3': '#a4b48a',
    'fl0': '#8a1c10', 'fl1': '#c0301a', 'fl2': '#e85a22', 'fl3': '#f8a040',
    'nb0': '#1a3a3e', 'nb1': '#28545a', 'nb2': '#3a7076', 'nb3': '#5a9496',
    'rc0': '#6a1028', 'rc1': '#a81c3c', 'rc2': '#e04060', 'rc3': '#ff9cb0',
    # M14 Moonlit Pass: cedar, dark timber, shoji light, vermilion, indigo
    'cd0': '#0f2a24', 'cd1': '#183d32', 'cd2': '#245243', 'cd3': '#386c55',
    'cb0b': '#3a1e14', 'cb1b': '#5a2f1d', 'cb2b': '#7a4429', 'cb3b': '#9a5c3a',
    'tm0': '#1c1714', 'tm1': '#2a221d', 'tm2': '#3b3029', 'tm3': '#52443a',
    'sj0': '#d89a3e', 'sj1': '#f2c068', 'sj2': '#ffe0a0', 'sj3': '#fff4d8',
    'vm0': '#b0281e', 'vm1': '#d63a26', 'vm2': '#ef5a34',
    'ix0': '#141c38', 'ix1': '#22305a', 'ix2': '#34467e',
}
RGB = {k: np.array([int(v[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.uint8) for k, v in PALETTE.items()}

TILES = [
    'grass', 'grass2', 'dirt', 'rock', 'asphalt', 'snow',
    'water', 'bark', 'foliage', 'foliage2', 'planks', 'logs',
    'roof_red', 'roof_green', 'metal_roof', 'concrete', 'steel', 'bridge',
    'kerb', 'gravel', 'window', 'door', 'band', 'hazard',
    'shrub', 'moss', 'sand', 'foam', 'lining', 'stone',
    'white_wood', 'barn', 'lamp', 'paint', 'cliff', 'pump',
    # M12 Saltwater Harbor
    'cobble', 'brick', 'plaster', 'plaster_blue', 'roof_tile', 'slate', 'container_red', 'container_blue',
    'container_yellow', 'container_green', 'hull', 'lighthouse', 'leaf', 'awning',
    # M13 Emberfall Caldera
    'jungle', 'jungle2', 'ash', 'basalt', 'basalt_top', 'lava', 'lava_crust', 'black_sand',
    'palm_bark', 'palm_leaf', 'thatch', 'bamboo', 'cinder', 'obsidian',
    # Third version (2026-12-06): tree species, M12 / M13 landmarks, signs
    'birch_bark', 'leaf_autumn', 'blossom', 'olive', 'leaf_dark', 'flame', 'needle_blue', 'truss_red',
    'rope', 'temple', 'crystal', 'sign_harbor', 'sign_b2', 'sign_fish', 'sail', 'checker', 'tank',
    # M14 Moonlit Pass (2026-12-10)
    'cedar', 'cedar_bark', 'window_lit', 'lantern', 'timber', 'vending', 'lattice', 'vermilion', 'noren',
    # Environment Art V7 (2026-12-10): stylized library tiles; the pixel
    # versions below reuse existing drawings for the "Pixel picture" setting.
    'dry_grass', 'granite', 'coastal_rock', 'leaf_litter', 'stone_wall', 'asphalt_night', 'moss_rock',
    'painted_metal', 'wood', 'concrete_wall',
]


class Canvas:
    """A 64 x 64 tile of palette keys with wrap-around drawing."""

    def __init__(self, base, seed):
        self.k = np.full((TILE, TILE), base, dtype=object)
        self.rng = np.random.default_rng(seed)

    def set(self, x, y, key):
        self.k[y % TILE, x % TILE] = key

    def rect(self, x, y, w, h, key):
        for j in range(h):
            for i in range(w):
                self.set(x + i, y + j, key)

    def hline(self, x, y, w, key):
        self.rect(x, y, w, 1, key)

    def vline(self, x, y, h, key):
        self.rect(x, y, 1, h, key)

    def blob(self, cx, cy, r, key, squash=1.0):
        """Pixel disc; edges stay hard (no anti-aliasing)."""
        ri = int(np.ceil(r))
        for j in range(-ri, ri + 1):
            for i in range(-ri, ri + 1):
                if (i * i + (j / squash) ** 2) <= r * r:
                    self.set(cx + i, cy + j, key)

    def rand(self, n):
        return self.rng.integers(0, TILE, size=(n, 2))

    def rgb(self):
        out = np.zeros((TILE, TILE, 3), dtype=np.uint8)
        for y in range(TILE):
            for x in range(TILE):
                out[y, x] = RGB[self.k[y, x]]
        return out


def poisson(c, n, min_d):
    """Spread marks evenly (toroidal minimum distance), so clusters read as
    hand-placed rather than as noise."""
    pts = []
    tries = 0
    while len(pts) < n and tries < n * 60:
        tries += 1
        x, y = (int(v) for v in c.rng.integers(0, TILE, 2))
        ok = True
        for px, py in pts:
            dx = min(abs(px - x), TILE - abs(px - x))
            dy = min(abs(py - y), TILE - abs(py - y))
            if dx * dx + dy * dy < min_d * min_d:
                ok = False
                break
        if ok:
            pts.append((x, y))
    return pts


def grass(seed, base='g2'):
    c = Canvas(base, seed)
    # Large soft patches of the darker and lighter grass, stepped edges.
    for x, y in poisson(c, 7, 18):
        c.blob(x, y, 6 + c.rng.integers(0, 4), 'g1', 0.7)
    for x, y in poisson(c, 5, 20):
        c.blob(x, y, 4 + c.rng.integers(0, 3), 'g3', 0.7)
    # Blade tufts: a dark root and two lit tips.
    for x, y in poisson(c, 44, 7):
        c.set(x, y, 'g0')
        c.set(x - 1, y - 1, 'g1')
        c.set(x + 1, y - 1, 'g1')
        c.set(x - 1, y - 2, 'g3')
        c.set(x + 1, y - 2, 'g4' if c.rng.random() < 0.4 else 'g3')
    return c


def dirt(seed):
    c = Canvas('d2', seed)
    for x, y in poisson(c, 6, 18):
        c.blob(x, y, 7, 'd1', 0.6)
    # Pine needles: short diagonal strokes.
    for x, y in poisson(c, 40, 6):
        s = 1 if c.rng.random() < 0.5 else -1
        key = 'd3' if c.rng.random() < 0.6 else 'd0'
        for i in range(3):
            c.set(x + i, y + s * i, key)
    # Pebbles with a lit top-left pixel.
    for x, y in poisson(c, 10, 14):
        c.rect(x, y, 2, 2, 'd0')
        c.set(x, y, 'd4')
    return c


def rock(seed, moss=False):
    c = Canvas('r2', seed)
    # Horizontal strata: bands of 6-12 px with a lit top and shaded foot.
    y = 0
    while y < TILE:
        h = int(c.rng.integers(6, 13))
        if y + h > TILE - 3:
            h = TILE - y
        tone = ['r1', 'r2', 'r3', 'r2'][int(c.rng.integers(0, 4))]
        c.rect(0, y, TILE, h, tone)
        c.hline(0, y, TILE, 'r4' if tone != 'r3' else 'r5')
        c.hline(0, y + h - 1, TILE, 'r0')
        # Vertical cracks with a shaded side.
        for _ in range(int(c.rng.integers(2, 5))):
            x = int(c.rng.integers(0, TILE))
            ln = int(c.rng.integers(2, h))
            c.vline(x, y + 1, ln, 'r0')
            c.vline(x + 1, y + 1, ln, 'r1')
        y += h
    if moss:
        for x, yy in poisson(c, 9, 14):
            c.blob(x, yy, 4 + c.rng.integers(0, 3), 'g1', 0.6)
            c.blob(x, yy - 1, 2, 'g2', 0.6)
    return c


def cliff(seed):
    """Taller, more broken cliff face for canyon walls."""
    c = Canvas('r1', seed)
    for x, y in poisson(c, 9, 16):
        w, h = int(c.rng.integers(10, 18)), int(c.rng.integers(6, 12))
        c.rect(x, y, w, h, ['r2', 'r3'][int(c.rng.integers(0, 2))])
        c.hline(x, y, w, 'r4')
        c.vline(x + w - 1, y, h, 'r0')
        c.hline(x, y + h - 1, w, 'r0')
    return c


def asphalt(seed):
    # Quiet surface: a few faint patch seams and sparse 1-2 px chips; the
    # road must read calm behind the car (no leopard spots).
    c = Canvas('a2', seed)
    for x, y in poisson(c, 3, 28):
        c.blob(x, y, 9, 'a1', 0.35)
    for x, y in poisson(c, 22, 9):
        c.set(x, y, 'a3')
    for x, y in poisson(c, 8, 16):
        c.set(x, y, 'a1')
    for x, y in poisson(c, 3, 30):
        c.set(x, y, 'a4')
    return c


def snow(seed):
    c = Canvas('s2', seed)
    for x, y in poisson(c, 6, 18):
        c.blob(x, y, 6, 's1', 0.5)
        c.blob(x + 1, y + 1, 3, 's0', 0.5)
    for x, y in poisson(c, 10, 12):
        c.set(x, y, 's3')
    return c


def water(seed):
    c = Canvas('w1', seed)
    for x, y in poisson(c, 5, 22):
        c.blob(x, y, 8, 'w0', 0.45)
    for x, y in poisson(c, 18, 9):
        w = int(c.rng.integers(4, 9))
        c.hline(x, y, w, 'w2')
        c.hline(x + 1, y - 1, w - 2, 'w3')
    for x, y in poisson(c, 6, 18):
        c.hline(x, y, 2, 'w4')
    return c


def foam(seed):
    c = Canvas('w3', seed)
    for x, y in poisson(c, 12, 12):
        c.blob(x, y, 4, 'w4', 0.6)
        c.blob(x, y, 2, 'white', 0.6)
    for x, y in poisson(c, 10, 12):
        c.hline(x, y, 3, 'w2')
    return c


def bark(seed):
    c = Canvas('b2', seed)
    # Vertical ridges with wavy grooves.
    for x in range(0, TILE, 5):
        off = int(c.rng.integers(0, 3))
        for y in range(TILE):
            wob = int(round(np.sin((y + off * 7) * 2 * np.pi / 32)))
            c.set(x + wob, y, 'b0')
            c.set(x + 1 + wob, y, 'b1')
            c.set(x + 3 + wob, y, 'b3' if (y // 9 + x) % 3 == 0 else 'b2')
    return c


def foliage(seed, light=False):
    base = 'f2' if light else 'f1'
    c = Canvas(base, seed)
    hi = 'f4' if light else 'f3'
    # Rows of chevron needle clusters (^ shapes) pointing up the tier.
    for row, y in enumerate(range(2, TILE, 8)):
        for x in range(row % 2 * 4, TILE, 8):
            for i in range(4):
                c.set(x - i, y + i, 'f0')
                c.set(x + i, y + i, 'f0')
                c.set(x - i, y + i - 1, hi if i < 2 else 'f2')
                c.set(x + i, y + i - 1, hi if i < 2 else 'f2')
    for x, y in poisson(c, 8, 16):
        c.set(x, y, 'f4')
    return c


def shrub(seed):
    c = Canvas('h1', seed)
    for x, y in poisson(c, 26, 9):
        c.blob(x, y, 3, 'h2')
        c.blob(x - 1, y - 1, 1.5, 'h3')
        c.set(x - 1, y - 2, 'h4')
        c.set(x + 2, y + 2, 'h0')
    for x, y in poisson(c, 5, 22):
        c.rect(x, y, 2, 2, 'berry')
    return c


def planks(seed, base=('o1', 'o2', 'o3', 'o0'), h=8):
    lo, mid, hi, dark = base
    c = Canvas(mid, seed)
    for y in range(0, TILE, h):
        c.hline(0, y + h - 1, TILE, dark)
        c.hline(0, y, TILE, hi)
        # Butt joints, staggered.
        for x in range(int(c.rng.integers(0, 32)), TILE, 32):
            c.vline(x, y, h - 1, dark)
        for _ in range(4):
            x = int(c.rng.integers(0, TILE))
            c.hline(x, y + 3 + int(c.rng.integers(0, h - 5)), int(c.rng.integers(4, 10)), lo)
    return c


def logs(seed):
    c = Canvas('o2', seed)
    for y in range(0, TILE, 11):
        h = min(11, TILE - y)
        for j in range(h):
            key = 'o4' if j == 1 else 'o3' if j < 4 else 'o2' if j < 8 else 'o1'
            c.hline(0, y + j, TILE, key)
        c.hline(0, y, TILE, 'o0')
        for _ in range(3):
            c.hline(int(c.rng.integers(0, TILE)), y + 5, int(c.rng.integers(5, 12)), 'o1')
    return c


def shingles(seed, ramp):
    d0, d1, d2, d3 = ramp
    c = Canvas(d2, seed)
    for row, y in enumerate(range(0, TILE, 8)):
        c.hline(0, y + 7, TILE, d0)
        c.hline(0, y + 6, TILE, d1)
        c.hline(0, y, TILE, d3)
        for x in range((row % 2) * 6, TILE, 12):
            c.vline(x, y, 7, d1)
    return c


def corrugated(seed):
    c = Canvas('m1', seed)
    for x in range(TILE):
        c.vline(x, 0, TILE, ['m2', 'm3', 'm1', 'm0'][x % 4])
    for x, y in poisson(c, 4, 24):
        c.blob(x, y, 3, 'e1', 1.6)  # a little rust
    return c


def concrete(seed, seam=32):
    c = Canvas('c2', seed)
    for x, y in poisson(c, 5, 22):
        c.blob(x, y, 7, 'c3', 0.7)
    for x, y in poisson(c, 16, 10):
        c.set(x, y, 'c1')
    for v in range(0, TILE, seam):
        c.hline(0, v, TILE, 'c1')
        c.vline(v, 0, TILE, 'c1')
    return c


def steel(seed):
    c = Canvas('m2', seed)
    for y in range(TILE):
        k = y % 16
        c.hline(0, y, TILE, 'm3' if k < 3 else 'm4' if k == 3 else 'm2' if k < 10 else 'm1' if k < 14 else 'm0')
    for x in range(0, TILE, 32):
        c.rect(x + 2, 6, 2, 2, 'm0')
    return c


def bridge(seed):
    c = Canvas('q2', seed)
    for v in range(0, TILE, 16):
        c.hline(0, v, TILE, 'q0')
        c.hline(0, v + 1, TILE, 'q3')
    for v in range(0, TILE, 32):
        c.vline(v, 0, TILE, 'q0')
        c.vline(v + 1, 0, TILE, 'q3')
    for y in range(4, TILE, 16):
        for x in range(4, TILE, 8):
            c.set(x, y, 'q1')
            c.set(x, y - 1, 'q3')
    return c


def kerb(seed):
    c = Canvas('red', seed)
    for x in range(TILE):
        key = 'red' if x < 32 else 'white'
        c.vline(x, 0, TILE, key)
    c.vline(31, 0, TILE, 'redd')
    c.vline(63, 0, TILE, 'whited')
    for x in range(TILE):
        c.set(x, 0, 'redd' if x < 32 else 'whited')
    return c


def gravel(seed):
    c = Canvas('c1', seed)
    for x, y in poisson(c, 70, 4):
        key = ['c0', 'c2', 'c3', 'd2'][int(c.rng.integers(0, 4))]
        c.rect(x, y, 2, 1, key)
        c.set(x, y - 1, 'c4' if key == 'c3' else key)
    return c


def window(seed):
    c = Canvas('white', seed)
    c.rect(6, 6, 52, 52, 'glass0')
    c.rect(6, 6, 52, 20, 'glass1')
    for i in range(18):
        c.set(14 + i, 50 - i, 'glass2')
        c.set(15 + i, 50 - i, 'glass3' if i % 6 == 0 else 'glass2')
    c.rect(30, 6, 4, 52, 'whited')
    c.rect(6, 30, 52, 4, 'whited')
    c.rect(0, 58, 64, 6, 'o1')  # sill
    c.hline(0, 0, 64, 'whited')
    return c


def door(seed):
    c = Canvas('o2', seed)
    c.rect(0, 0, 64, 64, 'o1')
    c.rect(6, 4, 52, 60, 'o2')
    c.rect(12, 10, 16, 20, 'o3')
    c.rect(36, 10, 16, 20, 'o3')
    c.rect(12, 38, 16, 20, 'o3')
    c.rect(36, 38, 16, 20, 'o3')
    c.rect(48, 34, 3, 3, 'yellow')
    return c


def band(seed):
    """Gas-station fascia: red, white and blue stripes with white stars."""
    c = Canvas('white', seed)
    c.rect(0, 0, 64, 20, 'red')
    c.rect(0, 44, 64, 20, 'blue')
    c.hline(0, 19, 64, 'redd')
    c.hline(0, 44, 64, 'blued')
    for x in range(8, 64, 16):
        cx, cy = x, 54
        for d in range(-2, 3):
            c.set(cx + d, cy, 'white')
            c.set(cx, cy + d, 'white')
    return c


def hazard(seed):
    c = Canvas('yellow', seed)
    for y in range(TILE):
        for x in range(TILE):
            if ((x + y) // 8) % 2:
                c.set(x, y, 'ink')
    return c


def sand(seed):
    c = Canvas('sand1', seed)
    for x, y in poisson(c, 6, 20):
        c.blob(x, y, 6, 'sand2', 0.6)
    for x, y in poisson(c, 26, 8):
        c.set(x, y, 'sand0')
        c.set(x + 1, y, 'sand3')
    return c


def lining(seed):
    c = Canvas('c3', seed)
    for v in range(0, TILE, 16):
        c.hline(0, v, TILE, 'c1')
        c.vline(v, 0, TILE, 'c1')
        c.hline(0, v + 1, TILE, 'c4')
    for x, y in poisson(c, 6, 18):
        c.blob(x, y, 3, 'c2', 0.7)
    return c


def stone(seed):
    c = Canvas('c0', seed)
    for x, y in poisson(c, 22, 11):
        w, h = int(c.rng.integers(7, 12)), int(c.rng.integers(5, 8))
        c.rect(x, y, w, h, ['c2', 'c1', 'r3'][int(c.rng.integers(0, 3))])
        c.hline(x, y, w, 'c4')
        c.hline(x, y + h - 1, w, 'r0')
    return c


def lamp(seed):
    c = Canvas('lamp0', seed)
    c.rect(4, 4, 56, 56, 'lamp1')
    c.rect(12, 12, 40, 40, 'lamp2')
    return c


def paint(seed):
    c = Canvas('white', seed)
    for x, y in poisson(c, 18, 9):
        c.set(x, y, 'whited')
    return c


def pump(seed):
    """Fuel pump face: red body, white display panel, black hose."""
    c = Canvas('red', seed)
    c.rect(10, 6, 44, 18, 'white')
    c.rect(14, 10, 36, 10, 'ink')
    c.rect(16, 12, 12, 6, 'yellow')
    c.rect(10, 30, 44, 4, 'redd')
    c.rect(10, 40, 18, 18, 'whited')
    c.rect(36, 36, 4, 24, 'ink')
    return c


# ---------------------------------------------------------------- M12 harbour
def cobble(seed):
    """Rounded setts in staggered rows, mortar lines between."""
    c = Canvas('c1', seed)
    for row, y in enumerate(range(0, TILE, 8)):
        for x in range((row % 2) * 4, TILE + 8, 8):
            tone = ['c2', 'c3', 'c2', 'r3'][int(c.rng.integers(0, 4))]
            c.rect(x + 1, y + 1, 6, 6, tone)
            c.hline(x + 1, y + 1, 6, 'c4')
            c.hline(x + 1, y + 6, 6, 'c0')
    return c


def brick(seed):
    c = Canvas('k2', seed)
    for row, y in enumerate(range(0, TILE, 6)):
        c.hline(0, y + 5, TILE, 'c1')
        for x in range((row % 2) * 8, TILE + 16, 16):
            c.vline(x, y, 5, 'c1')
            tone = ['k1', 'k2', 'k3'][int(c.rng.integers(0, 3))]
            c.rect(x + 1, y, 15, 5, tone)
            c.hline(x + 1, y, 15, 'k3' if tone != 'k3' else 'k2')
    return c


def plaster(seed, ramp=('p0', 'p1', 'p2', 'p3')):
    d0, d1, d2, d3 = ramp
    c = Canvas(d2, seed)
    for x, y in poisson(c, 6, 20):
        c.blob(x, y, 6, d1, 0.6)
    for x, y in poisson(c, 14, 10):
        c.set(x, y, d3)
    for x, y in poisson(c, 6, 18):
        c.hline(x, y, 3, d0)
    c.hline(0, 63, TILE, d0)
    return c


def roof_tile(seed):
    """Terracotta barrel tiles: vertical courses with lit crowns."""
    c = Canvas('t1', seed)
    for x in range(0, TILE, 8):
        c.vline(x, 0, TILE, 't0')
        c.vline(x + 3, 0, TILE, 't3')
        c.vline(x + 2, 0, TILE, 't2')
        c.vline(x + 4, 0, TILE, 't2')
    for y in range(0, TILE, 12):
        c.hline(0, y, TILE, 't0')
    return c


def container(seed, ramp):
    """Corrugated container side: broad 8 px ribs in two close tones. No
    dark grooves or edge lines: at 640 x 360 thin dark stripes alias into
    black lines and the comic pass inks every one of them."""
    d0, d1, d2 = ramp
    c = Canvas(d1, seed)
    for x in range(0, TILE, 8):
        c.rect(x + 1, 0, 3, TILE, d2)
    for x, y in poisson(c, 3, 26):
        c.rect(x, y, 2, 3, 'q2')  # small rust spots
    return c


def hull(seed):
    c = Canvas('cb0', seed)
    c.rect(0, 40, TILE, 24, 'cr1')
    c.hline(0, 40, TILE, 'white')
    c.hline(0, 41, TILE, 'whited')
    for x in range(0, TILE, 16):
        c.vline(x, 0, 40, 'blued')
    for x, y in poisson(c, 4, 24):
        c.hline(x, min(y, 36), 4, 'q1')
    return c


def lighthouse(seed):
    c = Canvas('white', seed)
    c.rect(0, 0, TILE, 32, 'red')
    c.hline(0, 31, TILE, 'redd')
    c.hline(0, 63, TILE, 'whited')
    for x in range(0, TILE, 16):
        c.vline(x, 0, TILE, 'redd' if x < 1 else 'whited')
    return c


def leaf(seed):
    """Broadleaf canopy: round leaf clusters with lit tops."""
    c = Canvas('lf1', seed)
    for x, y in poisson(c, 24, 9):
        c.blob(x, y, 4, 'lf2', 0.8)
        c.blob(x - 1, y - 1, 2, 'lf3', 0.8)
        c.set(x + 2, y + 3, 'lf0')
        c.set(x + 3, y + 2, 'lf0')
    return c


def awning(seed):
    c = Canvas('white', seed)
    for x in range(TILE):
        if (x // 8) % 2 == 0:
            c.vline(x, 0, TILE, 'cb1')
    c.hline(0, 63, TILE, 'ink')
    return c


# ---------------------------------------------------------------- M13 volcano
def jungle(seed, base='j2'):
    c = Canvas(base, seed)
    for x, y in poisson(c, 8, 16):
        c.blob(x, y, 6, 'j1', 0.7)
    for x, y in poisson(c, 5, 20):
        c.blob(x, y, 4, 'j3', 0.7)
    # Broad leaf tufts: a fan of three strokes.
    for x, y in poisson(c, 30, 8):
        c.set(x, y, 'j0')
        for i in range(1, 3):
            c.set(x - i, y - i, 'j3')
            c.set(x + i, y - i, 'j3')
            c.set(x, y - i - 1, 'j4' if c.rng.random() < 0.5 else 'j3')
    return c


def ash(seed):
    c = Canvas('x2', seed)
    for x, y in poisson(c, 6, 18):
        c.blob(x, y, 7, 'x1', 0.5)
    for x, y in poisson(c, 30, 7):
        c.set(x, y, 'x3')
        c.set(x + 1, y, 'x0' if c.rng.random() < 0.3 else 'x3')
    for x, y in poisson(c, 8, 16):
        c.rect(x, y, 2, 1, 'x4')
    return c


def basalt(seed, top=False):
    """Columnar basalt: hexagon-ish columns on the side, a cobble top."""
    c = Canvas('v2', seed)
    if top:
        for x, y in poisson(c, 16, 13):
            c.blob(x, y, 6, ['v2', 'v3'][int(c.rng.integers(0, 2))], 0.8)
            c.blob(x - 1, y - 2, 2, 'v4', 0.8)
            c.hline(x - 4, y + 5, 8, 'v0')
        return c
    for x in range(0, TILE, 8):
        tone = ['v1', 'v2', 'v3'][int(c.rng.integers(0, 3))]
        c.rect(x, 0, 8, TILE, tone)
        c.vline(x, 0, TILE, 'v0')
        c.vline(x + 1, 0, TILE, 'v4' if tone == 'v3' else 'v3')
        for _ in range(3):
            y = int(c.rng.integers(0, TILE))
            c.hline(x, y, 8, 'v0')
    return c


def lava(seed):
    """Molten lava: bright channels around darker crust islands."""
    c = Canvas('lv2', seed)
    for x, y in poisson(c, 9, 15):
        c.blob(x, y, 5 + c.rng.integers(0, 3), 'lv1', 0.6)
        c.blob(x, y, 2, 'lv0', 0.6)
    for x, y in poisson(c, 16, 9):
        c.hline(x, y, 4, 'lv3')
        c.set(x + 1, y - 1, 'lv4')
    return c


def lava_crust(seed):
    c = Canvas('v1', seed)
    for x, y in poisson(c, 12, 13):
        c.blob(x, y, 6, 'v2', 0.7)
        c.blob(x - 1, y - 1, 2, 'v3', 0.7)
    # Glowing cracks between the plates.
    for x, y in poisson(c, 7, 18):
        ln = int(c.rng.integers(4, 9))
        for i in range(ln):
            c.set(x + i, y + (i // 3), 'lv1' if i % 3 else 'lv2')
    return c


def black_sand(seed):
    c = Canvas('bs1', seed)
    for x, y in poisson(c, 6, 20):
        c.blob(x, y, 6, 'bs2', 0.5)
    for x, y in poisson(c, 30, 7):
        c.set(x, y, 'bs0')
        c.set(x + 1, y, 'bs3')
    return c


def palm_bark(seed):
    """Ringed palm trunk: stacked wedges."""
    c = Canvas('pt1', seed)
    for y in range(0, TILE, 6):
        c.hline(0, y, TILE, 'pt0')
        c.hline(0, y + 1, TILE, 'pt3')
        c.hline(0, y + 2, TILE, 'pt2')
        for x in range(int(c.rng.integers(0, 8)), TILE, 12):
            c.set(x, y + 3, 'pt0')
    return c


def palm_leaf(seed):
    """Frond: a dark rib with lit leaflets angled outwards."""
    c = Canvas('pl1', seed)
    for x in range(0, TILE, 16):
        c.vline(x + 7, 0, TILE, 'pl0')
        for y in range(0, TILE, 4):
            for i in range(1, 7):
                c.set(x + 7 - i, y + i // 2, 'pl2' if i < 4 else 'pl1')
                c.set(x + 7 + i, y + i // 2, 'pl3' if i < 3 else 'pl2')
    return c


def thatch(seed):
    c = Canvas('th1', seed)
    for row, y in enumerate(range(0, TILE, 8)):
        c.hline(0, y + 7, TILE, 'th0')
        for x in range(TILE):
            if (x + row * 3) % 4 == 0:
                c.vline(x, y, 6, 'th2')
            if (x + row * 5) % 9 == 0:
                c.vline(x, y + 1, 4, 'th3')
    return c


def bamboo(seed):
    c = Canvas('bm1', seed)
    for x in range(0, TILE, 8):
        c.vline(x, 0, TILE, 'bm0')
        c.vline(x + 2, 0, TILE, 'bm2')
        c.vline(x + 3, 0, TILE, 'bm3')
        off = int(c.rng.integers(0, 16))
        for y in range(off, TILE + off, 16):
            c.hline(x, y, 8, 'bm0')
            c.hline(x + 1, y + 1, 6, 'bm3')
    return c


def cinder(seed):
    c = Canvas('v2', seed)
    for x, y in poisson(c, 70, 4):
        key = ['v1', 'v3', 'x2', 'lv0'][int(c.rng.integers(0, 4)) if c.rng.random() < 0.97 else 3]
        c.rect(x, y, 2, 1, key)
        c.set(x, y - 1, 'v4' if key == 'v3' else key)
    return c


def obsidian(seed):
    c = Canvas('v0', seed)
    for x, y in poisson(c, 10, 14):
        w = int(c.rng.integers(6, 12))
        for i in range(w):
            c.set(x + i, y - i // 2, 'v3')
            c.set(x + i, y - i // 2 + 1, 'v2')
    for x, y in poisson(c, 6, 18):
        c.set(x, y, 'pb2')
    return c


# ---------------------------------------------------------------- third version
def crown(seed, ramp, r=4, n=24):
    """Canopy of round leaf clusters with lit tops (any four-tone ramp)."""
    d0, d1, d2, d3 = ramp
    c = Canvas(d1, seed)
    for x, y in poisson(c, n, 2 * r + 1):
        c.blob(x, y, r, d2, 0.8)
        c.blob(x - 1, y - 1, r / 2, d3, 0.8)
        c.set(x + 2, y + 3, d0)
        c.set(x + 3, y + 2, d0)
    return c


def birch_bark(seed):
    c = Canvas('white', seed)
    for x, y in poisson(c, 16, 10):
        w = int(c.rng.integers(3, 8))
        c.hline(x, y, w, 'r1')
        c.hline(x + 1, y + 1, w - 2, 'r3')
    for x in range(0, TILE, 16):
        c.vline(x, 0, TILE, 'whited')
    return c


def needles(seed, ramp):
    d0, d1, d2, d3 = ramp
    c = Canvas(d1, seed)
    for row, y in enumerate(range(2, TILE, 8)):
        for x in range(row % 2 * 4, TILE, 8):
            for i in range(4):
                c.set(x - i, y + i, d0)
                c.set(x + i, y + i, d0)
                c.set(x - i, y + i - 1, d3 if i < 2 else d2)
                c.set(x + i, y + i - 1, d3 if i < 2 else d2)
    return c


def truss_red(seed):
    """Painted red steel: plate seams every 16 px and rivet rows."""
    c = Canvas('red', seed)
    for v in range(0, TILE, 16):
        c.hline(0, v, TILE, 'e3')
    for v in range(0, TILE, 32):
        c.vline(v, 0, TILE, 'e3')
    for y in range(5, TILE, 16):
        for x in range(4, TILE, 8):
            c.set(x, y, 'redd')
            c.set(x, y - 1, 'e3')
    return c


def rope(seed):
    c = Canvas('th1', seed)
    for k in range(-TILE, TILE, 6):
        for i in range(TILE):
            c.set(k + i, i, 'th2')
            c.set(k + i + 1, i, 'th3')
            c.set(k + i + 3, i, 'th0')
    return c


def temple(seed):
    """Weathered temple masonry: big blocks, carved spiral glyphs, moss."""
    c = Canvas('x3', seed)
    for row, y in enumerate(range(0, TILE, 16)):
        c.hline(0, y, TILE, 'x1')
        c.hline(0, y + 1, TILE, 'x4')
        for x in range((row % 2) * 16, TILE, 32):
            c.vline(x, y, 16, 'x1')
            c.vline(x + 1, y + 1, 15, 'x4')
    for bx, by in ((8, 4), (40, 36)):
        for i in range(7):
            c.set(bx + i, by + 2, 'x1')
            c.set(bx + 6, by + 2 + i, 'x1')
        for i in range(5):
            c.set(bx + 1 + i, by + 8, 'x1')
        for i in range(4):
            c.set(bx + 1, by + 4 + i, 'x1')
        c.rect(bx + 3, by + 5, 2, 2, 'x1')
    for x, y in poisson(c, 5, 22):
        c.blob(x, y, 3, 'j2', 0.6)
        c.set(x - 1, y - 1, 'j3')
    return c


def crystal(seed):
    c = Canvas('rc1', seed)
    for x, y in poisson(c, 10, 14):
        for i in range(8):
            c.set(x + i // 2, y + i, 'rc2')
            c.set(x + i // 2 + 1, y + i, 'rc3' if i < 3 else 'rc2')
            c.set(x + i // 2 + 2, y + i, 'rc0')
    return c


FONT = {
    'H': ['101', '101', '111', '101', '101'], 'A': ['111', '101', '111', '101', '101'],
    'R': ['110', '101', '110', '101', '101'], 'B': ['110', '101', '110', '101', '110'],
    'O': ['111', '101', '101', '101', '111'], '2': ['111', '001', '111', '100', '111'],
    '-': ['000', '000', '111', '000', '000'],
}


def text(c, s, x, y, scale, key):
    for k, ch in enumerate(s):
        for r, bits in enumerate(FONT[ch]):
            for col, bit in enumerate(bits):
                if bit == '1':
                    c.rect(x + (k * 4 + col) * scale, y + r * scale, scale, scale, key)


def sign(seed, label, panel, ink, scale):
    c = Canvas(panel, seed)
    c.rect(0, 0, TILE, 3, 'white')
    c.rect(0, TILE - 3, TILE, 3, 'white')
    c.rect(0, 0, 3, TILE, 'white')
    c.rect(TILE - 3, 0, 3, TILE, 'white')
    w = (len(label) * 4 - 1) * scale
    text(c, label, (TILE - w) // 2, (TILE - 5 * scale) // 2, scale, ink)
    return c


def sign_fish(seed):
    """Fish restaurant emblem: white fish on a blue disc, white ground."""
    c = Canvas('white', seed)
    c.blob(32, 32, 30, 'blued')
    c.blob(32, 32, 27, 'blue')
    c.blob(28, 32, 13, 'white', 0.55)
    for i in range(10):
        c.vline(41 + i, 32 - i // 2 - 1, i + 2, 'white')
    c.rect(20, 30, 3, 3, 'ink')
    c.hline(14, 36, 20, 'whited')
    return c


def sail(seed):
    c = Canvas('white', seed)
    for y in range(0, TILE, 12):
        c.hline(0, y, TILE, 'whited')
    for x in range(0, TILE, 32):
        c.vline(x, 0, TILE, 'c4')
    return c


def checker(seed):
    c = Canvas('white', seed)
    for y in range(0, TILE, 8):
        for x in range(0, TILE, 8):
            if (x // 8 + y // 8) % 2:
                c.rect(x, y, 8, 8, 'ink')
    return c


def tank(seed):
    """Water tower tank: light blue plates, rivet bands."""
    c = Canvas('pb1', seed)
    for y in range(0, TILE, 16):
        c.hline(0, y, TILE, 'pb0')
        c.hline(0, y + 1, TILE, 'pb2')
    for x in range(0, TILE, 16):
        c.vline(x, 0, TILE, 'pb0')
    for y in range(6, TILE, 16):
        for x in range(4, TILE, 8):
            c.set(x, y, 'pb2')
    return c


# ---------------------------------------------------------------- M14 Moonlit Pass
def cedar(seed):
    """Sugi cedar foliage: layered drooping sprays, dark blue-green with
    moonlit tips (reads as dense conifer at night)."""
    c = Canvas('cd1', seed)
    for row, y in enumerate(range(0, TILE, 6)):
        for x in range((row % 2) * 5, TILE, 10):
            for i in range(5):
                c.set(x + i, y + i // 2, 'cd2')
                c.set(x - i, y + i // 2, 'cd2')
            c.set(x, y - 1, 'cd3')
            c.set(x + 1, y - 1, 'cd3')
            c.set(x, y + 3, 'cd0')
            c.set(x + 3, y + 3, 'cd0')
    return c


def cedar_bark(seed):
    """Fibrous red-brown cedar bark: long vertical strips."""
    c = Canvas('cb1b', seed)
    for x in range(0, TILE, 4):
        off = int(c.rng.integers(0, TILE))
        c.vline(x, off, 40, 'cb2b')
        c.vline(x + 1, off + 10, 22, 'cb3b')
        c.vline(x + 3, off + 20, 30, 'cb0b')
    return c


def window_lit(seed):
    """Shoji screen glowing from inside: warm paper in a dark timber grid."""
    c = Canvas('sj1', seed)
    c.rect(0, 0, 64, 64, 'tm1')
    c.rect(4, 4, 56, 52, 'sj1')
    for x in range(4, 60, 14):
        c.vline(x, 4, 52, 'tm2')
    for y in range(4, 56, 13):
        c.hline(4, y, 56, 'tm2')
    for x, y in poisson(c, 6, 18):
        c.blob(x, y, 4, 'sj2', 0.8)
    c.rect(20, 18, 20, 20, 'sj2')
    c.rect(26, 24, 8, 8, 'sj3')
    c.rect(0, 58, 64, 6, 'tm2')
    return c


def lantern(seed):
    """Red paper chochin lantern: ribs, gold bands and a glowing body."""
    c = Canvas('vm1', seed)
    for y in range(0, TILE, 6):
        c.hline(0, y, TILE, 'vm0')
        c.hline(0, y + 1, TILE, 'vm2')
    c.rect(0, 0, 64, 5, 'tm1')
    c.rect(0, 59, 64, 5, 'tm1')
    c.rect(0, 5, 64, 2, 'yellow')
    c.rect(0, 57, 64, 2, 'yellow')
    for x in range(10, 64, 32):
        c.rect(x, 22, 12, 4, 'ink')
        c.rect(x + 4, 18, 4, 18, 'ink')
        c.rect(x, 32, 12, 3, 'ink')
    return c


def timber(seed):
    """Charred-cedar (yakisugi) wall boards with pale battens."""
    c = Canvas('tm1', seed)
    for x in range(0, TILE, 16):
        c.vline(x, 0, TILE, 'tm0')
        c.vline(x + 1, 0, TILE, 'tm3')
    for x, y in poisson(c, 16, 10):
        c.vline(x, y, int(c.rng.integers(4, 12)), 'tm2')
    return c


def vending(seed):
    """Vending machine front: lit display rows of cans, coin panel."""
    c = Canvas('white', seed)
    c.rect(4, 4, 56, 34, 'sj3')
    colours = ['red', 'blue', 'yellow', 'cg2', 'vm2', 'cb2', 'cy2', 'red']
    for row in range(3):
        for k in range(8):
            c.rect(6 + k * 7, 7 + row * 10, 4, 7, colours[(k + row * 3) % len(colours)])
            c.set(6 + k * 7, 7 + row * 10, 'white')
    c.rect(4, 40, 40, 4, 'ink')
    c.rect(48, 40, 10, 16, 'm1')
    c.rect(51, 44, 4, 2, 'ink')
    c.rect(4, 50, 40, 10, 'm2')
    c.rect(8, 53, 32, 4, 'ink')
    return c


def lattice(seed):
    """Concrete crib retaining wall: a square lattice of beams filled with
    grass and stones, as on Japanese mountain road cuts."""
    c = Canvas('c1', seed)
    c.rect(0, 0, 64, 64, 'h1')
    for x, y in poisson(c, 18, 9):
        c.blob(x, y, 2, 'h2', 0.8)
    # Frames every 2 m (32 px), 25 cm beams.
    for v in range(0, TILE, 32):
        c.rect(0, v, TILE, 4, 'c1')
        c.rect(v, 0, 4, TILE, 'c1')
        c.hline(0, v, TILE, 'c2')
        c.vline(v, 0, TILE, 'c2')
        c.hline(0, v + 3, TILE, 'c0')
    return c


def vermilion(seed):
    """Lacquered vermilion (shrine gates, bridge rails): flat with grain."""
    c = Canvas('vm1', seed)
    for x, y in poisson(c, 14, 12):
        c.hline(x, y, int(c.rng.integers(6, 14)), 'vm2')
    for x, y in poisson(c, 8, 16):
        c.hline(x, y, 5, 'vm0')
    return c


def noren(seed):
    """Indigo shop curtain with a white wave crest, split into panels."""
    c = Canvas('ix1', seed)
    for x in range(0, TILE, 16):
        c.vline(x, 8, 56, 'ix0')
    c.rect(0, 0, 64, 6, 'ix0')
    for k in range(4):
        cx = 8 + k * 16
        for a in range(0, 360, 20):
            c.set(int(cx + 5 * _m.cos(_m.radians(a))), int(30 + 5 * _m.sin(_m.radians(a))), 'white')
        c.rect(cx - 1, 29, 3, 3, 'white')
    for x in range(0, TILE, 2):
        c.set(x, 63, 'ix2')
    return c


DRAW = {
    'grass': lambda s: grass(s), 'grass2': lambda s: grass(s, 'g1'), 'dirt': dirt, 'rock': rock,
    'asphalt': asphalt, 'snow': snow, 'water': water, 'bark': bark, 'foliage': foliage,
    'foliage2': lambda s: foliage(s, True), 'planks': planks, 'logs': logs,
    'roof_red': lambda s: shingles(s, ('e0', 'e1', 'e2', 'e3')),
    'roof_green': lambda s: shingles(s, ('n0', 'n1', 'n2', 'n3')),
    'metal_roof': corrugated, 'concrete': concrete, 'steel': steel, 'bridge': bridge,
    'kerb': kerb, 'gravel': gravel, 'window': window, 'door': door, 'band': band, 'hazard': hazard,
    'shrub': shrub, 'moss': lambda s: rock(s, True), 'sand': sand, 'foam': foam,
    'lining': lining, 'stone': stone,
    'white_wood': lambda s: planks(s, ('whited', 'white', 'white', 'c1')),
    'barn': lambda s: planks(s, ('e0', 'e2', 'e3', 'e0'), 16), 'lamp': lamp, 'paint': paint,
    'cliff': cliff, 'pump': pump,
    'cobble': cobble, 'brick': brick, 'plaster': plaster,
    'plaster_blue': lambda s: plaster(s, ('pb0', 'pb1', 'pb2', 'white')),
    'roof_tile': roof_tile, 'slate': lambda s: shingles(s, ('l0', 'l1', 'l2', 'l3')),
    'container_red': lambda s: container(s, ('cr0', 'cr1', 'cr2')),
    'container_blue': lambda s: container(s, ('cb0', 'cb1', 'cb2')),
    'container_yellow': lambda s: container(s, ('cy0', 'cy1', 'cy2')),
    'container_green': lambda s: container(s, ('cg0', 'cg1', 'cg2')),
    'hull': hull, 'lighthouse': lighthouse, 'leaf': leaf, 'awning': awning,
    'jungle': jungle, 'jungle2': lambda s: jungle(s, 'j1'), 'ash': ash, 'basalt': basalt,
    'basalt_top': lambda s: basalt(s, True), 'lava': lava, 'lava_crust': lava_crust, 'black_sand': black_sand,
    'palm_bark': palm_bark, 'palm_leaf': palm_leaf, 'thatch': thatch, 'bamboo': bamboo,
    'cinder': cinder, 'obsidian': obsidian,
    'birch_bark': birch_bark, 'leaf_autumn': lambda s: crown(s, ('au0', 'au1', 'au2', 'au3')),
    'blossom': lambda s: crown(s, ('bl0', 'bl1', 'bl2', 'bl3'), r=3, n=34),
    'olive': lambda s: crown(s, ('ol0', 'ol1', 'ol2', 'ol3'), r=3, n=30),
    'leaf_dark': lambda s: crown(s, ('j0', 'j1', 'j2', 'j3'), r=5, n=16),
    'flame': lambda s: crown(s, ('fl0', 'fl1', 'fl2', 'fl3'), r=3, n=34),
    'needle_blue': lambda s: needles(s, ('nb0', 'nb1', 'nb2', 'nb3')),
    'truss_red': truss_red, 'rope': rope, 'temple': temple, 'crystal': crystal,
    'sign_harbor': lambda s: sign(s, 'HARBOR', 'blue', 'white', 2),
    'sign_b2': lambda s: sign(s, 'B-2', 'l1', 'white', 4),
    'sign_fish': sign_fish, 'sail': sail, 'checker': checker, 'tank': tank,
    'cedar': cedar, 'cedar_bark': cedar_bark, 'window_lit': window_lit, 'lantern': lantern, 'timber': timber,
    'vending': vending, 'lattice': lattice, 'vermilion': vermilion, 'noren': noren,
    'dry_grass': lambda s: grass(s, 'th2'), 'granite': rock, 'coastal_rock': cliff, 'leaf_litter': dirt,
    'stone_wall': stone, 'asphalt_night': asphalt, 'moss_rock': lambda s: rock(s, moss=True), 'painted_metal': paint,
    'wood': planks, 'concrete_wall': concrete,
}


def tile_cell(name):
    i = TILES.index(name)
    return i % COLS, i // COLS


def build():
    """Returns (rgba uint8 array SIZE x SIZE x 4, top row first, metadata)."""
    atlas = np.zeros((SIZE, SIZE, 4), dtype=np.uint8)
    atlas[..., 3] = 255
    atlas[..., :3] = RGB['ink']
    mean = {}
    for i, name in enumerate(TILES):
        tile = DRAW[name](1000 + i).rgb()
        if name == 'barn':  # vertical boards
            tile = np.ascontiguousarray(np.transpose(tile, (1, 0, 2)))
        padded = np.pad(tile, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='wrap')
        col, row = tile_cell(name)
        atlas[row * CELL:(row + 1) * CELL, col * CELL:(col + 1) * CELL, :3] = padded
        m = tile.reshape(-1, 3).mean(axis=0)
        mean[name] = '#%02x%02x%02x' % tuple(int(round(v)) for v in m)
    meta = {
        'schemaVersion': 1,
        'image': 'pixel-atlas.png',
        'size': SIZE,
        'tile': TILE,
        'pad': PAD,
        'cell': CELL,
        'cols': COLS,
        'texelsPerMetre': TEXELS_PER_METRE,
        'tiles': {name: {'col': tile_cell(name)[0], 'row': tile_cell(name)[1], 'mean': mean[name]} for name in TILES},
        'palette': PALETTE,
    }
    return atlas, meta


if __name__ == '__main__':
    import sys
    from PIL import Image
    atlas, meta = build()
    out = sys.argv[1] if len(sys.argv) > 1 else 'public/assets/pixel-atlas.png'
    Image.fromarray(atlas, 'RGBA').save(out)
    with open(out.replace('.png', '.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print('atlas', out, len(TILES), 'tiles')
