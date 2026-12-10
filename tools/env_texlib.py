"""Seamless stylized texture synthesis (Environment Art V7, ENV_ART_005).

Every primitive draws on a torus (coordinates wrap), so each tile repeats
without seams. Materials are built from shapes an artist would paint —
stones, bricks, boards, blades, leaves, rock facets — each with its own
height, so the normal, AO and the hand-painted edge highlights all come
from one consistent height field. Noise is only used for secondary
variation (stains, colour drift), never as the material itself.

Pure numpy: runs under Blender's Python (tools/env_materials.py) or any
Python 3 with numpy.
"""
import math
import numpy as np

F = np.float32


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=F)


def ramp(colors, t):
    """Piecewise-linear colour ramp: colors list of hex, t array 0..1 -> (..., 3)."""
    cs = np.stack([hex_rgb(c) for c in colors])
    t = np.clip(t, 0, 1) * (len(cs) - 1)
    i = np.minimum(np.floor(t).astype(int), len(cs) - 2)
    f = (t - i)[..., None]
    return (cs[i] * (1 - f) + cs[i + 1] * f).astype(F)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


class Rng:
    def __init__(self, seed):
        self.r = np.random.default_rng(seed)

    def u(self, a=0.0, b=1.0, n=None):
        return self.r.uniform(a, b, n)

    def i(self, a, b):
        return int(self.r.integers(a, b))

    def pick(self, seq):
        return seq[self.i(0, len(seq))]


# --------------------------------------------------------------------------
# periodic fields


def value_noise(n, cells, rng, octaves=1, gain=0.5):
    """Periodic smooth value noise (secondary variation only)."""
    out = np.zeros((n, n), F)
    amp, total = 1.0, 0.0
    for _ in range(octaves):
        g = rng.u(0, 1, (cells, cells)).astype(F)
        x = np.arange(n, dtype=F) * cells / n
        i0 = np.floor(x).astype(int)
        f = x - i0
        f = f * f * (3 - 2 * f)
        i1 = (i0 + 1) % cells
        i0 = i0 % cells
        a = g[i0][:, i0] * (1 - f)[None, :] + g[i0][:, i1] * f[None, :]
        b = g[i1][:, i0] * (1 - f)[None, :] + g[i1][:, i1] * f[None, :]
        out += amp * (a * (1 - f)[:, None] + b * f[:, None])
        total += amp
        amp *= gain
        cells *= 2
    return out / total


def voronoi(n, cells, rng, jitter=0.9, stretch=(1.0, 1.0)):
    """Periodic jittered-grid Voronoi.

    Returns F1, F2 (in pixels), cell id, and the vector from the pixel to its
    nearest site (dx, dy). `stretch` scales x / y distances (columns, strata).
    """
    cx, cy = (cells, cells) if isinstance(cells, int) else cells
    pts = rng.u(0.5 - jitter / 2, 0.5 + jitter / 2, (cy, cx, 2)).astype(F)
    sx, sy = n / cx, n / cy
    yy, xx = np.mgrid[0:n, 0:n].astype(F)
    gx = np.floor(xx / sx).astype(int)
    gy = np.floor(yy / sy).astype(int)
    f1 = np.full((n, n), 1e9, F)
    f2 = np.full((n, n), 1e9, F)
    cid = np.zeros((n, n), int)
    vx = np.zeros((n, n), F)
    vy = np.zeros((n, n), F)
    for oy in (-2, -1, 0, 1, 2):
        for ox in (-2, -1, 0, 1, 2):
            jx, jy = gx + ox, gy + oy
            wx, wy = jx % cx, jy % cy
            px = (jx + pts[wy, wx, 0]) * sx
            py = (jy + pts[wy, wx, 1]) * sy
            dx, dy = (px - xx) * stretch[0], (py - yy) * stretch[1]
            d = np.sqrt(dx * dx + dy * dy)
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d))
            f1 = np.where(closer, d, f1)
            cid = np.where(closer, wy * cx + wx, cid)
            vx = np.where(closer, dx, vx)
            vy = np.where(closer, dy, vy)
    return f1, f2, cid, vx, vy


def blur(a, r):
    """Separable wrapped box blur (twice = tent)."""
    if r < 1:
        return a
    out = a
    for _ in range(2):
        for axis in (0, 1):
            acc = np.zeros_like(out)
            for k in range(-r, r + 1):
                acc += np.roll(out, k, axis=axis)
            out = acc / (2 * r + 1)
    return out


# --------------------------------------------------------------------------
# local stamping on the torus


class Canvas:
    """Height, albedo and roughness layers plus a material id mask."""

    def __init__(self, n, base_rgb, base_h=0.0, rough=0.8):
        self.n = n
        self.h = np.full((n, n), base_h, F)
        self.c = np.empty((n, n, 3), F)
        self.c[:] = base_rgb
        self.r = np.full((n, n), rough, F)
        self.mask = np.zeros((n, n), F)  # 1 where a "feature" sits (for AO/edges)

    def window(self, x0, y0, w, h):
        xs = np.arange(int(math.floor(x0)), int(math.ceil(x0 + w)) + 1)
        ys = np.arange(int(math.floor(y0)), int(math.ceil(y0 + h)) + 1)
        return xs, ys, np.ix_(ys % self.n, xs % self.n)

    def blade(self, bx, by, ang, length, width, cols, h0, h1, rough=0.85, curve=0.0):
        """A tapered blade from base (bx, by) along angle; colour ramps base->tip."""
        tx, ty = math.cos(ang), math.sin(ang)
        ex, ey = bx + tx * length, by + ty * length
        pad = width + abs(curve) * length + 2
        x0, x1 = min(bx, ex) - pad, max(bx, ex) + pad
        y0, y1 = min(by, ey) - pad, max(by, ey) + pad
        xs, ys, ix = self.window(x0, y0, x1 - x0, y1 - y0)
        X, Y = np.meshgrid(xs.astype(F) + 0.5, ys.astype(F) + 0.5)
        dx, dy = X - bx, Y - by
        s = (dx * tx + dy * ty) / length
        perp = -dx * ty + dy * tx - curve * length * s * s
        sc = np.clip(s, 0, 1)
        half = width * (1 - sc) ** 0.75 * 0.5 + 0.35
        inside = (s >= 0) & (s <= 1) & (np.abs(perp) < half)
        if not inside.any():
            return
        hh = h0 + (h1 - h0) * sc
        col = ramp(cols, sc)
        # lit side of the blade (left of its axis) slightly brighter
        side = np.clip(perp / (half + 1e-6), -1, 1)[..., None]
        col = col * (1.0 + 0.10 * side)
        sub_h = self.h[ix]
        sub_c = self.c[ix]
        sub_r = self.r[ix]
        sub_m = self.mask[ix]
        sub_h[inside] = hh[inside]
        sub_c[inside] = col[inside]
        sub_r[inside] = rough
        sub_m[inside] = 1
        self.h[ix], self.c[ix], self.r[ix], self.mask[ix] = sub_h, sub_c, sub_r, sub_m

    def leaf(self, cx, cy, ang, length, width, cols, h0, h1, rib=0.12, rough=0.7, light=(-0.6, -0.8)):
        """Pointed leaf centred at (cx, cy); dome-shaped height, darker midrib."""
        tx, ty = math.cos(ang), math.sin(ang)
        pad = length / 2 + width + 2
        xs, ys, ix = self.window(cx - pad, cy - pad, 2 * pad, 2 * pad)
        X, Y = np.meshgrid(xs.astype(F) + 0.5, ys.astype(F) + 0.5)
        dx, dy = X - cx, Y - cy
        u = (dx * tx + dy * ty) / length + 0.5
        v = -dx * ty + dy * tx
        uc = np.clip(u, 0, 1)
        sn = np.clip(np.sin(np.pi * uc), 0, 1)
        half = width * 0.5 * sn ** 0.7
        inside = (u >= 0) & (u <= 1) & (np.abs(v) < half)
        if not inside.any():
            return
        across = np.abs(v) / (half + 1e-6)
        dome = np.sqrt(np.clip(1 - across ** 2, 0, 1)) * sn ** 0.5
        hh = h0 + (h1 - h0) * dome
        # light comes from `light` (image space): the facing half is brighter
        facing = np.sign(v) * (-ty * light[0] + tx * light[1])
        t = 0.45 + 0.35 * dome + 0.18 * np.clip(facing, -1, 1) * across
        col = ramp(cols, t)
        col = col * (1 - rib * np.exp(-(v / 0.9) ** 2))[..., None]
        for arr, val in ((self.h, hh), (self.c, col), (self.r, None), (self.mask, None)):
            sub = arr[ix]
            if val is None:
                sub[inside] = rough if arr is self.r else 1
            else:
                sub[inside] = val[inside]
            arr[ix] = sub

    def pebble(self, cx, cy, rx, ry, ang, col_lo, col_hi, h0, h1, rough=0.8, only_above=False):
        """Rounded stone / bump: dome height, lit from the upper left."""
        c, s = math.cos(ang), math.sin(ang)
        pad = max(rx, ry) + 2
        xs, ys, ix = self.window(cx - pad, cy - pad, 2 * pad, 2 * pad)
        X, Y = np.meshgrid(xs.astype(F) + 0.5, ys.astype(F) + 0.5)
        dx, dy = X - cx, Y - cy
        u = (dx * c + dy * s) / rx
        v = (-dx * s + dy * c) / ry
        d2 = u * u + v * v
        inside = d2 < 1
        if not inside.any():
            return
        dome = np.sqrt(np.clip(1 - d2, 0, 1))
        hh = h0 + (h1 - h0) * dome
        sub_h = self.h[ix]
        if only_above:
            inside = inside & (hh > sub_h)
        lit = np.clip(0.5 + 0.5 * (-(dx / pad) * 0.6 - (dy / pad) * 0.8) + 0.35 * dome, 0, 1)[..., None]
        col = col_lo * (1 - lit) + col_hi * lit
        sub_c, sub_r, sub_m = self.c[ix], self.r[ix], self.mask[ix]
        sub_h[inside] = hh[inside]
        sub_c[inside] = col[inside]
        sub_r[inside] = rough
        sub_m[inside] = 1
        self.h[ix], self.c[ix], self.r[ix], self.mask[ix] = sub_h, sub_c, sub_r, sub_m

    def line(self, pts, width, depth, col=None, darken=0.55):
        """Carved crack / groove along a polyline (wrapping)."""
        for (ax, ay), (bx, by) in zip(pts[:-1], pts[1:]):
            L = math.hypot(bx - ax, by - ay) + 1e-6
            pad = width + 2
            xs, ys, ix = self.window(min(ax, bx) - pad, min(ay, by) - pad, abs(bx - ax) + 2 * pad, abs(by - ay) + 2 * pad)
            X, Y = np.meshgrid(xs.astype(F) + 0.5, ys.astype(F) + 0.5)
            t = np.clip(((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / (L * L), 0, 1)
            d = np.hypot(X - (ax + t * (bx - ax)), Y - (ay + t * (by - ay)))
            k = np.clip(1 - d / width, 0, 1)
            if not (k > 0).any():
                continue
            sub_h, sub_c = self.h[ix], self.c[ix]
            sub_h -= depth * k
            if col is None:
                sub_c *= (1 - (1 - darken) * k)[..., None]
            else:
                sub_c[:] = sub_c * (1 - k[..., None]) + col * k[..., None]
            self.h[ix], self.c[ix] = sub_h, sub_c


def walk(rng, x, y, steps, step, ang, wiggle):
    pts = [(x, y)]
    for _ in range(steps):
        ang += rng.u(-wiggle, wiggle)
        x += math.cos(ang) * step
        y += math.sin(ang) * step
        pts.append((x, y))
    return pts


def poisson(n, count, min_d, rng, tries=30):
    pts = []
    cell = min_d / math.sqrt(2)
    g = int(math.ceil(n / cell))
    grid = {}
    attempts = 0
    while len(pts) < count and attempts < count * tries:
        attempts += 1
        x, y = rng.u(0, n), rng.u(0, n)
        gx, gy = int(x / cell), int(y / cell)
        ok = True
        for oy in (-2, -1, 0, 1, 2):
            for ox in (-2, -1, 0, 1, 2):
                q = grid.get(((gx + ox) % g, (gy + oy) % g))
                if q is None:
                    continue
                ddx = abs(q[0] - x)
                ddy = abs(q[1] - y)
                ddx, ddy = min(ddx, n - ddx), min(ddy, n - ddy)
                if ddx * ddx + ddy * ddy < min_d * min_d:
                    ok = False
                    break
            if not ok:
                break
        if ok:
            pts.append((x, y))
            grid[(gx, gy)] = (x, y)
    return pts


# --------------------------------------------------------------------------
# derived maps


def normal_from_height(h, strength):
    """Tangent-space normal, OpenGL convention (+v up = image up)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength  # +row = down
    nx, ny, nz = -dx, dy, np.ones_like(h)
    inv = 1 / np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.stack([nx * inv, ny * inv, nz * inv], -1).astype(F)


def ambient_occlusion(h, radius, strength):
    """Cavity AO: how far a texel sits below its blurred surroundings."""
    ao = np.ones_like(h)
    for r, w in ((max(1, radius // 4), 0.5), (max(1, radius // 2), 0.3), (radius, 0.2)):
        ao -= w * np.clip((blur(h, r) - h) * strength, 0, 1)
    return np.clip(ao, 0, 1)


def curvature(h, r=1):
    return blur(h, r) - h  # >0 in cavities, <0 on ridges


def stylize(c, h, ao, edge=0.35, cavity=0.55, ao_mix=0.65):
    """Hand-painted shading baked into base colour: lit ridges, dark seams."""
    cur = curvature(h, 1)
    scale = max(1e-4, float(np.percentile(np.abs(cur), 98)))
    ridge = np.clip(-cur / scale, 0, 1)
    pit = np.clip(cur / scale, 0, 1)
    out = c * (1 + edge * ridge[..., None]) * (1 - cavity * 0.5 * pit[..., None])
    out *= (1 - ao_mix + ao_mix * ao)[..., None]
    return np.clip(out, 0, 1)
