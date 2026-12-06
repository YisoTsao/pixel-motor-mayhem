"""Saltwater Harbor environment kit (M12, ENVIRONMENT_ASSET_SPEC.md §6).

Built from references/scenes/Saltwater Harbor Racing Map Poster.png on the
shared toolkit (tools/pixel_kit.py): ten tree species with far LODs,
shrubs, coastal rocks, five townhouse types, the fish restaurant with its
round sign, the B-2 shed and the HARBOR warehouse, the water tower, the
factory with striped chimneys, the ferris wheel, yellow gantry cranes,
containers, a cargo ship, fishing boats, sailboats, buoys, a wooden pier,
tetrapods, the lighthouse, the red truss bridge, far headlands and the
guardrails. Every asset is a closed solid (watertight check in run()).
Exports public/assets/harbor-kit.glb (+ .json), contact sheets and
art/environments/harbor-kit.blend.

Run from the repo root (npm run assets:harbor):
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \\
      --python-exit-code 1 --python tools/blender_harbor.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd() / 'tools'))
sys.dont_write_bytecode = True
from mathutils import Vector  # noqa: E402
from pixel_kit import (  # noqa: E402
    Part, fern, mountain, rails, rock, run, shrub_lowpoly, species,
)


# ---------------------------------------------------------------- buildings
def townhouse(name, wall, roof, floors, width=8.0, depth=9.0, awning=None):
    """Narrow harbour townhouse: stone plinth, rendered, brick or boarded
    walls, a gable roof along the street, windows on every floor, a door,
    balcony sills and an optional shop awning. Street front faces -Y."""
    p = Part(name)
    w, d = width, depth
    h = 3.1 * floors
    p.box(0, 0, -0.5, w + 0.3, d + 0.3, 0.9, 'stone')
    p.box(0, 0, 0.4, w, d, h, wall)
    p.gable(0, 0, 0.4 + h, w, d, 2.6, 0.45, roof, wall)
    p.box(w / 2 - 1.6, d / 4, 0.4 + h + 0.6, 0.9, 0.9, 2.8, 'brick')  # chimney
    p.decal((-w / 4, -d / 2, 1.6), (0, -1, 0), 1.3, 2.3, 'door')
    p.decal((w / 4, -d / 2, 1.9), (0, -1, 0), 2.2, 1.6, 'window')
    for f in range(1, floors):
        for x in (-w / 4, w / 4):
            p.decal((x, -d / 2, 0.4 + f * 3.1 + 1.5), (0, -1, 0), 1.4, 1.6, 'window')
            p.box(x, -d / 2 - 0.35, 0.4 + f * 3.1 + 0.45, 1.8, 0.7, 0.15, 'planks')
    for f in range(floors):
        for y in (-d / 4, d / 4):
            p.decal((w / 2, y, 0.4 + f * 3.1 + 1.6), (1, 0, 0), 1.2, 1.4, 'window')
            p.decal((-w / 2, y, 0.4 + f * 3.1 + 1.6), (-1, 0, 0), 1.2, 1.4, 'window')
        p.decal((0, d / 2, 0.4 + f * 3.1 + 1.6), (0, 1, 0), 1.4, 1.4, 'window')
    if awning:
        p.sheet([(-w / 2 + 0.3, -d / 2 - 1.6, 2.9), (w / 2 - 0.3, -d / 2 - 1.6, 2.9),
                 (w / 2 - 0.3, -d / 2, 3.5), (-w / 2 + 0.3, -d / 2, 3.5)], awning, thick=0.1, under='white_wood')
    return p.finish()


def fish_restaurant():
    """Seafood restaurant on the start quay: white boarded hall, striped
    awnings, the round fish sign on a pole and a terrace of umbrellas."""
    p = Part('fish_restaurant')
    w, d, h = 16.0, 9.0, 4.2
    p.box(0, 0, -0.4, w + 8, d + 8, 0.6, 'planks')
    p.box(0, 2, 0.2, w, d, h, 'white_wood')
    p.gable(0, 2, 0.2 + h, w, d, 2.4, 0.5, 'roof_red', 'white_wood')
    p.sheet([(-w / 2, -d / 2 + 2 - 2.6, 2.8), (w / 2, -d / 2 + 2 - 2.6, 2.8), (w / 2, -d / 2 + 2, 3.8),
             (-w / 2, -d / 2 + 2, 3.8)], 'awning', thick=0.1, under='white_wood')
    for x in (-5, 0, 5):
        p.decal((x, -d / 2 + 2, 1.8), (0, -1, 0), 2.6, 1.8, 'window')
    p.decal((7, -d / 2 + 2, 1.4), (0, -1, 0), 1.2, 2.2, 'door')
    # Round fish sign on a pole at the corner.
    p.box(-w / 2 - 1.5, -3.5, 0.2, 0.3, 0.3, 7.6, 'steel')
    p.panel((-w / 2 - 1.5, -3.75, 8.2), (0, -1, 0), 4.2, 4.2, 'sign_fish', back='white_wood', depth=0.3)
    # Terrace: tables under umbrellas.
    for k, x in enumerate((-4.5, 0.5, 5.5)):
        p.box(x, -6.2, 0.2, 1.4, 1.4, 0.8, 'planks')
        p.cylinder(x, -6.2, 0.2, 2.6, 0.06, 0.06, 4, 'steel')
        p.cylinder(x, -6.2, 2.3, 3.1, 1.9, 0.05, 8, 'awning' if k % 2 else 'kerb')
    return p.finish()


def shed(name, w, d, h, wall, sign, doors=3):
    """Dock shed / warehouse: brick walls, shallow corrugated gable roof,
    roller doors, high windows, a sign over the doors and a loading dock."""
    p = Part(name)
    p.box(0, 0, -0.5, w + 0.6, d + 0.6, 0.8, 'concrete')
    p.box(0, 0, 0.3, w, d, h, wall)
    p.gable(0, 0, 0.3 + h, w, d, 3.0, 0.6, 'metal_roof', wall)
    for k in range(doors):
        x = (k - (doors - 1) / 2) * (w / doors)
        p.decal((x, -d / 2, 2.8), (0, -1, 0), 4.6, 5.2, 'door')
    for y in (-d / 4, d / 4):
        for sx in (-1, 1):
            p.decal((sx * w / 2, y, h - 2.0), (sx, 0, 0), 2.4, 1.6, 'window')
    p.panel((0, -d / 2 - 0.2, h + 1.6), (0, -1, 0), min(14.0, w * 0.6), 4.0, sign, back=wall, depth=0.35)
    p.box(0, -d / 2 - 1.5, 0.3, w - 2, 3.0, 1.2, 'concrete')
    return p.finish()


def water_tower():
    """Water tower: four braced legs, a cylindrical tank with a cone roof
    and the fish emblem."""
    p = Part('water_tower')
    s, h = 4.2, 16.0
    legs = [(sx * s, sy * s) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for x, y in legs:
        p.limb((x * 1.15, y * 1.15, -0.3), (x, y, h), 0.32, 0.28, 4, 'steel')
    for k in range(4):
        (ax, ay), (bx, by) = legs[k], legs[(k + 1) % 4]
        for z0, z1 in ((1.5, 7.5), (7.5, 13.5)):
            p.beam((ax * 1.1, ay * 1.1, z0), (bx * 1.05, by * 1.05, z1), 0.18, 0.18, 'steel')
        p.beam((ax, ay, 7.5), (bx, by, 7.5), 0.22, 0.22, 'steel')
    p.cylinder(0, 0, h, h + 7.5, 6.2, 6.2, 10, 'tank')
    p.cylinder(0, 0, h + 7.5, h + 10, 6.6, 0.4, 10, 'roof_red')
    p.cylinder(0, 0, h - 0.4, h, 6.8, 6.8, 10, 'steel')
    p.panel((0, -6.35, h + 3.8), (0, -1, 0), 5.0, 5.0, 'sign_fish', back='tank', depth=0.2)
    return p.finish()


def factory():
    """Fish cannery: long brick hall with a saw-tooth roof and two red and
    white striped chimneys."""
    p = Part('factory')
    w, d, h = 34.0, 18.0, 9.0
    p.box(0, 0, -0.5, w + 1, d + 1, 0.8, 'concrete')
    p.box(0, 0, 0.3, w, d, h, 'brick')
    for k in range(4):
        x0 = -w / 2 + k * w / 4
        p.prism([(x0, -d / 2, h + 0.3), (x0 + w / 4, -d / 2, h + 0.3), (x0 + w / 4, -d / 2, h + 4.3)],
                [(x0, d / 2, h + 0.3), (x0 + w / 4, d / 2, h + 0.3), (x0 + w / 4, d / 2, h + 4.3)], 'metal_roof')
    for x in (-10, 0, 10):
        p.decal((x, -d / 2, 3.0), (0, -1, 0), 5.0, 4.2, 'door')
        p.decal((x, -d / 2, 7.4), (0, -1, 0), 4.0, 1.6, 'window')
    for x in (-w / 2 + 4, -w / 2 + 10):
        p.cylinder(x, d / 2 + 2.5, 0, 30, 2.0, 1.4, 8, 'brick')
        p.cylinder(x, d / 2 + 2.5, 30, 34, 1.4, 1.3, 8, 'lighthouse')
        p.cylinder(x, d / 2 + 2.5, 34, 35, 1.6, 1.6, 8, 'steel')
    return p.finish()


def ferris_wheel():
    """Ferris wheel on an A-frame: rim of 16 beams, spokes, 12 coloured
    gondolas and a ticket booth. The wheel turns in the local XZ plane."""
    p = Part('ferris_wheel')
    R, hub = 15.0, 18.0
    for y in (-2.2, 2.2):
        for sx in (-1, 1):
            p.limb((sx * 9, y * 1.6, -0.3), (0, y, hub), 0.45, 0.35, 5, 'white_wood')
        p.beam((-5.5, y * 1.3, 7), (5.5, y * 1.3, 7), 0.3, 0.3, 'white_wood')
    p.limb((0, -2.6, hub), (0, 2.6, hub), 0.9, 0.9, 8, 'steel')
    rim = [(math.cos(2 * math.pi * k / 16) * R, math.sin(2 * math.pi * k / 16) * R) for k in range(16)]
    for y in (-1.5, 1.5):
        for k in range(16):
            (ax, az), (bx, bz) = rim[k], rim[(k + 1) % 16]
            p.beam((ax, y, hub + az), (bx, y, hub + bz), 0.35, 0.35, 'kerb' if k % 2 else 'white_wood')
        for k in range(0, 16, 2):
            ax, az = rim[k]
            p.beam((0, y, hub), (ax * 0.97, y, hub + az * 0.97), 0.16, 0.16, 'white_wood')
    colours = ['container_red', 'container_blue', 'container_yellow', 'container_green']
    for k in range(12):
        a = 2 * math.pi * k / 12
        x, z = math.cos(a) * R, hub + math.sin(a) * R
        p.box(x, 0, z - 2.6, 1.8, 2.0, 1.8, colours[k % 4], top='roof_red')
        p.box(x, 0, z - 0.8, 0.12, 0.12, 0.9, 'steel')
    p.box(10, -4, 0, 4, 3, 2.8, 'white_wood', top='roof_red')
    p.decal((10, -5.5, 1.5), (0, -1, 0), 2.6, 1.4, 'window')
    return p.finish()


def crane():
    """Yellow ship-to-shore gantry crane on rails: four legs, sill beams,
    the boom out over the water (+X), machinery house, cab and stays."""
    p = Part('crane')
    lx, ly, h = 8.0, 8.0, 26.0
    paint = 'container_yellow'
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.box(sx * lx, sy * ly, 0, 1.3, 1.3, h, paint)
            p.box(sx * lx, sy * ly, -0.2, 2.2, 3.0, 1.0, 'steel')
        p.beam((sx * lx, -ly, h * 0.42), (sx * lx, ly, h * 0.42), 0.9, 0.9, paint)
    for sy in (-1, 1):
        p.beam((-lx, sy * ly, h), (lx, sy * ly, h), 1.5, 1.5, paint)
        p.beam((-lx, sy * ly, 2.2), (lx, sy * ly, h * 0.42), 0.55, 0.55, paint)
        p.beam((-24, sy * 2.4, h + 2), (40, sy * 2.4, h + 2), 1.1, 1.7, paint)
    p.box(-15, 0, h + 1, 8, 7.5, 4.5, 'white_wood', top='steel')
    p.box(6, 0, h - 2.2, 3.6, 3.0, 2.6, 'white_wood')
    p.decal((7.85, 0, h - 0.9), (1, 0, 0), 2.6, 1.6, 'window')
    for sy in (-2.4, 2.4):
        p.beam((0, sy, h), (0, sy, h + 13), 1.0, 1.0, paint)
        p.beam((0, sy, h + 13), (38, sy, h + 2.6), 0.28, 0.28, 'steel')
        p.beam((0, sy, h + 13), (-22, sy, h + 2.6), 0.28, 0.28, 'steel')
    p.box(20, 0, h - 3.5, 2.4, 2.4, 1.0, 'hazard')  # spreader
    return p.finish()


def container(name, tile):
    """ISO 40 ft box, 12.2 x 2.44 x 2.6 m: corrugated sides between a steel
    frame (corner posts and rails), doors at +X."""
    p = Part(name)
    L, W, H = 12.2, 2.44, 2.6
    p.box(0, 0, 0.05, L - 0.3, W - 0.12, H - 0.1, tile, top='steel')
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.box(sx * (L / 2 - 0.15), sy * (W / 2 - 0.12), 0, 0.3, 0.24, H, 'steel')
    for z in (0, H - 0.18):
        for sy in (-1, 1):
            p.box(0, sy * (W / 2 - 0.08), z, L, 0.16, 0.18, 'steel')
    p.decal((L / 2 - 0.15, 0, H / 2), (1, 0, 0), W - 0.5, H - 0.4, 'door')
    return p.finish()


def ship_cargo():
    """Coastal container ship, 90 m: blue hull with a red boot topping,
    white bridge house aft and stacked boxes."""
    p = Part('ship_cargo')
    L, W = 90.0, 16.0
    hull = [(-L / 2, -W / 2 + 2), (-L / 2 + 3, -W / 2), (L / 2 - 14, -W / 2), (L / 2, 0),
            (L / 2 - 14, W / 2), (-L / 2 + 3, W / 2), (-L / 2, W / 2 - 2)]
    keel = [(x * 0.95, y * 0.6, -6.0) for x, y in hull]
    deck = [(x, y, 7.0) for x, y in hull]
    p.prism(keel, deck, 'hull', 'hull', 'steel')
    p.box(-L / 2 + 9, 0, 7, 10, W - 2, 12, 'white_wood', top='steel')
    p.box(-L / 2 + 9, 0, 19, 12, W + 2, 1.2, 'white_wood')
    p.decal((-L / 2 + 14.05, 0, 17), (1, 0, 0), W - 4, 1.6, 'window')
    p.box(-L / 2 + 6, 0, 20, 2.2, 2.2, 5, 'container_red')
    tiles = ['container_red', 'container_blue', 'container_yellow', 'container_green']
    k = 0
    for bay in range(5):
        x = -L / 2 + 24 + bay * 12.8
        for row in range(5):
            y = -W / 2 + 1.7 + row * 3.1
            for tier in range(1 + (bay + row) % 3):
                p.box(x, y, 7 + tier * 2.6, 12.2, 2.44, 2.6, tiles[k % 4], top='steel')
                k += 1
    return p.finish()


def boat_fishing():
    p = Part('boat_fishing')
    L, W = 12.0, 4.0
    hull = [(-L / 2, 0), (-L / 2 + 1, -W / 2), (L / 2 - 2.5, -W / 2), (L / 2, 0), (L / 2 - 2.5, W / 2), (-L / 2 + 1, W / 2)]
    p.prism([(x * 0.85, y * 0.4, -1.4) for x, y in hull], [(x, y, 1.6) for x, y in hull], 'hull', 'hull', 'planks')
    p.box(-1.5, 0, 1.6, 3.6, 2.8, 2.4, 'white_wood', top='roof_red')
    p.decal((-3.3, 0, 2.9), (-1, 0, 0), 2.0, 1.0, 'window')
    p.box(2.5, 0, 1.6, 0.25, 0.25, 7.0, 'steel')
    p.beam((2.5, 0, 6.5), (5.4, 0, 2.0), 0.15, 0.15, 'steel')
    return p.finish()


def sailboat():
    """Small sailing yacht: white hull, mast, main and jib sails."""
    p = Part('sailboat')
    L, W = 9.0, 2.8
    hull = [(-L / 2, -W / 2 + 0.3), (L / 2 - 2.5, -W / 2), (L / 2, 0), (L / 2 - 2.5, W / 2), (-L / 2, W / 2 - 0.3)]
    p.prism([(x * 0.85, y * 0.35, -1.0) for x, y in hull], [(x, y, 1.0) for x, y in hull], 'white_wood', 'hull', 'planks')
    p.box(-1.0, 0, 1.0, 2.4, 1.8, 0.8, 'white_wood', top='window')
    p.limb((0.6, 0, 1.0), (0.6, 0, 12.0), 0.1, 0.08, 4, 'steel')
    p.blade([(0.7, 0, 1.8), (0.7, 0, 7), (0.7, 0, 11.5)], [4.6, 3.0, 0.2], 0.08, 'sail', twist=math.pi / 2)
    p.blade([(3.9, 0, 1.6), (2.2, 0, 6.5), (0.8, 0, 11.0)], [0.2, 2.0, 0.2], 0.08, 'sail', twist=math.pi / 2)
    return p.finish()


def buoy():
    p = Part('buoy')
    p.cylinder(0, 0, -0.8, 0.6, 0.9, 0.9, 8, 'kerb')
    p.cylinder(0, 0, 0.6, 2.4, 0.6, 0.15, 8, 'lighthouse')
    p.box(0, 0, 2.4, 0.4, 0.4, 0.4, 'lamp')
    return p.finish()


def pier():
    """Wooden jetty, 24 m along +X on piles, origin at the quay end."""
    p = Part('pier')
    p.box(12, 0, 0, 24, 4.2, 0.4, 'planks')
    for x in range(0, 25, 4):
        for y in (-1.9, 1.9):
            p.cylinder(x, y, -8, 1.0, 0.22, 0.2, 5, 'logs')
    for y in (-2.0, 2.0):
        p.beam((0.2, y, 1.4), (24, y, 1.4), 0.12, 0.12, 'planks')
    return p.finish()


def tetrapod():
    """Concrete tetrapod armour unit: four tapered legs from a centre."""
    p = Part('tetrapod')
    c = Vector((0, 0, 1.2))
    for d in ((0, 0, 1), (0.94, 0, -0.33), (-0.47, 0.82, -0.33), (-0.47, -0.82, -0.33)):
        p.limb(c, c + Vector(d) * 1.6, 0.75, 0.42, 6, 'concrete')
    return p.finish()


def lighthouse():
    """Tapered red and white tower, lantern room with gallery, keeper's
    cottage."""
    p = Part('lighthouse')
    p.box(0, 0, -0.6, 7, 7, 1.0, 'stone')
    p.cylinder(0, 0, 0.4, 20, 2.6, 1.7, 8, 'lighthouse')
    p.cylinder(0, 0, 20, 20.5, 2.6, 2.6, 8, 'steel')
    for k in range(8):
        a = 2 * math.pi * k / 8
        p.box(math.cos(a) * 2.4, math.sin(a) * 2.4, 20.5, 0.15, 0.15, 1.0, 'steel')
    p.cylinder(0, 0, 20.5, 23, 1.35, 1.35, 8, 'lamp')
    p.cylinder(0, 0, 23, 25, 1.6, 0.15, 8, 'roof_red')
    # Entrance porch (the tower's facets do not face -Y).
    p.box(0, -2.9, 0.4, 1.8, 1.6, 2.6, 'plaster')
    p.decal((0, -3.7, 1.5), (0, -1, 0), 1.1, 2.0, 'door')
    p.box(6.5, 1, 0.4, 6, 5, 3.0, 'plaster')
    p.gable(6.5, 1, 3.4, 6, 5, 2.0, 0.3, 'roof_red', 'plaster')
    p.decal((6.5, -1.5, 1.5), (0, -1, 0), 1.0, 2.0, 'door')
    return p.finish()


def bollard():
    p = Part('bollard')
    p.cylinder(0, 0, 0, 0.7, 0.28, 0.24, 6, 'steel')
    p.cylinder(0, 0, 0.7, 0.85, 0.38, 0.38, 6, 'steel')
    return p.finish()


# ---------------------------------------------------------------- bridge
def bridge_truss_red():
    """Red through-truss bridge (poster: Bridge Crossing). Origin: centre of
    the deck top, span along +X (240 m, scaled to the real span), roadway
    along Y. Two Warren truss walls outside the road at y = ±13.4 m, top
    chords 10 m up joined by cross bracing (9.5 m clearance), floor beams
    under the deck and two piers in the harbour mouth. The road surface and
    its barriers are built by the game."""
    p = Part('bridge_truss_red')
    L, Y, H = 240.0, 13.4, 10.0
    panels = 16
    paint = 'truss_red'
    for y in (-Y, Y):
        p.beam((-L / 2, y, -0.6), (L / 2, y, -0.6), 1.2, 1.6, paint)
        p.beam((-L / 2 + L / panels, y, H), (L / 2 - L / panels, y, H), 1.1, 1.3, paint)
        for k in range(panels + 1):
            x = -L / 2 + k * L / panels
            if 0 < k < panels:
                p.beam((x, y, -0.6), (x, y, H), 0.7, 0.7, paint)
            if k < panels:
                x1 = x + L / panels
                lo, hi = (x, x1) if k % 2 == 0 else (x1, x)
                if k == 0:
                    p.beam((x, y, -0.6), (x1, y, H), 1.0, 1.0, paint)
                elif k == panels - 1:
                    p.beam((x1, y, -0.6), (x, y, H), 1.0, 1.0, paint)
                else:
                    p.beam((lo, y, -0.6), (hi, y, H), 0.6, 0.6, paint)
    for k in range(1, panels):
        x = -L / 2 + k * L / panels
        p.beam((x, -Y, H), (x, Y, H), 0.6, 0.8, paint)
        if k % 2:
            p.beam((x, -Y, H), (x + L / panels, Y, H), 0.35, 0.35, paint)
        p.beam((x, -Y, -2.4), (x, Y, -2.4), 0.8, 1.2, 'steel')
    # Portal frames with a name plate band.
    for sx in (-1, 1):
        x = sx * (L / 2 - L / panels)
        p.beam((x, -Y, H - 1.6), (x, Y, H - 1.6), 0.8, 1.6, paint)
    for y in (-Y + 0.9, Y - 0.9):
        p.box(0, y, -2.9, L, 1.0, 2.0, 'steel')
    for x in (-L * 0.25, L * 0.25):
        p.box(x, 0, -40, 9, 2 * Y + 6, 37.5, 'concrete')
        p.box(x, 0, -2.6, 10, 2 * Y + 7, 0.8, 'stone')
    for sx in (-1, 1):
        p.box(sx * (L / 2 - 3), 0, -24, 6, 2 * Y + 4, 21.5, 'stone')
    return p.finish()


# ---------------------------------------------------------------- kit
TREES = ('tree_oak', 'tree_birch', 'tree_maple', 'tree_cherry', 'tree_cypress', 'tree_stonepine', 'tree_olive',
         'palm_coconut', 'palm_fan', 'tree_pine')


def build_all():
    objs = species(*TREES)
    objs.append(shrub_lowpoly('shrub_hedge', 3, 61, size=0.9, squash=0.7))
    objs.append(shrub_lowpoly('shrub_flower', 2, 62, size=0.8, flowers='lamp'))
    objs.append(shrub_lowpoly('shrub_round', 1, 63, size=1.0))
    objs.append(fern('shrub_grass', 8, 1.1, 64, tile='grass', under='grass2'))
    objs.append(rock('rock_coast', 2.2, 71, 0.6, tile='cliff', top='rock'))
    objs.append(rock('rock_round', 1.4, 72, 0.7, tile='rock'))
    objs.append(rock('rock_boulder', 3.4, 73, 0.6, tile='cliff', top='grass2'))
    objs.append(rock('rock_slab', 3.8, 74, 0.35, slab=True))
    objs.append(rock('rock_stack', 6.0, 75, 2.0, tile='cliff', top='grass', spire=True))
    objs.append(townhouse('townhouse_a', 'plaster', 'roof_tile', 3, awning='awning'))
    objs.append(townhouse('townhouse_b', 'plaster_blue', 'slate', 2, width=9))
    objs.append(townhouse('townhouse_c', 'brick', 'roof_tile', 3, width=7.5, awning='kerb'))
    objs.append(townhouse('townhouse_d', 'white_wood', 'roof_green', 2, width=8.5))
    objs.append(townhouse('townhouse_e', 'plaster', 'roof_red', 4, width=9, depth=10, awning='awning'))
    objs.append(fish_restaurant())
    objs.append(shed('warehouse_b2', 26, 16, 9, 'brick', 'sign_b2'))
    objs.append(shed('warehouse_harbor', 36, 20, 11, 'barn', 'sign_harbor', doors=4))
    objs.append(water_tower())
    objs.append(factory())
    objs.append(ferris_wheel())
    objs.append(lighthouse())
    objs.append(crane())
    for color in ('red', 'blue', 'yellow', 'green'):
        objs.append(container('container_' + color, 'container_' + color))
    objs.append(boat_fishing())
    objs.append(sailboat())
    objs.append(ship_cargo())
    objs.append(buoy())
    objs.append(pier())
    objs.append(tetrapod())
    objs.append(bollard())
    objs.append(mountain('mountain_headland', 260, 120, 44, snow_line=9, sharp=1.0,
                         tiles={'rock': 'cliff', 'low': 'grass', 'mid': 'grass2'}))
    objs.append(mountain('island_far', 220, 70, 45, snow_line=9, sharp=0.8, res=20,
                         tiles={'rock': 'cliff', 'low': 'grass2', 'mid': 'grass'}))
    objs += rails()
    objs.append(bridge_truss_red())
    return objs


run('harbor', build_all)
