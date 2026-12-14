"""Pinewood Summit environment kit (M11, ENVIRONMENT_ASSET_SPEC.md).

Builds every M11 environment asset as a real mesh with Blender's Python API
on the shared toolkit (tools/pixel_kit.py): low-poly pines with far LODs,
shrubs, rocks, the village (cabin, store, barn), the American gas station,
the lookout tower, three mountains, guardrails, the canyon arch bridge and
the tunnel portal. Exports public/assets/pinewood-kit.glb (+ .json), the
shared pixel atlas, contact sheets and art/environments/pinewood-kit.blend.

Run from the repo root (npm run assets:pinewood):
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
      --python-exit-code 1 --python tools/blender_pinewood.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd() / 'tools'))
sys.dont_write_bytecode = True
from mathutils import Vector  # noqa: E402
from pixel_kit import (  # noqa: E402
    Part, fern, mountain, pine, rails, rock, run, shrub_lowpoly, species,
)


# ---------------------------------------------------------------- buildings
def cabin():
    p = Part('cabin')
    w, d, h = 8, 6, 3.4
    p.box(0, 0, -0.4, w + 0.6, d + 0.6, 0.8, 'stone')
    p.box(0, 0, 0.4, w, d, h, 'logs')
    p.gable(0, 0, 0.4 + h, w, d, 2.6, 0.6, 'roof_red', 'logs')
    p.box(2.4, 1.2, 2.0, 1.0, 1.0, 5.6, 'stone')  # chimney
    # Porch: deck, posts and a lean-to roof.
    p.box(0, -d / 2 - 1.2, 0.0, w, 2.4, 0.4, 'planks')
    for x in (-w / 2 + 0.3, 0, w / 2 - 0.3):
        p.box(x, -d / 2 - 2.2, 0.4, 0.25, 0.25, 2.6, 'planks')
    p.sheet([(-w / 2 - 0.3, -d / 2 - 2.6, 3.0), (w / 2 + 0.3, -d / 2 - 2.6, 3.0),
             (w / 2 + 0.3, -d / 2, 3.7), (-w / 2 - 0.3, -d / 2, 3.7)], 'roof_red', under='planks')
    p.decal((0, -d / 2, 1.5), (0, -1, 0), 1.2, 2.1, 'door')
    for x in (-2.6, 2.6):
        p.decal((x, -d / 2, 2.0), (0, -1, 0), 1.4, 1.2, 'window_lit')
    for y in (-1.2, 1.2):
        p.decal((w / 2, y, 2.0), (1, 0, 0), 1.3, 1.1, 'window_lit')
    return p.finish()


def store():
    p = Part('store')
    w, d = 10, 8
    p.box(0, 0, -0.4, w + 0.4, d + 0.4, 0.6, 'concrete')
    p.box(0, 0, 0.2, w, d, 6.0, 'white_wood')
    p.gable(0, 0, 6.2, d, w, 2.2, 0.4, 'roof_green', 'white_wood', rot=math.pi / 2)
    # False front facade with a sign band.
    p.box(0, -d / 2 - 0.15, 0.2, w + 0.6, 0.3, 8.6, 'white_wood')
    p.decal((0, -d / 2 - 0.3, 7.4), (0, -1, 0), w - 1.2, 1.4, 'band')
    # Awning
    p.sheet([(-w / 2, -d / 2 - 2.4, 3.1), (w / 2, -d / 2 - 2.4, 3.1),
             (w / 2, -d / 2 - 0.3, 3.9), (-w / 2, -d / 2 - 0.3, 3.9)], 'roof_red', under='planks')
    for x in (-w / 2 + 0.3, w / 2 - 0.3):
        p.box(x, -d / 2 - 2.2, 0.2, 0.22, 0.22, 2.9, 'planks')
    p.decal((0, -d / 2 - 0.3, 1.5), (0, -1, 0), 1.6, 2.4, 'door')
    for x in (-3.1, 3.1):
        p.decal((x, -d / 2 - 0.3, 1.7), (0, -1, 0), 2.4, 1.8, 'window_lit')
    for x in (-2.8, 2.8):
        p.decal((x, -d / 2 - 0.3, 5.0), (0, -1, 0), 1.4, 1.3, 'window_lit')
    for y in (-2, 2):
        p.decal((w / 2, y, 2.0), (1, 0, 0), 1.4, 1.3, 'window_lit')
        p.decal((-w / 2, y, 2.0), (-1, 0, 0), 1.4, 1.3, 'window_lit')
    return p.finish()


def barn():
    p = Part('barn')
    w, d = 12, 9
    p.box(0, 0, -0.4, w + 0.4, d + 0.4, 0.6, 'stone')
    p.box(0, 0, 0.2, w, d, 4.2, 'barn')
    # Gambrel roof: two pitches per side.
    z = 4.4
    hy = d / 2 + 0.5
    prof = [(-hy, z - 0.1), (-hy * 0.55, z + 2.4), (0, z + 3.4), (hy * 0.55, z + 2.4), (hy, z - 0.1)]
    for i in range(4):
        (y0, z0), (y1, z1) = prof[i], prof[i + 1]
        p.sheet([(-w / 2 - 0.5, y0, z0), (w / 2 + 0.5, y0, z0), (w / 2 + 0.5, y1, z1), (-w / 2 - 0.5, y1, z1)][::-1],
                'roof_green', thick=0.25, under='barn')
    # Loft: closed prism under the roof (the gable end walls).
    loft = [(-d / 2, z - 0.2)] + [(y * d / 2 / hy, zz - 0.3) for y, zz in prof[1:4]] + [(d / 2, z - 0.2)]
    p.prism([(-w / 2, y, zz) for y, zz in loft], [(w / 2, y, zz) for y, zz in loft], 'barn')
    p.decal((w / 2, 0, 1.9), (1, 0, 0), 3.4, 3.4, 'door')
    p.decal((w / 2, 0, 5.4), (1, 0, 0), 1.2, 1.2, 'window_lit')
    for x in (-3, 3):
        p.decal((x, -d / 2, 2.4), (0, -1, 0), 1.4, 1.2, 'window_lit')
    return p.finish()


def gas_station():
    p = Part('gas_station')
    # Forecourt slab.
    p.box(0, 0, -0.3, 26, 16, 0.42, 'concrete')
    # Canopy on four posts with the red-white-blue fascia.
    for x in (-5.5, 5.5):
        for y in (-2.5, 2.5):
            p.box(x, y, 0.1, 0.5, 0.5, 5.0, 'steel')
    p.box(0, 0, 5.1, 15, 8, 0.4, 'concrete')
    p.box(0, 0, 5.5, 15.4, 8.4, 1.0, 'white_wood', top='metal_roof')
    for y, nrm in ((-4.2, (0, -1, 0)), (4.2, (0, 1, 0))):
        p.decal((0, y, 6.0), nrm, 15.0, 1.0, 'band')
    for x, nrm in ((-7.7, (-1, 0, 0)), (7.7, (1, 0, 0))):
        p.decal((x, 0, 6.0), nrm, 8.0, 1.0, 'band')
    # Pump islands.
    for x in (-3, 3):
        p.box(x, 0, 0.1, 1.4, 4.4, 0.25, 'concrete')
        for y in (-1.1, 1.1):
            p.box(x, y, 0.35, 0.8, 0.6, 1.7, 'pump')
            p.decal((x, y - 0.3, 1.4), (0, -1, 0), 0.7, 1.4, 'pump', lift=0.02)
            p.decal((x, y + 0.3, 1.4), (0, 1, 0), 0.7, 1.4, 'pump', lift=0.02)
    # Kiosk behind the canopy.
    p.box(0, 6, 0.1, 9, 4.6, 3.6, 'white_wood')
    p.box(0, 6, 3.7, 9.6, 5.2, 0.5, 'roof_red')
    p.decal((0, 6 - 2.3, 1.4), (0, -1, 0), 1.4, 2.4, 'door')
    for x in (-2.8, 2.8):
        p.decal((x, 6 - 2.3, 1.8), (0, -1, 0), 2.6, 1.8, 'window_lit')
    # Sign pole with a lit price box.
    p.box(10.5, -5.5, 0.1, 0.4, 0.4, 8.5, 'steel')
    p.box(10.5, -5.5, 8.6, 3.2, 0.6, 2.4, 'band')
    p.decal((10.5, -5.85, 9.8), (0, -1, 0), 3.0, 2.2, 'band')
    p.box(10.5, -5.5, 7.2, 2.4, 0.5, 1.2, 'lamp')
    return p.finish()


def lookout_tower():
    """Fire lookout for the Summit Vista (extra landmark)."""
    p = Part('lookout_tower')
    h = 16
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.beam((sx * 2.6, sy * 2.6, 0), (sx * 1.6, sy * 1.6, h), 0.3, 0.3, 'planks')
    for k in range(4):
        z0, z1 = k * h / 4, (k + 1) * h / 4
        t0, t1 = 2.6 - k * 0.25, 2.6 - (k + 1) * 0.25
        for (ax, ay), (bx, by) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
            p.beam((ax * t0, ay * t0, z0), (bx * t1, by * t1, z1), 0.16, 0.16, 'planks')
    p.box(0, 0, h, 4.8, 4.8, 0.4, 'planks')
    p.box(0, 0, h + 0.4, 4.2, 4.2, 1.1, 'white_wood')
    for nrm in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)):
        c = Vector(nrm) * 2.1 + Vector((0, 0, h + 2.4))
        p.decal(c, nrm, 3.6, 1.6, 'window_lit')
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.box(sx * 1.95, sy * 1.95, h + 1.5, 0.3, 0.3, 1.9, 'white_wood')
    p.box(0, 0, h + 3.4, 4.4, 4.4, 0.2, 'roof_red')
    p.cylinder(0, 0, h + 3.6, h + 5.2, 3.3, 0.1, 4, 'roof_red')
    return p.finish()


# ---------------------------------------------------------------- bridge and tunnel
def bridge():
    """Deck arch bridge across the canyon. Origin: centre of the deck top,
    span along +X (130 m), roadway 24 m wide along Y. The road surface and
    its colliders are built by the game; this is the structure under it."""
    p = Part('bridge_arch')
    L, W = 130.0, 24.0
    # Deck girders (box beams) along both edges and a slab underside.
    for y in (-W / 2 + 0.6, W / 2 - 0.6):
        p.box(0, y, -2.4, L, 1.2, 2.2, 'bridge')
    p.box(0, 0, -0.9, L, W - 0.2, 0.5, 'concrete')
    # Two arch ribs: parabola springing from the canyon walls.
    spring_x = L * 0.46
    depth = 34.0
    n = 26
    for y in (-W / 2 + 3, W / 2 - 3):
        pts = []
        for i in range(n + 1):
            x = -spring_x + 2 * spring_x * i / n
            z = -depth + depth * (1 - (x / spring_x) ** 2) - 3.0
            pts.append((x, y, z))
        for a, b in zip(pts, pts[1:]):
            p.beam(a, b, 1.6, 2.2, 'bridge')
        # Spandrel columns from the rib up to the deck.
        for i in range(2, n - 1, 2):
            x, _, z = pts[i]
            if z < -3.6:
                p.box(x, y, z, 0.9, 0.9, -3.0 - z, 'bridge')
    # Cross bracing between the ribs.
    for i in range(2, n - 1, 3):
        x = -spring_x + 2 * spring_x * i / n
        z = -depth + depth * (1 - (x / spring_x) ** 2) - 3.0
        p.beam((x, -W / 2 + 3, z + 0.5), (x, W / 2 - 3, z + 0.5), 0.6, 0.6, 'bridge')
    # Concrete abutments at both ends.
    for sx in (-1, 1):
        p.box(sx * (L / 2 - 4), 0, -16, 8, W + 2, 13.6, 'stone')
        p.box(sx * spring_x, 0, -depth - 6, 6, W - 2, 4.0, 'stone')
    return p.finish()


def tunnel_portal():
    """Portal facade. Origin: road level, centre of the opening. The face
    looks toward -Y in Blender (+Z in three.js); the bore runs along +Y."""
    p = Part('tunnel_portal')
    W, H = 30.0, 15.0
    half = 12.4
    rise = 10.2
    n = 14
    arch = [(half * math.cos(math.pi * i / n), 0, (rise - 4.0) + 4.0 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    arch = [(x, 0, z if abs(x) < half - 0.01 else 0) for x, _, z in arch]
    arch = [(half, 0, 0)] + [(x, 0, max(z, 0)) for x, _, z in arch] + [(-half, 0, 0)]
    # Facade: wall between the outer rectangle and the arch opening, built
    # as vertical strips so each face is convex.
    depth = 2.5
    xs = sorted(set([round(x, 3) for x, _, _ in arch] + [-W / 2, W / 2]))

    def arch_z(x):
        if abs(x) >= half:
            return 0.0
        t = math.acos(max(-1, min(1, x / half)))
        return (rise - 4.0) + 4.0 * math.sin(t)

    for a, b in zip(xs, xs[1:]):
        za, zb = arch_z(a), arch_z(b)
        # Each vertical strip of the wall is a closed slab from the facade
        # back into the hill; its underside is the arch soffit.
        front = [(a, -depth, za), (b, -depth, zb), (b, -depth, H), (a, -depth, H)]
        back = [(a, 0.5, za), (b, 0.5, zb), (b, 0.5, H), (a, 0.5, H)]
        p.prism(front, back, 'lining' if abs(a) < half and abs(b) <= half else 'concrete', 'concrete', 'concrete')
    # Hazard trim around the opening.
    for a, b in zip(xs, xs[1:]):
        if abs(a) < half and abs(b) <= half:
            za, zb = arch_z(a), arch_z(b)
            p.face([(a, -depth - 0.05, za), (b, -depth - 0.05, zb), (b, -depth - 0.05, zb + 0.6),
                    (a, -depth - 0.05, za + 0.6)], 'hazard', decal=True)
    # Cap, pilasters and a name plate.
    p.box(0, -depth + 0.6, H, W + 1.2, 3.2, 1.0, 'stone')
    for sx in (-1, 1):
        p.box(sx * (W / 2 + 0.3), -depth + 0.4, 0, 2.2, 3.0, H, 'stone')
        p.box(sx * (half + 0.2), -depth - 0.4, 0, 0.6, 0.8, rise - 4.0, 'hazard')
    p.decal((0, -depth, H - 2.3), (0, -1, 0), 9.0, 2.0, 'band', lift=0.06)
    for sx in (-1, 1):
        p.box(sx * 6, -depth - 0.4, H - 3.8, 1.2, 0.5, 0.6, 'lamp')
    return p.finish()


# ---------------------------------------------------------------- kit
def balloon(name, fabric):
    """Sewn gores, contrasting equator, burner, rigging and wicker basket."""
    p = Part(name)
    p.box(0, 0, 0, 3, 3, 2, 'planks')
    p.box(0, 0, 1.85, 3.25, 3.25, .3, 'timber')
    for x in (-1, 1):
        for y in (-1, 1):
            p.beam((1.35*x, 1.35*y, 2), (2*x, 2*y, 7), .14, .14, 'rope')
    p.cylinder(0, 0, 3.9, 4.6, .7, .9, 8, 'steel')
    p.cylinder(0, 0, 4.6, 6.6, .6, .18, 8, 'lamp')
    prev = None
    for k, (z, r) in enumerate([(6, 2.6), (9, 4.3), (13, 7.8), (17, 9.6), (20, 10),
                                 (23, 9.7), (27, 7.9), (30, 4.8), (31, 1.25)]):
        ring = []
        for i in range(32):
            a = i * math.pi / 16
            radius = r * (1 if i % 2 else .962)
            ring.append((radius*math.cos(a), radius*math.sin(a), z))
        if prev is None:
            p.face(list(reversed(ring)), 'timber')
        else:
            for i in range(32):
                j = (i + 1) % 32
                tile = 'checker' if k == 4 else fabric if (i//2) % 2 or k in (1, 8) else 'white_wood'
                p.face([prev[i], prev[j], ring[j], ring[i]], tile)
        prev = ring
    p.face(prev, fabric)
    return p.finish()


def windmill():
    p = Part('summit_mill')
    for a, b, r, s, tile in [(-6, 3, 6, 5.5, 'stone'), (3, 15, 5.5, 3.7, 'plaster'),
                             (15, 16, 4.8, 4.8, 'logs'), (16, 21, 4.8, .3, 'roof_red')]:
        p.cylinder(0, 0, a, b, r, s, 12, tile)
    p.box(0, -5.45, .2, 2.4, .35, 3.5, 'door')
    for i in range(8):
        a = i*math.pi/4
        p.box(4.85*math.sin(a), -4.85*math.cos(a), 6, 1.3, .46, 1.8, 'window_lit', rot=a)
    p.limb((0, 0, 13), (0, -6, 13), .7, .65, 10, 'timber')
    return p.finish()


def sails():
    p = Part('mill_sails')
    for i in range(4):
        a = i * math.pi/2
        def pos(radius, width):
            return (radius*math.cos(a)-width*math.sin(a), 0, radius*math.sin(a)+width*math.cos(a))
        p.beam(pos(0, 0), pos(11, 0), .36, .36, 'logs')
        p.sheet([pos(3, .15), pos(11, .15), pos(11, 2.25), pos(3, 1.2)], 'sail')
        for r in (4, 6, 8, 10.7):
            p.beam(pos(r, 0), pos(r, .94+r*.13), .24, .14, 'roof_red' if r > 10 else 'timber')
    p.limb((0, .45, 0), (0, -.75, 0), 1, .82, 12, 'roof_red')
    return p.finish()


def lantern():
    p = Part('fir_lantern')
    p.cylinder(0, 0, -3, 1.2, .52, .43, 8, 'stone')
    p.box(0, 0, 1, .42, .42, 6.5, 'logs')
    p.box(0, -1.35, 7, .42, 3.7, .4, 'logs')
    p.beam((0, 0, 5.3), (0, -1.65, 7), .27, .27, 'logs')
    p.cylinder(0, -2.8, 6.5, 7, 1, .23, 8, 'roof_green')
    p.cylinder(0, -2.8, 5.4, 6.5, .45, .72, 8, 'lamp')
    p.cylinder(0, -2.8, 5.22, 5.4, .55, .55, 8, 'timber')
    return p.finish()


def build_all():
    objs = []
    pines = [
        ('pine_tall', 16, 4, 3.8, 0.42, 1, {}),
        ('pine_mid', 11, 4, 3.4, 0.36, 2, {}),
        ('pine_wide', 10, 3, 4.4, 0.45, 3, {}),
        ('pine_young', 5, 3, 2.1, 0.2, 4, {'light': True}),
        ('pine_snow', 13, 4, 3.6, 0.4, 5, {'snow': True}),
    ]
    for name, h, tiers, w, trunk, seed, kw in pines:
        objs.append(pine(name, h, tiers, w, trunk, seed, **kw))
        objs.append(pine(name, h, tiers, w, trunk, seed, lod=True, **kw))
    objs += species('tree_spruce', 'tree_birch', 'tree_oak', 'tree_maple')
    objs.append(shrub_lowpoly('shrub_round', 2, 21, size=0.9))
    objs.append(shrub_lowpoly('shrub_wide', 4, 22, size=0.75, squash=0.6))
    objs.append(fern('shrub_fern', 7, 1.3, 23))
    objs.append(shrub_lowpoly('shrub_berry', 2, 24, size=1.05, squash=0.85))
    objs.append(rock('rock_small', 0.9, 31, 0.7))
    objs.append(rock('rock_round', 1.8, 32, 0.75, top='moss'))
    objs.append(rock('rock_boulder', 3.2, 33, 0.65))
    objs.append(rock('rock_slab', 3.6, 34, 0.35, slab=True))
    objs.append(rock('rock_spire', 3.0, 35, 2.0, spire=True, top='moss'))
    objs.append(rock('rock_moss', 2.4, 36, 0.55, top='moss'))
    objs.append(cabin())
    objs.append(store())
    objs.append(barn())
    objs.append(gas_station())
    objs.append(lookout_tower())
    objs.append(mountain('mountain_peak', 260, 230, 41, snow_line=0.62))
    objs.append(mountain('mountain_ridge', 300, 150, 42, ridge=0.8, snow_line=0.8, sharp=1.1))
    objs.append(mountain('mountain_spur', 90, 55, 43, snow_line=9, sharp=0.9, res=20))
    objs += [balloon('dawn_red', 'vermilion'), balloon('dawn_blue', 'container_blue'),
             windmill(), sails(), lantern()]
    objs += rails()
    objs.append(bridge())
    objs.append(tunnel_portal())
    return objs


run('pinewood', build_all)
