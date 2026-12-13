"""Shared geometry for the vehicle factory (runs inside Blender).

Reuses the closed-solid helpers of tools/blender_smooth_cars.py (Part, prism,
box, beam, tube, disc_x, disc_z, pane, arc_band, revolve, rounded_rect) so the
V2.0 cars are built with the same bevelled hard-surface language as V01-V03,
and adds blueprint sampling and a cross-section loft for whole bodies.

Coordinates are game metres: +Y up, +Z forward, +X the car's left.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import blender_smooth_cars as legacy  # noqa: E402

Part = legacy.Part
prism, box, beam, tube = legacy.prism, legacy.box, legacy.beam, legacy.tube
disc_x, disc_z, pane, arc_band = legacy.disc_x, legacy.disc_z, legacy.pane, legacy.arc_band
revolve, rounded_rect = legacy.revolve, legacy.rounded_rect


def interp(points, z):
    """Linear lookup in [(z, value)] sorted either way; clamps at the ends."""
    pts = sorted(points)
    if z <= pts[0][0]:
        return pts[0][1]
    if z >= pts[-1][0]:
        return pts[-1][1]
    for (za, va), (zb, vb) in zip(pts, pts[1:]):
        if za <= z <= zb:
            return va if zb == za else va + (vb - va) * (z - za) / (zb - za)
    return pts[-1][1]


def section(z, half, bottom, top, k=3, crown=0.93, r_bottom=0.1, r_top=0.16):
    """Closed cross-section ring at station z: rounded rectangle, the roof
    side pulled in to `crown` x half (tumblehome). 4 * (k + 1) points."""
    height = max(top - bottom, 0.004)
    rb = min(r_bottom, 0.35 * height, 0.45 * half)
    rt = min(r_top, 0.45 * height, 0.45 * half * crown)
    ht = half * crown
    ring = []
    arcs = [((half - rb, bottom + rb), -90, 0, rb), ((ht - rt, top - rt), 0, 90, rt),
            ((-ht + rt, top - rt), 90, 180, rt), ((-half + rb, bottom + rb), 180, 270, rb)]
    for (cx, cy), a0, a1, r in arcs:
        for i in range(k + 1):
            a = math.radians(a0 + (a1 - a0) * i / k)
            ring.append((cx + r * math.cos(a), cy + r * math.sin(a), z))
    return ring


def stations(*lists, step=0.12, extra=()):
    """Sorted unique z stations (nose first) from blueprint polylines plus an
    even step so long panels still curve."""
    zs = {round(z, 4) for pts in lists for z, _ in pts} | {round(z, 4) for z in extra}
    lo, hi = min(zs), max(zs)
    n = max(1, int((hi - lo) / step))
    zs |= {round(lo + (hi - lo) * i / n, 4) for i in range(n + 1)}
    return sorted(zs, reverse=True)


def loft(colour, rings, bevel=0.0, segments=1):
    """Bridges equal-length rings (nose to tail) into a closed solid."""
    return Part(colour, bevel, segments).solid(rings)


def lathe_x(colour, profile, n, centre=(0, 0, 0)):
    """Closed (r, x) loop spun round the x axis (tyres, rims) as a Part."""
    return revolve(colour, profile, n, 'x', centre)


def strip_on_top(colour, top, x0, x1, z0, z1, lift=0.006, thick=0.012, step=0.1):
    """Flat stripe that follows a top line y(z) between z0 and z1 (z0 > z1)."""
    n = max(2, int(abs(z0 - z1) / step))
    zs = [z0 + (z1 - z0) * i / n for i in range(n + 1)]
    rings = [[(x0, top(z) + lift, z), (x1, top(z) + lift, z), (x1, top(z) + lift + thick, z), (x0, top(z) + lift + thick, z)]
             for z in zs]
    return Part(colour).solid(rings)
