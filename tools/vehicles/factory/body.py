"""Chassis Builder, Wheel Arch Builder and Glass Builder.

The body is lofted from blueprint cross-sections (side top/bottom lines and
plan half widths), split into colour zones (two-tone cars), with real wheel
arches cut by Boolean cylinders, black arch liners and optional flares. The
glasshouse is built open: roof slab, A/B/C pillars and separate glass panes,
so the interior shows through the glass.
"""
import math

from geom import Part, arc_band, beam, box, loft, pane, section, stations
from materials import trim

LINER = '#1F2124'


def tag(part, node):
    part.node = node
    return part


def zone_loft(v, colour, z_range=(-9, 9), y_range=(0, 99), lod=0, top=None, bevel=0.03):
    """Lofted body piece clipped to a z and y window. Returns None if empty."""
    top = top or v.belt
    z_lo, z_hi = z_range
    zs = [z for z in stations(v.top_pts, v.bottom_pts, v.plan_pts, step=(0.24, 0.32, 0.5)[lod],
                              extra=[z_lo, z_hi] if z_lo > -9 else [])
          if z_lo <= z <= z_hi]
    k = (2, 2, 1)[lod]
    rings = []
    for z in zs:
        b = max(v.bottom(z), y_range[0])
        t = min(top(z), y_range[1])
        if t - b < 0.01:
            continue
        rings.append(section(z, v.half(z), b, t, k, crown=0.96 if y_range[1] < 50 else 0.93))
    if len(rings) < 2:
        return None
    return loft(colour, rings, bevel if lod < 2 else 0, 1)


def well_inner(v, axle, w, track):
    """Inner wall of a wheel well: deep enough for the tyre's inner corner at
    full steering lock on the front axle."""
    if axle != 'front':
        return track / 2 - w['width'] / 2 - 0.05
    a = v.max_lock
    return track / 2 - (w['width'] / 2) * math.cos(a) - w['radius'] * math.sin(a) - 0.03


def arch_cutters(v, lod=0):
    """Cylinders that open the wheel wells on both sides; the inner wall stays."""
    cutters, n = [], (28, 18, 12)[lod]
    for axle, z, w, track in v.axles:
        r = w['radius'] + v.bp['wheels']['arch']['clearance']
        inner = well_inner(v, axle, w, track)
        for s in (1, -1):
            x0, x1 = sorted((s * inner, s * (v.dim['width'] / 2 + 0.4)))
            ring = [(x0, w['radius'] + r * math.sin(a), z + r * math.cos(a)) for a in (i * 2 * math.pi / n for i in range(n))]
            ring = [(x, y, zz) for x, y, zz in ring]
            cutters.append(Part('trim:#000000').solid([ring, [(x1, y, zz) for _, y, zz in ring]]))
    return cutters


def cabin_floor(v):
    """Cabin floor segments (floor height, z0, z1), C pillar to A pillar: 10 cm
    under the seat cushion; over a wheel arch that reaches above that, a raised
    shelf just above the arch so the wells keep their inner walls."""
    hip_y, _ = v.bp['cockpit']['hip']
    floor = hip_y - 0.1
    lo, hi = v.gh['pillarC'][1] + 0.06, v.gh['pillarA'][0] - 0.06
    z0, z1 = lo, hi
    shelves = []
    for axle, z, w, track in v.axles:
        reach = w['radius'] * 2 + v.bp['wheels']['arch']['clearance'] + 0.05
        if floor >= reach:
            continue
        r = w['radius'] + v.bp['wheels']['arch']['clearance'] + 0.08
        if z > 0 and z - r < z1:
            z1 = max(lo, z - r)
            shelves.append((reach, z1, hi))
        elif z <= 0 and z + r > z0:
            z0 = min(hi, z + r)
            shelves.append((reach, lo, z0))
    segments = [(floor, z0, z1)] + shelves
    # A shelf only where it still leaves a cabin under the belt line.
    return [(y, a, b) for y, a, b in segments if b - a >= 0.2 and y < v.belt((a + b) / 2) - 0.15]


def cabin_half(v, z0, z1):
    return min(v.half(z0 + (z1 - z0) * i / 8) for i in range(9)) - 0.09


def cabin_cutter(v, lod=0):
    """Boxes that hollow the cabin out of the solid body (2026-12-12, user: the
    cabin read as filled in): only the seats and the driver sit inside."""
    return [box(trim('#000000'), (-cabin_half(v, z0, z1), cabin_half(v, z0, z1)), (y, v.dim['roof'] + 0.5), (z0, z1))
            for y, z0, z1 in cabin_floor(v)]


def arch_trim(v, paint, lod=0, width=0.1):
    """Black liners inside each arch, plus painted flares where the blueprint asks."""
    parts = []
    arch = v.bp['wheels']['arch']
    n = (14, 10, 8)[lod]
    for axle, z, w, track in v.axles:
        r = w['radius'] + arch['clearance']
        inner = well_inner(v, axle, w, track)
        half = v.half(z)
        for s in (1, -1):
            xs = sorted((s * inner, s * (half - 0.01)))
            if lod < 2:  # past 45 m the well reads dark anyway
                parts.append(tag(arc_band(trim(LINER), z, w['radius'], r - 0.004, r + 0.02, 0, math.pi, *xs, n), 'Chassis'))
            if arch.get('flare', 0) > 0 and lod < 2:
                xs = sorted((s * (half - 0.04), s * (half + arch['flare'])))
                parts.append(tag(arc_band(paint, z, w['radius'], r, r + width, math.radians(-12), math.radians(192), *xs, n,
                                          0.025 if lod == 0 else 0, 1), 'Body'))
    return parts


def greenhouse(v, paint, glass, lod=0, pillar=0.07, crown=0.88, frame=None):
    """Open cabin: roof slab, A/B/C pillars, windscreen, rear and side glass.
    `frame`: colour key for a rubber surround on the side windows."""
    gh = v.gh
    za0, za1 = gh['pillarA']
    zc0, zc1 = gh['pillarC']
    hg, hr = gh['half'], gh['half'] * crown
    belt_a, belt_c = v.belt(za0), v.belt(zc1)
    roof_a, roof_c = v.top(za1), v.top(zc0)
    parts = []
    # Roof slab along the roof line.
    zs = [z for z in stations(v.top_pts, step=0.15 if lod == 0 else 0.4, extra=[za1, zc0]) if zc0 <= z <= za1]
    rings = [section(z, hr + 0.03, v.top(z) - 0.065, v.top(z), (2, 1, 1)[lod], 0.96, 0.02, 0.05) for z in zs]
    if len(rings) >= 2:
        parts.append(tag(loft(paint, rings, 0.015 if lod < 2 else 0, 1), 'Body'))
    zb = gh.get('pillarB', (za0 + zc1) / 2 + 0.05)
    for s in (1, -1):
        parts.append(tag(beam(paint, (s * hg, belt_a, za0), (s * hr, roof_a - 0.03, za1), pillar), 'Body'))
        parts.append(tag(beam(paint, (s * hr, roof_c - 0.03, zc0), (s * hg, belt_c, zc1), pillar * 1.3), 'Body'))
        if za0 - zc1 > 1.2:
            yb = v.belt(zb)
            parts.append(tag(beam(paint, (s * hg, yb, zb), (s * hr, v.top(zb) - 0.03, zb), pillar * 0.9), 'Body'))
    # Glass: 8 mm panes inset from the pillars.
    t = 0.008
    parts.append(tag(pane(glass, [(-hg + 0.05, belt_a + 0.01, za0 - 0.01), (hg - 0.05, belt_a + 0.01, za0 - 0.01),
                                  (hr - 0.04, roof_a - 0.05, za1 + 0.005), (-hr + 0.04, roof_a - 0.05, za1 + 0.005)], t), 'Glass'))
    parts.append(tag(pane(glass, [(hg - 0.06, belt_c + 0.01, zc1 + 0.01), (-hg + 0.06, belt_c + 0.01, zc1 + 0.01),
                                  (-hr + 0.05, roof_c - 0.05, zc0 - 0.005), (hr - 0.05, roof_c - 0.05, zc0 - 0.005)], t), 'Glass'))
    split = [za0, zb, zc1] if za0 - zc1 > 1.2 else [za0, zc1]
    for s in (1, -1):
        for zf, zr in zip(split, split[1:]):
            yf, yr = v.belt(zf), v.belt(zr)
            # Side glass top follows the roof edge between the pillars.
            zf_top = min(zf, za1) if zf == za0 else zf
            zr_top = max(zr, zc0) if zr == zc1 else zr
            corners = [(s * hg, yf + 0.02, zf - 0.04), (s * hr, v.top(zf_top) - 0.06, zf_top - 0.04),
                       (s * hr, v.top(zr_top) - 0.06, zr_top + 0.04), (s * hg, yr + 0.02, zr + 0.04)]
            parts.append(tag(pane(glass, corners, t), 'Glass'))
            if frame and lod < 2:
                out = [(x + s * 0.006, y, z) for x, y, z in corners]
                for a, b in zip(out, out[1:] + out[:1]):
                    parts.append(tag(beam(frame, a, b, 0.028), 'Body'))
    return parts
