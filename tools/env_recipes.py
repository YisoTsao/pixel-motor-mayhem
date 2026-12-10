"""Material recipes for the stylized environment library (ENV_ART_005).

One function per material family; tools/env_materials.py calls them with
the parameters in art/environment/materials/materials.json. A tile covers
4 m (the kit UV rule: 1 tile = 4 m), so at 512 px one metre is 128 px.
Each recipe returns (canvas, normal_strength, ao_radius, stylize_kwargs).
"""
import math
import numpy as np
from env_texlib import (F, Canvas, Rng, ramp, hex_rgb, smooth, value_noise, voronoi, blur, walk, poisson)

PX_PER_M = 128  # at 512 px per 4 m tile; recipes scale with n / 512


def S(n):
    return n / 512.0


def tint(canvas, rng, amount, cells=4, warm=None):
    """Low-frequency colour drift so repeated tiles do not look stamped."""
    v = value_noise(canvas.n, cells, rng, 3) - 0.5
    canvas.c *= (1 + amount * v)[..., None]
    if warm is not None:
        canvas.c += (v[..., None] * amount * 0.5) * (hex_rgb(warm) - 0.5)


# ------------------------------------------------------------------ ground


def grass(n, p, rng):
    k = S(n)
    cv = Canvas(n, hex_rgb(p['soil'][1]), 0.0, 0.95)
    soil = value_noise(n, 8, rng, 3)
    cv.c = ramp(p['soil'], soil)
    # under-layer: short dark clumps fill the soil
    blades = p['blades']
    count = int(p.get('density', 2600) * 2.2 * k * k)
    pts = sorted(((rng.u(0, n), rng.u(0, n)) for _ in range(count)), key=lambda q: q[1])
    patch = value_noise(n, 5, rng, 2)
    for (x, y) in pts:
        tall = 0.75 + 0.6 * patch[int(y) % n, int(x) % n]
        blades_here = rng.i(3, 7)
        base_ang = -math.pi / 2 + rng.u(-0.5, 0.5)
        shade = rng.u(0, 1)
        cols = blades if shade > 0.25 else p.get('blades_dark', blades)
        for b in range(blades_here):
            ang = base_ang + rng.u(-1.1, 1.1)
            ln = rng.u(*p.get('length', (9, 20))) * k * tall
            cv.blade(x + rng.u(-2, 2) * k, y, ang, ln, rng.u(3.0, 4.6) * k, cols, 0.25 + 0.1 * rng.u(), 0.6 + 0.4 * rng.u(),
                     curve=rng.u(-0.25, 0.25))
    for spec in p.get('flowers', []):
        col, count = spec
        for _ in range(int(count * k * k)):
            x, y = rng.u(0, n), rng.u(0, n)
            r = rng.u(2.2, 3.4) * k
            for a in range(5):
                ang = a * 2 * math.pi / 5 + rng.u(0, 0.4)
                cv.pebble(x + math.cos(ang) * r, y + math.sin(ang) * r, r * 0.85, r * 0.6, ang, hex_rgb(col) * 0.75, hex_rgb(col), 0.85, 1.0, 0.6)
            cv.pebble(x, y, r * 0.55, r * 0.55, 0, hex_rgb('#c98e1c'), hex_rgb('#f2c94a'), 0.95, 1.05, 0.6)
    for _ in range(int(p.get('clover', 0) * k * k)):
        x, y = rng.u(0, n), rng.u(0, n)
        r = rng.u(3, 4.5) * k
        for a in range(3):
            ang = a * 2 * math.pi / 3 + rng.u(0, 1)
            cv.leaf(x + math.cos(ang) * r * 0.9, y + math.sin(ang) * r * 0.9, ang, r * 2.0, r * 1.7, p['clover_cols'], 0.7, 0.95)
    tint(cv, rng, p.get('drift', 0.16), 3)
    return cv, 3.2, int(6 * k), dict(edge=0.25, cavity=0.7)


def dirt(n, p, rng):
    k = S(n)
    cv = Canvas(n, hex_rgb(p['colors'][1]), 0.2, 0.95)
    base = value_noise(n, 6, rng, 4)
    cv.c = ramp(p['colors'][:3], base)
    cv.h = 0.15 + 0.25 * base
    damp = smooth(0.5, 0.8, value_noise(n, 5, rng, 2))
    cv.c *= (1 - 0.18 * damp)[..., None]
    for (x, y) in poisson(n, int(p.get('clods', 260) * k * k), 9 * k, rng):
        r = rng.u(*p.get('clod_r', (4, 11))) * k
        base = hex_rgb(p['colors'][1]) * rng.u(0.9, 1.05)
        lo = base * 0.85
        hi = hex_rgb(p['colors'][2]) * rng.u(0.95, 1.05)
        for lobe in range(rng.i(1, 4)):
            a = rng.u(0, 6.3)
            cv.pebble(x + math.cos(a) * r * 0.5, y + math.sin(a) * r * 0.5, r * rng.u(0.6, 1.0), r * rng.u(0.4, 0.8), rng.u(0, 6.3),
                      lo, hi, 0.25, 0.45 + 0.15 * rng.u(), 0.95, only_above=True)
    for _ in range(int(p.get('pebbles', 90) * k * k)):
        r = rng.u(2, 4.5) * k
        g = rng.u(0.45, 0.75)
        cv.pebble(rng.u(0, n), rng.u(0, n), r, r * 0.8, rng.u(0, 6.3), np.array([g * 0.55] * 3, F) + 0.05, np.array([g] * 3, F), 0.4, 0.8, 0.7, True)
    for _ in range(int(p.get('cracks', 6) * k)):
        cv.line(walk(rng, rng.u(0, n), rng.u(0, n), 8, 9 * k, rng.u(0, 6.3), 0.8), 1.4 * k, 0.12, darken=0.6)
    for _ in range(int(p.get('tufts', 14) * k * k)):
        x, y = rng.u(0, n), rng.u(0, n)
        for b in range(6):
            cv.blade(x, y, -math.pi / 2 + rng.u(-1.2, 1.2), rng.u(6, 12) * k, 2.4 * k, p.get('tuft_cols', ['#3f6a2a', '#7fae4a']), 0.5, 0.8)
    tint(cv, rng, 0.12, 3)
    return cv, 3.0, int(8 * k), dict(edge=0.3, cavity=0.7)


def gravel(n, p, rng):
    k = S(n)
    cv = Canvas(n, hex_rgb(p['fill']), 0.05, 0.9)
    cols = p['stones']
    pts = poisson(n, int(p.get('count', 1400) * k * k), p.get('spacing', 9) * k, rng)
    for (x, y) in pts:
        r = rng.u(*p.get('radius', (2.5, 8.0))) * k
        base = hex_rgb(rng.pick(cols)) * rng.u(0.88, 1.06)
        cv.pebble(x, y, r, r * rng.u(0.55, 1.0), rng.u(0, 6.3), base * 0.74, np.minimum(base * 1.06, 1), 0.2, 0.5 + 0.3 * rng.u(), 0.75, True)
    tint(cv, rng, 0.1, 3)
    return cv, 3.4, int(6 * k), dict(edge=0.4, cavity=0.8)


def sand(n, p, rng):
    k = S(n)
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    warp = value_noise(n, 3, rng, 2) * 2 * math.pi
    freq = p.get('ripples', 9)
    ph = (yy / n + 0.06 * np.sin(2 * math.pi * xx / n + warp)) * freq * 2 * math.pi
    rip = 0.5 + 0.5 * np.sin(ph) ** 3
    grain = value_noise(n, 64, rng, 1)
    cv = Canvas(n, hex_rgb(p['colors'][1]), 0, 0.95)
    cv.h = 0.3 * rip + 0.05 * grain
    cv.c = ramp(p['colors'], 0.25 + 0.55 * rip + 0.15 * (grain - 0.5))
    for _ in range(int(p.get('shells', 4) * k * k)):
        x, y, r = rng.u(0, n), rng.u(0, n), rng.u(4, 7) * k
        cv.pebble(x, y, r, r * 0.8, rng.u(0, 6.3), hex_rgb('#c9a98a'), hex_rgb('#fbeee0'), 0.4, 0.75, 0.6)
    for _ in range(int(p.get('pebbles', 20) * k * k)):
        r = rng.u(2.5, 4.5) * k
        cv.pebble(rng.u(0, n), rng.u(0, n), r, r * 0.8, rng.u(0, 6.3), hex_rgb(p['colors'][0]) * 0.8, hex_rgb(p['colors'][2]), 0.3, 0.6, 0.8, True)
    tint(cv, rng, 0.1, 3)
    return cv, 2.2, int(6 * k), dict(edge=0.2, cavity=0.5)


def snow(n, p, rng):
    k = S(n)
    cv = Canvas(n, hex_rgb(p['colors'][2]), 0.3, 0.6)
    base = value_noise(n, 5, rng, 3)
    cv.c = ramp(p['colors'], 0.35 + 0.5 * base)
    cv.h = 0.3 + 0.2 * base
    for (x, y) in poisson(n, int(140 * k * k), 14 * k, rng):
        r = rng.u(8, 18) * k
        cv.pebble(x, y, r, r * rng.u(0.5, 0.9), rng.u(0, 6.3), hex_rgb(p['colors'][1]), hex_rgb(p['colors'][3]), 0.35, 0.6, 0.55, True)
    tint(cv, rng, 0.06, 3)
    return cv, 1.6, int(10 * k), dict(edge=0.15, cavity=0.6)


def leaf_litter(n, p, rng):
    k = S(n)
    cv, _, _, _ = dirt(n, dict(colors=p['soil'], clods=120, pebbles=30, cracks=0, tufts=0), rng)
    for _ in range(int(p.get('count', 900) * k * k)):
        x, y = rng.u(0, n), rng.u(0, n)
        cols = rng.pick(p['leaves'])
        ln = rng.u(18, 30) * k
        cv.leaf(x, y, rng.u(0, 6.3), ln, ln * rng.u(0.45, 0.7), cols, 0.5 + 0.2 * rng.u(), 0.75 + 0.2 * rng.u(), rib=0.2, rough=0.8)
    for _ in range(int(p.get('needles', 300) * k * k)):
        x, y = rng.u(0, n), rng.u(0, n)
        cv.blade(x, y, rng.u(0, 6.3), rng.u(8, 14) * k, 1.6 * k, p.get('needle_cols', ['#5a3a20', '#8a6038']), 0.45, 0.55)
    tint(cv, rng, 0.12, 3)
    return cv, 3.0, int(8 * k), dict(edge=0.3, cavity=0.7)


def moss(n, p, rng):
    k = S(n)
    cv = Canvas(n, hex_rgb(p['colors'][0]), 0.1, 0.95)
    for (x, y) in poisson(n, int(700 * k * k), 7 * k, rng):
        r = rng.u(5, 12) * k
        cv.pebble(x, y, r, r * rng.u(0.7, 1.0), rng.u(0, 6.3), hex_rgb(p['colors'][1]), hex_rgb(p['colors'][3]), 0.2, 0.55 + 0.35 * rng.u(), 0.95, True)
    for _ in range(int(2500 * k * k)):
        x, y = rng.u(0, n), rng.u(0, n)
        cv.pebble(x, y, 1.6 * k, 1.6 * k, 0, hex_rgb(p['colors'][2]), hex_rgb(p['colors'][4]), 0.6, 0.95, 0.95, True)
    tint(cv, rng, 0.15, 3)
    return cv, 2.8, int(8 * k), dict(edge=0.35, cavity=0.7)


# ------------------------------------------------------------------ paving


def asphalt(n, p, rng):
    k = S(n)
    cv = Canvas(n, hex_rgb(p['colors'][1]), 0.3, 0.88)
    base = value_noise(n, 10, rng, 3)
    cv.c = ramp(p['colors'][:3], 0.3 + 0.5 * base)
    # aggregate: small exposed stones, a few lighter
    binder = cv.c.copy()
    for (x, y) in poisson(n, int(p.get('aggregate', 4200) * k * k), 4.2 * k, rng):
        r = rng.u(1.4, 3.2) * k
        g = hex_rgb(rng.pick(p['stones']))
        b = binder[int(y) % n, int(x) % n]
        mix = rng.u(0.25, 0.7)
        hi = b * (1 - mix) + g * mix
        cv.pebble(x, y, r, r * rng.u(0.6, 1), rng.u(0, 6.3), b * 0.85, hi, 0.3, 0.42 + 0.12 * rng.u(), 0.8, True)
    grain = value_noise(n, 128, rng)
    cv.c *= (0.94 + 0.12 * grain)[..., None]
    cv.h += 0.04 * grain
    # sealed repairs: darker, smoother, soft-edged blobs
    seal = smooth(0.66, 0.74, value_noise(n, 5, rng, 2)) * p.get('patches', 2) / 2
    cv.c *= (1 - 0.2 * np.clip(seal, 0, 1))[..., None]
    cv.r -= 0.2 * np.clip(seal, 0, 1)
    for _ in range(int(p.get('cracks', 5) * k)):
        pts = walk(rng, rng.u(0, n), rng.u(0, n), rng.i(6, 14), 11 * k, rng.u(0, 6.3), 0.9)
        cv.line(pts, 1.5 * k, 0.25, col=hex_rgb(p['colors'][0]) * 0.8)
        for q in pts[2::4]:
            cv.line(walk(rng, q[0], q[1], 3, 7 * k, rng.u(0, 6.3), 1.0), 1.0 * k, 0.15, col=hex_rgb(p['colors'][0]))
    tint(cv, rng, p.get('drift', 0.1), 3)
    return cv, 2.6, int(5 * k), dict(edge=0.35, cavity=0.6)


def concrete(n, p, rng):
    k = S(n)
    cv = Canvas(n, hex_rgb(p['colors'][1]), 0.5, 0.85)
    base = value_noise(n, 6, rng, 4)
    cv.c = ramp(p['colors'], 0.3 + 0.45 * base)
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    seam = int(p.get('seam_m', 2) * PX_PER_M * k)
    if seam > 0:
        for axis in (xx, yy):
            d = np.abs(((axis + seam / 2) % seam) - seam / 2)
            groove = np.clip(1 - d / (2.2 * k), 0, 1)
            cv.h -= 0.25 * groove
            cv.c *= (1 - 0.35 * groove)[..., None]
    for _ in range(int(p.get('pits', 300) * k * k)):
        x, y, r = rng.u(0, n), rng.u(0, n), rng.u(1, 3) * k
        cv.pebble(x, y, r, r, 0, hex_rgb(p['colors'][0]) * 0.8, hex_rgb(p['colors'][0]), 0.5, 0.35, 0.9)
    for _ in range(int(p.get('chips', 10) * k)):
        x, y = rng.u(0, n), rng.u(0, n)
        r = rng.u(10, 24) * k
        cv.pebble(x, y, r, r * 0.6, rng.u(0, 6.3), hex_rgb(p['colors'][0]), hex_rgb(p['colors'][1]), 0.5, 0.42, 0.9)
    stains = value_noise(n, 3, rng, 2)
    cv.c *= (1 - 0.14 * smooth(0.55, 0.85, stains))[..., None]
    for _ in range(int(p.get('cracks', 3) * k)):
        cv.line(walk(rng, rng.u(0, n), rng.u(0, n), 10, 9 * k, rng.u(0, 6.3), 0.7), 1.1 * k, 0.18, darken=0.55)
    return cv, 2.4, int(6 * k), dict(edge=0.4, cavity=0.6)


def _cell_colors(cid, cols, rng, jitter=0.12):
    ncell = int(cid.max()) + 1
    pick = np.array([hex_rgb(cols[rng.i(0, len(cols))]) * rng.u(1 - jitter, 1 + jitter) for _ in range(ncell)], F)
    return pick[cid]


def cobble(n, p, rng):
    k = S(n)
    cells = p.get('cells', 16)
    f1, f2, cid, vx, vy = voronoi(n, cells, rng, 0.75)
    edge = (f2 - f1)
    mortar = p.get('mortar_px', 3.2) * k
    stone = smooth(mortar, mortar + 7 * k, edge)
    rr = n / cells * 0.55
    dome = np.sqrt(np.clip(1 - (f1 / rr) ** 2, 0, 1))
    cv = Canvas(n, hex_rgb(p['mortar']), 0, 0.9)
    col = _cell_colors(cid, p['stones'], rng)
    lit = np.clip(0.55 + 0.45 * (vx * 0.6 + vy * 0.8) / rr, 0.3, 1.25)
    col = col * (0.82 + 0.3 * lit)[..., None]
    cv.h = 0.15 + 0.85 * stone * (0.55 + 0.45 * dome)
    cv.c = hex_rgb(p['mortar']) * (1 - stone[..., None]) + col * stone[..., None]
    if p.get('moss'):
        m = smooth(0.4, 0.75, value_noise(n, 5, rng, 2)) * (1 - stone)
        cv.c = cv.c * (1 - m[..., None]) + ramp(p['moss'], value_noise(n, 40, rng))[..., :] * m[..., None]
    grain = value_noise(n, 48, rng)
    cv.c *= (0.92 + 0.16 * grain)[..., None]
    tint(cv, rng, 0.08, 3)
    return cv, 4.0, int(8 * k), dict(edge=0.45, cavity=0.6)


def _rows_of_blocks(n, rng, rows, widths, gap, rand_h=0.0):
    """rand_h > 0 varies the row heights (dry-stone walls)."""
    """Running-bond layout: returns per-pixel block id, local (u, v) in block, block size."""
    bid = np.zeros((n, n), int)
    du = np.zeros((n, n), F)
    dv = np.zeros((n, n), F)
    bw = np.zeros((n, n), F)
    bh = np.zeros((n, n), F)
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    hs = np.array([1 + rand_h * rng.u(-1, 1) for _ in range(rows)])
    bounds = np.concatenate([[0], np.cumsum(hs / hs.sum() * n)])
    ident = 0
    for r in range(rows):
        y0 = bounds[r]
        y1 = bounds[r + 1]
        row_h = y1 - y0
        x = rng.u(0, n)
        edges = []
        total = 0.0
        while total < n - widths[0] * 0.5:
            w = rng.u(*widths)
            edges.append(w)
            total += w
        scale = n / total
        edges = [e * scale for e in edges]
        start = x
        for w in edges:
            ident += 1
            sel_rows = (yy >= y0) & (yy < y1)
            u = (xx - start) % n
            in_block = sel_rows & (u < w)
            bid[in_block] = ident
            du[in_block] = u[in_block]
            dv[in_block] = (yy - y0)[in_block]
            bw[in_block] = w
            bh[in_block] = row_h
            start += w
    return bid, du, dv, bw, bh


def _rounded_block(du, dv, bw, bh, gap, radius):
    """Signed distance inside a rounded rectangle (px from the mortar edge)."""
    hx = bw / 2 - gap / 2
    hy = bh / 2 - gap / 2
    qx = np.abs(du - bw / 2) - (hx - radius)
    qy = np.abs(dv - bh / 2) - (hy - radius)
    outside = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2) + np.minimum(np.maximum(qx, qy), 0) - radius
    return -outside


def brick(n, p, rng):
    k = S(n)
    rows = p.get('rows', 24)
    bid, du, dv, bw, bh = _rows_of_blocks(n, rng, rows, (p.get('w_min', 44) * k, p.get('w_max', 54) * k), 0)
    inner = _rounded_block(du, dv, bw, bh, p.get('gap', 4) * k, 2.5 * k)
    chip = value_noise(n, 24, rng, 2)
    inner = inner - 2.2 * k * smooth(0.62, 0.9, chip)
    body = smooth(0, 3.5 * k, inner)
    ids = int(bid.max()) + 1
    cols = np.array([hex_rgb(rng.pick(p['bricks'])) * rng.u(0.88, 1.1) for _ in range(ids)], F)
    col = cols[bid] * (0.9 + 0.12 * value_noise(n, 32, rng))[..., None]
    shade = np.clip(1 - dv / bh, 0, 1)  # top of each brick catches light
    col *= (0.9 + 0.18 * shade)[..., None]
    cv = Canvas(n, hex_rgb(p['mortar']), 0, 0.9)
    cv.h = 0.1 + 0.8 * body * (0.85 + 0.15 * smooth(0, 10 * k, inner))
    mortar = ramp(p.get('mortar_ramp', [p['mortar'], p['mortar']]), value_noise(n, 30, rng))
    cv.c = mortar * (1 - body[..., None]) + col * body[..., None]
    if p.get('moss'):
        m = smooth(0.62, 0.8, value_noise(n, 4, rng, 2)) * (1 - body * 0.7)
        cv.c = cv.c * (1 - m[..., None]) + hex_rgb(p['moss']) * m[..., None]
    tint(cv, rng, 0.06, 3)
    return cv, 3.6, int(6 * k), dict(edge=0.45, cavity=0.6)


def stonewall(n, p, rng):
    k = S(n)
    rows = p.get('rows', 8)
    bid, du, dv, bw, bh = _rows_of_blocks(n, rng, rows, (p.get('w_min', 60) * k, p.get('w_max', 120) * k), 0, p.get('row_var', 0.35))
    gap = p.get('gap', 4) * k
    inner = _rounded_block(du, dv, bw, bh, gap, p.get('round', 12) * k)
    wob = value_noise(n, 14, rng, 2)
    inner = inner + (wob - 0.5) * 8 * k
    body = smooth(0, 5 * k, inner)
    pillow = blur(smooth(0, p.get('pillow', 26) * k, inner), max(1, int(5 * k)))
    ids = int(bid.max()) + 1
    cols = np.array([hex_rgb(rng.pick(p['stones'])) * rng.u(0.86, 1.1) for _ in range(ids)], F)
    grain = value_noise(n, 40, rng)
    speck = (value_noise(n, 128, rng) > 0.72).astype(F)
    col = cols[bid] * (0.88 + 0.16 * grain - 0.08 * speck)[..., None]
    col *= (0.88 + 0.22 * np.clip(1 - dv / bh, 0, 1) * pillow)[..., None]
    cv = Canvas(n, hex_rgb(p['mortar']), 0, 0.9)
    cv.h = 0.05 + 0.9 * body * (0.45 + 0.55 * pillow) + 0.04 * grain
    cv.c = hex_rgb(p['mortar']) * (1 - body[..., None]) + col * body[..., None]
    if p.get('moss'):
        # moss creeps along the joints and the tops of stones, in patches
        yy = np.mgrid[0:n, 0:n][0].astype(F)
        joint = 1 - smooth(0, 10 * k, inner)
        top = smooth(0.7, 1.0, 1 - dv / bh) * smooth(0, 14 * k, inner)
        m = smooth(0.58, 0.8, value_noise(n, 5, rng, 3)) * np.clip(0.75 * joint + 0.6 * top, 0, 1)
        mc = ramp(p['moss'], value_noise(n, 48, rng))
        cv.c = cv.c * (1 - 0.85 * m[..., None]) + mc * 0.85 * m[..., None]
        cv.h += 0.05 * m
    tint(cv, rng, 0.06, 3)
    return cv, 4.2, int(10 * k), dict(edge=0.5, cavity=0.7)


def plaster(n, p, rng):
    k = S(n)
    cv = Canvas(n, hex_rgb(p['colors'][1]), 0.6, 0.9)
    base = value_noise(n, 8, rng, 3)
    cv.c = ramp(p['colors'], 0.4 + 0.4 * base)
    trowel = value_noise(n, 12, rng, 2)
    cv.h = 0.6 + 0.06 * trowel
    # flaked patches expose brick / stone underneath
    under = brick(n, dict(rows=24, bricks=p.get('under', ['#a4553a', '#b8653f', '#8e4a33']), mortar='#b8a990', gap=4), Rng(rng.i(0, 1 << 30)))[0]
    flakes = value_noise(n, 6, rng, 3)
    hole = smooth(p.get('flake', 0.72), p.get('flake', 0.72) + 0.03, flakes)
    rim = smooth(p.get('flake', 0.72) - 0.05, p.get('flake', 0.72), flakes) - hole
    cv.c = cv.c * (1 - hole[..., None]) + under.c * hole[..., None]
    cv.c *= (1 - 0.25 * rim)[..., None]
    cv.h = cv.h * (1 - hole) + (0.2 + 0.3 * under.h) * hole
    if p.get('band'):
        yy = np.mgrid[0:n, 0:n][0].astype(F)
        b = (yy > n * (1 - p['band'][1])).astype(F) * (1 - hole)
        cv.c = cv.c * (1 - b[..., None]) + hex_rgb(p['band'][0]) * (0.92 + 0.1 * base)[..., None] * b[..., None]
    stains = smooth(0.55, 0.9, value_noise(n, 3, rng, 2))
    cv.c *= (1 - 0.1 * stains)[..., None]
    return cv, 3.0, int(6 * k), dict(edge=0.35, cavity=0.6)


# ------------------------------------------------------------------ wood / roofs / metal


def planks(n, p, rng):
    k = S(n)
    count = p.get('count', 20)
    w = n / count
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    idx = np.floor(xx / w).astype(int)
    u = xx - idx * w
    offs = rng.u(0, n, count)
    lens = rng.u(*p.get('length', (0.6, 1.2)), count) * n
    v = (yy + offs[idx]) % lens[idx]
    seg = np.floor((yy + offs[idx]) / lens[idx]).astype(int)
    gap = p.get('gap', 2.5) * k
    edge_u = np.minimum(u, w - u)
    edge_v = np.minimum(v, lens[idx] - v)
    inner = np.minimum(edge_u, edge_v * 1.0)
    body = smooth(gap * 0.5, gap + 2.5 * k, inner)
    warp = value_noise(n, 8, rng, 2)
    grain = np.sin((u / w * 3.0 + warp * 1.2 + idx * 1.7) * math.pi * 2 * p.get('grain', 1.6))
    grain = 0.5 + 0.5 * grain
    knots = value_noise(n, 20, rng) > 0.86
    cols = p['colors']
    tone = (rng.u(0, 1, count * 8).reshape(count, 8))[idx, seg % 8]
    col = ramp(cols, 0.25 + 0.35 * tone + 0.25 * grain - 0.25 * knots)
    cv = Canvas(n, hex_rgb(cols[0]), 0, 0.85)
    cv.h = 0.1 + 0.8 * body * (0.9 + 0.1 * grain)
    cv.c = hex_rgb(cols[0]) * 0.6 * (1 - body[..., None]) + col * body[..., None]
    if p.get('nails', True):
        for i in range(count):
            for (y0, L) in ((offs[i], lens[i]),):
                pass
        for _ in range(int(count * 3)):
            i = rng.i(0, count)
            cx = i * w + w / 2 + rng.u(-0.2, 0.2) * w
            cy = rng.u(0, n)
            vv = (cy + offs[i]) % lens[i]
            cy = cy - vv + 6 * k  # near the plank end
            for dx in (-w * 0.25, w * 0.25):
                cv.pebble(cx + dx, cy, 2.2 * k, 2.2 * k, 0, hex_rgb('#3c3a3a'), hex_rgb('#a6a39c'), 0.9, 1.0, 0.4)
    if p.get('horizontal'):
        cv.h, cv.c, cv.r = cv.h.T.copy(), np.transpose(cv.c, (1, 0, 2)).copy(), cv.r.T.copy()
    tint(cv, rng, 0.08, 3)
    return cv, 3.4, int(6 * k), dict(edge=0.4, cavity=0.6)


def rooftile(n, p, rng):
    """Barrel (mission) tiles in overlapping rows (ENV_ART_005 roof tile)."""
    k = S(n)
    cols_n = p.get('columns', 14)
    rows_n = p.get('rows', 12)
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    cw, rh = n / cols_n, n / rows_n
    r = np.floor(yy / rh).astype(int)
    shift = (r % 2) * 0  # barrel tiles align in columns
    u = ((xx + shift) % cw) / cw
    v = (yy % rh) / rh
    barrel = np.sin(np.pi * u) ** 0.8
    lip = smooth(0.0, 0.2, v) * (1 - smooth(0.85, 1.0, v) * 0.6)
    shadow = smooth(0.0, 0.18, v)
    ids = r * cols_n + np.floor((xx + shift) / cw).astype(int)
    tone = rng.u(0, 1, int(ids.max()) + 1)[ids]
    col = ramp(p['colors'], 0.2 + 0.45 * barrel + 0.25 * tone)
    col *= (0.6 + 0.4 * shadow)[..., None]
    col *= (1 + 0.15 * smooth(0.8, 1.0, v) * barrel)[..., None]
    cv = Canvas(n, hex_rgb(p['colors'][0]), 0, 0.75)
    cv.h = 0.15 + 0.55 * barrel * lip + 0.3 * v
    cv.c = col
    if p.get('moss'):
        m = smooth(0.66, 0.85, value_noise(n, 6, rng, 3)) * (1 - barrel * 0.5)
        cv.c = cv.c * (1 - m[..., None]) + hex_rgb(p['moss']) * m[..., None]
    tint(cv, rng, 0.08, 3)
    return cv, 3.6, int(8 * k), dict(edge=0.4, cavity=0.6)


def shingles(n, p, rng):
    k = S(n)
    rows = p.get('rows', 16)
    bid, du, dv, bw, bh = _rows_of_blocks(n, rng, rows, (p.get('w_min', 28) * k, p.get('w_max', 46) * k), 0)
    inner = _rounded_block(du, dv, bw, bh, p.get('gap', 3) * k, p.get('round', 4) * k)
    body = smooth(0, 3 * k, inner)
    ids = int(bid.max()) + 1
    tones = rng.u(0, 1, ids)
    slope = dv / bh  # each shingle thickens toward its lower edge
    col = ramp(p['colors'], 0.25 + 0.35 * tones[bid] + 0.3 * slope)
    cv = Canvas(n, hex_rgb(p['colors'][0]), 0, 0.8)
    cv.h = 0.15 + 0.6 * body * (0.4 + 0.6 * slope)
    cv.c = hex_rgb(p['colors'][0]) * 0.55 * (1 - body[..., None]) + col * body[..., None]
    if p.get('moss'):
        m = smooth(0.66, 0.85, value_noise(n, 6, rng, 3))
        cv.c = cv.c * (1 - m[..., None]) + hex_rgb(p['moss']) * m[..., None]
    tint(cv, rng, 0.08, 3)
    return cv, 3.0, int(6 * k), dict(edge=0.4, cavity=0.6)


def corrugated(n, p, rng):
    k = S(n)
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    ribs = p.get('ribs', 40)
    prof = 0.5 + 0.5 * np.sin(xx / n * ribs * 2 * math.pi)
    col = ramp(p['colors'], 0.3 + 0.5 * prof)
    cv = Canvas(n, hex_rgb(p['colors'][1]), 0, 0.5)
    cv.h = 0.2 + 0.6 * prof
    cv.c = col
    panel = p.get('panel_m', 1.0) * PX_PER_M * k
    seam = np.abs(((yy + panel / 2) % panel) - panel / 2) < 1.5 * k
    cv.c[seam] *= 0.6
    rust = smooth(0.62, 0.82, value_noise(n, 8, rng, 3)) * (0.4 + 0.6 * smooth(0.3, 1.0, yy / n))
    streak = value_noise(n, 30, rng) * smooth(0.5, 1.0, value_noise(n, 4, rng))
    rr = np.clip(rust + 0.35 * streak * smooth(0.6, 0.9, value_noise(n, 3, rng)), 0, 1)
    cv.c = cv.c * (1 - rr[..., None]) + ramp(p.get('rust', ['#6a3a22', '#a0582c']), prof)[..., :] * rr[..., None]
    cv.r = 0.45 + 0.45 * rr
    return cv, 3.0, int(4 * k), dict(edge=0.3, cavity=0.5)


def metal(n, p, rng):
    """Painted metal panels: seams, rivets, chipped edges (PaintedMetal)."""
    k = S(n)
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    pw = p.get('panel_m', 1.0) * PX_PER_M * k
    ph = p.get('panel_h_m', 2.0) * PX_PER_M * k
    u, v = xx % pw, yy % ph
    edge = np.minimum(np.minimum(u, pw - u), np.minimum(v, ph - v))
    body = smooth(1.5 * k, 5 * k, edge)
    cv = Canvas(n, hex_rgb(p['paint'][1]), 0.5, 0.45)
    base = value_noise(n, 8, rng, 3)
    cv.c = ramp(p['paint'], 0.35 + 0.35 * base)
    cv.h = 0.3 + 0.4 * body
    cv.c *= (0.7 + 0.3 * body)[..., None]
    for gx in np.arange(0, n, pw):
        for gy in np.arange(0, n, ph):
            for t in np.linspace(0.15, 0.85, 4):
                for (rx, ry) in ((gx + 7 * k, gy + t * ph), (gx + t * pw, gy + 7 * k)):
                    cv.pebble(rx, ry, 2.6 * k, 2.6 * k, 0, hex_rgb(p['paint'][0]), hex_rgb(p['paint'][2]), 0.7, 0.85, 0.4)
    chips = smooth(0.7, 0.74, value_noise(n, 16, rng, 3)) * (1 - body * 0.6)
    bare = ramp(p.get('bare', ['#5a5f66', '#9aa2aa']), value_noise(n, 64, rng))
    cv.c = cv.c * (1 - chips[..., None]) + bare * chips[..., None]
    cv.h -= 0.08 * chips
    cv.r = 0.45 + 0.25 * chips
    return cv, 2.6, int(4 * k), dict(edge=0.45, cavity=0.5)


# ------------------------------------------------------------------ rock


def rock(n, p, rng):
    """Faceted stylized rock: Voronoi chunks with planar tilted faces."""
    k = S(n)
    cells = p.get('cells', 7)
    stretch = tuple(p.get('stretch', (1.0, 1.0)))
    f1, f2, cid, vx, vy = voronoi(n, cells, rng, 0.9, stretch)
    ncell = cells * cells if isinstance(cells, int) else cells[0] * cells[1]
    tilt = rng.u(-1, 1, (ncell, 2)).astype(F)
    lift = rng.u(0, 1, ncell).astype(F)
    rr = n / (cells if isinstance(cells, int) else max(cells)) * 0.7
    facet = lift[cid] * 0.35 + 0.35 * (tilt[cid, 0] * vx + tilt[cid, 1] * vy) / rr
    edge = f2 - f1
    crack = 1 - smooth(1.5 * k, p.get('crack_px', 5) * k, edge)
    # second, smaller facet level for chiselled detail
    g1, g2, gid, wx, wy = voronoi(n, (cells if isinstance(cells, int) else max(cells)) * 3, rng, 0.9)
    gt = rng.u(-1, 1, (int(gid.max()) + 1, 2)).astype(F)
    sub = blur(0.08 * (gt[gid, 0] * wx + gt[gid, 1] * wy) / (rr / 3), max(1, int(3 * k)))
    subcrack = 1 - smooth(0.6 * k, 2.4 * k, g2 - g1)
    h = 0.45 + facet + sub - 0.4 * crack + 0.03 * value_noise(n, 24, rng, 2)
    if p.get('strata'):
        yy = np.mgrid[0:n, 0:n][0].astype(F)
        warp = value_noise(n, 4, rng, 2)
        band = np.sin((yy / n + 0.15 * warp) * p['strata'] * 2 * math.pi)
        h += 0.16 * np.round(band * 2) / 2
    h = (h - h.min()) / (h.max() - h.min() + 1e-6)
    tone = rng.u(0, 1, ncell)[cid]
    slope_light = np.clip(0.5 - 0.5 * (tilt[cid, 0] * 0.6 + tilt[cid, 1] * 0.8), 0, 1)
    col = ramp(p['colors'], 0.15 + 0.45 * h + 0.2 * tone + 0.2 * slope_light)
    if p.get('strata'):
        col = col * (1 - 0.18 * (0.5 + 0.5 * band))[..., None] + ramp(p.get('strata_cols', p['colors']), 0.5 + 0.5 * band) * 0.18 * (0.5 + 0.5 * band)[..., None]
    if p.get('speckle'):
        sp = value_noise(n, 160, rng)
        col *= (1 - 0.22 * (sp > 0.7) + 0.15 * (sp < 0.22))[..., None]
    if p.get('vesicles'):
        for _ in range(int(p['vesicles'] * k * k)):
            r = rng.u(1.5, 4) * k
            x, y = rng.u(0, n), rng.u(0, n)
            xs, ys, ix = Canvas.window(type('c', (), {'n': n})(), x - r, y - r, 2 * r, 2 * r)
            X, Y = np.meshgrid(xs + 0.5, ys + 0.5)
            m = ((X - x) ** 2 + (Y - y) ** 2) < r * r
            hs = h[ix]
            cs = col[ix]
            hs[m] -= 0.12
            cs[m] *= 0.45
            h[ix], col[ix] = hs, cs
    if p.get('moss'):
        mn = value_noise(n, 5, rng, 3)
        # moss sits on upward-facing (lit, -y tilted) facets
        up = np.clip(-tilt[cid, 1], 0, 1)
        m = smooth(0.62, 0.85, mn * 0.55 + up * 0.5) * (1 - crack)
        mc = ramp(p['moss'], value_noise(n, 48, rng))
        col = col * (1 - 0.85 * m[..., None]) + mc * 0.85 * m[..., None]
        h = h + 0.04 * m
    col *= (1 - 0.4 * crack)[..., None]
    if p.get('glow'):
        # lava seams in the cracks (basalt crust): emissive-looking colour
        g = crack * smooth(0.3, 0.7, value_noise(n, 6, rng, 2))
        col = col * (1 - g[..., None]) + ramp(p['glow'], g)[..., :] * g[..., None]
    cv = Canvas(n, col.mean((0, 1)), 0, p.get('rough', 0.85))
    cv.h, cv.c = h.astype(F), np.clip(col, 0, 1).astype(F)
    if p.get('wet'):
        cv.r = 0.85 - 0.4 * smooth(0.6, 0.9, 1 - np.mgrid[0:n, 0:n][0] / n)
    tint(cv, rng, 0.06, 3)
    return cv, p.get('normal', 5.0), int(10 * k), dict(edge=0.5, cavity=0.75)


def lava(n, p, rng):
    k = S(n)
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    warp = value_noise(n, 3, rng, 3)
    warp2 = value_noise(n, 6, rng, 2)
    flow = np.sin((xx / n * 2 + warp * 3 + warp2) * 2 * math.pi * 2) * 0.5 + 0.5
    swirl = np.sin((yy / n + warp2 * 1.5) * 2 * math.pi * 3 + flow * 3) * 0.5 + 0.5
    t = 0.35 * flow + 0.45 * swirl + 0.2 * value_noise(n, 20, rng)
    cv = Canvas(n, hex_rgb(p['colors'][2]), 0.3, 0.3)
    cv.c = ramp(p['colors'], t)
    cv.h = 0.3 + 0.2 * t
    # thin cooling skins
    f1, f2, cid, vx, vy = voronoi(n, 6, rng, 0.9)
    skin = smooth(0.55, 0.62, value_noise(n, 5, rng, 2)) * smooth(4 * k, 12 * k, f2 - f1)
    cv.c = cv.c * (1 - skin[..., None]) + ramp(p['crust'], value_noise(n, 30, rng)) * skin[..., None]
    cv.h += 0.3 * skin
    return cv, 2.0, int(6 * k), dict(edge=0.2, cavity=0.3, ao_mix=0.2)


# ------------------------------------------------------------------ foliage / bark


def foliage(n, p, rng):
    """Leaf clusters (broadleaf) or needle sprays (conifers) as a canopy skin."""
    k = S(n)
    cols = p['colors']
    cv = Canvas(n, hex_rgb(cols[0]), 0.0, 0.8)
    if p.get('needles'):
        sprays = poisson(n, int(p.get('count', 340) * 2.4 * k * k), p.get('spacing', 15) * 0.62 * k, rng)
        sprays.sort(key=lambda q: q[1])
        for (x, y) in sprays:
            ang = math.pi / 2 + rng.u(-0.5, 0.5)  # droop downward
            ln = rng.u(30, 46) * k
            tone = rng.u(0, 1)
            ramp_cols = cols[:3] if tone < 0.4 else cols[1:]
            # central twig + needles both sides
            for i in range(int(ln / (2.6 * k))):
                s = i / (ln / (2.6 * k))
                px = x + math.cos(ang) * ln * s
                py = y + math.sin(ang) * ln * s
                for side in (-1, 1):
                    a = ang + side * (0.9 + 0.2 * rng.u())
                    cv.blade(px, py, a, (11 - 5 * s) * k, 2.4 * k, ramp_cols, 0.3 + 0.4 * (1 - s), 0.55 + 0.4 * (1 - s), rough=0.8)
    else:
        leaves = poisson(n, int(p.get('count', 900) * k * k), p.get('spacing', 8) * k, rng)
        # draw darker (deeper) leaves first, lit ones on top
        order = sorted(leaves, key=lambda q: rng.u())
        size = p.get('size', (14, 22))
        for i, (x, y) in enumerate(order):
            depth = i / max(1, len(order) - 1)
            ln = rng.u(*size) * k
            ang = rng.u(0, 2 * math.pi)
            shift = -0.25 + 0.5 * depth
            pal = [cols[0], cols[1], cols[2], cols[3]] if depth < 0.5 else [cols[1], cols[2], cols[3], cols[4]]
            pal = [c for c in pal]
            if p.get('lobed'):
                for lobe in (-0.55, 0, 0.55):
                    cv.leaf(x, y, ang + lobe, ln * (1 if lobe == 0 else 0.8), ln * 0.45, pal, 0.2 + 0.4 * depth, 0.5 + 0.5 * depth)
            else:
                cv.leaf(x, y, ang, ln, ln * p.get('aspect', 0.55), pal, 0.2 + 0.4 * depth + shift * 0.1, 0.5 + 0.5 * depth)
    for spec in p.get('flowers', []):
        col, count = spec
        for _ in range(int(count * k * k)):
            x, y = rng.u(0, n), rng.u(0, n)
            r = rng.u(3, 5) * k
            for a in range(5):
                ang = a * 2 * math.pi / 5
                cv.pebble(x + math.cos(ang) * r, y + math.sin(ang) * r, r * 0.8, r * 0.6, ang, hex_rgb(col) * 0.7, hex_rgb(col), 0.95, 1.05, 0.6)
    tint(cv, rng, 0.12, 3)
    return cv, 3.0, int(8 * k), dict(edge=0.35, cavity=0.8)


def bark(n, p, rng):
    k = S(n)
    style = p.get('style', 'ridged')
    cols = p['colors']
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    if style == 'birch':
        cv = Canvas(n, hex_rgb(cols[2]), 0.5, 0.7)
        base = value_noise(n, 6, rng, 3)
        cv.c = ramp(cols[1:], 0.4 + 0.4 * base)
        for _ in range(int(160 * k * k)):
            x, y = rng.u(0, n), rng.u(0, n)
            w = rng.u(10, 34) * k
            cv.pebble(x, y, w, rng.u(1.5, 3) * k, 0, hex_rgb(cols[0]), hex_rgb(cols[0]) * 1.3, 0.3, 0.35, 0.9)
        return cv, 2.0, int(4 * k), dict(edge=0.3, cavity=0.6)
    if style == 'rings':  # palm trunk
        seg = p.get('ring_px', 36) * k
        v = (yy % seg) / seg
        ring = np.sin(np.pi * v) ** 0.6
        warp = value_noise(n, 8, rng, 2)
        cv = Canvas(n, hex_rgb(cols[1]), 0.3, 0.9)
        cv.h = 0.2 + 0.7 * ring
        cv.c = ramp(cols, 0.2 + 0.6 * ring * (0.8 + 0.4 * warp) - 0.15 * (v > 0.85))
        fib = 0.5 + 0.5 * np.sin(xx / n * 140 * math.pi + warp * 8)
        cv.c *= (0.92 + 0.08 * fib)[..., None]
        return cv, 3.0, int(5 * k), dict(edge=0.35, cavity=0.6)
    # ridged / fibrous: vertical plates separated by deep furrows
    cells = (p.get('plates', 9), p.get('plates_v', 4))
    f1, f2, cid, vx, vy = voronoi(n, cells, rng, 0.8, (1.0, 0.12 if style == 'fibrous' else 0.2))
    edge = f2 - f1
    plate = smooth(1.0 * k, p.get('furrow', 7) * k, edge)
    fib_warp = value_noise(n, 6, rng, 2)
    fibres = 0.5 + 0.5 * np.sin((xx / n * p.get('fibres', 90) + fib_warp * 4) * math.pi)
    h = 0.15 + 0.7 * plate + 0.12 * fibres * plate
    tone = rng.u(0, 1, int(cid.max()) + 1)[cid]
    col = ramp(cols, 0.1 + 0.55 * plate + 0.15 * fibres + 0.15 * tone)
    if p.get('moss'):
        m = smooth(0.55, 0.8, value_noise(n, 4, rng, 2)) * plate
        col = col * (1 - m[..., None]) + hex_rgb(p['moss']) * m[..., None]
    cv = Canvas(n, hex_rgb(cols[1]), 0, 0.9)
    cv.h, cv.c = h.astype(F), col
    tint(cv, rng, 0.06, 3)
    return cv, 4.0, int(6 * k), dict(edge=0.45, cavity=0.7)


def lattice(n, p, rng):
    """Concrete crib retaining wall: diagonal beams with planted pockets (ENV_ART_012)."""
    k = S(n)
    base = concrete(n, dict(colors=p['colors'], seam_m=0, pits=200, chips=4, cracks=1), rng)[0]
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    period = n / p.get('cells', 2)
    a = ((xx + yy) % period) / period
    b = ((xx - yy) % period) / period
    beam_w = p.get('beam', 0.14)
    da = np.minimum(a, 1 - a)
    db = np.minimum(b, 1 - b)
    beam = np.maximum(1 - smooth(beam_w * 0.6, beam_w, da), 1 - smooth(beam_w * 0.6, beam_w, db))
    pocket = 1 - beam
    cv = base
    cv.h = 0.2 + 0.7 * beam + 0.05 * base.h
    soil = ramp(p.get('pocket', ['#2a2a22', '#3e4a2a', '#56703a']), value_noise(n, 24, rng, 2))
    cv.c = cv.c * beam[..., None] + soil * pocket[..., None] * 0.9
    m = smooth(0.55, 0.75, value_noise(n, 6, rng, 2)) * beam * smooth(0.02, 0.2, np.minimum(da, db))
    cv.c = cv.c * (1 - 0.6 * m[..., None]) + hex_rgb(p.get('moss', '#4a6a2a')) * 0.6 * m[..., None]
    return cv, 4.0, int(10 * k), dict(edge=0.45, cavity=0.7)


def water(n, p, rng):
    k = S(n)
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    warp = value_noise(n, 4, rng, 3)
    w2 = value_noise(n, 8, rng, 2)
    wave = 0.5 + 0.5 * np.sin((yy / n * p.get('waves', 6) + warp * 1.5) * 2 * math.pi)
    glint = smooth(0.82, 0.95, 0.5 + 0.5 * np.sin((yy / n * 14 + w2 * 3 + xx / n * 2) * 2 * math.pi)) * smooth(0.5, 0.8, warp)
    cv = Canvas(n, hex_rgb(p['colors'][1]), 0.4, 0.15)
    cv.c = ramp(p['colors'][:-1], 0.25 + 0.5 * wave * 0.6 + 0.3 * w2)
    cv.c = cv.c * (1 - glint[..., None]) + hex_rgb(p['colors'][-1]) * glint[..., None]
    cv.h = 0.4 + 0.2 * wave
    return cv, 1.2, int(4 * k), dict(edge=0.1, cavity=0.2, ao_mix=0.1)


RECIPES = {
    'grass': grass, 'dirt': dirt, 'gravel': gravel, 'sand': sand, 'snow': snow, 'leaf_litter': leaf_litter,
    'moss': moss, 'asphalt': asphalt, 'concrete': concrete, 'cobble': cobble, 'brick': brick,
    'stonewall': stonewall, 'plaster': plaster, 'planks': planks, 'rooftile': rooftile, 'shingles': shingles,
    'corrugated': corrugated, 'metal': metal, 'rock': rock, 'lava': lava, 'foliage': foliage, 'bark': bark,
    'lattice': lattice, 'water': water,
}
