"""Emberfall Caldera environment kit (M13, ENVIRONMENT_ASSET_SPEC.md §7).

Built from references/scenes/Pixel Motor Mayhem_ Volcanic Island
Circuit.png on the shared toolkit (tools/pixel_kit.py): twelve tropical and
volcanic tree species with far LODs, ferns and shrubs, lava rocks, basalt
columns, obsidian shards and red crystals, the beach village (huts, surf
cafe, tiki fuel stop, umbrellas, pier), cliff watchtowers, the volcano
temple ruins with banners and torches, the summit smoke plume, steam vents,
the wooden rope bridge over the lava canyon, the stone Lava Tunnel portal,
far sea stacks and the guardrails. Every asset is a closed solid
(watertight check in run()). Exports public/assets/caldera-kit.glb (+
.json), contact sheets and art/environments/caldera-kit.blend.

Run from the repo root (npm run assets:caldera):
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \\
      --python-exit-code 1 --python tools/blender_caldera.py
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd() / 'tools'))
sys.dont_write_bytecode = True
from pixel_kit import (  # noqa: E402
    Part, basalt_columns, crystals, fern, lumpy, mountain, rails, rock, run, shrub_lowpoly, species,
)


# ---------------------------------------------------------------- buildings
def hut(name, stilts=False):
    """Bamboo hut with a steep thatch roof; `stilts` lifts it on posts with a
    ladder and a deck."""
    p = Part(name)
    w, d, h = 6.0, 5.0, 2.8
    z0 = 1.8 if stilts else 0.0
    if stilts:
        for sx in (-1, 1):
            for sy in (-1, 1):
                p.box(sx * (w / 2 - 0.3), sy * (d / 2 - 0.3), -0.4, 0.3, 0.3, z0 + 0.4, 'bamboo')
        p.box(0, -d / 2 - 0.9, z0 - 0.2, w, 1.8, 0.2, 'planks')
        for k in range(4):
            p.box(-w / 2 + 0.6, -d / 2 - 1.9 + 0.0, k * 0.5, 0.8, 0.12, 0.08, 'bamboo')
    else:
        p.box(0, 0, -0.3, w + 0.6, d + 0.6, 0.4, 'planks')
    p.box(0, 0, z0, w, d, h, 'bamboo')
    p.gable(0, 0, z0 + h, w, d, 3.0, 0.9, 'thatch', 'bamboo')
    p.decal((0, -d / 2, z0 + 1.2), (0, -1, 0), 1.2, 2.0, 'door')
    for y in (-1, 1):
        p.decal((w / 2, y, z0 + 1.6), (1, 0, 0), 1.0, 0.9, 'window_lit')
    return p.finish()


def surf_cafe():
    p = Part('surf_cafe')
    w, d = 12.0, 8.0
    p.box(0, 0, -0.3, w + 3, d + 3, 0.5, 'planks')
    p.box(0, 2, 0.2, w, d - 4, 3.0, 'bamboo')
    for x in (-w / 2, -w / 6, w / 6, w / 2):
        p.box(x, -d / 2 + 0.3, 0.2, 0.3, 0.3, 3.0, 'bamboo')
    p.gable(0, 0, 3.2, w, d, 2.8, 1.0, 'thatch', 'bamboo')
    p.box(0, -1.2, 0.2, w - 2, 0.8, 1.1, 'planks', top='white_wood')  # bar
    p.decal((0, -d / 2 - 0.9, 4.0), (0, -1, 0), 7.0, 1.0, 'awning')
    # Surfboards leaning on the front.
    for k, t in enumerate(('kerb', 'lamp', 'container_blue')):
        x = -w / 2 + 1 + k * 1.2
        p.sheet([(x, -d / 2 - 1.2, 0.2), (x + 0.6, -d / 2 - 1.2, 0.2), (x + 0.6, -d / 2 - 0.6, 2.6),
                 (x, -d / 2 - 0.6, 2.6)], t, thick=0.08)
    return p.finish()


def tiki_station():
    """Island fuel stop: bamboo posts, thatch canopy, the pump islands and a
    kiosk; same footprint as the M11 gas station."""
    p = Part('tiki_station')
    p.box(0, 0, -0.3, 24, 15, 0.42, 'concrete')
    for x in (-5.5, 5.5):
        for y in (-2.5, 2.5):
            p.box(x, y, 0.1, 0.6, 0.6, 4.8, 'palm_bark')
    p.gable(0, 0, 4.9, 15, 8, 2.4, 0.6, 'thatch', 'bamboo')
    for x in (-3, 3):
        p.box(x, 0, 0.1, 1.4, 4.4, 0.25, 'concrete')
        for y in (-1.1, 1.1):
            p.box(x, y, 0.35, 0.8, 0.6, 1.7, 'pump')
            p.decal((x, y - 0.3, 1.4), (0, -1, 0), 0.7, 1.4, 'pump', lift=0.02)
            p.decal((x, y + 0.3, 1.4), (0, 1, 0), 0.7, 1.4, 'pump', lift=0.02)
    p.box(0, 6, 0.1, 8, 4, 3.2, 'bamboo')
    p.gable(0, 6, 3.3, 8, 4, 1.8, 0.5, 'thatch', 'bamboo')
    p.decal((0, 4, 1.3), (0, -1, 0), 1.3, 2.2, 'door')
    p.decal((-2.6, 4, 1.7), (0, -1, 0), 2.2, 1.4, 'window_lit')
    # Tiki sign.
    p.box(10, -5, 0.1, 0.8, 0.8, 6.5, 'palm_bark')
    p.box(10, -5, 6.6, 3.4, 0.6, 2.2, 'band')
    p.decal((10, -5.35, 7.7), (0, -1, 0), 3.2, 2.0, 'band')
    return p.finish()


def plume():
    """Static smoke column above the crater: overlapping puffs that widen
    and drift downwind, grey ash low and pale steam on top, so it reads as
    one cloud rather than separate lumps."""
    p = Part('plume')
    for k in range(12):
        t = k / 11
        z = 6 + t * 120
        r = 10 + t * 22
        drift = t * t * 40
        for j, a in enumerate((0.0, 2.1, 4.2)):
            x = drift + math.cos(a + k) * r * 0.45
            y = t * 12 + math.sin(a + k) * r * 0.45
            tile = 'ash' if t < 0.45 else 'paint'
            lumpy(p, (x, y, z), r * 0.75, tile, 300 + k * 3 + j, squash=0.8, detail=1, amount=0.2, flat=False)
    return p.finish()


def vent():
    """Fumarole: a crusted cone with a glowing throat and a steam puff."""
    p = Part('vent')
    p.cylinder(0, 0, -0.5, 1.8, 3.2, 1.0, 7, 'lava_crust', cap=False)
    p.cylinder(0, 0, 1.2, 1.8, 0.9, 0.9, 7, 'lava')
    lumpy(p, (0.4, 0, 5.0), 1.8, 'paint', 401, squash=0.8, detail=1, amount=0.2, flat=False)
    lumpy(p, (1.2, 0.5, 8.0), 2.4, 'paint', 402, squash=0.8, detail=1, amount=0.25, flat=False)
    return p.finish()


# ---------------------------------------------------------------- landmarks
def watchtower():
    """Wooden lookout on the cliffs: four log legs with cross braces, a
    railed platform, a thatch pyramid roof and a red pennant."""
    p = Part('watchtower')
    s, h = 1.8, 9.0
    legs = [(sx * s, sy * s) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for x, y in legs:
        p.limb((x * 1.25, y * 1.25, -0.4), (x, y, h + 2.6), 0.22, 0.2, 5, 'logs')
    for k in range(4):
        (ax, ay), (bx, by) = legs[k], legs[(k + 1) % 4]
        p.beam((ax * 1.2, ay * 1.2, 0.8), (bx * 1.08, by * 1.08, h * 0.6), 0.14, 0.14, 'logs')
        p.beam((ax, ay, h + 1.0), (bx, by, h + 1.0), 0.14, 0.14, 'planks')
    p.box(0, 0, h - 0.3, 2 * s + 1.2, 2 * s + 1.2, 0.35, 'planks')
    p.cylinder(0, 0, h + 2.6, h + 5.0, 2.9, 0.1, 4, 'thatch')
    p.limb((0, 0, h + 4.5), (0, 0, h + 7.4), 0.07, 0.06, 4, 'steel')
    p.blade([(0.05, 0, h + 7.2), (1.2, 0, h + 6.9), (2.4, 0, h + 6.6)], [1.0, 0.7, 0], 0.06, 'kerb', twist=math.pi / 2)
    return p.finish()


def temple():
    """Volcano temple ruins: a four-step pyramid of carved masonry with a
    front stair, a shrine on top, a ring of broken pillars, flame banners
    and torches. Front faces -Y."""
    p = Part('temple')
    size, step = 30.0, 3.2
    for k in range(4):
        w = size - k * 6.5
        p.box(0, 4, k * step - 0.6, w, w, step + 0.6, 'temple', top='temple')
    for k in range(10):
        p.box(0, 4 - size / 2 - 1.2 + k * 1.5, -0.4, 7, 3.0, 0.4 + k * 1.3, 'stone')
    p.box(0, 4, 4 * step - 0.6, 8, 8, 6.4, 'temple')
    p.box(0, 4, 4 * step + 5.8, 10, 10, 1.0, 'basalt_top')
    p.box(0, 4, 4 * step + 6.8, 6, 6, 2.0, 'temple')
    p.decal((0, 0, 4 * step + 2.0), (0, -1, 0), 3.0, 4.0, 'door')
    for k in range(8):
        a = 2 * math.pi * k / 8 + 0.2
        r = size * 0.78
        h = 6.5 if k % 3 else 3.2
        x, y = math.cos(a) * r, 4 + math.sin(a) * r
        p.cylinder(x, y, -0.5, h, 0.95, 0.85, 6, 'temple')
        if h > 5:
            p.box(x, y, h, 2.4, 2.4, 0.7, 'temple')
    for sx in (-1, 1):
        x = sx * 6.5
        p.limb((x, -size / 2 - 4, -0.4), (x, -size / 2 - 4, 9.5), 0.14, 0.12, 4, 'logs')
        p.blade([(x + 0.1, -size / 2 - 4, 9.2), (x + 0.1, -size / 2 - 4, 6.0), (x + 0.1, -size / 2 - 4, 3.6)],
                [2.2, 2.2, 1.2], 0.08, 'flame', twist=math.pi / 2)
        p.box(sx * 4.6, -size / 2 + 1.2, -0.4, 0.5, 0.5, 2.4, 'logs')
        p.box(sx * 4.6, -size / 2 + 1.2, 2.0, 0.9, 0.9, 0.7, 'lava')
    return p.finish()


def banner():
    """Flame banner on a pole, for the start and the temple approach."""
    p = Part('banner')
    p.limb((0, 0, -0.4), (0, 0, 6.5), 0.12, 0.1, 4, 'logs')
    p.blade([(0.1, 0, 6.2), (0.1, 0, 3.8), (0.1, 0, 2.0)], [1.6, 1.6, 0.8], 0.06, 'flame', twist=math.pi / 2)
    return p.finish()


def torch():
    p = Part('torch')
    p.limb((0, 0, -0.3), (0, 0, 2.4), 0.09, 0.07, 4, 'logs')
    p.box(0, 0, 2.3, 0.5, 0.5, 0.5, 'lava')
    return p.finish()


def umbrella():
    p = Part('umbrella')
    p.cylinder(0, 0, -0.3, 2.4, 0.05, 0.05, 4, 'steel')
    p.cylinder(0, 0, 2.0, 2.9, 1.8, 0.05, 8, 'kerb')
    return p.finish()


def pier():
    """Wooden jetty, 30 m along +X on piles, origin at the shore end."""
    p = Part('pier')
    p.box(15, 0, 0, 30, 3.6, 0.35, 'planks')
    for x in range(0, 31, 5):
        for y in (-1.6, 1.6):
            p.cylinder(x, y, -6, 0.9, 0.2, 0.18, 5, 'logs')
    return p.finish()


# ---------------------------------------------------------------- bridge and tunnel
def bridge_rope():
    """Wooden suspension (rope) bridge over the lava canyon. Origin: centre
    of the deck top, span along +X (100 m, scaled to the real span),
    roadway along Y. Twin log towers with thatch roofs at both ends, main
    ropes sagging between them, hangers and hand ropes, log cross beams
    under the plank deck the game lays."""
    p = Part('bridge_rope')
    L, Y, top = 100.0, 13.0, 16.0
    for sx in (-1, 1):
        x = sx * (L / 2 + 1.5)
        for y in (-Y, Y):
            for dx in (-1.4, 1.4):
                p.limb((x + dx, y, -9), (x + dx * 0.6, y, top + 1.2), 0.45, 0.38, 5, 'logs')
            for z in (3.0, 9.0, top - 0.6):
                p.beam((x - 1.6, y, z), (x + 1.6, y, z), 0.4, 0.4, 'logs')
            p.box(x, y, top, 4.2, 4.2, 0.5, 'planks')
            p.cylinder(x, y, top + 0.5, top + 3.4, 3.6, 0.1, 4, 'thatch')
        p.beam((x, -Y, 9.0), (x, Y, 9.0), 0.5, 0.5, 'logs')
    n = 20
    sag = lambda t: top - 0.8 - (top - 2.2) * (1 - (2 * t - 1) ** 2)
    for y in (-Y + 0.4, Y - 0.4):
        pts = [(-L / 2 + L * k / n, y, sag(k / n)) for k in range(n + 1)]
        for a, b in zip(pts, pts[1:]):
            p.beam(a, b, 0.32, 0.32, 'rope')
        for k in range(1, n):
            x, _, z = pts[k]
            p.beam((x, y, 0.1), (x, y, z), 0.14, 0.14, 'rope')
            if k % 2:
                # Lanterns fixed to the suspension hangers at the cable.
                p.cylinder(x, y, z-.72, z+.04, .29, .39, 8, 'lamp')
                p.cylinder(x, y, z, z+.32, .57, .16, 8, 'basalt')
                p.cylinder(x, y, z-.86, z-.71, .37, .37, 8, 'timber')
        p.beam((-L / 2, y, 1.2), (L / 2, y, 1.2), 0.18, 0.18, 'rope')
    for k in range(n + 1):
        x = -L / 2 + L * k / n
        p.beam((x, -Y, -0.5), (x, Y, -0.5), 0.5, 0.6, 'logs')
    for y in (-Y + 1.5, Y - 1.5):
        p.box(0, y, -1.3, L, 0.8, 0.8, 'logs')
    return p.finish()


def tunnel_portal_stone():
    """Lava Tunnel portal: a carved stone arch with stepped pilasters,
    torches either side and a keystone. Origin: road level, centre of the
    opening; the face looks toward -Y."""
    p = Part('tunnel_portal_stone')
    W, H = 34.0, 17.0
    half, rise = 12.4, 10.2
    depth = 2.8
    xs = sorted(set([round(half * math.cos(math.pi * i / 14), 3) for i in range(15)] + [-W / 2, W / 2]))

    def arch_z(x):
        if abs(x) >= half:
            return 0.0
        t = math.acos(max(-1, min(1, x / half)))
        return (rise - 4.0) + 4.0 * math.sin(t)

    for a, b in zip(xs, xs[1:]):
        za, zb = arch_z(a), arch_z(b)
        front = [(a, -depth, za), (b, -depth, zb), (b, -depth, H), (a, -depth, H)]
        back = [(a, 0.5, za), (b, 0.5, zb), (b, 0.5, H), (a, 0.5, H)]
        p.prism(front, back, 'lava_crust' if abs(a) < half and abs(b) <= half else 'temple', 'temple', 'temple')
    for a, b in zip(xs, xs[1:]):
        if abs(a) < half and abs(b) <= half:
            za, zb = arch_z(a), arch_z(b)
            p.face([(a, -depth - 0.06, za), (b, -depth - 0.06, zb), (b, -depth - 0.06, zb + 1.1),
                    (a, -depth - 0.06, za + 1.1)], 'stone', decal=True)
    p.box(0, -depth - 0.7, rise - 0.2, 3.0, 1.0, 3.4, 'temple')  # keystone
    for sx in (-1, 1):
        for k in range(3):
            p.box(sx * (W / 2 - 1.5 - k * 0.9), -depth - 0.5 - k * 0.5, 0, 2.6, 1.0 + k, H - k * 2.5, 'temple')
        p.box(sx * (half + 1.6), -depth - 1.4, 0, 0.5, 0.5, 4.2, 'logs')
        p.box(sx * (half + 1.6), -depth - 1.4, 4.2, 1.0, 1.0, 0.8, 'lava')
    p.box(0, -depth + 0.8, H, W + 1.2, 3.6, 1.4, 'temple', top='basalt_top')
    return p.finish()


# ---------------------------------------------------------------- kit
TREES = ('palm_coconut', 'palm_royal', 'palm_fan', 'tree_kapok', 'tree_mango', 'tree_fern', 'tree_flame',
         'tree_frangipani', 'tree_pandanus', 'tree_dead', 'tree_banana', 'tree_bamboo')


def sun_gate():
    """Terraced basalt arch with a sun disk and a carved guardian mask."""
    p = Part('sun_gate')
    for s in (-1, 1):
        x = s*14
        for z, w, h, tile in [(-6, 5.6, 8, 'basalt'), (2, 4.9, 1, 'temple'),
                               (3, 4.2, 7, 'basalt'), (10, 5, 1.6, 'temple'),
                               (11.6, 6, .55, 'lava'), (12.15, 6.5, .8, 'basalt')]:
            p.box(x, 0, z, w, w, h, tile)
        for side in (-1, 1):
            p.box(x, side*2.12, 3.5, .48, .3, 6, 'lava')
            for j in range(3):
                p.box(x, side*2.3, 4+j*2, 3.2, .5, .48, 'temple')
        for j in range(3):
            p.box(x-s*(2+j*1.7), 0, 8+j*1.5, 3.5, 3.5, 5-j*1.5, 'temple')
    for z, w, h, tile in [(13, 34, 2.3, 'temple'), (15.3, 35, .45, 'lava'), (15.75, 36, .85, 'basalt')]:
        p.box(0, 0, z, w, 5, h, tile)
    p.limb((0, 2.8, 17), (0, -2.8, 17), 5.4, 5.4, 16, 'basalt')
    p.limb((0, 3, 17), (0, -3, 17), 4.6, 4.6, 16, 'lava')
    p.box(0, 0, 12.6, 6, 6.8, 7.4, 'temple')
    for s in (-1, 1):
        p.beam((.38*s, -3.52, 16.5), (2.7*s, -3.52, 17.5), .45, .8, 'lava')
        p.beam((.38*s, -3.55, 17.5), (3.2*s, -3.55, 18.6), .7, .8, 'basalt')
        p.box(1.7*s, -3.56, 11.3, .65, .64, 2.4, 'sand')
    p.box(0, -3.7, 14.5, 1.25, 1.1, 2.4, 'basalt')
    for i in range(9):
        a = i * math.pi / 8
        p.limb((4.8*math.cos(a), 0, 17+4.8*math.sin(a)),
               (7*math.cos(a), 0, 17+7*math.sin(a)), .82, .16, 5, 'temple')
    return p.finish()


def brazier():
    p = Part('sun_brazier')
    for a, b, r, s, tile in [(-4, .8, 1.35, 1.1, 'basalt'), (.8, 1.2, 1, .9, 'lava'),
                             (1.2, 3.2, .94, .68, 'temple'), (3.2, 4.45, .75, 1.65, 'basalt'),
                             (4.45, 4.8, 1.7, 1.7, 'temple'), (4.8, 5, 1.5, 1.4, 'lava')]:
        p.cylinder(0, 0, a, b, r, s, 8, tile)
    return p.finish()


def build_all():
    objs = species(*TREES)
    objs.append(fern('fern_big', 8, 2.2, 95, tile='palm_leaf', under='jungle2'))
    objs.append(fern('fern_small', 6, 1.2, 96, tile='palm_leaf', under='jungle2'))
    objs.append(shrub_lowpoly('shrub_tropical', 3, 97, tile='jungle', size=1.0, flowers='kerb'))
    objs.append(shrub_lowpoly('shrub_flower', 2, 98, tile='jungle2', size=0.8, flowers='lamp'))
    objs.append(rock('rock_lava', 1.8, 101, 0.7, tile='basalt', top='basalt_top'))
    objs.append(rock('rock_lava_big', 3.6, 102, 0.6, tile='basalt', top='lava_crust'))
    objs.append(rock('rock_ash', 2.4, 103, 0.5, tile='ash'))
    objs.append(rock('rock_obsidian', 2.6, 104, 2.0, tile='obsidian', spire=True))
    objs.append(rock('rock_slab', 3.8, 105, 0.35, slab=True, slab_tile='basalt', slab_top='lava_crust'))
    objs.append(basalt_columns('basalt_cluster', 7, 4.0, 106))
    objs.append(crystals('crystal_red', 7, 2.6, 107))
    objs.append(hut('beach_hut'))
    objs.append(hut('stilt_hut', stilts=True))
    objs.append(surf_cafe())
    objs.append(tiki_station())
    objs.append(watchtower())
    objs.append(temple())
    objs.append(banner())
    objs.append(torch())
    objs.append(umbrella())
    objs.append(pier())
    objs.append(plume())
    objs.append(vent())
    objs.append(mountain('island_stack', 120, 60, 47, snow_line=9, sharp=0.6, res=16,
                         tiles={'rock': 'basalt', 'cliff': 'basalt', 'low': 'jungle2', 'mid': 'jungle'}))
    objs += [sun_gate(), brazier()]
    objs += rails()
    objs.append(bridge_rope())
    objs.append(tunnel_portal_stone())
    return objs


run('caldera', build_all)
