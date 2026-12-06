"""High-detail voxel cars: 1/32 m cells, layered parts, baked AO and edge light.

The look target is a "toy diorama" voxel car: every part is its own stepped
block (fenders, bull bar, cage, rack, lamps), panels carry seams, decals and
grime, crevices darken and top edges catch light. All of that is baked into
vertex colours so the game keeps its single flat-shaded Lambert pass
(src/coloredMesh.ts) and the paint stays recolourable:

  material '<paintMaterials[1]>'  vertex colour = shade factor, times paint
  material 'trim'                 vertex colour = final linear colour
  material 'glow'                 vertex colour = unlit lamp colour
  material 'glass'                vertex colour = tinted see-through glazing

Output per car: public/assets/<name>.glb (nodes 'Body', 'BodyLod1' and, for
cars whose wheels are not shop parts, 'Wheel' and 'WheelLod1'),
<name>.json (bounds, sockets, stats) and <name>-stack.png (slice atlas).
Run: python3 tools/voxel_hd.py [mudhound|cherry-hd]
"""
import json
import struct
from math import pi
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path('public/assets')
CELL = 1 / 32
AO = [0.42, 0.62, 0.82, 1.0]

# name -> (material, value). Paint values are shade factors over the paint.
PALETTE = {
    'p_lo': ('paint', 0.74), 'p': ('paint', 1.0), 'p_hi': ('paint', 1.16), 'p_seam': ('paint', 0.4),
    'olive': ('trim', '#5E6B3A'), 'olive_dk': ('trim', '#47512C'), 'olive_hi': ('trim', '#76844A'),
    'black': ('trim', '#24282D'), 'cage': ('trim', '#2E3338'), 'steel': ('trim', '#7A8584'),
    'steel_dk': ('trim', '#4C5458'), 'chrome': ('trim', '#C9D1D3'), 'cream': ('trim', '#F5E6C8'),
    'red': ('trim', '#B63832'), 'red_dk': ('trim', '#8A2926'), 'navy': ('trim', '#263447'),
    'navy_dk': ('trim', '#1B2536'), 'mud': ('trim', '#6B4A2B'), 'mud_lt': ('trim', '#86613A'),
    'rubber': ('trim', '#23262B'), 'rubber_lt': ('trim', '#3A3F46'), 'orange': ('trim', '#E8762D'),
    'dash': ('trim', '#33393F'), 'wood': ('trim', '#8C5A33'),
    'lamp': ('glow', '#FFF6DA'), 'lamp_dim': ('glow', '#FFD98A'), 'fog': ('glow', '#FFE07A'),
    'tail': ('glow', '#FF4B3A'), 'gauge': ('glow', '#F7EBC8'), 'amber': ('glow', '#FFB43C'),
    'lime': ('trim', '#A8D42A'), 'yellow': ('trim', '#F2C53D'), 'graphite': ('trim', '#2F333B'),
    'leather': ('trim', '#943C37'), 'leaf': ('trim', '#4E8A3A'),
    'glass': ('glass', '#2A3B5C'), 'glass_hi': ('glass', '#4A6390'),
}
NAMES = list(PALETTE)
EMPTY = -2  # carved: blocks lower-priority layers, becomes air


class Grid:
    """Cell-centre coordinate arrays plus a first-writer-wins colour volume."""

    def __init__(self, lo, hi, cell=CELL):
        self.lo = np.array(lo, float)
        self.c = cell
        self.n = np.round((np.array(hi, float) - self.lo) / cell).astype(int)
        axes = [self.lo[a] + (np.arange(self.n[a]) + 0.5) * cell for a in range(3)]
        self.X, self.Y, self.Z = np.meshgrid(*axes, indexing='ij')
        self.I, self.J, self.K = np.meshgrid(*[np.arange(v) for v in self.n], indexing='ij')
        self.v = np.full(self.n, -1, np.int16)

    def put(self, mask, name):
        free = (self.v == -1) & mask
        self.v[free] = EMPTY if name is None else NAMES.index(name)

    def done(self):
        self.v[self.v == EMPTY] = -1
        return self.v


def seg(g, a, b, r):
    """Mask of cells within r of segment ab."""
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    px, py, pz = g.X - a[0], g.Y - a[1], g.Z - a[2]
    t = np.clip((px * ab[0] + py * ab[1] + pz * ab[2]) / max(1e-9, ab @ ab), 0, 1)
    return np.sqrt((px - ab[0] * t) ** 2 + (py - ab[1] * t) ** 2 + (pz - ab[2] * t) ** 2) < r


def mirrored(g, a, b, r):
    return seg(g, a, b, r) | seg(g, (-a[0], a[1], a[2]), (-b[0], b[1], b[2]), r)


def box(g, x, y, z):
    """x is |x| range (mirrored), y and z absolute ranges."""
    ax = np.abs(g.X)
    return (x[0] < ax) & (ax < x[1]) & (y[0] < g.Y) & (g.Y < y[1]) & (z[0] < g.Z) & (g.Z < z[1])


FONT = {'0': ['111', '101', '101', '101', '111'], '2': ['111', '001', '111', '100', '111'],
        '7': ['111', '001', '010', '010', '010']}


def glyphs(text, col, row):
    """Mask lookup for a 3x5 pixel string, col/row in cells from its top-left."""
    out = np.zeros(col.shape, bool)
    for n, ch in enumerate(text):
        c = col - n * 4
        ok = (c >= 0) & (c < 3) & (row >= 0) & (row < 5)
        bits = np.array([[FONT[ch][r][q] == '1' for q in range(3)] for r in range(5)])
        out |= ok & bits[np.clip(row, 0, 4), np.clip(c, 0, 2)]
    return out


# ---------------------------------------------------------------- V02 HD
# docs/VEHICLE_DESIGN.md V02: short-nose off-road buggy, visible roll cage,
# fat tyres, exposed springs, small roof spare, front bull bar with twin square
# fog lamps; mustard / olive / black, exposed gauge pod, open screen frame.
MUD = dict(name='mudhound', asset='vehicle_mud_hound_body', paint='#D19D38',
           track=1.68, base=2.35, radius=0.43, tire_width=0.42)
WZ, WR = 1.175, 0.43


def mud_hound():
    g = Grid((-1.125, 0, -1.84), (1.125, 2.0, 1.92))  # x edges on cell multiples: symmetric
    X, Y, Z = g.X, g.Y, g.Z
    ax = np.abs(X)
    wd = np.hypot(np.abs(Z) - WZ, Y - WR)  # distance to the nearest wheel axis
    hashv = (g.I * 7 + g.J * 13 + g.K * 5) % 11
    put = g.put

    # --- roof rack, light bar, spare, cargo (sits on the cage roof at 1.66)
    rack_y = 1.72
    put(box(g, (0, 0.5), (1.75, 1.88), (0.1, 0.19)) & (Z > 0.16) &
        ((np.abs(ax - 0.12) < 0.08) | (np.abs(ax - 0.36) < 0.08)) & (np.abs(Y - 1.815) < 0.045),
        'lamp')
    put(box(g, (0, 0.5), (1.75, 1.88), (0.1, 0.19)) & (Z > 0.16) & (np.abs(Y - 1.815) >= 0.045), 'lamp_dim')
    put(box(g, (0, 0.52), (1.74, 1.9), (0.08, 0.19)), 'black')
    rack = (mirrored(g, (0.6, rack_y, -0.7), (0.6, rack_y, 0.14), 0.032) |
            seg(g, (-0.6, rack_y, -0.7), (0.6, rack_y, -0.7), 0.032) |
            seg(g, (-0.6, rack_y, 0.14), (0.6, rack_y, 0.14), 0.032))
    for zz in (-0.5, -0.3, -0.1):
        rack |= seg(g, (-0.6, rack_y - 0.01, zz), (0.6, rack_y - 0.01, zz), 0.022)
    put(rack, 'cage')
    sr = np.hypot(X + 0.12, Z + 0.33)
    spare = (sr < 0.29) & (1.73 < Y) & (Y < 1.9)
    put(spare & (np.abs(X + 0.12) < 0.04) & (Y > 1.84), 'red')  # tie-down strap
    put(spare & (sr > 0.255) & ((g.K + g.I) % 3 == 0), 'rubber')
    put(spare & (sr > 0.16), 'rubber_lt')
    put(spare & (sr < 0.05) & (Y > 1.84), 'steel')
    put(spare & (sr < 0.16), 'olive')
    can = box(g, (0.34, 0.56), (1.74, 1.93), (-0.2, 0.06)) & (X > 0)
    put(can & (Y > 1.89) & (np.abs(X - 0.4) < 0.04) & (np.abs(Z + 0.15) < 0.04), 'steel')  # cap
    put(can & (Y > 1.88) & ~((np.abs(X - 0.5) < 0.03)), None)
    put(can & (np.abs(Y - 1.83) < 0.016), 'red_dk')
    put(can, 'red')
    tool = box(g, (0.32, 0.56), (1.74, 1.86), (-0.66, -0.22)) & (X < 0)
    put(tool & (np.abs(Y - 1.81) < 0.016), 'steel_dk')
    put(tool & (np.abs(Z + 0.44) < 0.04) & (Y > 1.83), 'black')
    put(tool, 'steel')

    # --- roll cage
    hoop = -0.66
    cage = [((0.66, 0.95, hoop), (0.64, 1.66, hoop)), ((-0.64, 1.66, hoop), (0.64, 1.66, hoop)),
            ((0.64, 1.66, hoop), (0.6, 1.66, 0.06)), ((-0.6, 1.66, 0.06), (0.6, 1.66, 0.06)),
            ((0.6, 1.66, 0.06), (0.66, 1.0, 0.52)), ((0.62, 1.6, hoop), (0.5, 0.95, -1.42)),
            ((-0.64, 1.3, hoop), (0.64, 1.3, hoop))]
    m = np.zeros(g.n, bool)
    for a, b in cage:
        m |= mirrored(g, a, b, 0.045)
    m |= seg(g, (-0.62, 1.64, hoop), (0.62, 1.0, hoop), 0.04)  # diagonal brace
    put(m, 'cage')
    # Red window nets between hoop and A pillar.
    net = (np.abs(ax - 0.665) < 0.02) & (-0.6 < Z) & (Z < 0.18) & (1.02 < Y) & (Y < 1.42)
    put(net & ((g.K % 3 == 0) | (g.J % 3 == 0)), 'red')
    put(net, None)

    # --- bull bar, fog lamps, winch, tow hooks
    fog = box(g, (0.13, 0.35), (0.6, 0.82), (1.74, 1.88))
    put(fog & (Z > 1.84) & (np.abs(ax - 0.24) < 0.08) & (np.abs(Y - 0.71) < 0.08), 'fog')
    put(fog & (Z > 1.84) & (np.abs(ax - 0.24) < 0.1) & (np.abs(Y - 0.71) < 0.1), 'chrome')
    put(fog, 'black')
    bar = (seg(g, (-0.92, 0.52, 1.8), (0.92, 0.52, 1.8), 0.05) |
           mirrored(g, (0.42, 0.36, 1.78), (0.42, 0.96, 1.74), 0.045) |
           seg(g, (-0.42, 0.96, 1.74), (0.42, 0.96, 1.74), 0.045) |
           mirrored(g, (0.92, 0.52, 1.8), (0.86, 0.52, 1.7), 0.045))
    put(bar, 'cage')
    drum = (np.hypot(Y - 0.42, Z - 1.78) < 0.07) & (ax < 0.14)
    put(drum & (ax > 0.11), 'black')
    put(drum & (g.I % 2 == 0), 'steel')
    put(drum, 'steel_dk')
    hook = box(g, (0.54, 0.64), (0.3, 0.46), (1.7, 1.86))
    put(hook & (np.abs(Y - 0.38) < 0.03) & (Z > 1.76), None)
    put(hook, 'red')
    put(box(g, (0, 0.5), (0.3, 0.42), (1.3, 1.74)) & (Y < 0.3 + (Z - 1.3) * 0.25), 'steel')  # skid

    # --- springs and shocks in the wheel wells
    sx = 0.6
    sd = np.hypot(ax - sx, np.abs(Z) - WZ)
    well_y = (0.5 < Y) & (Y < 0.9)
    put(well_y & (sd < 0.075) & (sd > 0.045) & ((g.J + (np.arctan2(Z, ax - sx) > 0)) % 3 == 0), 'red')
    put(well_y & (sd < 0.03) & (Y > 0.7), 'chrome')
    put(well_y & (sd < 0.04) & (Y <= 0.7), 'black')

    # --- fender flares with rivets
    # Two-step flare: a narrow inner arch and a wider outer lip.
    fender = (0.48 < wd) & (wd < 0.565) & (0.6 < ax) & (ax < 1.07) & (Y > 0.66)
    fender &= (wd < 0.53) | (ax > 0.7)
    phi = np.arctan2(Y - WR, np.abs(Z) - WZ)
    rivet = fender & (ax > 1.04) & (np.abs(wd - 0.53) < 0.018) & (np.mod(phi * 0.53, 0.13) < 0.032)
    put(rivet, 'steel')
    put(fender & (ax > 1.04), 'olive_dk')
    put(fender, 'olive')
    put((wd < 0.48) & (ax > 0.56), None)  # tyre clearance through everything below

    # --- rock sliders, mud flaps, rear bumper, exhaust
    put(mirrored(g, (0.8, 0.4, 0.5), (0.8, 0.4, -0.7), 0.045) |
        mirrored(g, (0.8, 0.4, 0.5), (0.68, 0.46, 0.5), 0.04) |
        mirrored(g, (0.8, 0.4, -0.7), (0.68, 0.46, -0.7), 0.04), 'cage')
    flap = box(g, (0.64, 0.98), (0.16, 0.56), (-1.7, -1.66))
    put(flap & (g.J % 4 == 0) & (ax > 0.7), 'rubber_lt')
    put(flap, 'rubber')
    bump = box(g, (0, 0.84), (0.38, 0.52), (-1.68, -1.55))
    put(bump & (Y > 0.49) & ((g.I + g.K) % 2 == 0), 'steel')
    put(bump, 'black')
    pipe = seg(g, (-0.4, 0.46, -1.1), (-0.4, 0.46, -1.72), 0.055)
    put(pipe & (Z < -1.69) & (np.hypot(X + 0.4, Y - 0.46) < 0.03), 'black')
    put(pipe, 'chrome')

    # --- interior: seats, harness, dash, gauge, shifter
    for sxs in (0.27, -0.27):
        dx = np.abs(X - sxs)
        put((dx < 0.2) & (-0.84 < Z) & (Z < -0.7) & (0.62 < Y) & (Y < 1.36) & (np.abs(dx - 0.07) < 0.018)
            & (Z > -0.73), 'red')
        put((dx < 0.2) & (-0.84 < Z) & (Z < -0.7) & (1.2 < Y) & (Y < 1.36) & (dx > 0.12), None)
        put((dx < 0.2) & (-0.84 < Z) & (Z < -0.7) & (0.62 < Y) & (Y < 1.36), 'navy')
        put((dx < 0.2) & (-0.7 <= Z) & (Z < -0.3) & (0.62 < Y) & (Y < 0.86) & (dx > 0.14), 'navy_dk')
        put((dx < 0.2) & (-0.7 <= Z) & (Z < -0.3) & (0.62 < Y) & (Y < 0.8), 'navy')
    put(box(g, (0, 0.62), (0.6, 1.06), (0.38, 0.52)) & (Y < 1.06 - (Z - 0.38) * 0.4), 'dash')
    pod = box(g, (0, 0.2), (0.98, 1.14), (0.28, 0.4)) & (X > 0.06)
    put(pod & (Z < 0.31) & (np.abs(X - 0.18) < 0.025) & (np.abs(Y - 1.08) < 0.02), 'orange')
    put(pod & (Z < 0.31) & (np.hypot(np.abs(X - 0.18) * 0.9, Y - 1.06) < 0.06), 'gauge')
    put(pod, 'black')
    put(seg(g, (0, 0.62, 0.0), (0, 0.98, 0.06), 0.022) & (Y > 0.92), 'red')
    put(seg(g, (0, 0.62, 0.0), (0, 0.98, 0.06), 0.018), 'steel')
    put(box(g, (0, 0.09), (0.58, 0.72), (-0.9, 0.38)), 'steel_dk')  # tunnel
    put(box(g, (0, 0.62), (0.56, 0.62), (-1.0, 0.5)), 'black')

    # Windscreen frame (open).
    frame = box(g, (0, 0.64), (0.98, 1.34), (0.5, 0.56))
    put(frame & ((ax > 0.57) | (Y > 1.27)), 'cage')

    # --- lamps set into the body
    nose = Z > 1.62
    put(nose & box(g, (0.5, 0.68), (0.66, 0.82), (1.6, 1.8)) & (np.abs(ax - 0.59) < 0.06) &
        (np.abs(Y - 0.74) < 0.055), 'lamp')
    put(nose & box(g, (0.48, 0.7), (0.64, 0.84), (1.6, 1.8)), 'black')
    tail = Z < -1.5
    put(tail & box(g, (0.28, 0.5), (0.6, 0.9), (-1.6, -1.4)) & (np.abs(ax - 0.39) < 0.08) &
        (np.abs(Y - 0.75) < 0.12) & (np.abs(Y - 0.75) > 0.02), 'tail')
    put(tail & box(g, (0.28, 0.5), (0.6, 0.9), (-1.6, -1.4)) & (np.abs(ax - 0.39) < 0.08) &
        (np.abs(Y - 0.75) < 0.12), 'lamp_dim')
    put(tail & box(g, (0.25, 0.53), (0.57, 0.93), (-1.6, -1.4)), 'black')

    # Belt line ridge one cell proud of the tub sides.
    put((0.72 < ax) & (ax < 0.775) & (np.abs(Y - 0.86) < 0.017) & (-1.42 < Z) & (Z < 1.38) & (wd > 0.6),
        'p_hi')

    # --- main tub
    top = np.where(Z > 0.55, 1.0 - (Z - 0.55) * 0.06, 0.98)
    top = top - np.maximum(0, Z - 1.42) * 1.1 - np.maximum(0, -Z - 1.25) * 0.25
    bottom = 0.42 + np.maximum(0, Z - 1.32) * 0.6 + np.maximum(0, -Z - 1.25) * 0.4
    zf, zb, r = 1.72, -1.56, 0.2
    cz = np.clip(Z, zb + r, zf - r)
    width = np.where(Y < 0.5, 0.7, 0.74)
    plan = np.hypot(np.maximum(0, ax - (width - r)), Z - cz) < r
    plan &= (zb < Z) & (Z < zf)
    bevel = (ax - (width - 0.06)) + (Y - (top - 0.06)) < 0.07
    tub = plan & (bottom < Y) & (Y < top) & bevel
    # Cockpit opening.
    put(tub & (-1.0 < Z) & (Z < 0.5) & (ax < 0.6) & (Y > 0.62), None)
    # Grille recess and slats.
    grille = tub & (Z > 1.62) & (ax < 0.42) & (0.5 < Y) & (Y < 0.86)
    put(grille & (Z > 1.66), None)
    put(grille & (g.I % 3 == 0), 'black')
    put(grille, 'steel_dk')
    side = ax > width - 0.04
    # Number roundel on the doors.
    rz, ry = -0.26, 0.74
    rr = np.hypot(Z - rz, Y - ry)
    col = np.where(X > 0, np.round((rz - Z) / CELL), np.round((Z - rz) / CELL)).astype(int) + 3
    row = np.round((ry + 0.07 - Y) / CELL).astype(int)
    put(tub & side & (rr < 0.17) & glyphs('02', col, row), 'black')
    put(tub & side & (rr < 0.17) & (rr > 0.145), 'black')
    put(tub & side & (rr < 0.17), 'cream')
    # Seams, handle, hood louvres and stripes.
    seam = (np.abs(Z - 0.47) < 0.017) | (np.abs(Z + 0.99) < 0.017)
    put(tub & side & seam & (Y > 0.5), 'p_seam')
    put(tub & (Y > top - 0.07) & (np.abs(Z - 0.57) < 0.017), 'p_seam')
    put(tub & side & (np.abs(Z + 0.82) < 0.05) & (np.abs(Y - 0.88) < 0.02), 'black')
    lou = tub & (Y > top - 0.07) & (0.82 < Z) & (Z < 1.22) & (0.24 < ax) & (ax < 0.5)
    put(lou & (g.K % 3 == 0), 'black')
    stripe = (np.abs(ax - 0.11) < 0.05) & (Y > top - 0.07) & ((Z > 0.58) | (Z < -1.0))
    put(tub & stripe, 'cream')
    put(tub & side & (np.abs(Y - 0.58) < 0.02), 'cream')
    # Rally slashes on the front doors, stepped like pixel art.
    u = Z - 0.9 * (Y - 0.42)
    put(tub & side & (0.08 < u) & (u < 0.17) & (Y > 0.6), 'black')
    put(tub & side & (0.2 < u) & (u < 0.26) & (Y > 0.6), 'cream')
    # Grime, lower shade, top highlight.
    grime = tub & (Y < 0.56 - 0.03 * np.sin(Z * 9)) & side
    put(grime & (hashv < 3), 'mud_lt')
    put(grime & (hashv < 6), 'mud')
    put(tub & (Y < 0.5), 'black')  # rocker strip under the inset
    put(tub & (Y < 0.58), 'p_lo')
    put(tub & (Y > top - 0.07), 'p_hi')
    put(tub, 'p')
    return g.done(), g.lo


# ---------------------------------------------------------------- V01 HD
# docs/VEHICLE_DESIGN.md V01 and VEHICLE_ART_DIRECTION_V3 (main direction
# references/vehicles/VEHICLE_001.png): long hood, twin round lamps, horizontal
# chrome grille, short tail, flared wheels, small cream roof strip, nose lower
# than the tail; racing red, cream twin stripes, midnight-blue glass, number
# 07, lime cage, red buckets. Built as hard-surface blocks on a 2.5 cm grid:
# panels stay flat (a gentle slope on a grid terraces into stripes), stepping
# is kept to arches, glass and corners, panel seams are real one-cell grooves
# and the trim (flare brows, skirts, valance, diffuser) is separate black
# plastic. Wheels, exhaust and wing are shop parts (src/kitModel.ts), so the
# body keeps their anchors: nose 2.12, tail -2.12, deck about 1.02, roof 1.44.
CHERRY = dict(name='cherry-hd', asset='vehicle_cherry_bomb_body', paint='#C63832',
              track=1.6, base=2.65, radius=0.34, tire_width=0.31, wheel=False, cell=0.025, edge_light=False)
CZ, CR = 1.325, 0.34
CHERRY_ART = ['.....GG.', '....G.G.', '...G..G.', '.RR..RR.', 'RHRRRHRR', 'RRRRRRRR', 'RRRRRRRR', '.RR..RR.']


def octagon(a, b):
    """Octagonal 'radius' of (a, b): arches and lamps read as cut polygons."""
    a, b = np.abs(a), np.abs(b)
    return np.maximum(np.maximum(a, b), (a + b) / 1.3)


def cherry_bomb():
    g = Grid((-1.025, 0, -2.25), (1.025, 1.5, 2.25), 0.025)
    c = g.c
    X, Y, Z = g.X, g.Y, g.Z
    ax = np.abs(X)
    put = g.put
    one = lambda v, at: np.abs(v - at) < c * 0.5  # noqa: E731  exactly one cell thick

    # --- lower body: three flat decks stepping up toward the tail
    top = np.select([Z > 0.62, Z > -0.98], [0.95, 0.975], 1.0)
    top = np.where(Z < -1.96, 1.05, top)  # ducktail lip
    half = np.where(Y > 0.8, 0.865, 0.885)  # shoulder crease one cell in
    tub = (ax < half) & (Y > 0.36) & (Y < top) & (np.abs(Z) < 2.08)
    tub &= ax + np.abs(Z) < 0.885 + 2.08 - 0.1  # stepped 45 degree plan corners
    tub &= ~((Z > 2.08 - 2 * c) & (Y > top - 2 * c))  # stepped hood nose
    arch = octagon(np.abs(Z) - CZ, Y - CR)
    opening = (arch < 0.42) & (ax > 0.58)
    flare = (arch < 0.53) & (ax > 0.6) & (ax < np.where(Z > 0, 0.965, 0.99)) & (Y > 0.3) & (Y < top - c)
    body = (tub | flare) & ~opening
    side = body & (ax > half - c)
    tops = body & ~np.roll(body, -1, 1)
    stripe = ((ax > 0.06) & (ax < 0.2)) | ((ax > 0.24) & (ax < 0.27))

    # --- greenhouse: notchback with raked screen and backlight, flat roof
    belt, roof = 0.975, 1.44
    zw0, zw1, zb0, zb1 = 0.62, 0.14, -0.62, -1.0
    rz = np.select([Z > zw0, Z > zw1, Z >= zb0, Z >= zb1],
                   [0, belt + (zw0 - Z) / (zw0 - zw1) * (roof - belt), roof,
                    belt + (Z - zb1) / (zb0 - zb1) * (roof - belt)], 0)
    cw = 0.76
    cab = (Y >= belt) & (Y < rz) & (ax < cw) & ~((Y > roof - c) & (ax > cw - c))
    t = 1.5 * c
    air = (Y >= belt - c) & (Y < rz - t) & (ax < cw - t)
    air |= (Y > 0.46) & (Y < belt) & (ax < 0.74) & (-0.98 < Z) & (Z < 0.5)

    put(opening, None)

    # --- nose: chrome grille, recessed lamp bezels, bumper, valance
    face = (Z > 1.95) & (Z < 2.08)
    grille = face & (ax < 0.43) & (Y > 0.58) & (Y < 0.88)
    inner = (ax < 0.43 - c) & (Y > 0.58 + c) & (Y < 0.88 - c)
    put(grille & inner & (Z > 2.08 - 2 * c), None)
    put(grille & inner & (Z > 2.08 - 3 * c) & (g.J % 2 == 0), 'chrome')
    put(grille & inner, 'black')
    put(grille, 'chrome')
    bezel = face & (ax > 0.48) & (ax < 0.82) & (Y > 0.6) & (Y < 0.88)
    lamp = octagon(ax - 0.65, Y - 0.74)
    put(bezel & (lamp < 0.05), 'lamp')
    put(bezel & (lamp < 0.095), 'lamp_dim')
    put(bezel & (lamp < 0.12), 'chrome')
    put(bezel & (Z > 2.08 - c), None)
    put(bezel, 'graphite')
    put((ax > 0.74) & (ax < 0.84) & (Y > 0.55) & (Y < 0.59) & (Z > 2.0) & (Z < 2.09), 'amber')
    put((ax + Z < 0.9 + 2.15 - 0.06) & (ax < 0.9) & (Y > 0.44) & (Y < 0.53) & (Z > 2.04) & (Z < 2.15) |
        (ax > 0.86) & (ax < 0.92) & (Y > 0.44) & (Y < 0.53) & (Z > 1.92) & (Z < 2.1), 'chrome')
    val = (ax < 0.9) & (Y > 0.27) & (Y < 0.44) & (Z > 1.9) & (Z < 2.14)
    put(val & (Z > 2.11) & (np.abs(ax - 0.64) < 0.06) & (np.abs(Y - 0.37) < 0.025), 'amber')
    put(val & (Z > 2.11) & (ax < 0.4) & (Y > 0.33) & (Y < 0.41), None)
    put(val, 'black')
    put((ax < 0.92) & (Y > 0.27) & (Y < 0.3) & (Z > 1.9) & (Z < 2.2), 'black')  # splitter lip
    put(tops & (ax > 0.58) & (ax < 0.62) & (np.abs(Z - 1.88) < 0.02), 'chrome')  # hood pins

    # --- hood scoop: open mouth with three red intake lamps
    scoop = (ax < 0.3) & (Z > 1.0) & (Z < 1.62) & (Y > 0.94) & (Y < 1.03)
    mouth = scoop & (ax < 0.26) & (Y > 0.955) & (Y < 1.015)
    put(mouth & (Z > 1.62 - 2 * c), None)
    put(mouth & (Z > 1.62 - 3 * c) & ((ax < 0.04) | (np.abs(ax - 0.15) < 0.04)), 'tail')
    put(mouth & (Z > 1.62 - 3 * c), 'black')
    put(scoop & (Y > 1.03 - c) & stripe, 'cream')
    put(scoop, 'p')

    # --- tail: lamp panel, plate, chrome bumper, finned diffuser
    rear = (Z < -2.08 + 2 * c) & (Z > -2.1)
    panel = rear & (ax < 0.84) & (Y > 0.7) & (Y < 0.9)
    put(panel & (ax > 0.3) & (ax < 0.81) & (np.mod(ax - 0.3, 0.17) < 0.14) & (np.abs(Y - 0.8) < 0.06), 'tail')
    put(panel & (Z < -2.08 + c), None)
    put(panel, 'graphite')
    plate = rear & (ax < 0.2) & (Y > 0.56) & (Y < 0.68)
    put(plate & ((ax > 0.2 - c) | (Y < 0.56 + c) | (Y > 0.68 - c)), 'black')
    put(plate, 'cream')
    put((Z < -2.04) & (Z > -2.15) & (Y > 0.44) & (Y < 0.53) & (ax < 0.9), 'chrome')
    diff = (Z < -1.9) & (Y > 0.27) & (Y < 0.44) & (ax < 0.86)
    put(diff & (Z > -2.14) & (g.I % 5 == 0) & (Y < 0.4), 'black')
    put(diff & (Z > -2.1), 'black')

    # --- side trim: skirts, mirrors, handles, wipers, flare brows
    skirt = (ax > 0.86) & (ax < 0.93) & (Y > 0.28) & (Y < 0.4) & (np.abs(Z) < 0.84)
    put(skirt & (Y > 0.36) & (ax > 0.905), None)
    put(skirt, 'black')
    mirror = (ax > 0.86) & (ax < 0.98) & (Y > 0.99) & (Y < 1.08) & (Z > 0.42) & (Z < 0.56)
    put(mirror & (Z < 0.42 + c), 'chrome')
    put(mirror, 'p')
    put((ax > 0.76) & (ax <= 0.86) & (np.abs(Y - 1.0) < c) & (np.abs(Z - 0.5) < c), 'black')
    put((ax > 0.86) & (ax < 0.89) & (np.abs(Y - 0.86) < 0.016) & (Z > -0.7) & (Z < -0.56), 'chrome')
    put(seg(g, (0.12, 0.99, 0.6), (-0.3, 1.125, 0.47), 0.014) |
        seg(g, (0.64, 0.99, 0.6), (0.22, 1.125, 0.47), 0.014), 'black')
    put(body & (arch < 0.455) & (ax > 0.58), 'black')  # arch brow and liner

    # --- interior: lime cage, red buckets, leather dash, cream wheel
    hz = -0.6  # main hoop under the front edge of the backlight
    cage = [((0.62, 0.5, hz), (0.54, 1.33, hz)), ((-0.54, 1.33, hz), (0.54, 1.33, hz)),
            ((0.54, 1.33, hz), (0.54, 1.33, 0.1)), ((0.54, 1.33, 0.1), (0.66, 0.99, 0.5))]
    m = seg(g, (-0.54, 1.31, hz), (0.62, 0.55, hz), 0.032)
    for a, b in cage:
        m |= mirrored(g, a, b, 0.032)
    put(m, 'lime')
    for sx in (0.38, -0.38):
        dx = np.abs(X - sx)
        back = (dx < 0.18) & (Z > -0.54) & (Z < -0.4) & (Y > 0.48) & (Y < 1.14)
        put(back & (Z > -0.43) & (np.abs(dx - 0.07) < 0.02) & (Y < 1.04), 'yellow')
        put(back & (Y > 1.02) & (dx > 0.1), None)
        put(back & (dx > 0.13), 'red_dk')
        put(back, 'red')
        cush = (dx < 0.18) & (Z >= -0.4) & (Z < 0.0) & (Y > 0.48)
        put(cush & (dx > 0.13) & (Y < 0.66), 'red_dk')
        put(cush & (Y < 0.6), 'red')
    dash = (ax < 0.74) & (Z > 0.3) & (Z < 0.55) & (Y > 0.6) & (Y < 0.95)
    for gx in (0.3, 0.46):
        gd = octagon(X - gx, Y - 0.83)
        put(dash & (Z < 0.3 + c) & (gd < 0.035), 'gauge')
        put(dash & (Z < 0.3 + c) & (gd < 0.05), 'chrome')
    put(dash & (Y > 0.92), 'graphite')
    put(dash, 'leather')
    rw = octagon(X - 0.38, Y - 0.92)
    plane = np.abs(Z - (0.27 - (Y - 0.92) * 0.3)) < 0.02
    spokes = ((np.abs(Y - 0.92) < 0.016) | ((np.abs(X - 0.38) < 0.016) & (Y < 0.92))) & (rw < 0.15)
    put(plane & (rw < 0.035), 'graphite')
    put(plane & ((np.abs(rw - 0.15) < 0.02) | spokes), 'cream')
    put(seg(g, (0.38, 0.92, 0.3), (0.38, 0.8, 0.45), 0.025), 'graphite')
    put(seg(g, (0, 0.6, 0.05), (0, 0.78, 0.0), 0.022) & (Y > 0.74), 'black')
    put(seg(g, (0, 0.6, 0.05), (0, 0.78, 0.0), 0.014), 'chrome')
    put((ax < 0.08) & (Y > 0.45) & (Y < 0.6) & (Z > -0.2) & (Z < 0.3), 'graphite')
    put((Y > 0.45) & (Y < 0.48) & (ax < 0.74) & (Z > -0.98) & (Z < 0.5), 'graphite')
    put(air, None)

    # --- greenhouse surfaces: black seals and surrounds, painted pillars
    put(cab & (Y < belt + c), 'black')
    wall = cab & (ax > cw - t)
    window = wall & (Y > belt + 2 * c) & (Y < rz - 2 * c) & (Z > -0.9) & (Z < 0.56)
    bpost = np.abs(Z + 0.26) < 0.04
    put(window & bpost, 'black')
    put(window & (np.mod(X + Y + Z * 0.7, 0.6) < 0.05), 'glass_hi')
    put(window, 'glass')
    put(wall & (Y > belt + c) & (Y < rz - c) & (Z > -0.9 - c) & (Z < 0.56 + c), 'black')
    put(wall, 'p')
    sloped = cab & ((Z > zw1) | (Z < zb0))
    pane = sloped & (ax < cw - 3 * c) & (Y > belt + c) & (Y < roof - 2 * c)
    put(pane & (np.mod(X + Y + Z * 0.7, 0.6) < 0.05), 'glass_hi')
    put(pane, 'glass')
    put(sloped & (ax < cw - 2 * c) & (Y < roof - c), 'black')
    put(cab & (Y > roof - t) & stripe, 'cream')
    put(cab, 'p')

    # --- panel seams as one-cell grooves
    door = side & (Y > 0.42) & (one(Z, 0.6) | one(Z, -0.8)) | side & one(Y, 0.43) & (Z > -0.8) & (Z < 0.6)
    hood = tops & (((Z > 0.64) & (Z < 1.98) & one(ax, 0.8)) | ((ax < 0.8) & (one(Z, 0.64) | one(Z, 1.98))))
    lid = tops & (((Z < -1.02) & (Z > -1.94) & one(ax, 0.78)) | ((ax < 0.78) & (one(Z, -1.02) | one(Z, -1.94))))
    put(door | hood | lid, None)

    # --- livery: 07 plate and cherry badge on the doors, cream twin stripes
    pz, pw, py0, py1 = -0.2, 0.3, 0.47, 0.79
    plate = side & (np.abs(Z - pz) < pw) & (Y > py0) & (Y < py1)
    corner = (np.abs(Z - pz) > pw - c) & ((Y < py0 + c) | (Y > py1 - c))
    put(plate & corner, None)
    u = np.where(X > 0, pz + 0.175 - Z, Z - (pz - 0.175))
    col = np.floor(u / 0.05).astype(int)
    row = np.floor((0.755 - Y) / 0.05).astype(int)
    put(plate & glyphs('07', col, row), 'black')
    put(plate & ((np.abs(Z - pz) > pw - c) | (Y < py0 + c) | (Y > py1 - c)), 'black')
    put(plate, 'cream')
    cd = octagon(Z - 0.32, Y - 0.63)
    px = 0.031
    ccol = np.floor(np.where(X > 0, 0.44 - Z, Z - 0.2) / px).astype(int)
    crow = np.floor((0.755 - Y) / px).astype(int)
    ok = (ccol >= 0) & (ccol < 8) & (crow >= 0) & (crow < 8)
    art = np.array([list(r) for r in CHERRY_ART])
    pix = np.where(ok, art[np.clip(crow, 0, 7), np.clip(ccol, 0, 7)], '.')
    badge = side & (cd < 0.15)
    put(badge & (pix == 'G'), 'leaf')
    put(badge & (pix == 'H'), 'cream')
    put(badge & (pix == 'R'), 'red_dk')
    put(badge & (cd > 0.125), 'black')
    put(badge, 'cream')
    put(tops & stripe, 'cream')
    put(body & (Z > 2.08 - c) & stripe & (Y > 0.88), 'cream')
    put(body, 'p')
    return g.done(), g.lo


def wheel(radius, width):
    """Off-road wheel, axle on X, outer face +X, centred on the origin."""
    h = width / 2
    g = Grid((-h, -radius, -radius), (h, radius, radius))
    X, Y, Z = g.X, g.Y, g.Z
    r = np.hypot(Y, Z)
    a = np.arctan2(Y, Z)
    put = g.put
    tyre = r < radius
    lug = (np.floor(a / (2 * pi / 30)).astype(int) + (X > 0)) % 2 == 0
    put(tyre & (r > radius - 0.03) & ~lug & (np.abs(X) < h - 0.03), None)
    put(tyre & (r > radius - 0.05) & (np.abs(X) > h - 0.035) & lug, 'rubber_lt')
    put(tyre & (r > 0.27) & (np.abs(r - 0.33) < 0.015) & (X > h - 0.04), 'rubber_lt')
    put(tyre & (r > 0.27), 'rubber')
    # Deep-dish rim: lip, beadlock bolts, olive dish with holes, hub.
    put(tyre & (r > 0.24) & (X > h - 0.05) & (np.mod(a, 2 * pi / 16) < 0.12) & (np.abs(r - 0.255) < 0.016),
        'steel')
    put(tyre & (r > 0.24) & (X > h - 0.05), 'cream')
    put(tyre & (r > 0.24) & (X > h - 0.08), 'steel_dk')
    dish = tyre & (r <= 0.24) & (X < h - 0.07)
    hole = (np.abs(r - 0.16) < 0.04) & (np.mod(a + pi / 6, pi / 3) < 0.36)
    put(dish & hole & (X > h - 0.13), None)
    put(dish & (r < 0.08) & (X > h - 0.11), 'chrome')
    put(dish & (r < 0.1) & (np.mod(a, pi / 3) < 0.3) & (X > h - 0.12), 'steel')
    put(dish & (X > h - 0.13), 'olive')
    put(tyre & (r <= 0.24) & (np.abs(X) < h - 0.12), 'olive_dk')
    return g.done(), g.lo


# ---------------------------------------------------------------- meshing
def srgb_to_linear(c):
    return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92


def colour_of(index):
    mat, value = PALETTE[NAMES[index]]
    if mat == 'paint':
        return mat, (value, value, value)
    return mat, tuple(srgb_to_linear(v / 255) for v in bytes.fromhex(value[1:]))


def mesh(vol, origin, cell=CELL, edge_light=True):
    """Greedy-merged faces with per-corner AO; returns {material: (pos, nrm, col, idx)}."""
    solid = np.pad(vol >= 0, 1)
    out = {}
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        eu, ev = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]
        for sign in (-1, 1):
            n = np.eye(3, dtype=int)[axis] * sign
            nb = np.roll(solid, -sign, axis)[1:-1, 1:-1, 1:-1]
            faces = np.argwhere((vol >= 0) & ~nb)
            planes = {}
            for p in faces:
                q = p + 1 + n  # padded index of the air cell in front of the face
                ao = []
                for du, dv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    s1 = solid[tuple(q + du * eu)]
                    s2 = solid[tuple(q + dv * ev)]
                    c = solid[tuple(q + du * eu + dv * ev)]
                    ao.append(0 if s1 and s2 else 3 - int(s1) - int(s2) - int(c))
                pp = p + 1
                if not edge_light:  # hard-surface cars: flat panels, renderer does the light
                    light = 0.62 if axis == 1 and sign < 0 else 1.0
                elif axis == 1 and sign > 0:  # top face: lighter on an exposed rim
                    rim = any(not solid[tuple(pp + d)] for d in (eu, -eu, ev, -ev))
                    light = 1.14 if rim else 1.0
                elif axis == 1:
                    light = 0.62
                else:
                    light = 1.08 if not solid[tuple(pp + np.array([0, 1, 0]))] else 1.0
                key = (int(vol[tuple(p)]), light, tuple(ao))
                planes.setdefault(p[axis] + (sign > 0), {})[p[u], p[v]] = key
            for layer, cells in planes.items():
                while cells:
                    a, b = min(cells)
                    key = cells.pop((a, b))
                    w = h = 1
                    if key[2] == (3, 3, 3, 3):
                        while cells.get((a + w, b)) == key:
                            cells.pop((a + w, b))
                            w += 1
                        while all(cells.get((a + i, b + h)) == key for i in range(w)):
                            for i in range(w):
                                cells.pop((a + i, b + h))
                            h += 1
                    emit(out, key, axis, u, v, layer, a, b, w, h, sign, origin, cell)
    return out


def emit(out, key, axis, u, v, layer, a, b, w, h, sign, origin, cell):
    index, light, ao = key
    mat, rgb = colour_of(index)
    corners = []
    for du, dv in ((0, 0), (w, 0), (w, h), (0, h)):
        p = [0.0, 0.0, 0.0]
        p[axis], p[u], p[v] = layer, a + du, b + dv
        corners.append([origin[i] + p[i] * cell for i in range(3)])
    cols = [[c * light * AO[o] for c in rgb] for o in ao]
    if sign < 0:
        corners, cols = corners[::-1], cols[::-1]
        ao = ao[::-1]
    nrm = [0.0, 0.0, 0.0]
    nrm[axis] = float(sign)
    g = out.setdefault(mat, dict(pos=[], nrm=[], col=[], idx=[]))
    base = len(g['pos'])
    g['pos'] += corners
    g['nrm'] += [nrm] * 4
    g['col'] += cols
    # Split along the brighter diagonal so AO interpolates without creases.
    if ao[0] + ao[2] >= ao[1] + ao[3]:
        g['idx'] += [base, base + 1, base + 2, base, base + 2, base + 3]
    else:
        g['idx'] += [base, base + 1, base + 3, base + 1, base + 2, base + 3]


def weld(gr):
    """Shares vertices whose position, normal and colour all match."""
    seen, pos, nrm, col, remap = {}, [], [], [], []
    for p, n, c in zip(gr['pos'], gr['nrm'], gr['col']):
        key = (*(round(v, 5) for v in p), *n, *(round(v, 4) for v in c))
        if key not in seen:
            seen[key] = len(pos)
            pos.append(p)
            nrm.append(n)
            col.append(c)
        remap.append(seen[key])
    return dict(pos=pos, nrm=nrm, col=col, idx=[remap[i] for i in gr['idx']])


def write_glb(parts, path, paint_name, generator):
    """parts: [(node name, {material: arrays})]. One mesh per node."""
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
                label = paint_name if mat == 'paint' else mat
                base = [srgb_to_linear(v / 255) for v in bytes.fromhex(paint_name[1:])] if mat == 'paint' else [1, 1, 1]
                materials.append(dict(name=label, pbrMetallicRoughness=dict(
                    baseColorFactor=base + [1], metallicFactor=0, roughnessFactor=0.85)))
                mat_index[mat] = len(materials) - 1
            flat = lambda key: [c for p in gr[key] for c in p]  # noqa: E731
            pos = flat('pos')
            lo = [min(pos[i::3]) for i in range(3)]
            hi = [max(pos[i::3]) for i in range(3)]
            count = len(gr['pos'])
            accessors.append(dict(bufferView=view(struct.pack(f'<{len(pos)}f', *pos), 34962),
                                  componentType=5126, count=count, type='VEC3', min=lo, max=hi))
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
        nodes.append(dict(name=name, mesh=len(meshes) - 1))
    while len(binary) % 4:
        binary.append(0)
    doc = dict(asset=dict(version='2.0', generator=generator), scene=0,
               scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes,
               materials=materials, accessors=accessors, bufferViews=views,
               buffers=[dict(byteLength=len(binary))])
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binary))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js
    out += struct.pack('<II', len(binary), 0x004E4942) + bytes(binary)
    path.write_bytes(out)


def stack_atlas(vol, path, paint):
    """Bottom-to-top slices, 8 per row, unshaded palette colours."""
    nx, ny, nz = vol.shape
    cols = 8
    img = Image.new('RGBA', ((nx + 2) * cols, (nz + 2) * ((ny + cols - 1) // cols)))
    px = img.load()
    for i, j, k in np.argwhere(vol >= 0):
        mat, value = PALETTE[NAMES[vol[i, j, k]]]
        hexv = paint if mat == 'paint' else value
        ox, oy = (j % cols) * (nx + 2) + 1, (j // cols) * (nz + 2) + 1
        px[ox + i, oy + nz - 1 - k] = tuple(bytes.fromhex(hexv[1:])) + (255,)
    img.save(path)


def downsample(vol):
    """LOD1: 2x2x2 blocks; solid if 2+ cells are, coloured by the most common."""
    pad = [(0, -n % 2) for n in vol.shape]
    v = np.pad(vol, pad, constant_values=-1)
    nx, ny, nz = (n // 2 for n in v.shape)
    blocks = v.reshape(nx, 2, ny, 2, nz, 2).transpose(0, 2, 4, 1, 3, 5).reshape(nx, ny, nz, 8)
    out = np.full((nx, ny, nz), -1, np.int16)
    for idx in np.argwhere((blocks >= 0).sum(-1) >= 2):
        cells = blocks[tuple(idx)]
        vals, counts = np.unique(cells[cells >= 0], return_counts=True)
        out[tuple(idx)] = vals[counts.argmax()]
    return out


def tris(groups):
    return sum(len(g['idx']) // 3 for g in groups.values())


def build(spec, body_fn):
    body, origin = body_fn()
    name = spec['name']
    cell, edge = spec.get('cell', CELL), spec.get('edge_light', True)
    body_mesh = mesh(body, origin, cell, edge)
    lod_body = mesh(downsample(body), origin, cell * 2, edge)
    parts = [('Body', body_mesh), ('BodyLod1', lod_body)]
    stats = dict(body=tris(body_mesh), bodyLod1=tris(lod_body))
    cells = dict(body=int((body >= 0).sum()))
    if spec.get('wheel', True):
        wvol, wlo = wheel(spec['radius'], spec['tire_width'])
        wheel_mesh, lod_wheel = mesh(wvol, wlo), mesh(downsample(wvol), wlo, CELL * 2)
        parts += [('Wheel', wheel_mesh), ('WheelLod1', lod_wheel)]
        stats.update(wheel=tris(wheel_mesh), wheelLod1=tris(lod_wheel))
        cells['wheel'] = int((wvol >= 0).sum())
    write_glb(parts, OUT / f'{name}.glb', spec['paint'], 'pixel-motor-mayhem voxel_hd.py')
    stack_atlas(body, OUT / f'{name}-stack.png', spec['paint'])
    pts = np.array([p for g in body_mesh.values() for p in g['pos']])
    ht, hb, r = spec['track'] / 2, spec['base'] / 2, spec['radius']
    info = dict(schemaVersion=2, assetId=spec['asset'], unit='m', voxelSize=cell,
                axis=dict(up='+Y', forward='+Z'), mesh=f'{name}.glb', stack=f'{name}-stack.png',
                gridSize=list(map(int, body.shape)), paintMaterial=spec['paint'], cells=cells, triangles=stats,
                bounds=dict(min=pts.min(0).round(3).tolist(), max=pts.max(0).round(3).tolist()),
                sockets={f'wheel_{a}{b}': [x, r, zz] for a, zz in [('F', hb), ('R', -hb)]
                         for b, x in [('L', ht), ('R', -ht)]})
    (OUT / f'{name}.json').write_text(json.dumps(info, indent=1))
    print(f"{name}: cells {cells} triangles {stats} bounds {info['bounds']}")


if __name__ == '__main__':
    import sys
    cars = {'mudhound': (MUD, mud_hound), 'cherry-hd': (CHERRY, cherry_bomb)}
    for key in sys.argv[1:] or cars:
        build(*cars[key])
