"""Moonlit Pass environment kit (M14, 2026-12-10).

A Japanese mountain pass at night, after touge roads such as Gunma Route 33
up Mt. Haruna; the layout and every building are original. Built on the
shared toolkit (tools/pixel_kit.py): sugi cedars in three sizes with far
LODs, red maples, red pines and bamboo, bamboo grass, ferns and mossy rocks;
the onsen town (two shop houses with noren and lit shoji, the three-storey
ryokan, the bath house with its chimney and steam), the summit tea house,
the lake boathouse, the shrine, a farmhouse with a thatched roof; the lake
torii and the road torii, stone lanterns, street lamps, lantern posts,
vending machines, curve mirrors and utility poles; the vermilion arch
bridge over the gorge, the concrete tunnel portal, far peaks and the
guardrails. Night light comes from self-lit tiles (lamp, window_lit,
lantern, vending; src/world/atlas.ts setGlowTiles), not from point lights.

Every asset is a closed solid (watertight check in run()). Exports
public/assets/moonlit-kit.glb (+ .json), contact sheets and
art/environments/moonlit-kit.blend.

Run from the repo root (npm run assets:moonlit):
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \\
      --python-exit-code 1 --python tools/blender_moonlit.py

Axes: Blender Z up; a building's front faces -Y (game +Z), which the game's
facing() turns toward the road.
"""
import math
import sys
from pathlib import Path

import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path.cwd() / 'tools'))
sys.dont_write_bytecode = True
from pixel_kit import (  # noqa: E402
    Part, _name, fern, lumpy, mountain, rails, rock, run, shrub_lowpoly, species,
)

KAWARA = 'slate'  # blue-grey glazed roof tiles
TIMBER = 'timber'
PLASTER = 'plaster'


# ---------------------------------------------------------------- helpers
def hip(p, cx, cy, z, sx, sy, rise, over, tile, ridge=0.45, thick=0.3):
    """Hipped roof as one closed solid: an eave slab `thick` deep under four
    sloped faces meeting at a ridge along X (`ridge` of the length)."""
    hx, hy = sx / 2 + over, sy / 2 + over
    rl = max(0.0, (2 * hx - 2 * hy) * ridge + 0.2) / 2
    b = [(cx - hx, cy - hy, z), (cx + hx, cy - hy, z), (cx + hx, cy + hy, z), (cx - hx, cy + hy, z)]
    e = [(x, y, z + thick) for x, y, _ in b]
    r0, r1 = (cx - rl, cy, z + thick + rise), (cx + rl, cy, z + thick + rise)
    p.face(list(reversed(b)), TIMBER)
    for i in range(4):
        j = (i + 1) % 4
        p.face([b[i], b[j], e[j], e[i]], TIMBER)
    p.face([e[0], e[1], r1, r0], tile)
    p.face([e[2], e[3], r0, r1], tile)
    p.face([e[1], e[2], r1], tile)
    p.face([e[3], e[0], r0], tile)
    # Ridge cap.
    p.box(cx, cy, z + thick + rise - 0.15, 2 * rl + 0.6, 0.5, 0.4, KAWARA)


def hanging_lantern(p, x, y, z, r=0.4, h=0.9):
    """Red paper chochin under the eaves: a cord and a bulging lantern."""
    p.box(x, y, z - 0.25, 0.05, 0.05, 0.3, TIMBER)
    p.cylinder(x, y, z - 0.25 - h, z - 0.25 - h * 0.5, r * 0.8, r, 8, 'lantern', cap_tile=TIMBER)
    p.cylinder(x, y, z - 0.25 - h * 0.5, z - 0.25, r, r * 0.8, 8, 'lantern', cap_tile=TIMBER)


def fence_rail(p, x0, x1, y, z, h, tile=TIMBER):
    p.box((x0 + x1) / 2, y, z + h - 0.12, x1 - x0, 0.12, 0.12, tile)
    p.box((x0 + x1) / 2, y, z + 0.05, x1 - x0, 0.1, 0.1, tile)
    k = int(abs(x1 - x0) / 0.6)
    for i in range(k + 1):
        p.box(x0 + (x1 - x0) * i / k, y, z, 0.07, 0.07, h, tile)


# ---------------------------------------------------------------- trees
def cedar(name, height, width, seed, lod=False):
    """Sugi: a tall straight red trunk and a narrow spire of drooping tiers;
    the top tiers lean slightly so a stand does not look combed."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    clear = height * 0.22
    p.cylinder(0, 0, -0.3, clear + 1.2, width * 0.13, width * 0.09, 4 if lod else 6, 'cedar_bark')
    tiers = 3 if lod else 6
    sides = 5 if lod else 7
    z = clear
    span = height - clear
    for t in range(tiers):
        f = t / max(1, tiers - 1)
        r = width * (1 - 0.7 * f) * (0.9 + 0.2 * rng.random())
        h = span / tiers * 1.9
        rot = rng.random() * 2 * math.pi
        lean = Vector(((rng.random() - 0.5) * 0.3 * f, (rng.random() - 0.5) * 0.3 * f, 0))
        skirt = []
        for i in range(sides):
            a = rot + 2 * math.pi * i / sides
            rr = r * (0.85 + 0.3 * rng.random())
            # Skirts droop: every other point hangs lower.
            skirt.append(Vector((math.cos(a) * rr, math.sin(a) * rr, z - (0.5 if i % 2 else 0.1) * h * 0.25)) + lean)
        apex = Vector((0, 0, z + h)) + lean * 2
        for i in range(sides):
            p.face([skirt[i], skirt[(i + 1) % sides], apex], 'cedar')
        p.face(list(reversed(skirt)), 'cedar')
        z += span / tiers * 0.82
    return p.finish()


def red_pine(name, seed, lod=False):
    """Akamatsu: a leaning orange-red trunk with flat clouds of needles."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    top = Vector((1.6, 0.4, 9.0))
    p.limb((0, 0, -0.3), top, 0.32, 0.2, 4 if lod else 6, 'cedar_bark')
    pads = 2 if lod else 4
    for k in range(pads):
        a = 2 * math.pi * k / pads + rng.random()
        c = top + Vector((math.cos(a) * 2.2, math.sin(a) * 2.2, -1.6 * (k % 2) + rng.random()))
        if k:
            p.limb(top - Vector((0.3, 0, 1.2 + k * 0.4)), c, 0.12, 0.08, 4, 'cedar_bark')
        lumpy(p, c, 2.4 - 0.3 * k, 'needle_blue' if k % 2 else 'foliage', seed + k, squash=0.42, detail=1, amount=0.18)
    lumpy(p, top + Vector((0, 0, 0.6)), 2.6, 'foliage', seed + 9, squash=0.45, detail=1, amount=0.2)
    return p.finish()


TREE_SPECS = {
    'cedar_tall': (cedar, dict(height=22, width=3.6, seed=1401)),
    'cedar_mid': (cedar, dict(height=16, width=3.0, seed=1402)),
    'cedar_young': (cedar, dict(height=9, width=2.2, seed=1403)),
    'pine_red': (red_pine, dict(seed=1404)),
}


def trees():
    objs = []
    for name, (fn, kw) in TREE_SPECS.items():
        objs.append(fn(name, **kw))
        objs.append(fn(name, lod=True, **kw))
    objs += species('tree_maple', 'tree_bamboo', 'tree_cherry')
    return objs


# ---------------------------------------------------------------- town
def shop_house(name='shop_house', variant=0):
    """Two-storey machiya: dark timber ground floor with a lit lattice front
    and an indigo noren over the door, a tiled pent roof, a cream plaster
    upper floor with shoji windows, a gable roof of glazed tiles, paper
    lanterns either side of the door and a vertical shop sign."""
    p = Part(name)
    w, d = 9.0, 8.0
    p.box(0, 0, -0.5, w + 0.6, d + 0.6, 0.6, 'stone')
    lower = TIMBER if variant == 0 else PLASTER
    upper = PLASTER if variant == 0 else TIMBER
    p.box(0, 0, 0.1, w, d, 3.3, lower)
    p.box(0, 0.6, 3.4, w, d - 1.2, 2.8, upper)
    # Pent roof over the shop front.
    p.sheet([(-w / 2 - 0.4, -d / 2 - 1.3, 3.2), (w / 2 + 0.4, -d / 2 - 1.3, 3.2),
             (w / 2 + 0.4, -d / 2 + 0.8, 3.9), (-w / 2 - 0.4, -d / 2 + 0.8, 3.9)], KAWARA, thick=0.18, under=TIMBER)
    p.gable(0, 0.6, 6.2, w, d - 1.2, 2.2, 0.8, KAWARA, upper)
    # Shop front: lit lattice windows, noren over the door.
    p.decal((-2.6, -d / 2, 1.5), (0, -1, 0), 3.0, 2.0, 'window_lit')
    p.decal((2.8, -d / 2, 1.5), (0, -1, 0), 2.6, 2.0, 'window_lit' if variant == 0 else 'vending')
    p.decal((0, -d / 2, 1.9), (0, -1, 0), 2.0, 1.2, 'noren')
    p.decal((0, -d / 2, 0.85), (0, -1, 0), 2.0, 1.6, 'door')
    for x in (-2.4, 2.4):
        p.decal((x, -d / 2 + 0.6, 4.7), (0, -1, 0), 1.8, 1.3, 'window_lit')
    for y in (-1.0, 2.0):
        p.decal((w / 2, y, 4.7), (1, 0, 0), 1.4, 1.2, 'window_lit')
        p.decal((-w / 2, y, 4.7), (-1, 0, 0), 1.4, 1.2, 'window_lit')
    for x in (-1.5, 1.5):
        hanging_lantern(p, x, -d / 2 - 0.9, 3.35, r=0.32, h=0.75)
    # Vertical sign board on the corner.
    p.box(w / 2 + 0.2, -d / 2 - 0.3, 2.0, 0.2, 0.2, 4.6, TIMBER)
    p.panel((w / 2 + 0.2, -d / 2 - 0.45, 4.4), (0, -1, 0), 0.8, 2.6, 'band' if variant else 'lantern', back=TIMBER, depth=0.1)
    return p.finish()


def ryokan():
    """Three-storey onsen inn: stone plinth, timber and plaster floors with
    rows of lit shoji, wooden balconies, a big hipped roof of glazed tiles,
    a gabled entrance porch with the inn's lanterns and a noren."""
    p = Part('ryokan')
    w, d = 24.0, 11.0
    p.box(0, 0, -0.6, w + 2, d + 2, 0.8, 'stone')
    for k in range(3):
        z = 0.2 + k * 3.4
        p.box(0, 0, z, w - k * 0.6, d - k * 0.4, 3.4, TIMBER if k == 0 else PLASTER)
        # Pent roof between floors.
        if k < 2:
            hip(p, 0, 0, z + 3.2, w - k * 0.6, d - k * 0.4, 0.6, 0.9, KAWARA, ridge=1.0, thick=0.18)
        for i in range(7):
            x = -w / 2 + 2 + i * (w - 4) / 6
            p.decal((x, -(d - k * 0.4) / 2, z + 1.7), (0, -1, 0), 2.2, 1.6, 'window_lit')
            if k:
                p.decal((x, (d - k * 0.4) / 2, z + 1.7), (0, 1, 0), 2.2, 1.6, 'window_lit')
        for y in (-2.5, 2.5):
            p.decal(((w - k * 0.6) / 2, y, z + 1.7), (1, 0, 0), 2.0, 1.5, 'window_lit')
            p.decal((-(w - k * 0.6) / 2, y, z + 1.7), (-1, 0, 0), 2.0, 1.5, 'window_lit')
        if k:
            # Balcony with a railing along the front.
            p.box(0, -(d - k * 0.4) / 2 - 0.6, z - 0.05, w - 2, 1.2, 0.15, TIMBER)
            fence_rail(p, -w / 2 + 1, w / 2 - 1, -(d - k * 0.4) / 2 - 1.15, z + 0.1, 0.9)
    hip(p, 0, 0, 10.4, w - 1.2, d - 0.8, 3.6, 1.4, KAWARA, ridge=0.55)
    # Entrance porch.
    p.box(0, -d / 2 - 2.0, 0.2, 6, 4, 0.25, 'stone')
    for x in (-2.6, 2.6):
        p.box(x, -d / 2 - 3.6, 0.2, 0.35, 0.35, 3.0, TIMBER)
    p.gable(0, -d / 2 - 2.0, 3.2, 4.0, 6.0, 1.6, 0.4, KAWARA, TIMBER, rot=math.pi / 2)
    p.decal((0, -d / 2, 1.9), (0, -1, 0), 3.0, 1.3, 'noren')
    p.decal((0, -d / 2, 0.95), (0, -1, 0), 3.0, 1.7, 'door')
    for x in (-2.6, 2.6):
        hanging_lantern(p, x, -d / 2 - 3.6, 3.05, r=0.5, h=1.1)
    return p.finish()


def bathhouse():
    """Public bath: a long timber hall under a hipped roof, a brick boiler
    chimney and a steam cloud over the open-air bath fence."""
    p = Part('bathhouse')
    w, d = 16.0, 9.0
    p.box(0, 0, -0.5, w + 1, d + 1, 0.7, 'stone')
    p.box(0, 0, 0.2, w, d, 4.2, TIMBER)
    hip(p, 0, 0, 4.4, w, d, 3.0, 1.1, KAWARA, ridge=0.5)
    for i in range(4):
        p.decal((-w / 2 + 2.5 + i * 3.6, -d / 2, 2.6), (0, -1, 0), 2.4, 1.4, 'window_lit')
    p.decal((0, -d / 2, 1.9), (0, -1, 0), 2.6, 1.4, 'noren')
    p.decal((0, -d / 2, 0.95), (0, -1, 0), 2.6, 1.7, 'door')
    for x in (-1.8, 1.8):
        hanging_lantern(p, x, -d / 2 - 0.9, 4.1, r=0.38, h=0.9)
    # Chimney.
    p.cylinder(w / 2 - 2, d / 2 - 1.5, 0, 13, 0.9, 0.65, 8, 'brick')
    # Open-air bath behind a bamboo fence, steaming.
    p.box(0, d / 2 + 3.5, -0.3, w - 2, 6, 0.6, 'stone')
    for y in (d / 2 + 0.6, d / 2 + 6.4):
        p.box(0, y, 0, w - 2, 0.2, 2.2, 'bamboo')
    for k, (x, y, r) in enumerate(((-3, d / 2 + 3, 2.2), (2, d / 2 + 4, 2.6), (0.5, d / 2 + 2.5, 1.8))):
        lumpy(p, (x, y, 3.2 + k * 1.4), r, 'paint', 1500 + k, squash=0.7, detail=1, amount=0.25, flat=False)
    lumpy(p, (w / 2 - 2.4, d / 2 - 1.2, 14.6), 1.4, 'paint', 1510, squash=0.8, detail=1, amount=0.25, flat=False)
    return p.finish()


def teahouse():
    """Summit tea house and souvenir shop: a long low hall with a lit glass
    front, a deep hipped roof, red benches under a parasol and a row of
    lanterns along the eaves."""
    p = Part('teahouse')
    w, d = 18.0, 8.0
    p.box(0, 0, -0.5, w + 4, d + 4, 0.7, 'stone')
    p.box(0, 0.5, 0.2, w, d - 1, 3.4, TIMBER)
    hip(p, 0, 0.5, 3.6, w, d - 1, 2.6, 1.8, KAWARA, ridge=0.6)
    for i in range(4):
        p.decal((-w / 2 + 2.6 + i * 4.3, -d / 2 + 1, 1.7), (0, -1, 0), 3.4, 2.2, 'window_lit')
    p.decal((w / 2, 0.5, 1.7), (1, 0, 0), 2.4, 1.6, 'window_lit')
    for i in range(6):
        hanging_lantern(p, -w / 2 + 1.5 + i * (w - 3) / 5, -d / 2 - 1.0, 3.5, r=0.3, h=0.7)
    # Benches with red felt and a parasol.
    for x in (-5, 5):
        p.box(x, -d / 2 - 3.6, 0.2, 3.2, 1.0, 0.5, 'vermilion')
        for sx in (-1, 1):
            p.box(x + sx * 1.3, -d / 2 - 3.6, 0.0, 0.2, 0.8, 0.25, TIMBER)
    p.cylinder(0, -d / 2 - 3.6, 0, 3.2, 0.06, 0.06, 4, TIMBER)
    p.cylinder(0, -d / 2 - 3.6, 2.6, 3.4, 2.4, 0.05, 10, 'vermilion')
    # Vending machines at the end wall.
    for k in range(2):
        p.box(-w / 2 - 0.7, -1.4 + k * 1.1, 0.2, 0.8, 1.0, 1.9, 'paint')
        p.decal((-w / 2 - 1.1, -1.4 + k * 1.1, 1.15), (-1, 0, 0), 0.9, 1.7, 'vending')
    return p.finish()


def boathouse():
    """Lake boathouse on piles: a timber shed with a lit window, a jetty and
    two rowing boats tied up."""
    p = Part('boathouse')
    p.box(0, 4, -0.2, 10, 14, 0.4, 'planks')
    for x in (-4.5, 4.5):
        for y in range(-2, 12, 4):
            p.cylinder(x, y, -5, 0.2, 0.2, 0.18, 5, 'logs')
    p.box(0, 0, 0.2, 8, 6, 3.2, TIMBER)
    p.gable(0, 0, 3.4, 8, 6, 2.2, 0.6, KAWARA, TIMBER)
    p.decal((0, -3, 1.6), (0, -1, 0), 2.6, 1.5, 'window_lit')
    p.decal((4, 0, 1.6), (1, 0, 0), 1.8, 1.3, 'window_lit')
    hanging_lantern(p, -2.6, -3.7, 3.4, r=0.3, h=0.7)
    for x in (-2.6, 2.6):
        hull = [(x - 0.9, 7, -0.1), (x + 0.9, 7, -0.1), (x + 0.6, 11.5, -0.1), (x - 0.6, 11.5, -0.1)]
        p.prism([(a, b, c - 0.4) for a, b, c in hull], [(a, b, c + 0.4) for a, b, c in hull], 'white_wood', 'white_wood', 'planks')
    return p.finish()


def shrine():
    """Small Shinto shrine: stone steps and base, vermilion posts, a timber
    sanctuary with lit lattice doors, a steep tiled roof with crossed ridge
    finials, a hanging rope and two lanterns."""
    p = Part('shrine')
    p.box(0, 2, -0.5, 14, 12, 1.3, 'stone')
    for k in range(4):
        p.box(0, -4.6 - k * 0.6, -0.5, 4, 0.7, 1.2 - k * 0.3, 'stone')
    p.box(0, 2, 0.8, 8, 7, 0.4, TIMBER)
    for x in (-3.6, 3.6):
        for y in (-1.2, 5.2):
            p.box(x, y, 1.2, 0.45, 0.45, 3.6, 'vermilion')
    p.box(0, 2.4, 1.2, 6.4, 5.2, 3.4, TIMBER)
    p.decal((0, -0.2, 2.6), (0, -1, 0), 3.6, 2.2, 'window_lit')
    p.gable(0, 2, 4.8, 8.2, 7.6, 3.4, 1.4, KAWARA, TIMBER, rot=math.pi / 2)
    for y in (-2.6, 6.6):
        p.beam((-0.9, y, 7.6), (0.9, y, 9.6), 0.18, 0.18, TIMBER)
        p.beam((0.9, y, 7.6), (-0.9, y, 9.6), 0.18, 0.18, TIMBER)
    p.beam((-2.6, -1.4, 4.4), (2.6, -1.4, 4.4), 0.35, 0.35, 'rope')
    for x in (-1.4, 1.4):
        hanging_lantern(p, x, -1.8, 4.6, r=0.35, h=0.8)
    return p.finish()


def farmhouse():
    """Mountain farmhouse (minka): plastered timber walls and a thick, steep
    thatched hip roof with a tiled ridge; one lit window."""
    p = Part('farmhouse')
    w, d = 12.0, 8.0
    p.box(0, 0, -0.5, w + 1, d + 1, 0.7, 'stone')
    p.box(0, 0, 0.2, w, d, 3.0, PLASTER)
    for x in (-w / 2, -w / 6, w / 6, w / 2):
        p.box(x, -d / 2, 0.2, 0.3, 0.3, 3.0, TIMBER)
    hip(p, 0, 0, 3.0, w, d, 5.2, 1.4, 'thatch', ridge=0.35, thick=0.9)
    p.decal((-2.8, -d / 2, 1.7), (0, -1, 0), 2.4, 1.4, 'window_lit')
    p.decal((2.0, -d / 2, 1.3), (0, -1, 0), 2.0, 2.2, 'door')
    p.box(w / 2 + 1.6, -1, 0, 2.2, 3.6, 1.6, 'logs')  # woodpile
    return p.finish()


# ---------------------------------------------------------------- props
def torii(name, height, span, base_z=0.0):
    """Vermilion shrine gate: two pillars with black feet, the tie beam
    (nuki), the doubled top lintel (kasagi) with upswept ends and the
    tablet between them."""
    p = Part(name)
    r = height * 0.045
    for sx in (-1, 1):
        x = sx * span / 2
        p.cylinder(x, 0, base_z, height * 0.86, r * 1.05, r * 0.9, 10, 'vermilion')
        p.cylinder(x, 0, base_z - 0.2, base_z + 1.0, r * 1.35, r * 1.3, 10, TIMBER)
    p.box(0, 0, height * 0.68, span + r * 6, r * 1.6, r * 2.0, 'vermilion')
    top = height * 0.86
    w = span / 2 + r * 6
    p.box(0, 0, top, 2 * w - 2.0, r * 2.4, r * 1.8, 'vermilion')
    # Kasagi in three pieces, the outer ones swept up.
    lift = height * 0.04
    for sx in (-1, 1):
        p.beam((sx * (w - 1.2), 0, top + r * 2.3), (sx * (w + 0.8), 0, top + r * 2.3 + lift), r * 2.6, r * 1.6, TIMBER)
    p.box(0, 0, top + r * 1.8, 2 * (w - 1.2), r * 2.6, r * 1.6, TIMBER)
    p.box(0, 0, height * 0.72, r * 2.2, r * 1.2, top - height * 0.72, 'vermilion')
    p.panel((0, -r * 0.7, height * 0.78), (0, -1, 0), r * 3.2, r * 4, 'stone', back=TIMBER, depth=0.1)
    return p.finish()


def stone_lantern():
    """Toro: base, post, a firebox with lit windows, an umbrella roof and a
    jewel top."""
    p = Part('stone_lantern')
    p.cylinder(0, 0, -0.2, 0.4, 0.75, 0.7, 6, 'stone')
    p.cylinder(0, 0, 0.4, 1.5, 0.24, 0.22, 6, 'stone')
    p.cylinder(0, 0, 1.5, 1.75, 0.6, 0.55, 6, 'stone')
    p.box(0, 0, 1.75, 0.8, 0.8, 0.7, 'stone')
    for n in ((0, -1, 0), (0, 1, 0), (1, 0, 0), (-1, 0, 0)):
        p.decal((n[0] * 0.4, n[1] * 0.4, 2.1), n, 0.45, 0.4, 'lamp')
    p.cylinder(0, 0, 2.45, 2.95, 0.95, 0.15, 6, 'stone')
    p.cylinder(0, 0, 2.9, 3.25, 0.16, 0.02, 6, 'stone')
    return p.finish()


def lamp_post():
    """Mountain road light: a grey steel pole leaning its arm over the road
    (toward -Y) to a sodium lamp head. Origin at the foot."""
    p = Part('lamp_post')
    p.cylinder(0, 0, -0.4, 8.2, 0.16, 0.11, 8, 'steel')
    p.limb((0, 0, 8.0), (0, -1.2, 8.8), 0.09, 0.08, 6, 'steel')
    p.limb((0, -1.2, 8.8), (0, -3.2, 8.9), 0.08, 0.07, 6, 'steel')
    p.box(0, -3.4, 8.55, 0.6, 1.3, 0.35, 'steel')
    p.decal((0, -3.4, 8.55), (0, 0, -1), 0.5, 1.15, 'lamp', lift=0.02)
    p.box(0, 0, 0.0, 0.5, 0.5, 0.6, 'concrete')
    return p.finish()


def lantern_post():
    """Onsen street light: a timber post with a crossbar and two red paper
    lanterns."""
    p = Part('lantern_post')
    p.box(0, 0, -0.3, 0.25, 0.25, 4.6, TIMBER)
    p.box(0, 0, 4.0, 2.4, 0.2, 0.2, TIMBER)
    p.box(0, 0, 4.25, 0.5, 0.5, 0.3, KAWARA)
    for x in (-1.0, 1.0):
        hanging_lantern(p, x, 0, 4.0, r=0.36, h=0.85)
    return p.finish()


def vending_pair():
    """Two vending machines with lit fronts (toward -Y), a recycling bin."""
    p = Part('vending_pair')
    for k, x in enumerate((-0.55, 0.55)):
        p.box(x, 0, 0, 1.0, 0.8, 1.85, 'paint')
        p.decal((x, -0.4, 0.95), (0, -1, 0), 0.92, 1.7, 'vending')
        p.box(x, 0, 1.85, 1.0, 0.85, 0.08, 'steel')
    p.box(1.4, -0.1, 0, 0.5, 0.5, 0.9, 'container_blue')
    return p.finish()


def curve_mirror():
    """Orange-red curve mirror post with two round mirrors (toward -Y)."""
    p = Part('curve_mirror')
    p.cylinder(0, 0, -0.3, 3.4, 0.07, 0.07, 6, 'vermilion')
    p.box(0, 0, 3.0, 1.9, 0.12, 0.12, 'vermilion')
    for x in (-0.7, 0.7):
        p.limb((x, 0.05, 3.25), (x, -0.12, 3.25), 0.45, 0.45, 10, 'vermilion', cap_tile='window')
    return p.finish()


def utility_pole():
    """Concrete utility pole: crossarms, insulators and a transformer."""
    p = Part('utility_pole')
    p.cylinder(0, 0, -0.5, 10.5, 0.18, 0.13, 8, 'concrete')
    for z in (9.2, 10.0):
        p.box(0, 0, z, 2.4, 0.12, 0.12, 'steel')
        for x in (-1.0, 0.0, 1.0):
            p.cylinder(x, 0, z + 0.12, z + 0.35, 0.06, 0.05, 5, 'white_wood')
    p.cylinder(0, -0.45, 6.6, 7.8, 0.32, 0.32, 8, 'steel')
    return p.finish()


def steam():
    """Onsen steam cloud (static puffs rising and drifting)."""
    p = Part('steam')
    for k in range(5):
        t = k / 4
        lumpy(p, (t * 1.6, t * 0.6, 1.0 + t * 5.5), 1.2 + t * 1.6, 'paint', 1600 + k, squash=0.8, detail=1, amount=0.22,
              flat=False)
    return p.finish()


def jizo():
    """Roadside stone figure with a red bib, under a little roof."""
    p = Part('jizo')
    p.box(0, 0, -0.2, 1.2, 1.0, 0.4, 'stone')
    p.cylinder(0, 0, 0.2, 0.9, 0.28, 0.24, 8, 'stone')
    p.cylinder(0, 0, 0.7, 0.92, 0.33, 0.3, 8, 'vermilion')
    lumpy(p, (0, 0, 1.12), 0.24, 'stone', 1700, squash=1.0, detail=1, amount=0.05, flat=False)
    for x in (-0.55, 0.55):
        p.box(x, 0.3, 0.2, 0.1, 0.1, 1.5, TIMBER)
    p.sheet([(-0.8, -0.5, 1.6), (0.8, -0.5, 1.6), (0.8, 0.6, 1.9), (-0.8, 0.6, 1.9)], KAWARA, thick=0.1, under=TIMBER)
    return p.finish()


# ---------------------------------------------------------------- bridge and tunnel
def bridge_red():
    """Vermilion arch bridge over the gorge. Origin: centre of the deck
    top, span along +X (70 m, scaled to the real span), roadway along Y.
    Twin arch ribs under the deck with spandrel posts, deck girders, and a
    lacquered railing with bronze-capped posts outside the game's road
    barriers (y = +-12.8). Stone abutments at both ends."""
    p = Part('bridge_red')
    L, Y = 70.0, 12.8
    rise = 6.0  # the deck stands about 10 m over the stream
    n = 14
    arch = lambda t: -2.4 - rise * (1 - (2 * t - 1) ** 2)
    for y in (-Y + 2.2, Y - 2.2):
        pts = [(-L / 2 + L * k / n, y, arch(k / n) - 1.0) for k in range(n + 1)]
        for a, b in zip(pts, pts[1:]):
            p.beam(a, b, 1.3, 1.6, 'vermilion')
        for k in range(1, n):
            x, _, z = pts[k]
            if z < -3.2:
                p.box(x, y, z + 0.6, 0.6, 0.6, -2.6 - z - 0.6, 'vermilion')
    for y in (-Y + 0.9, Y - 0.9):
        p.box(0, y, -2.6, L + 4, 1.0, 2.2, 'vermilion')
    for k in range(n + 1):
        x = -L / 2 + L * k / n
        p.beam((x, -Y + 1, -2.0), (x, Y - 1, -2.0), 0.5, 0.6, 'steel')
    # Railing.
    for y in (-Y, Y):
        p.box(0, y, 0.95, L + 6, 0.22, 0.18, 'vermilion')
        p.box(0, y, 0.35, L + 6, 0.16, 0.14, 'vermilion')
        for k in range(15):
            x = -L / 2 - 3 + (L + 6) * k / 14
            p.box(x, y, -0.4, 0.3, 0.3, 1.55, 'vermilion')
            p.cylinder(x, y, 1.15, 1.45, 0.18, 0.04, 6, 'tank')
    for sx in (-1, 1):
        p.box(sx * (L / 2 + 3), 0, -16, 6, 2 * Y + 4, 15.6, 'stone')
    return p.finish()


def tunnel_portal_jp():
    """Concrete tunnel portal: a plain wall with a horseshoe opening, a
    raised name plate band and crib-wall wing walls. Origin: road level,
    centre of the opening; the face looks toward -Y."""
    p = Part('tunnel_portal_jp')
    W, H = 32.0, 16.0
    half, rise = 12.4, 10.2
    depth = 1.6

    def arch_z(x):
        if abs(x) >= half:
            return 0.0
        t = math.acos(max(-1, min(1, x / half)))
        return (rise - 4.0) + 4.0 * math.sin(t)

    xs = sorted(set([round(half * math.cos(math.pi * i / 14), 3) for i in range(15)] + [-W / 2, W / 2]))
    for a, b in zip(xs, xs[1:]):
        za, zb = arch_z(a), arch_z(b)
        front = [(a, -depth, za), (b, -depth, zb), (b, -depth, H), (a, -depth, H)]
        back = [(a, 0.5, za), (b, 0.5, zb), (b, 0.5, H), (a, 0.5, H)]
        p.prism(front, back, 'lining' if abs(a) < half and abs(b) <= half else 'concrete', 'concrete', 'concrete')
    p.box(0, -depth - 0.4, H - 0.8, W + 1, 1.2, 1.2, 'concrete')
    p.panel((0, -depth - 0.12, rise + 2.4), (0, -1, 0), 6.0, 1.4, 'sign_b2', back='concrete', depth=0.15)
    for sx in (-1, 1):
        wing = [(sx * W / 2, -depth, 0), (sx * (W / 2 + 14), -depth - 6, 0), (sx * (W / 2 + 14), -depth - 6, 2),
                (sx * W / 2, -depth, H)]
        p.prism([(x, y, z) for x, y, z in wing], [(x, y + 1.2, z) for x, y, z in wing], 'lattice', 'concrete', 'concrete')
        p.box(sx * (half + 1.4), -depth - 0.7, 5.6, 0.5, 0.5, 0.3, 'lamp')
    return p.finish()


# ---------------------------------------------------------------- kit
def build_all():
    objs = trees()
    objs.append(shrub_lowpoly('shrub_azalea', 3, 1801, tile='shrub', size=1.0, flowers='vermilion'))
    objs.append(shrub_lowpoly('shrub_sasa', 4, 1802, tile='foliage2', size=0.8, squash=0.6))
    objs.append(fern('fern_big', 8, 1.8, 1803, tile='foliage2', under='foliage'))
    objs.append(rock('rock_moss', 1.6, 1811, 0.7, tile='rock', top='moss'))
    objs.append(rock('rock_boulder', 3.2, 1812, 0.65, tile='rock', top='moss'))
    objs.append(rock('rock_slab', 3.6, 1813, 0.35, slab=True, slab_tile='cliff', slab_top='moss'))
    objs.append(shop_house('shop_house', 0))
    objs.append(shop_house('shop_house_b', 1))
    objs.append(ryokan())
    objs.append(bathhouse())
    objs.append(teahouse())
    objs.append(boathouse())
    objs.append(shrine())
    objs.append(farmhouse())
    objs.append(torii('torii_lake', 13.0, 9.0, base_z=-3.0))
    objs.append(torii('torii_road', 12.5, 28.0))
    objs.append(stone_lantern())
    objs.append(lamp_post())
    objs.append(lantern_post())
    objs.append(vending_pair())
    objs.append(curve_mirror())
    objs.append(utility_pole())
    objs.append(steam())
    objs.append(jizo())
    objs.append(mountain('mountain_peak', 260, 210, 61, snow_line=9, sharp=1.2, res=20,
                         tiles={'rock': 'cliff', 'cliff': 'cliff', 'low': 'cedar', 'mid': 'grass2'}))
    objs.append(mountain('mountain_ridge', 300, 150, 67, ridge=0.8, snow_line=9, sharp=1.0, res=20,
                         tiles={'rock': 'cliff', 'cliff': 'cliff', 'low': 'cedar', 'mid': 'cedar'}))
    objs += rails()
    objs.append(bridge_red())
    objs.append(tunnel_portal_jp())
    return objs


run('moonlit', build_all)
