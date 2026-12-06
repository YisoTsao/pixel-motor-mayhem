"""Sculpt the V02 Mud Hound and V03 Pocket Rocket bodies as 1/16 m volumes.

Each car is an original design from docs/VEHICLE_DESIGN.md, written as a
function from a cell centre (x, y, z in metres, +Z forward, ground at y=0) to a
palette index. The script writes, per car:

  public/assets/<name>-stack.png  slice atlas (bottom to top), as for V01
  public/assets/<name>.json       palette, merged exterior quads, sockets
  public/assets/<name>.glb        glTF 2.0 binary with one material per colour

Wheels are not part of the body: the game builds them at the chassis wheel
positions so suspension and steering can move them. Palette entries 0-2 are
the paint shades (dark, mid, light) the garage recolours.

Blender is optional here: the GLB is written directly so the asset can be
rebuilt on machines without it (`python3 tools/voxel_cars.py`).
"""
import json
import struct
from math import hypot
from pathlib import Path
from PIL import Image

OUT = Path('public/assets')
CELL = 1 / 16


def seg_dist(p, a, b):
    """Distance from point p to segment ab (3D)."""
    ab = [b[i] - a[i] for i in range(3)]
    ap = [p[i] - a[i] for i in range(3)]
    t = max(0, min(1, sum(ab[i] * ap[i] for i in range(3)) / max(1e-9, sum(v * v for v in ab))))
    return hypot(*[ap[i] - ab[i] * t for i in range(3)])


def tube(p, a, b, r=0.05):
    return seg_dist(p, a, b) < r


# ---------------------------------------------------------------- V02
# Short-nose off-road buggy: open tub, roll cage, flared olive fenders, front
# bull bar with square fog lamps, roof spare, exposed coil springs.
MUD = dict(
    name='mudhound',
    asset='vehicle_mud_hound_body',
    size=(36, 32, 62),  # cells x (width), y (height), z (length)
    palette=['#B07E2A', '#D19D38', '#E8B84D', '#5E6B3A', '#2B2F33', '#7A8584',
             '#F5E6C8', '#B63832', '#FFDF9B', '#263447', '#47512C'],
    track=1.68, base=2.35, radius=0.43,
)


def mud_hound(x, y, z):
    ax = abs(x)
    wz = 1.175  # wheel centre |z|
    wheel = hypot(abs(z) - wz, y - 0.43)
    # Roll cage: rear hoop, roof rails, A pillars down to the cowl.
    hoop = -0.62
    cage = [
        ((0.68, 0.95, hoop), (0.66, 1.66, hoop)),
        ((-0.68, 0.95, hoop), (-0.66, 1.66, hoop)),
        ((-0.66, 1.66, hoop), (0.66, 1.66, hoop)),
        ((0.66, 1.66, hoop), (0.6, 1.66, 0.05)),
        ((-0.66, 1.66, hoop), (-0.6, 1.66, 0.05)),
        ((0.6, 1.66, 0.05), (0.66, 1.0, 0.52)),
        ((-0.6, 1.66, 0.05), (-0.66, 1.0, 0.52)),
        ((-0.6, 1.66, 0.05), (0.6, 1.66, 0.05)),
        # Rear braces down to the tail.
        ((0.62, 1.6, hoop), (0.5, 0.95, -1.4)),
        ((-0.62, 1.6, hoop), (-0.5, 0.95, -1.4)),
    ]
    if any(tube((x, y, z), a, b, 0.055) for a, b in cage):
        return 4
    # Roof spare tyre lying flat on the rear roof rails.
    spare = hypot(x, z + 0.3)
    if 1.7 < y < 1.86 and spare < 0.33:
        if spare < 0.12:
            return 5
        return 4 if spare > 0.2 else 6
    # Front bull bar and square fog lamps.
    if 1.72 < z < 1.84 and ax < 0.9 and 0.44 < y < 0.58:
        return 4
    if 1.72 < z < 1.8 and 0.28 < ax < 0.5 and 0.6 < y < 0.8:
        return 8 if (0.31 < ax < 0.47 and 0.63 < y < 0.77) else 4
    if 1.64 < z < 1.84 and 0.36 < ax < 0.42 and 0.44 < y < 0.62:
        return 4
    # Flared fenders over each wheel (olive).
    if 0.56 < ax < 1.04 and y > 0.43 and 0.48 < wheel < 0.58:
        return 3
    # Exposed coil springs inboard of each wheel.
    if 0.5 < ax < 0.62 and abs(abs(z) - wz) < 0.12 and 0.5 < y < 1.0:
        return 7 if int(y * 16) % 2 else 5
    # Main tub: hood, cowl, tub sides, tail.
    if -1.52 < z < 1.7 and ax < 0.72 and 0.4 < y:
        top = 0.98
        if z > 0.6:  # hood slopes down to the short nose
            top = 0.98 - (z - 0.6) * 0.18
        if z > 1.45:
            top -= (z - 1.45) * 1.2
        bottom = 0.4 + max(0, z - 1.3) * 0.5 + max(0, -z - 1.2) * 0.4
        if bottom < y < top:
            # Keep tyres clear.
            if wheel < 0.5 and ax > 0.5:
                return None
            # Open cockpit: hollow tub between cowl and rear hoop.
            if -0.95 < z < 0.5 and ax < 0.6 and y > 0.62:
                if -0.75 < z < -0.25 and ax < 0.5 and y < 0.9 and abs(ax - 0.27) > 0.05:
                    return 9  # bench seats
                if -0.85 < z < -0.62 and y < 1.25 and ax < 0.5 and abs(ax - 0.27) > 0.05:
                    return 9  # seat backs
                return None
            if top - y < 0.07:
                return 2
            if -1.52 < z < -1.42 and 0.5 < ax < 0.66 and 0.7 < y < 0.86:
                return 7  # tail lamps
            if z > 1.62 and ax < 0.5 and 0.5 < y < 0.8:
                return 4 if int(y * 16) % 2 else 5  # slotted grille
            if 0.66 < ax and 0.6 < y < 0.66:
                return 6  # cream pinstripe
            return 0 if y < 0.6 else 1
    # Windscreen frame (open, no glass).
    if 0.5 < z < 0.56 and ax < 0.62 and 0.98 < y < 1.3:
        if ax > 0.55 or y > 1.24:
            return 4
    # Exposed gauge pod on the cowl.
    if 0.38 < z < 0.5 and ax < 0.18 and 0.98 < y < 1.08:
        return 10 if ax > 0.06 else 8
    # Skid plate.
    if -1.2 < z < 1.5 and ax < 0.5 and 0.32 < y <= 0.4:
        return 5
    return None


# ---------------------------------------------------------------- V03
# Open kart: short pointed nose, side pods with round number boards, exposed
# finned rear engine and one short exhaust, low roll hoop.
POCKET = dict(
    name='pocketrocket',
    asset='vehicle_pocket_rocket_body',
    size=(28, 18, 46),
    palette=['#2F7F7C', '#419E9B', '#5CB8B2', '#F5E6C8', '#B63832', '#7A8584',
             '#2B2F33', '#BAC1BC', '#263447', '#E8B84D'],
    track=1.32, base=1.7, radius=0.25,
)
DIGIT = ['111', '001', '111', '001', '111']  # a "3" on the number boards


def pocket_rocket(x, y, z):
    ax = abs(x)
    # Floor pan.
    if -1.2 < z < 1.2 and ax < 0.42 and 0.1 < y < 0.2:
        return 6
    # Pointed nose cone.
    if 0.5 < z < 1.42:
        t = (z - 0.5) / 0.92
        half = 0.42 * (1 - t) + 0.1
        top = 0.44 - 0.2 * t
        if ax < half and 0.18 < y < top:
            if top - y < 0.06:
                return 2
            if z > 1.34:
                return 4  # red nose tip
            return 1
    # Front bumper bar.
    if 1.36 < z < 1.44 and ax < 0.5 and 0.16 < y < 0.24:
        return 7
    # Side pods with round number boards.
    if -0.75 < z < 0.42 and 0.3 < ax < 0.53 and 0.18 < y < 0.5:
        r = hypot(z + 0.17, y - 0.34)
        if ax > 0.49 and r < 0.155:
            gz = round((z + 0.17) / CELL + 1)  # glyph column 0..2 (mirrored per side)
            gy = round((0.34 - y) / CELL + 2)  # glyph row 0..4
            col = gz if x < 0 else 2 - gz
            if 0 <= gy < 5 and 0 <= col < 3 and DIGIT[gy][col] == '1':
                return 4
            return 3
        if y > 0.45:
            return 2
        return 0 if y < 0.28 else 1
    # Cockpit tub sides between pods and nose.
    if -0.3 < z < 0.55 and 0.24 < ax < 0.32 and 0.18 < y < 0.42:
        return 1
    # Seat and backrest.
    if -0.66 < z < -0.24 and ax < 0.24 and 0.18 < y < 0.32:
        return 8
    if -0.7 < z < -0.56 and ax < 0.24 and 0.18 < y < 0.72:
        return 8
    # Low roll hoop behind the seat.
    hoop = [((0.25, 0.3, -0.74), (0.22, 0.9, -0.74)), ((-0.25, 0.3, -0.74), (-0.22, 0.9, -0.74)),
            ((-0.22, 0.9, -0.74), (0.22, 0.9, -0.74))]
    if any(tube((x, y, z), a, b, 0.045) for a, b in hoop):
        return 6
    # Finned air-cooled engine block out back.
    if -1.32 < z < -0.8 and ax < 0.3 and 0.2 < y < 0.66:
        if y > 0.6:
            return 9 if ax < 0.18 else 7  # intake cap
        if ax > 0.22:
            return 7 if int(y * 16) % 2 else 6  # cooling fins
        return 5
    # Single short exhaust stub.
    if tube((x, y, z), (0.18, 0.5, -1.0), (0.3, 0.56, -1.44), 0.05):
        return 7
    # Rear bumper bar.
    if -1.42 < z < -1.34 and ax < 0.55 and 0.16 < y < 0.26:
        return 7
    return None


# ---------------------------------------------------------------- export
def sculpt(spec, shape):
    sx, sy, sz = spec['size']
    voxels = {}
    for i in range(sx):
        for j in range(sy):
            for k in range(sz):
                x = (i + 0.5 - sx / 2) * CELL
                y = (j + 0.5) * CELL
                z = (k + 0.5 - sz / 2) * CELL
                c = shape(x, y, z)
                if c is not None:
                    voxels[i, j, k] = c
    return voxels


def merge_quads(voxels, size):
    sx, _, sz = size
    quads = []
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        for sign in (-1, 1):
            planes = {}
            for p, c in voxels.items():
                n = list(p)
                n[axis] += sign
                if tuple(n) not in voxels:
                    planes.setdefault(p[axis] + int(sign > 0), {})[p[u], p[v]] = c
            for layer, cells in planes.items():
                while cells:
                    a, b = min(cells)
                    c = cells[a, b]
                    w = h = 1
                    while cells.get((a + w, b)) == c:
                        w += 1
                    while all(cells.get((a + i, b + h)) == c for i in range(w)):
                        h += 1
                    for i in range(w):
                        for j in range(h):
                            del cells[a + i, b + j]
                    corners = []
                    for du, dv in [(0, 0), (w, 0), (w, h), (0, h)]:
                        p = [0, 0, 0]
                        p[axis] = layer
                        p[u] = a + du
                        p[v] = b + dv
                        corners.append([(p[0] - sx / 2) * CELL, p[1] * CELL, (p[2] - sz / 2) * CELL])
                    quads.append([c, corners if sign > 0 else corners[::-1]])
    return quads


def atlas(voxels, spec, path):
    sx, sy, sz = spec['size']
    cols = 6
    img = Image.new('RGBA', ((sx + 4) * cols, (sz + 4) * ((sy + cols - 1) // cols)))
    rects = []
    for j in range(sy):
        ox, oy = (j % cols) * (sx + 4) + 2, (j // cols) * (sz + 4) + 2
        rects.append(dict(layer=j, page=0, rect=[ox, oy, sx, sz]))
    for (x, y, z), c in voxels.items():
        ox, oy, *_ = rects[y]['rect']
        img.putpixel((ox + x, oy + sz - 1 - z), tuple(bytes.fromhex(spec['palette'][c][1:])) + (255,))
    img.save(path)
    return rects


def srgb_to_linear(c):
    return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92


def write_glb(quads, palette, path, name):
    """Flat-shaded triangles grouped into one primitive per palette colour."""
    groups = {}
    for color, corners in quads:
        a, b, c, _ = corners
        e1 = [b[i] - a[i] for i in range(3)]
        e2 = [c[i] - a[i] for i in range(3)]
        n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
        length = hypot(*n) or 1
        n = [v / length for v in n]
        g = groups.setdefault(color, dict(pos=[], nrm=[], idx=[]))
        base = len(g['pos'])
        g['pos'].extend(corners)
        g['nrm'].extend([n] * 4)
        g['idx'].extend([base, base + 1, base + 2, base, base + 2, base + 3])
    binary = bytearray()
    views, accessors, primitives, materials = [], [], [], []

    def add_view(data, target):
        while len(binary) % 4:
            binary.append(0)
        views.append(dict(buffer=0, byteOffset=len(binary), byteLength=len(data), target=target))
        binary.extend(data)
        return len(views) - 1

    for color in sorted(groups):
        g = groups[color]
        pos = struct.pack(f'<{len(g["pos"]) * 3}f', *[v for p in g['pos'] for v in p])
        nrm = struct.pack(f'<{len(g["nrm"]) * 3}f', *[v for p in g['nrm'] for v in p])
        idx = struct.pack(f'<{len(g["idx"])}I', *g['idx'])
        lo = [min(p[i] for p in g['pos']) for i in range(3)]
        hi = [max(p[i] for p in g['pos']) for i in range(3)]
        accessors.append(dict(bufferView=add_view(pos, 34962), componentType=5126, count=len(g['pos']),
                              type='VEC3', min=lo, max=hi))
        accessors.append(dict(bufferView=add_view(nrm, 34962), componentType=5126, count=len(g['nrm']),
                              type='VEC3'))
        accessors.append(dict(bufferView=add_view(idx, 34963), componentType=5125, count=len(g['idx']),
                              type='SCALAR'))
        rgb = [srgb_to_linear(v / 255) for v in bytes.fromhex(palette[color][1:])]
        materials.append(dict(name=palette[color], pbrMetallicRoughness=dict(
            baseColorFactor=rgb + [1], metallicFactor=0, roughnessFactor=0.85)))
        primitives.append(dict(attributes=dict(POSITION=len(accessors) - 3, NORMAL=len(accessors) - 2),
                               indices=len(accessors) - 1, material=len(materials) - 1))
    while len(binary) % 4:
        binary.append(0)
    doc = dict(asset=dict(version='2.0', generator='pixel-motor-mayhem voxel_cars.py'), scene=0,
               scenes=[dict(nodes=[0])], nodes=[dict(name=name, mesh=0)],
               meshes=[dict(name=name, primitives=primitives)], materials=materials,
               accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(binary))])
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(binary)
    out = struct.pack('<III', 0x46546C67, 2, total)
    out += struct.pack('<II', len(js), 0x4E4F534A) + js
    out += struct.pack('<II', len(binary), 0x004E4942) + bytes(binary)
    path.write_bytes(out)


def build(spec, shape):
    voxels = sculpt(spec, shape)
    quads = merge_quads(voxels, spec['size'])
    name = spec['name']
    rects = atlas(voxels, spec, OUT / f'{name}-stack.png')
    sx, sy, sz = spec['size']
    half_track, half_base, r = spec['track'] / 2, spec['base'] / 2, spec['radius']
    asset = dict(
        schemaVersion=1, assetId=spec['asset'], unit='m',
        axis=dict(up='+Y', forward='+Z', sliceOrder='bottom_to_top', imageRowDirection='-Z'),
        voxelSize=CELL, sliceSize=[sx, sz], layerCount=sy,
        gridOrigin=[-sx / 2 * CELL, 0, -sz / 2 * CELL], pivot=[0, 0, 0],
        atlas=dict(pages=[f'{name}-stack.png'], padding=2, layout='explicit_rects'), slices=rects,
        palette=spec['palette'], paintable=spec['palette'][:3], quads=quads, mesh=f'{name}.glb',
        sockets={f'wheel_{a}{b}': [x, r, zz] for a, zz in [('F', half_base), ('R', -half_base)]
                 for b, x in [('L', half_track), ('R', -half_track)]},
        bounds=dict(min=[min(p[a] for _, q in quads for p in q) for a in range(3)],
                    max=[max(p[a] for _, q in quads for p in q) for a in range(3)]),
    )
    (OUT / f'{name}.json').write_text(json.dumps(asset, separators=(',', ':')))
    write_glb(quads, spec['palette'], OUT / f'{name}.glb', spec['asset'])
    b = asset['bounds']
    dims = [round(b['max'][i] - b['min'][i], 2) for i in range(3)]
    print(f'{name}: {len(voxels)} cells, {len(quads)} quads, body {dims[0]} x {dims[1]} x {dims[2]} m')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    # V02 is now built at 1/32 m by tools/voxel_hd.py; mud_hound() stays as
    # the 1/16 m reference.
    build(POCKET, pocket_rocket)
