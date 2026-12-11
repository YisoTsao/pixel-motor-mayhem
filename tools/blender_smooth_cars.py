"""Hybrid-style car bodies (ART_DIRECTION §0, 2026-12-09).

Low-poly hard-surface cars with bevelled edges and smooth normals; the pixel
language stays only in number boards and badges. One builder per car:

  cherry-smooth        V01 Cherry Bomb (references/vehicles/VEHICLE_001.png)
  mudhound-smooth      V02 Mud Hound, open off-road buggy
  pocketrocket-smooth  V03 Pocket Rocket, open kart

Same GLB contract as tools/voxel_hd.py, so src/model.ts paints, lights and
glazes them the same way:

  material '<paintMaterials[1]>'  vertex colour = shade factor, times paint
  material 'trim'                 vertex colour = final linear colour
  material 'glow'                 vertex colour = unlit lamp colour
  material 'glass'                vertex colour = tinted see-through glazing

Nodes 'Body' and 'BodyLod1' (plus 'Wheel' and 'WheelLod1' for cars whose
wheels are not shop parts) carry glTF extras {"smooth": true} so the game
uses smooth shading instead of the voxel flat pass. Shop parts
(src/kitModel.ts) keep their anchors: each builder notes the body frame.

Coordinates below are game metres (+Y up, +Z forward, +X the car's left).
Run: npm run assets:smooth-cars [-- cherry-smooth mudhound-smooth ...]
"""
import bpy
import bmesh
import json
import math
import struct
import sys
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/assets'
ART = ROOT / 'art/vehicles'

COLOURS = {
    'p': ('paint', 1.0), 'p_seam': ('paint', 0.45),
    'black': ('trim', '#24282D'), 'graphite': ('trim', '#2F333B'), 'chrome': ('trim', '#C9D1D3'),
    'cream': ('trim', '#F5E6C8'), 'red': ('trim', '#B63832'), 'red_dk': ('trim', '#8A2926'),
    'lime': ('trim', '#A8D42A'), 'leaf': ('trim', '#4E8A3A'), 'yellow': ('trim', '#F2C53D'),
    'lamp': ('glow', '#FFF6DA'), 'tail': ('glow', '#FF4B3A'), 'amber': ('glow', '#FFB43C'),
    'p_hi': ('paint', 1.14),
    'olive': ('trim', '#5E6B3A'), 'olive_dk': ('trim', '#47512C'), 'cage': ('trim', '#2E3338'),
    'steel': ('trim', '#7A8584'), 'steel_dk': ('trim', '#4C5458'), 'rubber': ('trim', '#26292E'),
    'rubber_lt': ('trim', '#3A3F46'), 'navy': ('trim', '#263447'), 'navy_dk': ('trim', '#1B2536'),
    'dash': ('trim', '#33393F'), 'mustard': ('trim', '#E8B84D'), 'orange': ('trim', '#E8762D'),
    'fog': ('glow', '#FFE07A'), 'gauge': ('glow', '#F7EBC8'),
    'glass': ('glass', '#3A5480'),
}


def to_blender(p):
    x, y, z = p
    return Vector((x, -z, y))


def lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


class Part:
    """One closed piece: a bmesh in game coordinates plus its colour and bevel."""

    def __init__(self, colour, bevel=0.0, segments=1):
        self.bm = bmesh.new()
        self.colour, self.bevel, self.segments = colour, bevel, segments

    def solid(self, rings):
        """Bridges equal-length vertex rings into a closed solid with caps."""
        vs = [[self.bm.verts.new(to_blender(p)) for p in ring] for ring in rings]
        n = len(vs[0])
        for a, b in zip(vs, vs[1:]):
            for i in range(n):
                self.bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        self.bm.faces.new(vs[0])
        self.bm.faces.new(list(reversed(vs[-1])))
        return self


def prism(colour, profile, x0, x1, bevel=0.0, segments=1):
    """(z, y) outline extruded across x0..x1."""
    part = Part(colour, bevel, segments)
    return part.solid([[(x0, y, z) for z, y in profile], [(x1, y, z) for z, y in profile]])


def box(colour, x, y, z, bevel=0.0, segments=1):
    """Axis-aligned box from (lo, hi) ranges."""
    (x0, x1), (y0, y1), (z0, z1) = x, y, z
    return prism(colour, [(z0, y0), (z1, y0), (z1, y1), (z0, y1)], x0, x1, bevel, segments)


def beam(colour, a, b, w, bevel=0.0, segments=1):
    """Square beam of width w from a to b."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    up = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
    u = d.cross(up).normalized() * (w / 2)
    v = d.cross(u).normalized() * (w / 2)
    ring = lambda c: [tuple(c + s * u + t * v) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]  # noqa: E731
    return Part(colour, bevel, segments).solid([ring(a), ring(b)])


def tube(colour, a, b, r, n):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    up = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
    u = d.cross(up).normalized()
    v = d.cross(u).normalized()
    ring = lambda c: [tuple(c + r * (math.cos(i * 2 * math.pi / n) * u + math.sin(i * 2 * math.pi / n) * v))  # noqa: E731
                      for i in range(n)]
    return Part(colour).solid([ring(a), ring(b)])


def disc_x(colour, x0, x1, y, z, r, n, bevel=0.0):
    """Cylinder along x (side badges)."""
    ring = [(z + r * math.cos(i * 2 * math.pi / n), y + r * math.sin(i * 2 * math.pi / n)) for i in range(n)]
    return prism(colour, ring, x0, x1, bevel, 2 if bevel else 1)


def disc_z(colour, x, y, z0, z1, r, n):
    """Cylinder along z (lamps)."""
    ring = [(x + r * math.cos(i * 2 * math.pi / n), y + r * math.sin(i * 2 * math.pi / n), z0) for i in range(n)]
    return Part(colour).solid([ring, [(p[0], p[1], z1) for p in ring]])


def pane(colour, corners, t):
    """Thin plate through four corners (glazing), t thick."""
    c = [Vector(p) for p in corners]
    nrm = (c[1] - c[0]).cross(c[3] - c[0]).normalized() * (t / 2)
    return Part(colour).solid([[tuple(p - nrm) for p in c], [tuple(p + nrm) for p in c]])


def arc_band(colour, cz, cy, r0, r1, a0, a1, x0, x1, n, bevel=0.0, segments=1):
    """Wheel-arch band: ring sector between radii r0..r1 around (cz, cy)."""
    angles = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
    outer = [(cz + r1 * math.cos(a), cy + r1 * math.sin(a)) for a in angles]
    inner = [(cz + r0 * math.cos(a), cy + r0 * math.sin(a)) for a in reversed(angles)]
    return prism(colour, outer + inner, x0, x1, bevel, segments)


def revolve(colour, profile, n, axis='x', centre=(0, 0, 0)):
    """Closed (r, h) loop spun round an axis through centre: tyres, rims, coils."""
    cx, cy, cz = centre
    rings = []
    for i in range(n):
        a = i * 2 * math.pi / n
        c, s_ = math.cos(a), math.sin(a)
        if axis == 'x':
            rings.append([(cx + h, cy + r * c, cz + r * s_) for r, h in profile])
        else:
            rings.append([(cx + r * c, cy + h, cz + r * s_) for r, h in profile])
    part = Part(colour)
    vs = [[part.bm.verts.new(to_blender(p)) for p in ring] for ring in rings]
    m = len(profile)
    for i in range(n):
        a, b = vs[i], vs[(i + 1) % n]
        for j in range(m):
            part.bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
    return part


def pixel_art(add, rows, colours, s, face, zc, yc, cell, depth=0.016, fill=0.88):
    """Pixel cells on a side face at x = s * face; rows top to bottom, columns
    read front to back on both sides of the car."""
    cols = max(len(r) for r in rows)
    x = sorted((s * (face - 0.004), s * (face + depth)))
    for r, row in enumerate(rows):
        for c, ch in enumerate(row):
            if ch not in colours:
                continue
            u = (c - (cols - 1) / 2) * cell
            z = zc - u if s > 0 else zc + u
            y = yc + ((len(rows) - 1) / 2 - r) * cell
            h = cell * fill / 2
            add(box(colours[ch], x, (y - h, y + h), (z - h, z + h)))


def text_rows(text):
    return ['.'.join(FONT[ch][r] for ch in text) for r in range(5)]


def rounded_rect(z0, z1, y0, y1, r, n=4):
    pts = []
    for cz, cy, start in ((z1 - r, y1 - r, 0), (z0 + r, y1 - r, 90), (z0 + r, y0 + r, 180), (z1 - r, y0 + r, 270)):
        for i in range(n + 1):
            a = math.radians(start + 90 * i / n)
            pts.append((cz + r * math.cos(a), cy + r * math.sin(a)))
    return pts


# Top line of the lower body, nose to tail: hood a touch lower than the deck,
# ducktail lip at the end. Stripes and the cabin follow it.
TOP = [(2.14, 0.90), (2.0, 0.935), (0.62, 0.955), (-1.0, 0.985), (-1.92, 0.995), (-2.02, 1.05), (-2.14, 1.05)]


def ytop(z):
    for (za, ya), (zb, yb) in zip(TOP, TOP[1:]):
        if zb <= z <= za:
            return ya + (yb - ya) * (z - za) / (zb - za)
    return TOP[0][1] if z > TOP[0][0] else TOP[-1][1]


CZ, CR, ARCH = 1.325, 0.34, 0.46
# Open cabin tub: front and rear z (windscreen and rear glass feet) and floor.
TUB, FLOOR = (0.6, -0.98), 0.62
HALF = 0.885
FONT = {'0': ['111', '101', '101', '101', '111'], '2': ['111', '001', '111', '100', '111'],
        '3': ['111', '001', '111', '001', '111'], '7': ['111', '001', '010', '010', '010']}
CHECKER = ['1.1.1.1.', '.1.1.1.1']
CHERRY_ART = ['.....GG.', '....G.G.', '...G..G.', '.RR..RR.', 'RHRRRHRR', 'RRRRRRRR', 'RRRRRRRR', '.RR..RR.']


def cherry_bomb(lod):
    seg = 1 if lod else 3
    n = 10 if lod else 24
    parts = []
    add = parts.append

    # --- lower body: side profile with both arches, extruded, rounded edges
    profile = [(2.10, 0.30), (CZ + ARCH, 0.30)]
    profile += [(CZ + ARCH * math.cos(a), CR + ARCH * math.sin(a)) for a in (math.pi * i / n for i in range(n + 1))]
    profile += [(CZ - ARCH, 0.30), (-CZ + ARCH, 0.30)]
    profile += [(-CZ + ARCH * math.cos(a), CR + ARCH * math.sin(a)) for a in (math.pi * i / n for i in range(n + 1))]
    profile += [(-CZ - ARCH, 0.30), (-2.08, 0.30), (-2.14, 0.42)]
    # Up the tail, then along the top line (TOP runs nose to tail) and down the nose.
    # Open cabin tub (2026-12-11, user: the cabin read as filled in, only the
    # seats and the driver should be inside): the deck drops to FLOOR between
    # the windscreen foot and the rear glass foot; door walls close the sides.
    tub = [(z, y) for z, y in TOP if z > TUB[0]] + [(TUB[0], ytop(TUB[0])), (TUB[0] - 0.02, FLOOR),
                                                  (TUB[1] + 0.02, FLOOR), (TUB[1], ytop(TUB[1]))]
    tub += [(z, y) for z, y in TOP if z < TUB[1]]
    profile += tub[::-1] + [(2.16, 0.45)]
    add(prism('p', profile, -HALF, HALF, 0.07, seg))
    door = [(TUB[0] + 0.02, 0.5)] + [(z, ytop(z)) for z in sorted({TUB[0] + 0.02, TUB[1] - 0.02, *[z for z, _ in TOP if TUB[1] < z < TUB[0]]}, reverse=True)]
    door += [(TUB[1] - 0.02, 0.5)]
    for s in (1, -1):
        add(prism('p', door, *sorted((s * (HALF - 0.09), s * HALF)), 0.02, seg))
    # Floor carpet, and a dash under the windscreen with the wheel the
    # driver's gloves hold.
    add(box('graphite', (-HALF + 0.08, HALF - 0.08), (FLOOR, FLOOR + 0.015), (TUB[1] + 0.03, TUB[0] - 0.03)))
    add(box('dash', (-HALF + 0.09, HALF - 0.09), (0.8, 0.97), (0.44, TUB[0] - 0.01), 0.02, seg))
    add(disc_z('graphite', 0.38, 1.0, 0.31, 0.44, 0.03, 8))
    add(disc_z('black', 0.38, 1.0, 0.29, 0.31, 0.16, n))
    add(disc_z('dash', 0.38, 1.0, 0.285, 0.315, 0.12, n))
    # Wheel wells: a dark inner tub so the arches never show daylight (kept
    # under the floor along the cabin).
    add(box('black', (-0.6, 0.6), (0.29, 0.9), (TUB[0] - 0.02, 1.9)))
    add(box('black', (-0.6, 0.6), (0.29, 0.9), (-1.9, TUB[1] + 0.02)))
    add(box('black', (-0.6, 0.6), (0.29, FLOOR - 0.01), (TUB[1], TUB[0])))

    # --- flares and arch liners, both sides of both axles
    for z in (CZ, -CZ):
        outer = 0.975 if z > 0 else 0.99
        for side in (1, -1):
            xs = sorted((side * 0.70, side * outer))
            add(arc_band('p', z, CR, ARCH, 0.56, math.radians(-8), math.radians(188), *xs, n, 0.035, seg))
            xs = sorted((side * 0.58, side * (outer - 0.015)))
            add(arc_band('black', z, CR, ARCH - 0.03, ARCH + 0.005, 0, math.pi, *xs, n))

    # --- cabin: pillars, roof, tinted glass, cage and buckets behind it
    w0, w1, y1 = 0.78, 0.68, 1.44
    zf0, zf1, zb, zr1, zr0 = 0.62, 0.14, -0.26, -0.62, -1.0
    foot = lambda z: ytop(z) - 0.02  # noqa: E731

    def edge(z0, z1, s):
        return (s * w0, foot(z0), z0), (s * w1, y1, z1)
    pw = 0.075
    for s in (1, -1):
        for z0, z1 in ((zf0, zf1), (zb, zb), (zr0, zr1)):
            a, b = edge(z0, z1, s)
            add(beam('p', a, b, pw, 0.015 if not lod else 0, 2))
    add(box('p', (-w1 - 0.02, w1 + 0.02), (1.415, 1.475), (zr1 - 0.04, zf1 + 0.05), 0.025, 2 if not lod else 1))
    gl = 0.012
    add(pane('glass', [(w0, foot(zf0), zf0), (-w0, foot(zf0), zf0), (-w1, y1, zf1), (w1, y1, zf1)], gl))
    add(pane('glass', [(-w0, foot(zr0), zr0), (w0, foot(zr0), zr0), (w1, y1, zr1), (-w1, y1, zr1)], gl))
    for s in (1, -1):
        for (za0, za1), (zb0, zb1) in (((zf0, zf1), (zb, zb)), ((zb, zb), (zr0, zr1))):
            a0, a1 = edge(za0, za1, s)
            b0, b1 = edge(zb0, zb1, s)
            add(pane('glass', [a0, b0, b1, a1], gl))
    # Bucket seats only (the lime roll cage filled the glasshouse): cushion
    # on the floor, back and headrest, harness straps.
    for sx in (0.38, -0.38):
        add(box('red', (sx - 0.18, sx + 0.18), (FLOOR, 0.74), (-0.52, -0.06), 0.03, 2 if not lod else 1))
        add(box('red', (sx - 0.18, sx + 0.18), (FLOOR, 1.14), (-0.56, -0.40), 0.03, 2 if not lod else 1))
        add(box('red_dk', (sx - 0.12, sx + 0.12), (1.14, 1.24), (-0.54, -0.42), 0.025, 2 if not lod else 1))
        if not lod:
            add(box('yellow', (sx - 0.09, sx - 0.05), (0.95, 1.12), (-0.40, -0.385)))
            add(box('yellow', (sx + 0.05, sx + 0.09), (0.95, 1.12), (-0.40, -0.385)))

    # --- nose: twin round lamps per side, chrome grille, bumper, splitter
    for s in (1, -1):
        for x in (0.52, 0.72):
            add(disc_z('chrome', s * x, 0.725, 2.12, 2.17, 0.098, n))
            add(disc_z('lamp', s * x, 0.725, 2.13, 2.178, 0.078, n))
        add(box('amber', sorted((s * 0.62, s * 0.78)), (0.56, 0.6), (2.12, 2.165)))
    add(box('chrome', (-0.42, 0.42), (0.6, 0.86), (2.1, 2.16), 0.012))
    add(box('black', (-0.39, 0.39), (0.625, 0.835), (2.1, 2.168)))
    for i in range(4):
        add(box('chrome', (-0.39, 0.39), (0.65 + i * 0.05, 0.665 + i * 0.05), (2.1, 2.172)))
    add(box('chrome', (-0.9, 0.9), (0.44, 0.53), (2.06, 2.2), 0.03, seg))
    add(box('black', (-0.88, 0.88), (0.29, 0.44), (1.9, 2.16), 0.02))
    add(box('black', (-0.94, 0.94), (0.255, 0.295), (1.9, 2.25), 0.012))
    for s in (1, -1):
        add(box('amber', sorted((s * 0.58, s * 0.70)), (0.34, 0.4), (2.15, 2.165)))

    # --- hood scoop with three red intake lamps
    add(box('p', (-0.3, 0.3), (0.9, 1.05), (1.0, 1.62), 0.03, seg))
    add(box('black', (-0.25, 0.25), (0.965, 1.025), (1.5, 1.635)))
    for x in (-0.15, 0, 0.15):
        add(box('tail', (x - 0.04, x + 0.04), (0.97, 1.02), (1.6, 1.64)))
    if not lod:
        for s in (1, -1):  # hood pins
            add(disc_z('chrome', s * 0.6, ytop(1.88) + 0.005, 1.85, 1.91, 0.02, 8))

    # --- tail: lamp panel, plate, bumper, finned diffuser
    add(box('graphite', (-0.82, 0.82), (0.70, 0.90), (-2.165, -2.1), 0.015))
    for s in (1, -1):
        for x in (0.38, 0.55, 0.72):
            add(box('tail', sorted((s * (x - 0.07), s * (x + 0.07))), (0.745, 0.855), (-2.175, -2.15)))
    add(box('black', (-0.22, 0.22), (0.54, 0.68), (-2.16, -2.1)))
    add(box('cream', (-0.2, 0.2), (0.555, 0.665), (-2.168, -2.12)))
    add(box('chrome', (-0.9, 0.9), (0.42, 0.52), (-2.2, -2.06), 0.03, seg))
    add(box('black', (-0.86, 0.86), (0.27, 0.42), (-2.16, -1.9), 0.02))
    for i in range(-3, 4):
        add(box('black', (i * 0.16 - 0.012, i * 0.16 + 0.012), (0.24, 0.42), (-2.2, -1.95)))

    # --- sides: skirts, mirrors, handles, door shut lines
    for s in (1, -1):
        sx = lambda a, b: sorted((s * a, s * b))  # noqa: E731
        add(box('black', sx(0.84, 0.94), (0.27, 0.40), (-0.84, 0.84), 0.02))
        add(box('p', sx(0.84, 0.99), (0.99, 1.085), (0.42, 0.57), 0.025, 2 if not lod else 1))
        add(box('chrome', sx(0.92, 0.985), (1.0, 1.075), (0.40, 0.425)))
        add(box('chrome', sx(0.88, 0.9), (0.85, 0.875), (-0.72, -0.56), 0.005))
        # Shoulder line: a lit crease that runs nose to tail above the arches.
        add(beam('p_hi', (s * 0.884, 0.835, 1.98), (s * 0.884, 0.835, -1.98), 0.03, 0.008 if not lod else 0, 1))
        if not lod:
            for z in (0.6, -0.8):
                add(box('p_seam', sx(0.881, 0.889), (0.40, 0.82), (z - 0.006, z + 0.006)))
            add(box('p_seam', sx(0.881, 0.889), (0.41, 0.422), (-0.8, 0.6)))
            # Checker band on the rear door, the reference sheet's race accent.
            pixel_art(add, CHECKER, {'1': 'black', '.': 'cream'}, s, HALF, -0.66, 0.5, 0.045, 0.012, 1.0)

    # --- livery: twin cream stripes over hood, scoop, roof and deck
    stripes = [(0.06, 0.2), (0.24, 0.27)]
    lift, thick = 0.002, 0.006
    for x0, x1 in stripes:
        for xs in ((x0, x1), (-x1, -x0)):
            for za, zb in ((2.06, 1.62), (1.0, 0.66), (-1.04, -1.9)):
                zs = sorted({za, zb, *[z for z, _ in TOP if zb < z < za]}, reverse=True)
                outline = [(z, ytop(z) + lift) for z in zs] + [(z, ytop(z) + lift + thick) for z in reversed(zs)]
                add(prism('cream', outline, *xs))
            add(box('cream', xs, (1.05, 1.05 + thick), (1.02, 1.6)))
            add(box('cream', xs, (1.475, 1.475 + thick), (zr1 - 0.02, zf1 + 0.03)))

    # --- 07 door plate and cherry badge: pixel cells on rounded plates
    for s in (1, -1):
        x = lambda d: sorted((s * HALF - s * 0.004, s * (HALF + d)))  # noqa: E731
        pz, py = -0.2, 0.63
        add(prism('black', rounded_rect(pz - 0.31, pz + 0.31, py - 0.17, py + 0.17, 0.06), *x(0.008)))
        add(prism('cream', rounded_rect(pz - 0.285, pz + 0.285, py - 0.145, py + 0.145, 0.045), *x(0.012)))
        cell = 0.05
        for k, ch in enumerate('07'):
            for r, row in enumerate(FONT[ch]):
                for c, bit in enumerate(row):
                    if bit != '1':
                        continue
                    u = (k * 4 + c) * cell - 0.175
                    zc = pz - u if s > 0 else pz + u  # reads front to back on both sides
                    yc = py + 0.1 - r * cell
                    add(box('black', x(0.016), (yc - cell * 0.44, yc + cell * 0.44), (zc - cell * 0.44, zc + cell * 0.44)))
        bz, by = 0.32, 0.63
        add(disc_x('black', *x(0.008), by, bz, 0.165, n))
        add(disc_x('cream', *x(0.012), by, bz, 0.145, n))
        px = 0.031
        for r, row in enumerate(CHERRY_ART):
            for c, ch in enumerate(row):
                if ch == '.':
                    continue
                u = c * px - 4 * px + px / 2
                zc = bz - u if s > 0 else bz + u
                yc = by + 4 * px - px / 2 - r * px
                colour = {'G': 'leaf', 'H': 'cream', 'R': 'red_dk'}[ch]
                add(box(colour, x(0.016), (yc - px / 2, yc + px / 2), (zc - px / 2, zc + px / 2)))
    return parts


# ---------------------------------------------------------------- V02 Mud Hound
# docs/VEHICLE_DESIGN.md V02: short-nose off-road buggy, visible roll cage,
# fat tyres, exposed springs, roof spare, front bull bar with twin square fog
# lamps; mustard / olive / black, gauge pod, open screen frame. Kit frame
# (src/kitModel.ts): half 0.95, hood 1.0 (z 0.7..1.7), deck 1.05 at z -1.2,
# roof 1.88, nose 1.81, tail -1.75, sill 0.6. Wheels x ±0.84, z ±1.175, r 0.43.
MZ, MR = 1.175, 0.43


def mud_hound(lod):
    seg = 1 if lod else 3
    n = 10 if lod else 22
    parts = []
    add = parts.append
    clear = 0.48
    # --- tub: side profile with arches, a low cockpit rail, sloped nose
    t0 = math.asin((0.55 - MR) / clear)
    profile = [(1.72, 0.62), (MZ + clear * math.cos(t0), 0.55)]
    profile += [(MZ + clear * math.cos(a), MR + clear * math.sin(a))
                for a in (t0 + (math.pi - t0) * i / n for i in range(n + 1))]
    profile += [(MZ - clear, 0.42), (-MZ + clear, 0.42)]
    t1 = math.acos((1.62 - MZ) / clear)
    profile += [(-MZ + clear * math.cos(a), MR + clear * math.sin(a))
                for a in ((math.pi - t1) * i / n for i in range(n + 1))]
    profile += [(-1.68, 0.62), (-1.7, 0.95), (-1.6, 0.985), (-1.0, 0.985), (-0.97, 0.86),
                (0.47, 0.86), (0.52, 1.0), (1.42, 0.955), (1.74, 0.80)]
    add(prism('p', profile, -0.74, 0.74, 0.06, seg))
    add(box('black', (-0.55, 0.55), (0.4, 0.9), (-1.6, 1.6)))
    # --- olive flares and black liners
    for z in (MZ, -MZ):
        for s in (1, -1):
            add(arc_band('olive', z, MR, clear, 0.585, -0.06, math.pi + 0.06, *sorted((s * 0.6, s * 1.07)), n, 0.04, seg))
            add(arc_band('black', z, MR, clear - 0.03, clear + 0.01, 0, math.pi, *sorted((s * 0.5, s * 1.05)), n))
            if not lod:
                for k in range(7):
                    a = 0.25 + k * (math.pi - 0.5) / 6
                    add(disc_x('steel', *sorted((s * 1.06, s * 1.08)), MR + 0.535 * math.sin(a), z + 0.535 * math.cos(a), 0.016, 6))
    # --- roll cage, screen frame, roof rack, light bar, spare, cargo
    hoop, r = -0.66, 0.045
    cage = [((0.66, 0.95, hoop), (0.64, 1.66, hoop)), ((0.64, 1.66, hoop), (0.6, 1.66, 0.06)),
            ((0.6, 1.66, 0.06), (0.66, 1.0, 0.52)), ((0.62, 1.6, hoop), (0.5, 0.97, -1.42)),
            ((0.6, 0.98, 0.53), (0.6, 1.32, 0.53))]
    for a, b in cage:
        add(tube('cage', a, b, r, 10))
        add(tube('cage', (-a[0], a[1], a[2]), (-b[0], b[1], b[2]), r, 10))
    for a, b in (((-0.64, 1.66, hoop), (0.64, 1.66, hoop)), ((-0.6, 1.66, 0.06), (0.6, 1.66, 0.06)),
                 ((-0.64, 1.3, hoop), (0.64, 1.3, hoop)), ((-0.62, 1.64, hoop), (0.62, 1.0, hoop)),
                 ((-0.6, 1.32, 0.53), (0.6, 1.32, 0.53))):
        add(tube('cage', a, b, r, 10))
    ry = 1.72
    for a, b in (((0.6, ry, -0.7), (0.6, ry, 0.14)), ((-0.6, ry, -0.7), (-0.6, ry, 0.14)),
                 ((-0.6, ry, -0.7), (0.6, ry, -0.7)), ((-0.6, ry, 0.14), (0.6, ry, 0.14))):
        add(tube('cage', a, b, 0.032, 8))
    if not lod:
        for zz in (-0.5, -0.3, -0.1):
            add(tube('cage', (-0.6, ry - 0.01, zz), (0.6, ry - 0.01, zz), 0.022, 8))
    add(box('black', (-0.52, 0.52), (1.74, 1.9), (0.08, 0.19), 0.02))
    for x in (-0.36, -0.12, 0.12, 0.36):
        add(box('lamp', (x - 0.09, x + 0.09), (1.77, 1.87), (0.19, 0.2)))
    add(revolve('rubber', [(0.17, -0.08), (0.29, -0.08), (0.3, 0.0), (0.29, 0.08), (0.17, 0.08)], n, 'y', (-0.12, 1.82, -0.33)))
    add(revolve('olive', [(0.03, -0.06), (0.17, -0.06), (0.17, 0.06), (0.03, 0.06)], n, 'y', (-0.12, 1.82, -0.33)))
    add(box('red', (-0.16, -0.08), (1.74, 1.91), (-0.64, -0.02)))
    add(box('red', (0.34, 0.56), (1.74, 1.93), (-0.2, 0.06), 0.03, 2))
    add(box('steel', (-0.56, -0.32), (1.74, 1.86), (-0.66, -0.22), 0.02))
    # --- bull bar, fog lamps, winch, hooks, skid
    for a, b in (((-0.92, 0.52, 1.8), (0.92, 0.52, 1.8)), ((-0.42, 0.96, 1.74), (0.42, 0.96, 1.74))):
        add(tube('cage', a, b, r, 10))
    for s in (1, -1):
        add(tube('cage', (s * 0.42, 0.36, 1.78), (s * 0.42, 0.96, 1.74), r, 10))
        add(tube('cage', (s * 0.92, 0.52, 1.8), (s * 0.86, 0.52, 1.66), r, 10))
        xs = sorted((s * 0.13, s * 0.35))
        add(box('black', xs, (0.6, 0.82), (1.74, 1.88), 0.02))
        add(box('fog', sorted((s * 0.16, s * 0.32)), (0.63, 0.79), (1.87, 1.892)))
        add(box('red', sorted((s * 0.54, s * 0.64)), (0.3, 0.46), (1.7, 1.86), 0.015))
        # Round headlamps in the nose.
        add(disc_z('black', s * 0.56, 0.71, 1.66, 1.75, 0.075, n))
        add(disc_z('lamp', s * 0.56, 0.71, 1.68, 1.758, 0.058, n))
    add(disc_x('steel_dk', -0.14, 0.14, 0.42, 1.78, 0.07, n))
    add(box('steel', (-0.5, 0.5), (0.3, 0.42), (1.3, 1.76), 0.02))
    add(box('steel_dk', (-0.4, 0.4), (0.64, 0.78), (1.66, 1.74)))
    for i in range(5):
        add(box('black', (-0.38 + i * 0.19 - 0.02, -0.38 + i * 0.19 + 0.02), (0.65, 0.77), (1.66, 1.745)))
    # --- springs and shocks, rock sliders, flaps, bumper, exhaust
    for z in (MZ, -MZ):
        for s in (1, -1):
            add(tube('chrome', (s * 0.6, 0.5, z), (s * 0.6, 0.92, z), 0.026, 8))
            if not lod:
                for k in range(5):
                    add(revolve('red', [(0.05, -0.014), (0.075, -0.014), (0.075, 0.014), (0.05, 0.014)], 12, 'y',
                                (s * 0.6, 0.55 + k * 0.075, z)))
    for s in (1, -1):
        add(tube('cage', (s * 0.8, 0.4, 0.5), (s * 0.8, 0.4, -0.7), r, 10))
        add(tube('cage', (s * 0.8, 0.4, 0.5), (s * 0.68, 0.46, 0.5), 0.04, 8))
        add(tube('cage', (s * 0.8, 0.4, -0.7), (s * 0.68, 0.46, -0.7), 0.04, 8))
        add(box('rubber', sorted((s * 0.64, s * 0.98)), (0.16, 0.56), (-1.72, -1.68)))
        # Tail lamps.
        add(box('black', sorted((s * 0.25, s * 0.53)), (0.62, 0.9), (-1.74, -1.66), 0.015))
        add(box('tail', sorted((s * 0.31, s * 0.47)), (0.67, 0.85), (-1.745, -1.73)))
    add(box('black', (-0.84, 0.84), (0.38, 0.52), (-1.78, -1.62), 0.025, seg))
    add(tube('chrome', (-0.4, 0.46, -1.1), (-0.4, 0.46, -1.84), 0.055, 12))
    add(disc_z('black', -0.4, 0.46, -1.845, -1.835, 0.035, 10))
    # --- interior: buckets, harness, dash and gauge pod
    for sx in (0.27, -0.27):
        add(box('navy', (sx - 0.2, sx + 0.2), (0.84, 1.36), (-0.86, -0.7), 0.04, 2))
        add(box('navy_dk', (sx - 0.2, sx + 0.2), (0.84, 0.94), (-0.7, -0.3), 0.03, 2))
        for dx in (-0.07, 0.07):
            add(box('red', (sx + dx - 0.02, sx + dx + 0.02), (0.94, 1.3), (-0.7, -0.68)))
    add(box('dash', (-0.62, 0.62), (0.86, 1.04), (0.36, 0.52), 0.02))
    add(box('black', (0.06, 0.3), (0.98, 1.14), (0.28, 0.4), 0.02))
    add(disc_z('gauge', 0.18, 1.06, 0.27, 0.285, 0.055, 12))
    add(box('orange', (0.17, 0.19), (1.05, 1.1), (0.264, 0.27)))
    # --- livery: hood stripes, louvres, 02 roundels, rally slashes
    hood = [(1.42, 0.955), (0.52, 1.0)]
    for xs in ((0.06, 0.16), (-0.16, -0.06)):
        outline = [(1.4, 0.957), (0.56, 0.999), (0.56, 1.005), (1.4, 0.963)]
        add(prism('cream', outline, *xs))
        add(box('cream', xs, (0.985, 0.991), (-1.6, -1.02)))
    if not lod:
        for k in range(5):
            z = 0.84 + k * 0.085
            y = hood[1][1] + (hood[0][1] - hood[1][1]) * (z - 0.52) / 0.9
            for xs in ((0.24, 0.5), (-0.5, -0.24)):
                add(box('black', xs, (y - 0.004, y + 0.004), (z - 0.014, z + 0.014)))
    for s in (1, -1):
        x = lambda d: sorted((s * 0.736, s * (0.74 + d)))  # noqa: E731
        add(disc_x('black', *x(0.008), 0.64, -0.26, 0.17, n))
        add(disc_x('cream', *x(0.012), 0.64, -0.26, 0.15, n))
        pixel_art(add, text_rows('02'), {'1': 'black'}, s, 0.74, -0.26, 0.64, 0.034)
        if not lod:
            for z0, colour in ((0.12, 'black'), (0.26, 'cream')):
                slash = [(z0, 0.5), (z0 + 0.09, 0.5), (z0 + 0.09 + 0.28, 0.82), (z0 + 0.28, 0.82)]
                add(prism(colour, slash, *x(0.01)))
    return parts


def mud_wheel(lod):
    """Off-road wheel, axle on x, outer face +x, centred on the origin."""
    n = 12 if lod else 28
    R, w = 0.43, 0.21
    parts = [revolve('rubber', [(0.27, -w), (R - 0.05, -w), (R - 0.012, -w + 0.035), (R, -w + 0.08),
                                (R, w - 0.08), (R - 0.012, w - 0.035), (R - 0.05, w), (0.27, w)], n)]
    parts.append(disc_x('olive', -w + 0.03, w - 0.07, 0, 0, 0.275, n))
    parts.append(revolve('cream', [(0.235, w - 0.075), (0.27, w - 0.075), (0.27, w - 0.035), (0.235, w - 0.035)], n))
    parts.append(disc_x('olive_dk', w - 0.072, w - 0.05, 0, 0, 0.2, n))
    parts.append(disc_x('chrome', w - 0.06, w - 0.02, 0, 0, 0.07, 12))
    if not lod:
        for i in range(16):
            a = i * 2 * math.pi / 16
            parts.append(disc_x('steel', w - 0.04, w - 0.025, 0.253 * math.cos(a), 0.253 * math.sin(a), 0.012, 6))
        for i in range(20):
            a = i * 2 * math.pi / 20
            x0, x1 = (-w + 0.035, -0.015) if i % 2 else (0.015, w - 0.035)
            c, s_ = math.cos(a), math.sin(a)
            parts.append(beam('rubber_lt', (x0, (R + 0.006) * c, (R + 0.006) * s_), (x1, (R + 0.006) * c, (R + 0.006) * s_), 0.05))
    return parts


# ---------------------------------------------------------------- V03 Pocket Rocket
# Open kart: short pointed nose, side pods with round number boards, exposed
# finned rear engine and one short exhaust, low roll hoop. Teal / cream / red.
# Kit frame: half 0.52, hood 0.55 (z 0.5..1.35), deck 0.72 at z -1.05, roof
# 0.94, nose 1.44, tail -1.44, sill 0.22. Wheels x ±0.66, z ±0.85, r 0.25.
def section(z, half, bottom, top, k=10, round_=0.55):
    """Rounded cross-section ring (superellipse) at z."""
    mid, hh = (bottom + top) / 2, (top - bottom) / 2
    pts = []
    for i in range(k):
        a = i * 2 * math.pi / k + math.pi / k
        c, s_ = math.cos(a), math.sin(a)
        pts.append((half * math.copysign(abs(c) ** round_, c), mid + hh * math.copysign(abs(s_) ** round_, s_), z))
    return pts


def pocket_rocket(lod):
    seg = 1 if lod else 3
    n = 10 if lod else 22
    k = 10 if lod else 16
    parts = []
    add = parts.append
    add(box('graphite', (-0.42, 0.42), (0.1, 0.2), (-1.28, 1.26), 0.03, 2))
    # --- nose cone lofted from rounded sections, red tip
    cone = [(0.42, 0.44, 0.17, 0.48), (0.8, 0.36, 0.17, 0.42), (1.1, 0.25, 0.17, 0.35), (1.34, 0.15, 0.18, 0.29)]
    add(Part('p').solid([section(z, h, b, t, k) for z, h, b, t in cone]))
    add(Part('red').solid([section(1.33, 0.15, 0.18, 0.29, k), section(1.42, 0.12, 0.19, 0.27, k),
                           section(1.47, 0.07, 0.2, 0.25, k)]))
    add(tube('chrome', (-0.5, 0.2, 1.43), (0.5, 0.2, 1.43), 0.028, 10))
    for s in (1, -1):
        add(tube('chrome', (s * 0.5, 0.2, 1.43), (s * 0.4, 0.17, 1.2), 0.026, 8))
    # --- side pods with number boards, cockpit sides
    for s in (1, -1):
        xs = sorted((s * 0.3, s * 0.54))
        add(box('p', xs, (0.17, 0.5), (-0.55, 0.42), 0.07, seg))
        add(box('cream', sorted((s * 0.3, s * 0.545)), (0.455, 0.475), (-0.48, 0.36)))
        add(disc_x('cream', *sorted((s * 0.53, s * 0.552)), 0.33, -0.08, 0.13, n))
        add(disc_x('red', *sorted((s * 0.528, s * 0.548)), 0.33, -0.08, 0.145, n))
        pixel_art(add, FONT['3'], {'1': 'red'}, s, 0.552, -0.08, 0.33, 0.04, 0.012)
        add(box('p', sorted((s * 0.24, s * 0.32)), (0.18, 0.44), (-0.3, 0.55), 0.03, 2))
    # --- seat, roll hoop, steering, gauge
    add(box('navy', (-0.24, 0.24), (0.18, 0.34), (-0.66, -0.22), 0.04, 2))
    add(box('navy', (-0.24, 0.24), (0.2, 0.76), (-0.74, -0.6), 0.05, 2))
    for s in (1, -1):
        add(tube('graphite', (s * 0.25, 0.3, -0.8), (s * 0.22, 0.95, -0.8), 0.04, 10))
    add(tube('graphite', (-0.22, 0.95, -0.8), (0.22, 0.95, -0.8), 0.04, 10))
    add(tube('graphite', (0, 0.36, 0.5), (0, 0.6, 0.16), 0.022, 8))
    add(disc_z('graphite', 0, 0.62, 0.11, 0.14, 0.12, n))
    add(disc_z('mustard', 0, 0.62, 0.105, 0.145, 0.035, 10))
    add(disc_z('gauge', 0.16, 0.5, 0.52, 0.55, 0.045, 10))
    # --- finned air-cooled engine, intake, exhaust, rear bar
    add(box('steel', (-0.26, 0.26), (0.2, 0.6), (-1.3, -0.82), 0.04, 2))
    for i in range(7):
        y = 0.25 + i * 0.05
        add(box('graphite' if i % 2 else 'steel_dk', (-0.32, 0.32), (y, y + 0.022), (-1.28, -0.84), 0.006 if not lod else 0))
    add(box('mustard', (-0.17, 0.17), (0.6, 0.69), (-1.2, -0.92), 0.03, 2))
    add(tube('chrome', (0.18, 0.34, -1.22), (0.3, 0.34, -1.56), 0.045, 12))
    add(disc_z('black', 0.3, 0.34, -1.565, -1.55, 0.028, 10))
    add(tube('chrome', (-0.5, 0.2, -1.43), (0.5, 0.2, -1.43), 0.028, 10))
    for s in (1, -1):
        add(tube('chrome', (s * 0.5, 0.2, -1.43), (s * 0.4, 0.17, -1.24), 0.026, 8))
        add(box('tail', sorted((s * 0.08, s * 0.2)), (0.3, 0.38), (-1.31, -1.29)))
    # Cream racing stripe down the nose.
    add(Part('cream').solid([[(x, t + 0.004, z) for x in (-0.05, 0.05)] + [(x, t + 0.01, z) for x in (0.05, -0.05)]
                             for z, h, b, t in cone[:3]]))
    return parts


def kart_wheel(lod):
    n = 12 if lod else 26
    R, w = 0.25, 0.13
    return [revolve('rubber', [(0.16, -w), (R - 0.03, -w), (R, -w + 0.04), (R, w - 0.04), (R - 0.03, w), (0.16, w)], n),
            disc_x('cream', -w + 0.02, w - 0.03, 0, 0, 0.165, n),
            disc_x('red', w - 0.035, w - 0.015, 0, 0, 0.11, n),
            disc_x('chrome', w - 0.02, w + 0.005, 0, 0, 0.045, 10)]


CARS = {
    'cherry-smooth': dict(paint='#C63832', asset='vehicle_cherry_bomb_body', body=lambda lod: cherry_bomb(lod),
                          wheel=None, track=1.6, base=2.65, radius=0.34),
    'mudhound-smooth': dict(paint='#D19D38', asset='vehicle_mud_hound_body', body=mud_hound, wheel=mud_wheel,
                            track=1.68, base=2.35, radius=0.43),
    'pocketrocket-smooth': dict(paint='#419E9B', asset='vehicle_pocket_rocket_body', body=pocket_rocket,
                                wheel=kart_wheel, track=1.32, base=1.7, radius=0.25),
}


# ---------------------------------------------------------------- Blender side
def srgb_to_linear(c):
    return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92


def colour_of(key):
    mat, value = COLOURS[key]
    if mat == 'paint':
        return mat, (value, value, value)
    return mat, tuple(srgb_to_linear(v / 255) for v in bytes.fromhex(value[1:]))


def realise(parts, name, collection):
    """Turns parts into Blender objects (bevel modifiers live), one per part."""
    objects = []
    for i, part in enumerate(parts):
        bmesh.ops.recalc_face_normals(part.bm, faces=part.bm.faces)
        me = bpy.data.meshes.new(f'{name}.{i:03d}.{part.colour}')
        part.bm.to_mesh(me)
        part.bm.free()
        ob = bpy.data.objects.new(me.name, me)
        collection.objects.link(ob)
        ob['colour'] = part.colour
        if part.bevel > 0:
            mod = ob.modifiers.new('Bevel', 'BEVEL')
            mod.width, mod.segments = part.bevel, part.segments
            mod.limit_method = 'ANGLE'
            mod.angle_limit = math.radians(30)
            mod.use_clamp_overlap = True
        objects.append(ob)
    return objects


def harvest(objects):
    """Evaluated triangles per material: positions, smooth corner normals, colours."""
    groups = {}
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for ob in objects:
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(depsgraph))
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(38))
        me.calc_loop_triangles()
        normals = me.corner_normals
        mat, col = colour_of(ob['colour'])
        gr = groups.setdefault(mat, dict(pos=[], nrm=[], col=[], idx=[]))
        for tri in me.loop_triangles:
            for vi, li in zip(tri.vertices, tri.loops):
                co, no = me.vertices[vi].co, normals[li].vector
                gr['idx'].append(len(gr['pos']))
                gr['pos'].append((co.x, co.z, -co.y))
                gr['nrm'].append((no.x, no.z, -no.y))
                gr['col'].append(col)
        bpy.data.meshes.remove(me)
    return groups


def weld(gr):
    seen, pos, nrm, col, remap = {}, [], [], [], []
    for p, nr, c in zip(gr['pos'], gr['nrm'], gr['col']):
        key = (*(round(v, 5) for v in p), *(round(v, 4) for v in nr), *(round(v, 4) for v in c))
        if key not in seen:
            seen[key] = len(pos)
            pos.append(p)
            nrm.append(nr)
            col.append(c)
        remap.append(seen[key])
    return dict(pos=pos, nrm=nrm, col=col, idx=[remap[i] for i in gr['idx']])


def write_glb(parts, path, paint):
    """parts: [(node name, {material: arrays})]; same layout as voxel_hd.py."""
    binary = bytearray()
    views, accessors, materials, meshes, nodes = [], [], [], [], []
    mat_index = {}

    def view(data, target):
        while len(binary) % 4:
            binary.append(0)
        views.append(dict(buffer=0, byteOffset=len(binary), byteLength=len(data), target=target))
        binary.extend(data)
        return len(views) - 1

    for name, groups in parts:
        prims = []
        for mat in ('paint', 'trim', 'glow', 'glass'):
            if mat not in groups:
                continue
            gr = weld(groups[mat])
            if mat not in mat_index:
                label = paint if mat == 'paint' else mat
                base = [srgb_to_linear(v / 255) for v in bytes.fromhex(paint[1:])] if mat == 'paint' else [1, 1, 1]
                materials.append(dict(name=label, pbrMetallicRoughness=dict(
                    baseColorFactor=base + [1], metallicFactor=0, roughnessFactor=0.85)))
                mat_index[mat] = len(materials) - 1
            flat = lambda key: [c for p in gr[key] for c in p]  # noqa: E731
            pos = flat('pos')
            count = len(gr['pos'])
            accessors.append(dict(bufferView=view(struct.pack(f'<{len(pos)}f', *pos), 34962), componentType=5126,
                                  count=count, type='VEC3', min=[min(pos[i::3]) for i in range(3)],
                                  max=[max(pos[i::3]) for i in range(3)]))
            nrm = flat('nrm')
            accessors.append(dict(bufferView=view(struct.pack(f'<{len(nrm)}f', *nrm), 34962),
                                  componentType=5126, count=count, type='VEC3'))
            col = flat('col')
            accessors.append(dict(bufferView=view(struct.pack(f'<{len(col)}f', *col), 34962),
                                  componentType=5126, count=count, type='VEC3'))
            accessors.append(dict(bufferView=view(struct.pack(f'<{len(gr["idx"])}I', *gr['idx']), 34963),
                                  componentType=5125, count=len(gr['idx']), type='SCALAR'))
            k = len(accessors)
            prims.append(dict(attributes=dict(POSITION=k - 4, NORMAL=k - 3, COLOR_0=k - 2), indices=k - 1,
                              material=mat_index[mat]))
        meshes.append(dict(name=name, primitives=prims))
        nodes.append(dict(name=name, mesh=len(meshes) - 1, extras=dict(smooth=True)))
    while len(binary) % 4:
        binary.append(0)
    doc = dict(asset=dict(version='2.0', generator='pixel-motor-mayhem blender_smooth_cars.py'), scene=0,
               scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes,
               materials=materials, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(binary))])
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binary))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js
    out += struct.pack('<II', len(binary), 0x004E4942) + bytes(binary)
    path.write_bytes(out)


def build(name, spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    built, stats = [], {}
    nodes = [('Body', spec['body'], 0), ('BodyLod1', spec['body'], 1)]
    if spec['wheel']:
        nodes += [('Wheel', spec['wheel'], 0), ('WheelLod1', spec['wheel'], 1)]
    for node, fn, lod in nodes:
        col = bpy.data.collections.new(node)
        scene.collection.children.link(col)
        groups = harvest(realise(fn(lod), node, col))
        stats[node[0].lower() + node[1:]] = sum(len(g['idx']) // 3 for g in groups.values())
        built.append((node, groups))
        if node != 'Body':
            col.hide_viewport = col.hide_render = True
    OUT.mkdir(parents=True, exist_ok=True)
    write_glb(built, OUT / f'{name}.glb', spec['paint'])
    pts = [p for g in built[0][1].values() for p in g['pos']]
    lo = [round(min(p[i] for p in pts), 3) for i in range(3)]
    hi = [round(max(p[i] for p in pts), 3) for i in range(3)]
    ht, hb, r = spec['track'] / 2, spec['base'] / 2, spec['radius']
    blend = ART / name / f'{name}.blend'
    info = dict(schemaVersion=2, assetId=spec['asset'], style='hybrid-smooth', unit='m',
                axis=dict(up='+Y', forward='+Z'), mesh=f'{name}.glb', source=str(blend.relative_to(ROOT)),
                paintMaterial=spec['paint'], triangles=stats, bounds=dict(min=lo, max=hi),
                sockets={f'wheel_{a}{b}': [x, r, z] for a, z in (('F', hb), ('R', -hb)) for b, x in (('L', ht), ('R', -ht))})
    (OUT / f'{name}.json').write_text(json.dumps(info, indent=1))
    blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    print(f'{name}: triangles {stats} bounds {lo} {hi}')


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for name in argv or CARS:
        build(name, CARS[name])


if __name__ == '__main__':
    try:
        main()
    except Exception:
        import traceback
        traceback.print_exc()
        sys.exit(1)
