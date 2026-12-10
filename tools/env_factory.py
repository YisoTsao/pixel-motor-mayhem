"""Blender Environment Asset Factory (Environment Art V7, Phase 1).

Config: art/environment/factory/assets.json (fixed seeds, per-asset params,
LOD, and which site-kit assets each factory asset replaces).

Standalone (npm run env:factory):
  Blender --background --factory-startup --python tools/env_factory.py -- [--only a,b] [--no-preview]
  -> art/environment/factory/glb/<name>.glb   one GLB per asset (near + _lod)
     art/environment/factory/preview/<name>.png  Cycles preview per asset
     art/environment/factory/sheet.png       contact sheet
     art/environment/factory/manifest.json   tris, bounds, LOD tris, seed
     art/environment/factory/factory.blend   editable source

Inside a site kit build (tools/pixel_kit.py run() calls apply()):
  every asset the site maps in assets.json "sites" is rebuilt here under the
  site's asset name; the kit's own low-poly version becomes the far LOD
  (<name>_lod) unless the kit already had one. Scatter, dress and collision
  code keep using the same names.

All meshes follow the kit contract (tools/pixel_kit.py Part): closed
solids, faces tagged with atlas tiles, UVMap = tiling coordinates (1 tile =
4 m), Tile = atlas cell. Foliage, rock and clump faces are smooth-shaded
(exported normals); the game shades kit meshes with their own normals.
"""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise

ROOT = Path.cwd()
sys.path.insert(0, str(ROOT / 'tools'))
sys.dont_write_bytecode = True
import pixel_kit as K  # noqa: E402
from pixel_kit import Part  # noqa: E402

CFG_PATH = ROOT / 'art/environment/factory/assets.json'
OUT = ROOT / 'art/environment/factory'
SMOOTH = set()  # object names whose foliage faces are smooth-shaded


def cfg():
    return json.loads(CFG_PATH.read_text())


def _n(name, lod):
    return name + ('_lod' if lod else '')


def _smooth(ob, tiles):
    """Smooth-shade faces whose tile is in `tiles` (canopies, rock, blades)."""
    import pixel_atlas as A
    me = ob.data
    cells = {A.tile_cell(t) for t in tiles}
    tile_uv = me.uv_layers['Tile']
    for poly in me.polygons:
        l = poly.loop_indices[0]
        c = tuple(int(round(v)) for v in tile_uv.data[l].uv)
        poly.use_smooth = c in cells
    return ob


# ---------------------------------------------------------------- trees


def conifer(name, p, seed, lod=False):
    """Layered conifer (ENV_ART_008 pine / cedar): drooping star-edged
    skirts, each a closed umbrella (lit top fan, darker concave underside),
    tapering to a pointed tip over a tapered trunk."""
    P = Part(_n(name, lod))
    rng = np.random.default_rng(seed)
    H, W = p['height'], p['width']
    trunk = p.get('trunk', 0.35)
    clear = H * p.get('clear', 0.14)
    bark, top_tile, under = p.get('bark', 'bark'), p.get('tile_light', 'foliage2'), p.get('tile', 'foliage')
    P.cylinder(0, 0, -0.4, H * 0.9, trunk * 1.35, trunk * 0.3, 5 if lod else 8, bark, jitter=0.12, seed=seed)
    layers = max(3, p.get('layers', 9) // (3 if lod else 1))
    sides = 5 if lod else p.get('sides', 9)
    droop = p.get('droop', 0.38)
    lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * p.get('lean', 0.03)
    span = H - clear
    for i in range(layers):
        f = i / max(1, layers - 1)
        z = clear + span * (f ** p.get('spacing', 0.85)) * 0.82
        r = (W * (1 - f) ** p.get('taper', 0.95) + 0.35) * rng.uniform(0.9, 1.08)
        h = span / layers * p.get('layer_h', 1.9)
        rot = rng.uniform(0, 2 * math.pi)
        off = lean * z
        ring = []
        for k in range(sides * 2):
            a = rot + math.pi * k / sides + rng.uniform(-0.08, 0.08)
            rr = r * (1.0 if k % 2 == 0 else rng.uniform(0.62, 0.74))
            dz = -droop * rr * (1.0 if k % 2 == 0 else 0.55) + rng.uniform(-0.1, 0.1)
            ring.append(Vector((math.cos(a) * rr, math.sin(a) * rr, z + dz)) + off)
        apex = Vector((0, 0, z + h)) + off
        belly = Vector((0, 0, z + h * 0.12)) + off
        tile = top_tile if f > 0.45 or p.get('light') else under
        for k in range(len(ring)):
            j = (k + 1) % len(ring)
            snow = p.get('snow') and not lod and k % 2 == 0
            P.face([ring[k], ring[j], apex], 'snow' if snow and f < 0.85 else tile)
            P.face([ring[j], ring[k], belly], under)
    ob = P.finish()
    return _smooth(ob, [top_tile, under, 'snow'])


def broadleaf(name, p, seed, lod=False):
    """Broadleaf / round canopy / maple (ENV_ART_008): a flared, bending
    trunk, limbs to each crown cluster, 4-7 lumpy clusters for a layered
    canopy instead of one ball."""
    P = Part(_n(name, lod))
    rng = np.random.default_rng(seed)
    H, R = p['height'], p['crown']
    tr = p.get('trunk', 0.42)
    bark, leaf = p.get('bark', 'bark'), p.get('tile', 'leaf')
    top = H - R * 1.45
    # trunk: three bending segments + root flare
    pts = [Vector((0, 0, -0.4))]
    for s in range(1, 4):
        pts.append(Vector((rng.uniform(-0.3, 0.3) * s * 0.3, rng.uniform(-0.3, 0.3) * s * 0.3, top * s / 3)))
    sides = 5 if lod else 8
    for s in range(3):
        P.limb(pts[s], pts[s + 1] + Vector((0, 0, 0.15)), tr * (1.35 if s == 0 else 1.0 - 0.18 * s), tr * (1.0 - 0.18 * (s + 1)), sides, bark)
    clusters = [(pts[-1] + Vector((0, 0, R * 0.7)), R * 0.95)]
    n = 1 if lod else p.get('clusters', 5)
    limbs = 0 if lod else p.get('limbs', 4)
    for c in range(n - 1):
        a = 2 * math.pi * c / max(1, n - 1) + rng.uniform(-0.4, 0.4)
        d = R * rng.uniform(0.6, 0.85)
        zc = top + R * rng.uniform(0.15, 0.6)
        cen = Vector((math.cos(a) * d, math.sin(a) * d, zc))
        clusters.append((cen, R * rng.uniform(0.55, 0.72)))
        if c < limbs:
            start = pts[2] + (pts[3] - pts[2]) * rng.uniform(0.2, 0.8)
            P.limb(start, cen * 0.8 + start * 0.2, tr * 0.45, tr * 0.22, 5, bark)
    for k, (cen, r) in enumerate(clusters):
        K.lumpy(P, cen, r, leaf, seed * 7 + k, squash=p.get('squash', 0.78), detail=1 if lod else 2, amount=0.2, flat=False,
                tile_top=p.get('tile_light'))
    ob = P.finish()
    return _smooth(ob, [leaf] + ([p['tile_light']] if p.get('tile_light') else []))


# ---------------------------------------------------------------- rocks


def boulder(name, p, seed, lod=False):
    """Chiselled stylized boulder (ENV_ART_010): noise-displaced sphere cut
    by random planes into large flat facets; upward faces take the top tile
    (moss / lichen), the rest the rock tile."""
    P = Part(_n(name, lod))
    rng = np.random.default_rng(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2 if lod else 3, radius=1.0)
    sx, sy, sz = p.get('scale', (1.0, 0.85, 0.7))
    planes = []
    for _ in range(p.get('cuts', 7)):
        nrm = Vector((rng.normal(), rng.normal(), abs(rng.normal()) * 0.8 + 0.1)).normalized()
        planes.append((nrm, rng.uniform(0.62, 0.86)))
    for v in bm.verts:
        d = v.co.copy()
        d *= 1 + noise.noise(d * 1.4 + Vector((seed, 0, 0))) * 0.22
        for nrm, off in planes:
            k = d.dot(nrm) - off
            if k > 0:
                d -= nrm * k
        v.co = Vector((d.x * sx, d.y * sy, d.z * sz)) * p['size']
        if v.co.z < -0.18 * p['size']:
            v.co.z = -0.18 * p['size']
        v.co.z += 0.18 * p['size']
    bm.normal_update()
    side, top = p.get('tile', 'rock'), p.get('top', p.get('tile', 'rock'))
    for f in bm.faces:
        P.face([v.co.copy() for v in f.verts], top if f.normal.z > p.get('top_above', 0.6) else side)
    bm.free()
    ob = P.finish()
    return _smooth(ob, [side, top]) if p.get('smooth', True) else ob


# ---------------------------------------------------------------- ground cover


def clump(name, p, seed, lod=False):
    """Grass / dry grass / flower clump (ENV_ART_009): arching tapered
    blades fanned from one base, optional flower heads."""
    P = Part(_n(name, lod))
    rng = np.random.default_rng(seed)
    blades = max(3, p.get('blades', 9) // (2 if lod else 1))
    hgt, tile = p.get('height', 0.45), p.get('tile', 'grass')
    for b in range(blades):
        a = 2 * math.pi * b / blades + rng.uniform(-0.3, 0.3)
        tilt = rng.uniform(0.25, 0.75)
        h = hgt * rng.uniform(0.7, 1.15)
        base = Vector((math.cos(a) * 0.04, math.sin(a) * 0.04, -0.05))
        d = Vector((math.cos(a), math.sin(a), 0))
        spine = [base, base + d * tilt * h * 0.3 + Vector((0, 0, h * 0.55)), base + d * tilt * h * 0.85 + Vector((0, 0, h * 0.85))]
        P.blade(spine, [p.get('width', 0.06), p.get('width', 0.06) * 0.7, 0.0], 0.012, tile)
    for k in range(0 if lod else p.get('flowers', 0)):
        a = rng.uniform(0, 2 * math.pi)
        c = Vector((math.cos(a) * 0.1, math.sin(a) * 0.1, hgt * rng.uniform(0.6, 0.95)))
        K.bipyramid(P, c, p.get('flower_r', 0.06), p.get('flower_r', 0.06) * 1.2, 5, p.get('flower_tile', 'blossom'), seed + k)
    ob = P.finish()
    return _smooth(ob, [tile])


def shrub(name, p, seed, lod=False):
    """Layered shrub (ENV_ART_009): 3-5 overlapping lumps on short stems,
    optional flower bumps on top."""
    P = Part(_n(name, lod))
    rng = np.random.default_rng(seed)
    s, tile = p.get('size', 1.0), p.get('tile', 'shrub')
    n = 2 if lod else p.get('lumps', 4)
    for k in range(n):
        a = 2 * math.pi * k / n + rng.uniform(-0.3, 0.3)
        d = 0 if k == 0 else s * rng.uniform(0.35, 0.55)
        r = s * rng.uniform(0.45, 0.62) * (1.0 if k == 0 else 0.85)
        # lumpy() flattens the underside at -0.15 r: sit that on the ground
        cen = Vector((math.cos(a) * d, math.sin(a) * d, r * 0.15 + (0.12 * s if k == 0 else 0.0)))
        K.lumpy(P, cen, r, tile, seed * 3 + k, squash=0.85, detail=1 if lod else 2, amount=0.25, flat=True)
    if not lod and p.get('flower_tile'):
        for k in range(p.get('flowers', 8) * 2):
            a = rng.uniform(0, 2 * math.pi)
            d = rng.uniform(0, s * 0.6)
            K.bipyramid(P, (math.cos(a) * d, math.sin(a) * d, s * rng.uniform(0.5, 0.62)), 0.07 * s, 0.08 * s, 5,
                        p['flower_tile'], seed + 50 + k)
    ob = P.finish()
    return _smooth(ob, [tile])


# ---------------------------------------------------------------- structures


def retaining_wall(name, p, seed, lod=False):
    """Modular stone retaining wall segment (ENV_ART_007): battered face,
    coping stones, end pilasters. Length along x, face toward -y."""
    P = Part(_n(name, lod))
    L, H, T = p.get('length', 6.0), p.get('height', 2.4), p.get('thick', 0.8)
    face, cap = p.get('tile', 'stone_wall'), p.get('cap', 'concrete')
    batter = p.get('batter', 0.25)
    b = [(-L / 2, -T / 2, 0), (L / 2, -T / 2, 0), (L / 2, T / 2, 0), (-L / 2, T / 2, 0)]
    t = [(-L / 2, -T / 2 + batter, H), (L / 2, -T / 2 + batter, H), (L / 2, T / 2, H), (-L / 2, T / 2, H)]
    P.hexa(t, b, face, face)
    rng = np.random.default_rng(seed)
    x = -L / 2
    while x < L / 2 - 0.05:
        w = min(L / 2 - x, rng.uniform(0.7, 1.1))
        P.box(x + w / 2, batter - 0.08, H, w - 0.04, T - batter + 0.3, 0.28, cap)
        x += w
    if p.get('pilasters', True):
        for sx in (-L / 2, L / 2):
            P.box(sx, batter * 0.5 - 0.1, 0, 0.7, T + 0.2, H + 0.45, face, top=cap)
    return P.finish()


# ---------------------------------------------------------------- M14 (ENV_ART_012)


def bamboo_grove(name, p, seed, lod=False):
    """Bamboo grove (ENV_ART_012): culms with node rings that lean out of
    one clump, leaf sprays on short side branches over the upper half."""
    P = Part(_n(name, lod))
    rng = np.random.default_rng(seed)
    count = max(3, p.get('culms', 11) // (3 if lod else 1))
    hgt, r = p.get('height', 9.0), p.get('radius', 1.2)
    culm, leaf = p.get('tile', 'bamboo'), p.get('leaf', 'leaf')
    for k in range(count):
        a = rng.uniform(0, 2 * math.pi)
        d = r * math.sqrt(rng.uniform(0, 1))
        h = hgt * rng.uniform(0.7, 1.05)
        lean = Vector((math.cos(a), math.sin(a), 0)) * rng.uniform(0.04, 0.12)
        base = Vector((math.cos(a) * d, math.sin(a) * d, -0.2))
        top = base + lean * h + Vector((0, 0, h))
        segs = 2 if lod else 4
        rad = p.get('culm_r', 0.07) * rng.uniform(0.8, 1.2)
        for i in range(segs):
            a0 = base.lerp(top, i / segs)
            a1 = base.lerp(top, (i + 1) / segs)
            P.limb(a0, a1, rad, rad * 0.93, 4 if lod else 5, culm)
            if not lod and i % 2:
                P.limb(a0 - (top - base).normalized() * 0.04, a0 + (top - base).normalized() * 0.04, rad * 1.22,
                       rad * 1.22, 5, culm)
        sprays = 1 if lod else 3
        for j in range(sprays):
            t = 0.5 + 0.5 * (j + 0.5) / sprays
            at = base.lerp(top, t)
            b = rng.uniform(0, 2 * math.pi)
            dirv = Vector((math.cos(b), math.sin(b), 0))
            ln = rng.uniform(0.9, 1.6) * (1.0 - 0.35 * t)
            spine = [at, at + dirv * ln * 0.5 + Vector((0, 0, 0.15)), at + dirv * ln - Vector((0, 0, 0.35))]
            P.blade(spine, [0.03, p.get('leaf_w', 0.32), 0.0], 0.03, leaf)
    ob = P.finish()
    return _smooth(ob, [leaf])


def curve_mirror(name, p, seed, lod=False):
    """Japanese road curve mirror (ENV_ART_012): vermilion pole, round
    mirror with a vermilion back and rim and a small hood, facing -Y."""
    P = Part(_n(name, lod))
    paint, glass = p.get('tile', 'vermilion'), p.get('glass', 'window')
    H, R = p.get('height', 3.6), p.get('radius', 0.5)
    sides = 8 if lod else 14
    P.cylinder(0, 0, -0.3, H, 0.065, 0.06, 6 if lod else 8, paint)
    P.cylinder(0, 0, -0.3, 0.25, 0.14, 0.12, 6 if lod else 8, 'concrete')
    P.beam((0, 0, H - 0.25), (0, -0.16, H - 0.25), 0.1, 0.1, paint)
    c = Vector((0, -0.2, H - 0.25))
    P.limb(c + Vector((0, 0.09, 0)), c + Vector((0, 0.02, 0)), R + 0.05, R + 0.05, sides, paint)
    P.limb(c + Vector((0, 0.02, 0)), c + Vector((0, -0.05, 0)), R, R * 0.96, sides, paint, cap_tile=glass)
    if not lod:
        # hood: a curved strip of thin panels over the top half
        for k in range(5):
            a0, a1 = math.pi * k / 5, math.pi * (k + 1) / 5
            q = [c + Vector((math.cos(a) * (R + 0.06), -0.06, math.sin(a) * (R + 0.06))) for a in (a0, a1)]
            P.sheet([q[0], q[1], q[1] + Vector((0, -0.14, 0)), q[0] + Vector((0, -0.14, 0))], paint, thick=0.02)
    return P.finish()


def road_sign(name, p, seed, lod=False):
    """Japanese road sign on a grey pole (ENV_ART_012), facing -Y.
    shape 'diamond': yellow warning diamond with a black curve arrow;
    'chevron': rectangular chevron board."""
    P = Part(_n(name, lod))
    H = p.get('height', 2.6)
    pole = p.get('pole', 'steel')
    P.cylinder(0, 0.05, -0.3, H + 0.1, 0.04, 0.04, 6, pole)
    shape = p.get('shape', 'diamond')
    y0, y1 = -0.02, -0.06
    if shape == 'diamond':
        s = p.get('size', 0.9) / 2
        cz = H - s
        ring = [Vector((0, 0, cz + s)), Vector((s, 0, cz)), Vector((0, 0, cz - s)), Vector((-s, 0, cz))]
        P.prism([q + Vector((0, y0, 0)) for q in ring], [q + Vector((0, y1, 0)) for q in ring],
                p.get('rim', 'steel'), p.get('rim', 'steel'), p.get('rim', 'steel'))
        inner = [Vector((0, 0, cz + s * 0.86)), Vector((s * 0.86, 0, cz)), Vector((0, 0, cz - s * 0.86)),
                 Vector((-s * 0.86, 0, cz))]
        P.prism([q + Vector((0, y1, 0)) for q in inner], [q + Vector((0, y1 - 0.01, 0)) for q in inner],
                p.get('face', 'container_yellow'), p.get('face', 'container_yellow'), p.get('face', 'container_yellow'))
        if not lod:
            # curve arrow: an S-bend stroke and a head, black
            sym = p.get('symbol', 'asphalt_night')
            yy = y1 - 0.02
            pts = [Vector((-0.12 * s * 2, yy, cz - s * 0.5)), Vector((-0.12 * s * 2, yy, cz - s * 0.05)),
                   Vector((0.14 * s * 2, yy, cz + s * 0.2)), Vector((0.14 * s * 2, yy, cz + s * 0.42))]
            for a, b in zip(pts, pts[1:]):
                P.beam(a, b, 0.07, 0.02, sym)
            tip = pts[-1] + Vector((0, 0, 0.13))
            P.prism([pts[-1] + Vector((-0.12, 0, 0)), pts[-1] + Vector((0.12, 0, 0)), tip],
                    [pts[-1] + Vector((-0.12, -0.02, 0)), pts[-1] + Vector((0.12, -0.02, 0)), tip + Vector((0, -0.02, 0))],
                    sym)
    else:
        # Chevron board: dark board, three bright arrow chevrons pointing
        # toward +x (dir 1) or -x (dir -1) as seen from the road.
        w, h = p.get('width', 0.9), p.get('size', 0.6)
        cz = H - h / 2
        ring = [Vector((-w / 2, 0, cz - h / 2)), Vector((w / 2, 0, cz - h / 2)), Vector((w / 2, 0, cz + h / 2)),
                Vector((-w / 2, 0, cz + h / 2))]
        board = p.get('face', 'asphalt_night')
        P.prism([q + Vector((0, y0, 0)) for q in ring], [q + Vector((0, y1, 0)) for q in ring],
                p.get('rim', 'steel'), p.get('rim', 'steel'), board)
        if not lod:
            arrow = p.get('arrow', 'container_yellow')
            # viewed from -Y, +x is on the viewer's left: flip so dir 1 reads right
            d = -p.get('dir', 1)
            yy = y1 - 0.015
            for k in (-1, 0, 1):
                x0 = k * w * 0.27
                tip = Vector((x0 + d * w * 0.1, yy, cz))
                for sgn in (-1, 1):
                    tail = Vector((x0 - d * w * 0.06, yy, cz + sgn * h * 0.36))
                    P.beam(tail, tip, 0.07, 0.02, arrow)
    return P.finish()


# ---------------------------------------------------------------- M01 (ENV_ART_001)


def _stadium(L, R, z, n=10, dy=0.0):
    """Ring of a stadium outline (straight length L along x, round ends of
    radius R) at height z, counter-clockwise seen from above."""
    pts = []
    for k in range(n + 1):
        a = -math.pi / 2 + math.pi * k / n
        pts.append(Vector((L / 2 + math.cos(a) * R, dy + math.sin(a) * R, z)))
    for k in range(n + 1):
        a = math.pi / 2 + math.pi * k / n
        pts.append(Vector((-L / 2 + math.cos(a) * R, dy + math.sin(a) * R, z)))
    return pts


def diner(name, p, seed, lod=False):
    """Streamline roadside diner (ENV_ART_001): stadium plan with round
    ends, brick plinth, cream body with stainless bands, ribbon windows,
    red eave roof, door canopy and the posts that carry the roof sign.
    Length along x, front toward -Y."""
    P = Part(_n(name, lod))
    L, R = p.get('length', 16.0), p.get('radius', 3.35)
    n = 5 if lod else 10
    body, band, roof = p.get('body', 'plaster'), p.get('band', 'steel'), p.get('roof', 'roof_red')

    def ring(z0, z1, r, tile, cap=None):
        P.prism(_stadium(L, r, z0, n), _stadium(L, r, z1, n), tile, tile, cap or tile)

    ring(0.0, 0.45, R + 0.1, p.get('plinth', 'brick'))
    ring(0.45, 3.3, R, body)
    if not lod:
        for z in (0.5, 0.86, 1.2):
            ring(z, z + 0.1, R + 0.04, band)
    ring(3.3, 3.62, R + 0.3, roof)
    ring(3.62, 3.82, R + 0.05, band)
    if not lod:
        win = p.get('window', 'window')
        for side in (-1, 1):
            for k in range(7):
                x = (k - 3) * L / 7.2
                if side < 0 and k == 3:
                    continue
                P.decal((x, side * R, 2.3), (0, side, 0), L / 7.6, 1.15, win)
        for sx in (-1, 1):
            for k in (-1, 0, 1):
                a = k * 0.45
                c = Vector((sx * (L / 2 + math.cos(a) * R), math.sin(a) * R, 2.3))
                P.decal(c, (sx * math.cos(a), math.sin(a), 0), 1.4, 1.1, win)
        P.decal((0, -R, 1.55), (0, -1, 0), 1.5, 2.3, p.get('door', 'door'))
        P.sheet([(-1.3, -R - 1.1, 2.95), (1.3, -R - 1.1, 2.95), (1.3, -R + 0.05, 3.15), (-1.3, -R + 0.05, 3.15)],
                p.get('canopy', 'awning'), thick=0.08)
        for x in (-1.2, 1.2):
            P.cylinder(x, -R - 1.0, 0.0, 2.95, 0.05, 0.05, 6, band)
        P.box(4.5, 0.8, 3.82, 1.6, 1.2, 0.7, band)
        P.box(-5.0, 0.6, 3.82, 1.2, 1.0, 0.5, band)
    # sign posts behind the runtime "Moonpie Diner" board (local z 4.53, y -1.2)
    for x in (-4.6, 4.6):
        P.cylinder(x, -1.05, 3.6, 5.5, 0.09, 0.09, 6, band)
    P.box(0, -1.05, 3.62, 11.8, 0.16, 0.12, band)
    return P.finish()


def grandstand(name, p, seed, lod=False):
    """Club grandstand (ENV_ART_001): five concrete tiers with coloured
    bench rows, brick side and back walls, a steel roof on columns with a
    striped fascia, and a front rail. Width along x, front toward -Y, rows
    stepping back along +Y."""
    P = Part(_n(name, lod))
    W, rows, step = p.get('width', 18.0), p.get('rows', 5), 0.95
    seats = p.get('seats', ['container_red', 'container_blue', 'container_yellow', 'container_green'])
    for i in range(rows):
        top = 0.575 + 0.98 * i
        P.box(0, i * step, 0, W, step, top, 'concrete')
        if not lod:
            P.box(0, i * step + 0.12, top, W - 0.6, 0.38, 0.42, seats[i % len(seats)])
    back = (rows - 1) * step + step / 2
    tall = 0.575 + 0.98 * (rows - 1)
    for sx in (-1, 1):
        x = sx * (W / 2 + 0.2)
        P.hexa([(x - 0.2, -0.5, 1.1), (x + 0.2, -0.5, 1.1), (x + 0.2, back + 0.3, tall + 1.2), (x - 0.2, back + 0.3, tall + 1.2)],
               [(x - 0.2, -0.5, 0), (x + 0.2, -0.5, 0), (x + 0.2, back + 0.3, 0), (x - 0.2, back + 0.3, 0)], 'brick', 'brick')
    P.box(0, back + 0.15, 0, W + 0.8, 0.3, tall + 2.4, 'brick', top='concrete')
    cols = (-W / 2 + 0.6, 0.0, W / 2 - 0.6)
    for x in cols:
        P.cylinder(x, back - 0.1, tall, 7.8, 0.14, 0.14, 6 if lod else 8, p.get('steel', 'painted_metal'))
    P.sheet([(-W / 2 - 0.6, back + 0.6, 8.0), (W / 2 + 0.6, back + 0.6, 8.0), (W / 2 + 0.6, -1.0, 7.35), (-W / 2 - 0.6, -1.0, 7.35)],
            p.get('roof', 'metal_roof'), thick=0.18, under='steel')
    if not lod:
        P.panel((0, -1.05, 7.05), (0, -1, 0), W + 1.1, 0.55, p.get('fascia', 'awning'), back='steel', depth=0.1)
        for k in range(7):
            x = -W / 2 + 0.3 + k * (W - 0.6) / 6
            P.cylinder(x, -0.4, 0.575, 1.55, 0.035, 0.035, 5, 'steel')
        P.beam((-W / 2 + 0.3, -0.4, 1.5), (W / 2 - 0.3, -0.4, 1.5), 0.07, 0.07, 'steel')
    return P.finish()


KINDS = {'conifer': conifer, 'broadleaf': broadleaf, 'boulder': boulder, 'clump': clump, 'shrub': shrub,
         'retaining_wall': retaining_wall, 'bamboo': bamboo_grove, 'curve_mirror': curve_mirror,
         'road_sign': road_sign, 'diner': diner, 'grandstand': grandstand}


def build(name, spec, as_name=None, lod=False):
    return KINDS[spec['kind']](as_name or name, spec.get('params', {}), spec.get('seed', 1), lod=lod)


# ---------------------------------------------------------------- site kits


def apply(site, objs):
    """Replaces the site's mapped assets with factory builds (see module doc)."""
    c = cfg()
    mapping = c.get('sites', {}).get(site, {})
    if not mapping:
        return objs
    by_name = {o.name: o for o in objs}
    out = list(objs)
    for kit_name, fac_name in mapping.items():
        spec = c['assets'][fac_name]
        old = by_name.get(kit_name)
        if old is None:
            # New asset for the site (signs, walls): added with its own LOD.
            out.append(build(fac_name, spec, as_name=kit_name))
            out.append(build(fac_name, spec, as_name=kit_name, lod=True))
            print('FACTORY', site, kit_name, '+', fac_name)
            continue
        lod_name = kit_name + '_lod'
        out.remove(old)
        if lod_name in by_name:
            bpy.data.objects.remove(old)
        else:
            # keep the kit's low-poly asset as the far LOD
            old.name = lod_name
            old.data.name = lod_name
            K.CHECK[lod_name] = K.CHECK.pop(kit_name, (0, 0))
            out.append(old)
        out.append(build(fac_name, spec, as_name=kit_name))
        print('FACTORY', site, kit_name, '<-', fac_name)
    return out


# ---------------------------------------------------------------- standalone


def env_atlas_material():
    """Preview material: the runtime env atlas (hi) sampled per Tile cell."""
    meta = json.loads((ROOT / 'public/assets/env-atlas-hi.json').read_text())
    img = bpy.data.images.load(str(ROOT / 'art/environment/build/env-atlas-hi-color.png'))
    mat = K.atlas_material(img)
    nt = mat.node_tree
    # pixel_kit's node graph uses the pixel atlas constants; rescale them.
    import pixel_atlas as A
    scale = {A.SIZE: meta['size'], A.CELL: meta['cell'], A.PAD: meta['pad'], A.TILE: meta['tile']}
    for node in nt.nodes:
        if node.type == 'MATH' and node.operation in ('MULTIPLY', 'ADD', 'DIVIDE'):
            v = node.inputs[1].default_value
            if not node.inputs[1].is_linked and v in scale:
                node.inputs[1].default_value = scale[v]
        if node.type == 'TEX_IMAGE':
            node.interpolation = 'Linear'
    return mat


def main(argv):
    c = cfg()
    only = None
    preview = True
    it = iter(argv)
    for a in it:
        if a == '--only':
            only = set(next(it).split(','))
        elif a == '--no-preview':
            preview = False
    bpy.ops.wm.read_factory_settings(use_empty=True)
    K.COL = bpy.data.collections.new('EnvFactory')
    bpy.context.scene.collection.children.link(K.COL)
    mat = env_atlas_material()
    (OUT / 'glb').mkdir(parents=True, exist_ok=True)
    (OUT / 'preview').mkdir(parents=True, exist_ok=True)
    manifest = {}
    built = []
    for name, spec in c['assets'].items():
        if only and name not in only:
            continue
        near = build(name, spec)
        far = build(name, spec, lod=True)
        for ob in (near, far):
            ob.data.materials.append(mat)
        rep = {}
        for ob in (near, far):
            me = ob.data
            lo = [min(v.co[i] for v in me.vertices) for i in range(3)]
            hi = [max(v.co[i] for v in me.vertices) for i in range(3)]
            open_e, flip = K.CHECK.get(ob.name, (0, 0))
            rep['lod' if ob is far else 'near'] = {
                'tris': sum(len(pl.vertices) - 2 for pl in me.polygons),
                'openEdges': open_e, 'flippedEdges': flip,
                'size': [round(hi[0] - lo[0], 2), round(hi[2] - lo[2], 2), round(hi[1] - lo[1], 2)],
            }
        for ob in bpy.context.scene.objects:
            ob.select_set(ob in (near, far))
        bpy.ops.export_scene.gltf(filepath=str(OUT / 'glb' / f'{name}.glb'), export_format='GLB', use_selection=True,
                                  export_yup=True, export_apply=True, export_texcoords=True, export_normals=True,
                                  export_materials='PLACEHOLDER', export_extras=False)
        manifest[name] = {'kind': spec['kind'], 'seed': spec.get('seed', 1), 'glb': f'glb/{name}.glb',
                          'preview': f'preview/{name}.png', **rep,
                          'usedBy': {s: k for s, m in c.get('sites', {}).items() for k, v in m.items() if v == name}}
        built.append((name, near, far))
        print(f'ASSET {name:22s} near {rep["near"]["tris"]:5d}  lod {rep["lod"]["tris"]:4d}  size {rep["near"]["size"]}', flush=True)
    # Every asset (near + _lod) in one kit GLB for the Environment Quality
    # Lab (envlab.html loads it with src/world/kit.ts like a site kit).
    if not only:
        for ob in bpy.context.scene.objects:
            ob.select_set(any(ob in (nr, fr) for _, nr, fr in built))
        bpy.ops.export_scene.gltf(filepath=str(ROOT / 'public/assets/env-factory-kit.glb'), export_format='GLB',
                                  use_selection=True, export_yup=True, export_apply=True, export_texcoords=True,
                                  export_normals=True, export_materials='PLACEHOLDER', export_extras=False)
    bad = {k: v for k, v in manifest.items() if v['near']['openEdges'] or v['lod']['openEdges']}
    (OUT / 'manifest.json').write_text(json.dumps({'schemaVersion': 1, 'config': str(CFG_PATH.relative_to(ROOT)),
                                                   'assets': manifest}, indent=1))
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'factory.blend'))
    if preview:
        render_previews(built)
    assert not bad, 'open edges: ' + ', '.join(bad)


def render_previews(built):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.86, 0.84, 0.82, 1)
    bg.inputs[1].default_value = 0.9
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.0
    sun.data.color = (1.0, 0.94, 0.84)
    sun.rotation_euler = (math.radians(50), math.radians(-15), math.radians(-35))
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    scene.collection.objects.link(cam)
    scene.camera = cam
    for _, near, far in built:
        near.hide_render = far.hide_render = True
    scene.render.resolution_x = scene.render.resolution_y = 360
    for name, near, far in built:
        near.hide_render = False
        dims = near.dimensions
        size = max(dims.x, dims.y, dims.z) * 1.25
        cam.data.ortho_scale = size
        cz = dims.z * 0.5
        cam.location = (size * 0.9, -size * 1.6, cz + size * 0.6)
        cam.rotation_euler = (math.radians(72), 0, math.radians(29))
        scene.render.filepath = str(OUT / 'preview' / f'{name}.png')
        bpy.ops.render.render(write_still=True)
        near.hide_render = True
    # contact sheet: all near assets in a row-wrapped grid
    cols = 6
    x = y = 0.0
    row_h = 0.0
    k = 0
    for name, near, far in built:
        d = near.dimensions
        near.location = (x + d.x / 2, y, 0)
        near.hide_render = False
        x += max(d.x, 2.0) + 2.0
        row_h = max(row_h, d.z)
        k += 1
        if k % cols == 0:
            x, y = 0.0, y + max(12.0, row_h * 1.2)
            row_h = 0.0
    minx = min(o.location.x - o.dimensions.x / 2 for _, o, _ in built)
    maxx = max(o.location.x + o.dimensions.x / 2 for _, o, _ in built)
    maxy = max(o.location.y for _, o, _ in built)
    maxz = max(o.dimensions.z for _, o, _ in built)
    cx, cy = (minx + maxx) / 2, maxy / 2
    w = maxx - minx + 6
    cam.data.ortho_scale = w
    cam.location = (cx, cy - w * 0.9, maxz * 0.5 + w * 0.55)
    cam.rotation_euler = (math.radians(62), 0, 0)
    scene.render.resolution_x, scene.render.resolution_y = 1600, 1000
    scene.cycles.samples = 48
    scene.render.filepath = str(OUT / 'sheet.png')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    main(args)
