"""Sculpt the shared nature kit (trees, bushes, rocks) as voxel volumes.

Same method as voxel_cars.py: every prop is a function from a cell centre
(x, y, z in metres, ground at y=0, +Z forward) to a palette index, sampled on
a regular grid and turned into greedy-merged exterior quads. The designs are
original: toy-like silhouettes, three tone bands and small pixel clusters,
following docs/ART_DIRECTION.md ("trees use a silhouette and three leaf
clumps, never one ball").

Each prop is sampled twice: `near` (CELL_NEAR) for the roadside belt and
`far` (CELL_FAR) for groves and the far field, so the scene keeps the same
silhouettes at a quarter of the triangles.

Output:
  public/assets/nature-kit.json   palette + compact quads per prop and LOD
  public/assets/nature-kit.glb    every near prop in a row (for inspection)

Quads are stored as integers in cell units: [colour, axis, sign, layer, a, b,
w, h] with the grid origin at (-sx/2, 0, -sz/2) cells, so the game rebuilds
corners without float noise. Rocks use palette slots 0-2 as recolourable
shades (dark, mid, light) that each course replaces with its own stone.

Run: python3 tools/voxel_props.py
"""
import json
from math import atan2, cos, hypot, pi, sin
from pathlib import Path

from voxel_cars import merge_quads, write_glb

OUT = Path('public/assets')
CELL_NEAR = 0.25
CELL_FAR = 0.5


def h3(x, y, z, seed=0):
    """Stable hash of an integer cell to [0, 1)."""
    n = (int(x) * 73856093) ^ (int(y) * 19349663) ^ (int(z) * 83492791) ^ (seed * 2654435761)
    n = (n ^ (n >> 13)) * 1274126177
    return ((n ^ (n >> 16)) & 0xFFFF) / 65536


def cluster(x, y, z, size, seed=0):
    """Hash of the coarse cell around a point: pixel clusters, not per-voxel noise."""
    return h3(x // size, y // size, z // size, seed)


def ellipsoid(x, y, z, cx, cy, cz, rx, ry, rz):
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2


def leaf_tone(x, y, z, cy, ry, seed, dark, mid, light, accent=None):
    """Three bands by height inside a clump, broken up by 0.6 m clusters."""
    t = (y - cy) / ry  # -1 bottom .. 1 top
    k = cluster(x, y, z, 0.6, seed)
    if t > 0.25 + 0.25 * k:
        if accent is not None and k > 0.9:
            return accent
        return light
    if t < -0.35 + 0.3 * k:
        return dark
    return mid


# ---------------------------------------------------------------- palette
# One shared palette (anchors from docs/ART_DIRECTION.md plus foliage ramps).
PALETTE = [
    '#6E7470', '#9AA39A', '#C4CBC0',  # 0-2 rock shades (recoloured per course)
    '#5A3E2B', '#7A5236', '#9C6E47',  # 3-5 bark dark/mid/light
    '#2F5E44', '#3F7F4F', '#6FA05A', '#A2B763',  # 6-9 broadleaf ramp
    '#E8E3D6', '#3A3A36', '#9CBF5C', '#C9DA7A',  # 10-13 birch bark, mark, birch leaf ramp
    '#24503F', '#2F6B4F', '#4C8A5E',  # 14-16 conifer ramp
    '#F4F6FB', '#C9D6EA',  # 17-18 snow light/shade
    '#8A6642', '#A07A4F', '#3F8F4A', '#58A552', '#7CC160',  # 19-23 palm trunk x2, frond ramp
    '#2E6B57', '#377D67', '#4F9A7E', '#F39BB2',  # 24-27 cactus ramp, bloom
    '#1F4A35', '#2E7046', '#3F8A5A', '#6CAE5E',  # 28-31 jungle ramp
    '#8A7360', '#A68F79',  # 32-33 dead wood
    '#B8452F', '#D9653B', '#E8A04A', '#F2CB63',  # 34-37 maple ramp
    '#F5E6C8', '#D94B3D', '#E8B84D',  # 38-40 cream, red, mustard (flowers)
    '#8D9A78', '#B4BD95',  # 41-42 sage brush
    '#C9B57A', '#E0CF95',  # 43-44 dune grass
]
ROCK = (0, 1, 2)
BARK = (3, 4, 5)
LEAF = (6, 7, 8, 9)
CONIFER = (14, 15, 16)


# ---------------------------------------------------------------- trees
def round_tree(seed):
    """Fairground broadleaf: flared trunk, three offset leaf clumps."""
    k = [h3(seed, i, 7) for i in range(8)]
    lean = (k[0] - 0.5) * 0.5
    clumps = [
        (lean * 0.6, 3.5 + k[1] * 0.4, 0, 1.75 + k[2] * 0.3, 1.45, 1.75),
        (lean + 1.05 + k[3] * 0.3, 2.85, 0.35, 1.2, 1.05, 1.15),
        (lean - 0.95, 2.95 + k[4] * 0.3, -0.45 + k[5] * 0.4, 1.15, 1.0, 1.2),
    ]
    flowers = seed == 2

    def shape(x, y, z):
        for i, (cx, cy, cz, rx, ry, rz) in enumerate(clumps):
            if ellipsoid(x, y, z, cx, cy, cz, rx, ry, rz) < 1 - 0.18 * cluster(x, y, z, 0.4, seed + i):
                return leaf_tone(x, y, z, cy, ry, seed + i, 6, 7, 8 if i else 9, 38 if flowers else None)
        # Trunk with a root flare and one branch into the side clump.
        r = 0.24 + max(0, 0.5 - y) * 0.3
        tx = lean * min(1, y / 3)
        if y < 3.2 and hypot(x - tx, z) < r:
            return 4 if cluster(x, y, z, 0.4, seed) > 0.25 else 3
        if 2.0 < y < 2.8 and abs(z) < 0.16 and 0 < x - tx < 1.0 and abs(y - 2.1 - (x - tx) * 0.6) < 0.18:
            return 4
        return None

    return shape, (5.6, 5.4, 4.2)


def birch(seed):
    k = h3(seed, 3, 1)

    def shape(x, y, z):
        cy = 4.3 + k * 0.4
        if ellipsoid(x, y, z, 0, cy, 0, 1.25, 1.9, 1.25) < 1 - 0.2 * cluster(x, y, z, 0.4, seed):
            return leaf_tone(x, y, z, cy, 1.9, seed, 12, 12, 13)
        if y < 5.2 and hypot(x, z) < 0.2:
            return 11 if cluster(x, y, z, 0.4, seed) > 0.8 else 10
        return None

    return shape, (2.8, 6.6, 2.8)


def pine(seed, snow=False):
    k = h3(seed, 5, 2)
    tiers = 4

    def shape(x, y, z):
        d = hypot(x, z)
        if d < 0.22 and y < 1.6:
            return 3
        # Stacked cones with a stepped brim: each tier is wider at its base.
        for t in range(tiers):
            base = 1.2 + t * 1.25
            top = base + 2.0
            if base <= y < top:
                r = (2.0 - t * 0.42 + k * 0.2) * (1 - (y - base) / (top - base)) ** 0.9
                jag = 0.15 * cluster(x, y, z, 0.4, seed + t)
                if d < r - jag:
                    upper = (y - base) / (top - base)
                    if snow and (upper > 0.55 or (upper < 0.25 and d > r - 0.45)):
                        return 17 if cluster(x, y, z, 0.4, seed) > 0.3 else 18
                    if d > r - 0.4 and upper < 0.3:
                        return 14
                    return 16 if upper > 0.6 and x - z > 0 else 15
        return None

    return shape, (4.4, 7.6, 4.4)


def palm(seed):
    k = [h3(seed, i, 4) for i in range(4)]
    lean = 0.9 + k[0] * 0.8
    height = 6.2 + k[1]
    a0 = k[2] * pi

    def trunk_x(y):
        return lean * (y / height) ** 2

    top = (trunk_x(height), height)

    def shape(x, y, z):
        if y < height and hypot(x - trunk_x(y), z) < 0.24:
            return 19 if int(y / 0.4) % 2 else 20
        tx, ty = top
        dx, dz = x - tx, z
        d = hypot(dx, dz)
        if d < 0.34 and ty - 0.5 < y < ty + 0.1:
            return 3  # coconuts
        # Seven fronds with clear gaps: arcs that rise then droop.
        if d < 3.4 and y > ty - 2.2:
            a = (atan2(dz, dx) - a0) % (2 * pi / 7)
            width = 0.3 * sin(pi * min(1, d / 3.4)) + 0.1
            if abs(a - pi / 7) * d < width:
                droop = ty + 0.35 - 0.28 * d * d
                if abs(y - droop) < 0.22:
                    return 23 if d < 1.2 else (22 if cluster(x, y, z, 0.4, seed) > 0.4 else 21)
        return None

    return shape, (7.8, 7.8, 7.8)


def cactus(seed):
    k = [h3(seed, i, 6) for i in range(4)]
    h = 3.6 + k[0] * 1.4
    arms = [(-1, h * (0.38 + 0.1 * k[1]), h * 0.78), (1, h * (0.28 + 0.1 * k[2]), h * 0.62)]
    bloom = seed == 1

    def rib(x, z, cx):
        a = atan2(z, x - cx)
        return 26 if int((a + pi) / (pi / 4)) % 2 else 25

    def shape(x, y, z):
        if y < h and hypot(x, z) < 0.45:
            if bloom and y > h - 0.25:
                return 27
            return 24 if y < 0.3 else rib(x, z, 0)
        if y >= h and ellipsoid(x, y, z, 0, h, 0, 0.45, 0.35, 0.45) < 1:
            return 27 if bloom else 26
        for side, y0, y1 in arms:
            cx = side * 0.95
            if abs(y - y0) < 0.26 and 0 <= x * side <= 0.95 and abs(z) < 0.26:
                return 25
            if y0 - 0.1 < y < y1 and hypot(x - cx, z) < 0.3:
                return rib(x, z, cx)
            if y1 <= y and ellipsoid(x, y, z, cx, y1, 0, 0.3, 0.25, 0.3) < 1:
                return 26
        return None

    return shape, (2.8, h + 0.6, 1.2)


def jungle(seed):
    k = [h3(seed, i, 9) for i in range(6)]
    pads = [(sin(i * 2.1 + k[0]) * 1.5, 5.2 + (i % 2) * 0.9, cos(i * 2.1 + k[0]) * 1.5, 1.9 + k[i % 6] * 0.5)
            for i in range(4)]

    def shape(x, y, z):
        for i, (cx, cy, cz, r) in enumerate(pads):
            if ellipsoid(x, y, z, cx, cy, cz, r, 0.8, r) < 1 - 0.2 * cluster(x, y, z, 0.4, seed + i):
                return leaf_tone(x, y, z, cy, 0.8, seed + i, 28, 29, 30, 31)
        d = hypot(x, z)
        # Buttress roots: four fins at the base.
        if y < 1.2 and d < 0.9 and min(abs(x), abs(z)) < 0.15 and d < 0.9 - y * 0.6:
            return 3
        if y < 5.6 and d < 0.32:
            return 4 if cluster(x, y, z, 0.4, seed) > 0.3 else 3
        # Hanging vines.
        for cx, cy, cz, r in pads[:2]:
            vx, vz = cx + r * 0.7, cz
            if hypot(x - vx, z - vz) < 0.12 and cy - 2.4 < y < cy:
                return 29
        return None

    return shape, (8.4, 7.0, 8.4)


def maple(seed):
    """Autumn broadleaf for Maple Ridge (future M04 spec) and fair accents."""
    base, _ = round_tree(seed)

    def shape(x, y, z):
        c = base(x, y, z)
        if c in (6, 7, 8, 9, 38):
            return {6: 34, 7: 35, 8: 36, 9: 37, 38: 37}[c]
        return c

    return shape, (5.6, 5.4, 4.2)


def dead(seed):
    k = h3(seed, 1, 1)
    branches = [((0, 2.0, 0), (1.2, 3.1, 0.2)), ((0, 2.6, 0), (-1.0, 3.6, -0.3)),
                ((0, 3.2, 0), (0.3 + k * 0.4, 4.2, 0.8)), ((1.2, 3.1, 0.2), (1.6, 3.7, -0.2))]

    def seg(p, a, b, r):
        ab = [b[i] - a[i] for i in range(3)]
        ap = [p[i] - a[i] for i in range(3)]
        t = max(0, min(1, sum(ab[i] * ap[i] for i in range(3)) / sum(v * v for v in ab)))
        return hypot(*[ap[i] - ab[i] * t for i in range(3)]) < r

    def shape(x, y, z):
        if y < 3.4 and hypot(x, z) < 0.22 + max(0, 0.4 - y) * 0.4:
            return 32
        if any(seg((x, y, z), a, b, 0.14) for a, b in branches):
            return 33
        return None

    return shape, (4.0, 4.6, 2.4)


# ---------------------------------------------------------------- bushes
def bush(seed, tones, accent=None):
    k = [h3(seed, i, 12) for i in range(6)]
    blobs = [(-0.55 + k[0] * 0.2, 0.65, 0.1, 0.95), (0.6, 0.6 + k[1] * 0.2, -0.15, 0.85), (0.05, 1.0, 0.3 * k[2], 0.8)]
    dark, mid, light = tones

    def shape(x, y, z):
        for i, (cx, cy, cz, r) in enumerate(blobs):
            if ellipsoid(x, y, z, cx, cy, cz, r, r * 0.8, r) < 1 - 0.25 * cluster(x, y, z, 0.4, seed + i):
                return leaf_tone(x, y, z, cy, r * 0.8, seed + i, dark, mid, light, accent)
        return None

    return shape, (3.0, 2.0, 2.4)


def grass_tuft(seed, tones):
    """Dune grass / fern: a fan of thin blades."""
    dark, mid, light = tones
    k = h3(seed, 2, 2)

    def shape(x, y, z):
        if y > 1.4:
            return None
        for i in range(9):
            a = i * 0.7 + k
            reach = 0.25 + y * (0.35 + 0.08 * (i % 3))
            bx, bz = cos(a) * reach, sin(a) * reach
            if hypot(x - bx, z - bz) < 0.13 and y < 0.7 + 0.5 * ((i * 5) % 3) / 2:
                return light if y > 0.8 else (mid if y > 0.3 else dark)
        return None

    return shape, (2.2, 1.6, 2.2)


# ---------------------------------------------------------------- rocks
def rock(seed, kind):
    k = [h3(seed, i, 15) for i in range(6)]

    def tone(x, y, z, top):
        ny = y / top
        c = cluster(x, y, z, 0.5, seed)
        if ny > 0.7 or (ny > 0.45 and c > 0.6):
            return 2
        return 0 if ny < 0.25 + 0.2 * c else 1

    if kind == 'boulder':
        def shape(x, y, z):
            # Two merged lumps with flat-ish faceted sides (stepped by the grid).
            a = ellipsoid(x, y, z, 0, 0.55, 0, 1.25 + k[0] * 0.3, 1.0, 1.0)
            b = ellipsoid(x, y, z, 0.7, 0.4, 0.4 + k[1] * 0.3, 0.8, 0.75, 0.7)
            if min(a, b) < 1 - 0.18 * cluster(x, y, z, 0.5, seed) and y >= 0:
                return tone(x, y, z, 1.5)
            return None
        return shape, (3.2, 1.7, 2.6)
    if kind == 'slab':
        def shape(x, y, z):
            top = 0.7 + 0.3 * sin(x * 1.3 + k[2] * 3) - 0.15 * abs(z)
            if abs(x) < 1.6 - 0.2 * abs(z) and abs(z) < 1.0 and 0 <= y < top:
                return tone(x, y, z, 1.0)
            return None
        return shape, (3.4, 1.2, 2.2)

    # Spire: stacked shrinking blocks, desert hoodoo / sea stack.
    def shape(x, y, z):
        if y < 0 or y > 3.2:
            return None
        r = 0.9 - y * 0.18 + 0.12 * sin(y * 3 + k[3] * 6)
        d = max(abs(x) * 1.1, abs(z))
        if d < r and d < r - 0.12 * cluster(x, y, z, 0.5, seed):
            return tone(x, y, z, 3.2)
        return None
    return shape, (2.2, 3.4, 2.2)


# ---------------------------------------------------------------- hills
def mound(seed):
    """Terraced far-field hill (24 x 9 x 20 m before scaling). Uses the
    recolourable slots, so each course tints it like its rocks."""
    k = [h3(seed, i, 21) for i in range(4)]

    def shape(x, y, z):
        d = hypot(x / 12, z / 10)
        bump = 0.12 * sin(x * 0.4 + k[0] * 6) * cos(z * 0.5 + k[1] * 6)
        top = 9 * max(0, 1 - d * d) ** 0.7 + bump * 6 - 0.5
        if y >= top:
            return None
        f = y / 9
        c = cluster(x, y, z, 2.0, seed)
        if f > 0.62 or (f > 0.4 and c > 0.65):
            return 2
        return 1 if f > 0.18 + 0.15 * c else 0

    return shape, (24, 9.5, 20)


# ---------------------------------------------------------------- build
def kit():
    yield from ((f'round{i}', round_tree(i)) for i in range(3))
    yield from ((f'birch{i}', birch(i)) for i in range(2))
    yield from ((f'pine{i}', pine(i)) for i in range(2))
    yield from ((f'snowpine{i}', pine(i, True)) for i in range(2))
    yield from ((f'palm{i}', palm(i)) for i in range(3))
    yield from ((f'cactus{i}', cactus(i)) for i in range(3))
    yield from ((f'jungle{i}', jungle(i)) for i in range(2))
    yield from ((f'maple{i}', maple(i)) for i in range(2))
    yield 'dead0', dead(0)
    yield 'bush0', bush(0, (6, 7, 8))
    yield 'bush1', bush(1, (6, 7, 9), 38)
    yield 'bush2', bush(2, (6, 7, 8), 39)
    yield 'sage0', bush(3, (41, 41, 42))
    yield 'sage1', bush(4, (41, 42, 42))
    yield 'snowbush0', bush(5, (15, 17, 17))
    yield 'fern0', grass_tuft(0, (28, 29, 31))
    yield 'fern1', grass_tuft(1, (29, 30, 31))
    yield 'dune0', grass_tuft(2, (43, 43, 44))
    for i, kind in enumerate(('boulder', 'boulder', 'slab', 'spire')):
        yield f'rock{i}', rock(i, kind)
    for i in range(3):
        yield f'mound{i}', mound(i)


def sample(shape, extent, cell):
    ex, ey, ez = extent
    sx, sy, sz = (int(round(v / cell)) + 2 for v in (ex, ey, ez))
    sx += sx % 2
    sz += sz % 2
    voxels = {}
    for i in range(sx):
        x = (i + 0.5 - sx / 2) * cell
        for k in range(sz):
            z = (k + 0.5 - sz / 2) * cell
            for j in range(sy):
                c = shape(x, (j + 0.5) * cell, z)
                if c is not None:
                    voxels[i, j, k] = c
    # Hidden bottom faces stay out: the prop sits on (or slightly in) the ground.
    return voxels, (sx, sy, sz)


def compact(voxels, size):
    """Greedy quads in integer cell units: [c, axis, sign, layer, a, b, w, h]."""
    sx, _, sz = size
    out = []
    for c, corners in merge_quads(voxels, size):
        # merge_quads works in metres of the car CELL; recover cell indices.
        from voxel_cars import CELL
        pts = [(round(p[0] / CELL + sx / 2), round(p[1] / CELL), round(p[2] / CELL + sz / 2)) for p in corners]
        axis = next(a for a in range(3) if len({p[a] for p in pts}) == 1)
        if axis == 1 and pts[0][1] == 0:
            continue  # ground contact face
        u, v = (axis + 1) % 3, (axis + 2) % 3
        lo_u, lo_v = min(p[u] for p in pts), min(p[v] for p in pts)
        w, h = max(p[u] for p in pts) - lo_u, max(p[v] for p in pts) - lo_v
        a, b, d = corners[0], corners[1], corners[2]
        e1 = [b[i] - a[i] for i in range(3)]
        e2 = [d[i] - a[i] for i in range(3)]
        normal = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
        out.append([c, axis, 1 if normal[axis] > 0 else 0, pts[0][axis], lo_u, lo_v, w, h])
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    items = {}
    preview = []
    offset = 0.0
    for name, (shape, extent) in kit():
        entry = {}
        hill = name.startswith('mound')
        for lod, cell in (('near', 1.0 if hill else CELL_NEAR), ('far', 1.5 if hill else CELL_FAR)):
            voxels, size = sample(shape, extent, cell)
            quads = compact(voxels, size)
            entry[lod] = dict(cell=cell, size=list(size), quads=quads)
            if lod == 'near':
                width = size[0] * cell
                for c, axis, sign, layer, a, b, w, h in quads:
                    corners = []
                    u, v = (axis + 1) % 3, (axis + 2) % 3
                    for du, dv in [(0, 0), (w, 0), (w, h), (0, h)]:
                        p = [0, 0, 0]
                        p[axis], p[u], p[v] = layer, a + du, b + dv
                        corners.append([(p[0] - size[0] / 2) * cell + offset + width / 2,
                                        p[1] * cell, (p[2] - size[2] / 2) * cell])
                    preview.append([c, corners if sign else corners[::-1]])
                offset += width + 0.6
        items[name] = entry
        print(f'{name:10s} near {len(entry["near"]["quads"]):5d} quads  far {len(entry["far"]["quads"]):4d} quads')
    (OUT / 'nature-kit.json').write_text(json.dumps(dict(
        schemaVersion=1, assetId='env_nature_kit', unit='m', axis=dict(up='+Y', forward='+Z'),
        quadFormat=['color', 'axis', 'sign', 'layer', 'a', 'b', 'w', 'h'],
        recolourable=dict(rock=list(ROCK)), palette=PALETTE, items=items), separators=(',', ':')))
    write_glb(preview, PALETTE, OUT / 'nature-kit.glb', 'env_nature_kit')
    total = sum(len(v['near']['quads']) for v in items.values())
    print(f'{len(items)} props, {total} near quads, nature-kit.json {(OUT / "nature-kit.json").stat().st_size} bytes')


if __name__ == '__main__':
    main()
