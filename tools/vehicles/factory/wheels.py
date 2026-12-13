"""Wheel, Tire and Rim generators.

Templates are built at the origin with the axle along x and the outer face
towards +x (the car's left side); the runtime mirrors them (scale.x = -1) for
the right side, as src/model.ts already does. Tyre looks follow the CAR_ART_009
families (slick, street, rally, offroad, whitewall).
"""
import math

from geom import Part, disc_x, lathe_x
from materials import DEFAULTS, trim

RUBBER, SIDE = trim(DEFAULTS['rubber']), trim(DEFAULTS['rubber_side'])


def tyre(radius, width, look='street', lod=0, inner=0.64):
    """Closed tyre: rounded shoulders, bulging sidewall, tread per look."""
    n = (24, 14, 10)[lod]
    ri, w = radius * inner, width / 2
    sh = min(0.045, radius * 0.14)
    profile = [(ri, -w + 0.012), (radius * 0.86, -w - 0.006), (radius - sh, -w), (radius, -w + sh)]
    if look in ('street', 'whitewall') and lod == 0:
        grooves = 4 if width > 0.3 else 3
        for i in range(1, grooves):
            x = -w + sh + (2 * w - 2 * sh) * i / grooves
            profile += [(radius, x - 0.012), (radius - 0.012, x - 0.008), (radius - 0.012, x + 0.008), (radius, x + 0.012)]
    profile += [(radius, w - sh), (radius - sh, w), (radius * 0.86, w + 0.006), (ri, w - 0.012)]
    parts = [lathe_x(RUBBER if look != 'offroad' else SIDE, profile, n)]
    if look in ('rally', 'offroad') and lod < 2:
        # Tread blocks in two staggered rows; off-road blocks wrap the shoulder.
        count = (22, 14)[lod]
        h = 0.03 if look == 'rally' else 0.045
        bw = w * (0.85 if look == 'offroad' else 0.7)
        step = 2 * math.pi / count
        for i in range(count):
            for x0, x1, off in ((-bw - 0.004, -0.01, 0), (0.01, bw + 0.004, step / 2)):
                parts.append(_block(RUBBER, x0, x1, radius - 0.006, radius + h, i * step + off, 0.045))
    if look == 'whitewall':
        parts.append(lathe_x(trim(DEFAULTS['cream']), [(ri + 0.03, w + 0.004), (radius * 0.8, w + 0.008),
                                                       (radius * 0.8, w + 0.014), (ri + 0.03, w + 0.01)], n))
    return parts


def rim(radius, width, style, colour, cap='#C63832', lod=0, inner=0.64):
    """Rim inside a tyre of `radius`: dish, lip, spokes and centre cap.

    style: {'spokes': n, 'kind': 'round' | 'flat' | 'chunky' | 'mesh' | 'dish' | 'turbine' | 'tri',
            'star': bool}
    """
    n = (24, 12, 10)[lod]
    rr = radius * inner
    face = width / 2 - 0.03
    col = trim(colour)
    parts = [] if lod == 2 else [
        # Barrel and lip (dish depth 3 cm).
        lathe_x(col, [(rr - 0.025, -width / 2 + 0.02), (rr, -width / 2 + 0.02), (rr, face + 0.012),
                      (rr - 0.025, face + 0.012), (rr - 0.025, face - 0.01), (rr - 0.04, -width / 2 + 0.03)], n),
    ]
    # Recessed back plate so the rim never shows daylight.
    parts.append(disc_x(trim('#4A4D52'), -0.01, 0.0, 0, 0, rr - 0.03, n))
    kind, count = style.get('kind', 'round'), style.get('spokes', 6)
    hub = rr * 0.28
    if lod == 2 and kind not in ('dish',):
        kind, count = 'dish', 0
    if kind == 'dish':
        parts.append(disc_x(col, face - 0.03, face - 0.01, 0, 0, rr - 0.02, n))
    elif kind == 'mesh':
        for i in range(count or 12):
            a = i * math.pi / (count or 12)
            for sign in (1, -1):
                parts.append(_spoke(col, a, sign * 0.35, hub, rr - 0.02, face, 0.012, 0.014))
    else:
        thick = {'round': 0.022, 'flat': 0.045, 'chunky': 0.07, 'turbine': 0.05, 'tri': 0.06}.get(kind, 0.03)
        twist = 0.35 if kind == 'turbine' else 0.0
        for i in range(count):
            a = i * 2 * math.pi / count
            parts.append(_spoke(col, a, twist, hub, rr - 0.02, face, thick, 0.022 if kind != 'chunky' else 0.03))
        parts.append(disc_x(col, face - 0.05, face - 0.02, 0, 0, hub * 1.15, n))
    parts.append(disc_x(trim(cap), face - 0.02, face + 0.008, 0, 0, hub * 0.75, max(10, n // 2)))
    if style.get('star') and lod < 2:
        parts.append(_star(trim('#FDBB3C'), face + 0.008, hub * 0.9))
    return parts


def _block(col, x0, x1, r0, r1, a, t):
    """Tread block between radii r0..r1 at angle a about x, +-t tangential."""
    ca, sa = math.cos(a), math.sin(a)
    ring = [(r * ca - u * sa, r * sa + u * ca) for r, u in ((r0, -t), (r1, -t), (r1, t), (r0, t))]
    return Part(col).solid([[(x0, y, z) for y, z in ring], [(x1, y, z) for y, z in ring]])


def _spoke(col, a, twist, r0, r1, face, width, depth):
    """Flat spoke on the rim face from r0 to r1 at angle a (about x)."""
    p = Part(col)
    pts = []
    for r, aa in ((r0, a), (r1, a + twist)):
        ca, sa = math.cos(aa), math.sin(aa)
        ny, nz = -sa, ca
        for side in (-1, 1):
            y, z = r * ca + side * width / 2 * ny, r * sa + side * width / 2 * nz
            pts.append((y, z))
    rings = [[(face - depth, y, z) for y, z in (pts[0], pts[1], pts[3], pts[2])],
             [(face, y, z) for y, z in (pts[0], pts[1], pts[3], pts[2])]]
    return p.solid(rings)


def _star(col, x, r):
    pts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        rad = r if i % 2 == 0 else r * 0.45
        pts.append((rad * math.cos(a), rad * math.sin(a)))
    return Part(col).solid([[(x, y, z) for y, z in pts], [(x + 0.008, y, z) for y, z in pts]])
