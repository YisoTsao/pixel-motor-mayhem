"""Shared Blender toolkit for the 3D course kits (ENVIRONMENT_ASSET_SPEC.md).

Imported by tools/blender_pinewood.py, blender_harbor.py and
blender_caldera.py. Provides the Part mesh builder (faces tagged with an
atlas tile, two UV maps), low-poly vegetation and rock generators, ridged
mountains, the three guardrail kinds, the atlas preview material, GLB export
with a per-asset report, the contact sheet render and the .blend save.

UV convention (shared with src/world/atlas.ts):
  UVMap  tiling coordinates in tiles (1 tile = 4 m at 16 texels/m), planar
         per face: u runs horizontally, v runs up the face. Stored as -up in
         Blender so the glTF v flip turns it into +up.
  Tile   (column, row) of the atlas cell, constant per face. Row is stored
         raw; glTF exports it as 1 - row.
Units: metres, origin at the ground contact point (base centre) unless noted.

Low poly rule (2026-12-06): vegetation is built from a few large facets
(6-7 sided tiers, 20-face crowns) so at 640 x 360 every facet reads as a
clean pixel cluster with one cel band, instead of many tiny faces that turn
into noise. A pine is ~40-60 triangles (was 350-680), its far LOD ~12.

Watertight rule (third version): every asset is built from closed solids.
Part.finish() welds the vertices, turns each shell outward and counts open
and flipped edges; run() writes both counts per asset to <site>-kit.json
and fails the build if any asset has a hole. Leaves, fronds and banners are
thin closed blades (Part.blade), never single planes.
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
import pixel_atlas as atlas_mod  # noqa: E402

DENSITY = atlas_mod.TEXELS_PER_METRE / atlas_mod.TILE  # tiles per metre
COL = None


# ---------------------------------------------------------------- atlas
def write_atlas():
    rgba, meta = atlas_mod.build()
    size = rgba.shape[0]
    img = bpy.data.images.new('pixel-atlas', size, size, alpha=True)
    # Blender images are stored bottom row first.
    img.pixels.foreach_set((np.flipud(rgba).astype(np.float32) / 255.0).ravel())
    out = ROOT / 'public/assets/pixel-atlas.png'
    img.filepath_raw = str(out)
    img.file_format = 'PNG'
    img.save()
    img.colorspace_settings.name = 'sRGB'
    (ROOT / 'public/assets/pixel-atlas.json').write_text(json.dumps(meta, indent=1))
    return img, meta


# ---------------------------------------------------------------- mesh builder
WELD = 1e-4
# Watertight report per asset: open edges (holes) and edges whose two faces
# disagree on winding (a face turned inside out), filled by Part.finish().
CHECK = {}


class Part:
    """Collects faces with a tile name each, then becomes one object.

    Every asset is a set of closed solids: finish() welds coincident
    vertices, orients each connected shell outward (positive volume) and
    counts open and flipped edges, so a hole or an inside-out face shows up
    in the build report instead of on screen. Decals (windows, doors,
    signs) are the only single-sided faces; they sit 3 cm proud of a wall
    and keep the winding they were built with.
    """

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.tile_layer = self.bm.faces.layers.int.new('tile')
        self.decal_layer = self.bm.faces.layers.int.new('decal')

    def face(self, points, tile, decal=False):
        verts = [self.bm.verts.new(Vector(p)) for p in points]
        f = self.bm.faces.new(verts)
        f[self.tile_layer] = atlas_mod.TILES.index(tile)
        f[self.decal_layer] = 1 if decal else 0
        return f

    def poly_strip(self, ring_a, ring_b, tile, closed=True):
        n = len(ring_a)
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            self.face([ring_a[i], ring_a[j], ring_b[j], ring_b[i]], tile)

    def prism(self, ring_a, ring_b, tile, cap_a=None, cap_b=None):
        """Closed solid between two rings of equal length."""
        self.poly_strip(ring_a, ring_b, tile)
        self.face(list(reversed(ring_a)), cap_a or tile)
        self.face(ring_b, cap_b or tile)

    def hexa(self, top, bottom, tile_top, tile_rest):
        """Closed six-sided slab from a top quad and the bottom quad below it."""
        self.face(top, tile_top)
        self.face(list(reversed(bottom)), tile_rest)
        for i in range(4):
            j = (i + 1) % 4
            self.face([bottom[i], bottom[j], top[j], top[i]], tile_rest)

    def sheet(self, pts, tile, thick=0.12, under=None):
        """Closed thin slab from a planar polygon (awnings, lean-to roofs,
        roof panels): `tile` on the face the polygon winds toward."""
        pts = [Vector(q) for q in pts]
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
        self.prism([q - n * thick for q in pts], pts, under or tile, under or tile, tile)

    def box(self, cx, cy, cz, sx, sy, sz, tile, top=None, rot=0.0):
        """Axis box centred at (cx, cy) with its base at cz, rotated about Z."""
        hx, hy = sx / 2, sy / 2
        c, s = math.cos(rot), math.sin(rot)

        def p(x, y, z):
            return (cx + x * c - y * s, cy + x * s + y * c, cz + z)

        b = [p(-hx, -hy, 0), p(hx, -hy, 0), p(hx, hy, 0), p(-hx, hy, 0)]
        t = [p(-hx, -hy, sz), p(hx, -hy, sz), p(hx, hy, sz), p(-hx, hy, sz)]
        self.face(list(reversed(b)), tile)
        self.face(t, top or tile)
        for i in range(4):
            j = (i + 1) % 4
            self.face([b[i], b[j], t[j], t[i]], tile)

    def beam(self, a, b, w, h, tile):
        """Square-section beam between two points (any direction)."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        up = side.cross(d).normalized()
        corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ra = [a + side * (sx * w / 2) + up * (sy * h / 2) for sx, sy in corners]
        rb = [b + side * (sx * w / 2) + up * (sy * h / 2) for sx, sy in corners]
        self.prism(ra, rb, tile)

    def limb(self, a, b, r0, r1, sides, tile, cap_tile=None):
        """Tapered round limb (trunk, branch, post) between two points."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        up = side.cross(d).normalized()
        ra, rb = [], []
        for i in range(sides):
            t = 2 * math.pi * i / sides
            o = side * math.cos(t) + up * math.sin(t)
            ra.append(a + o * r0)
            rb.append(b + o * max(r1, 0.0))
        self.prism(ra, rb, tile, cap_tile, cap_tile)

    def cylinder(self, cx, cy, z0, z1, r0, r1, n, tile, cap=True, jitter=0.0, seed=0, cap_tile=None):
        """Vertical tapered cylinder, always closed (`cap` kept for callers)."""
        ra, rb = [], []
        for i in range(n):
            a = 2 * math.pi * i / n
            k = 1 + (noise.noise(Vector((i * 0.7, seed, 0.3))) * jitter if jitter else 0)
            ra.append((cx + math.cos(a) * r0 * k, cy + math.sin(a) * r0 * k, z0))
            rb.append((cx + math.cos(a) * r1 * k, cy + math.sin(a) * r1 * k, z1))
        self.prism(ra, rb, tile, cap_tile, cap_tile)

    def blade(self, spine, widths, thick, tile, under=None, twist=0.0):
        """Closed leaf, frond or banner: a flat solid along `spine` whose
        width (and thickness, in proportion) follows `widths`; zero width
        ends in a point. The top face takes `tile`, the underside `under`."""
        spine = [Vector(p) for p in spine]
        wmax = max(widths) or 1
        rows = []
        n = len(spine)
        for i, c in enumerate(spine):
            d = (spine[min(n - 1, i + 1)] - spine[max(0, i - 1)]).normalized()
            side = d.cross(Vector((0, 0, 1)))
            if side.length < 1e-4:
                side = Vector((1, 0, 0))
            side.normalize()
            nrm = side.cross(d).normalized()
            if twist:
                a = twist * i / max(1, n - 1)
                side, nrm = side * math.cos(a) + nrm * math.sin(a), nrm * math.cos(a) - side * math.sin(a)
            w = widths[i] / 2
            t = thick * widths[i] / wmax / 2
            rows.append([c - side * w + nrm * t, c + side * w + nrm * t, c + side * w - nrm * t, c - side * w - nrm * t])
        tiles = [tile, tile, under or tile, tile]
        for a, b in zip(rows, rows[1:]):
            for k in range(4):
                self.face([a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]], tiles[k])
        self.face(list(reversed(rows[0])), tile)
        self.face(rows[-1], tile)

    def gable(self, cx, cy, z, sx, sy, rise, over, roof, wall, rot=0.0, thick=0.25):
        """Gable roof along local X: two closed roof slabs with eaves
        overhang over a closed attic prism (the gable end walls)."""
        c, s = math.cos(rot), math.sin(rot)

        def p(x, y, zz):
            return (cx + x * c - y * s, cy + x * s + y * c, z + zz)

        hx, hy = sx / 2 + over, sy / 2 + over
        slope = (rise + 0.1) / hy
        for side in (-1, 1):
            top = [p(-hx, side * hy, -0.1), p(hx, side * hy, -0.1), p(hx, 0, rise), p(-hx, 0, rise)]
            bottom = [p(-hx, side * hy, -0.1 - thick), p(hx, side * hy, -0.1 - thick),
                      p(hx, 0, rise - thick), p(-hx, 0, rise - thick)]
            self.hexa(top, bottom, roof, wall)
        # Attic: closed prism under the slabs, set back from the eaves; its
        # top follows the slab underside so no slit runs under the roof.
        ey = sy / 2
        under = -0.1 - thick + (hy - ey) * slope
        prof = [(-ey, 0), (ey, 0)]
        if under > 0.05:
            prof.append((ey, under))
        prof.append((0, rise - thick))
        if under > 0.05:
            prof.append((-ey, under))
        self.prism([p(-sx / 2, y, zz) for y, zz in prof], [p(sx / 2, y, zz) for y, zz in prof], wall)

    def decal(self, center, normal, w, h, tile, lift=0.03):
        """Flat quad (window, door, sign) on a wall facing `normal`."""
        n = Vector(normal).normalized()
        side = Vector((0, 0, 1)).cross(n).normalized()
        up = n.cross(side).normalized()
        c = Vector(center) + n * lift
        pts = [c - side * w / 2 - up * h / 2, c + side * w / 2 - up * h / 2,
               c + side * w / 2 + up * h / 2, c - side * w / 2 + up * h / 2]
        self.face(pts, tile, decal=True)

    def panel(self, center, normal, w, h, tile, back='steel', depth=0.12):
        """Free-standing sign board: decal-like tile once across the front,
        on a closed board (any side visible)."""
        n = Vector(normal).normalized()
        side = Vector((0, 0, 1)).cross(n).normalized()
        up = n.cross(side).normalized()
        c = Vector(center)
        q = [c - side * w / 2 - up * h / 2, c + side * w / 2 - up * h / 2,
             c + side * w / 2 + up * h / 2, c - side * w / 2 + up * h / 2]
        self.prism([v - n * depth for v in q], q, back)
        self.decal(c, n, w * 0.98, h * 0.98, tile, lift=0.02)
        self.decal(c - n * depth, -n, w * 0.98, h * 0.98, tile, lift=0.02)

    def _orient(self, solid):
        """Recalculate normals and turn every shell outward (positive volume)."""
        bm = self.bm
        bmesh.ops.recalc_face_normals(bm, faces=solid)
        seen = set()
        for f0 in solid:
            if f0.index in seen:
                continue
            shell, stack = [], [f0]
            seen.add(f0.index)
            while stack:
                f = stack.pop()
                shell.append(f)
                for e in f.edges:
                    for g in e.link_faces:
                        if g.index not in seen and not g[self.decal_layer]:
                            seen.add(g.index)
                            stack.append(g)
            vol = 0.0
            for f in shell:
                vs = [v.co for v in f.verts]
                for k in range(1, len(vs) - 1):
                    vol += vs[0].dot(vs[k].cross(vs[k + 1]))
            if vol < 0:
                for f in shell:
                    f.normal_flip()

    def _check(self):
        open_edges = flipped = 0
        for e in self.bm.edges:
            faces = [f for f in e.link_faces if not f[self.decal_layer]]
            if not faces:
                continue
            if len(faces) == 1:
                open_edges += 1
            elif len(faces) == 2:
                la = next(lp for lp in e.link_loops if lp.face == faces[0])
                lb = next(lp for lp in e.link_loops if lp.face == faces[1])
                if la.vert == lb.vert:
                    flipped += 1
        return open_edges, flipped

    def finish(self, collection=None):
        collection = collection or COL
        bm = self.bm
        tl, dl = self.tile_layer, self.decal_layer
        solid_verts = list({v for f in bm.faces if not f[dl] for v in f.verts})
        bmesh.ops.remove_doubles(bm, verts=solid_verts, dist=WELD)
        bm.faces.ensure_lookup_table()
        bm.faces.index_update()
        solid = [f for f in bm.faces if not f[dl]]
        self._orient(solid)
        CHECK[self.name] = self._check()
        uv = bm.loops.layers.uv.new('UVMap')
        tile_uv = bm.loops.layers.uv.new('Tile')
        for f in bm.faces:
            col, row = atlas_mod.tile_cell(atlas_mod.TILES[f[tl]])
            n = f.normal
            if abs(n.z) > 0.97:
                t = Vector((1, 0, 0))
            else:
                t = Vector((0, 0, 1)).cross(n).normalized()
            b = n.cross(t).normalized()
            if f[dl]:
                # Fit the tile once across the face.
                us = [l.vert.co.dot(t) for l in f.loops]
                vs = [l.vert.co.dot(b) for l in f.loops]
                u0, u1, v0, v1 = min(us), max(us), min(vs), max(vs)
                for l in f.loops:
                    u = (l.vert.co.dot(t) - u0) / max(1e-4, u1 - u0) * 0.998 + 0.001
                    v = (l.vert.co.dot(b) - v0) / max(1e-4, v1 - v0) * 0.998 + 0.001
                    l[uv].uv = (u, -v)
                    l[tile_uv].uv = (col, row)
                continue
            for l in f.loops:
                p = l.vert.co
                l[uv].uv = (p.dot(t) * DENSITY, -p.dot(b) * DENSITY)
                l[tile_uv].uv = (col, row)
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        for poly in me.polygons:
            poly.use_smooth = False
        ob = bpy.data.objects.new(self.name, me)
        collection.objects.link(ob)
        return ob


def jag(v, amount, seed):
    return v * (1 + noise.noise(Vector((v.x * 0.9 + seed, v.y * 0.9, v.z * 0.4))) * amount)


# ---------------------------------------------------------------- shapes
def lumpy(p, center, radius, tile, seed, squash=0.75, detail=2, amount=0.28, flat=True, tile_top=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1.0)
    for v in bm.verts:
        d = v.co.copy()
        k = 1 + noise.noise(d * 1.3 + Vector((seed, seed * 0.5, 0))) * amount
        k += noise.noise(d * 3.1 + Vector((seed * 2, 0, seed))) * amount * 0.35
        v.co = Vector((d.x * radius * k, d.y * radius * k, d.z * radius * k * squash))
        if flat and v.co.z < -radius * 0.15:
            v.co.z = -radius * 0.15
        v.co += Vector(center)
    for f in bm.faces:
        pts = [v.co.copy() for v in f.verts]
        t = tile
        if tile_top and f.normal.z > 0.55:
            t = tile_top
        p.face(pts, t)
    bm.free()


def bipyramid(p, center, radius, height, sides, tile, seed, under=None):
    """Faceted diamond crown: a ring of `sides` points between two apexes."""
    rng = np.random.default_rng(seed)
    c = Vector(center)
    rot = rng.random() * math.pi
    ring = [c + Vector((math.cos(rot + 2 * math.pi * i / sides) * radius * (0.85 + 0.3 * rng.random()),
                        math.sin(rot + 2 * math.pi * i / sides) * radius * (0.85 + 0.3 * rng.random()),
                        (rng.random() - 0.5) * height * 0.15)) for i in range(sides)]
    top, bottom = c + Vector((0, 0, height * 0.62)), c - Vector((0, 0, height * 0.38))
    for i in range(sides):
        j = (i + 1) % sides
        p.face([ring[i], ring[j], top], tile)
        p.face([ring[j], ring[i], bottom], under or tile)


# ---------------------------------------------------------------- tree species
# Every species is a closed low-poly solid with its own silhouette, trunk
# and crown tile (ENVIRONMENT_ASSET_SPEC.md §0, §9). `lod` builds the far
# version (<name>_lod) with fewer facets and the same outline.
def _name(name, lod):
    return name + ('_lod' if lod else '')


def pine(name, height, tiers, width, trunk, seed, snow=False, light=False, lod=False, tile='foliage',
         tile_light='foliage2'):
    """Stacked faceted cones: 7-sided tiers with a flat underside and a
    5-sided trunk. `lod` keeps the silhouette with two 5-sided tiers."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    trunk_h = height * 0.2
    p.cylinder(0, 0, -0.3, trunk_h + 0.5, trunk * 1.1, trunk * 0.75, 4 if lod else 5, 'bark')
    sides = 5 if lod else 7
    count = 2 if lod else tiers
    z = trunk_h
    span = height - trunk_h
    for t in range(count):
        f = t / max(1, count - 1)
        r = width * (1 - 0.62 * f) * (0.92 + 0.16 * rng.random())
        h = span / count * (1.9 if lod else 1.7)
        rot = rng.random() * 2 * math.pi
        skirt = []
        for i in range(sides):
            a = rot + 2 * math.pi * i / sides
            rr = r * (0.88 + 0.24 * rng.random())
            skirt.append(Vector((math.cos(a) * rr, math.sin(a) * rr, z - h * 0.08 * rng.random())))
        apex = Vector((0, 0, z + h))
        side_tile = tile_light if light or t == count - 1 else tile
        for i in range(sides):
            j = (i + 1) % sides
            if snow and not lod:
                ma, mb = skirt[i].lerp(apex, 0.5), skirt[j].lerp(apex, 0.5)
                p.face([skirt[i], skirt[j], mb, ma], side_tile)
                p.face([ma, mb, apex], 'snow')
            else:
                p.face([skirt[i], skirt[j], apex], 'snow' if snow and lod else side_tile)
        p.face(list(reversed(skirt)), tile)
        z += span / count * (0.74 if not lod else 0.8)
    return p.finish()


def spruce(name, height, width, seed, lod=False):
    """Slender blue spruce: many narrow 8-sided tiers whose skirts droop
    (a lower outer ring), so the outline is a ragged spire."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    p.cylinder(0, 0, -0.3, height * 0.18, 0.32, 0.24, 4 if lod else 5, 'bark')
    tiers = 3 if lod else 6
    sides = 5 if lod else 8
    z = height * 0.12
    for t in range(tiers):
        f = t / max(1, tiers - 1)
        r = width * (1 - 0.8 * f)
        h = (height - z) * (0.5 if t < tiers - 1 else 1.0)
        rot = rng.random() * 2 * math.pi
        outer = [Vector((math.cos(rot + 2 * math.pi * i / sides) * r, math.sin(rot + 2 * math.pi * i / sides) * r,
                         z - 0.35 * r * (0.6 + 0.4 * rng.random()))) for i in range(sides)]
        inner = [Vector((v.x * 0.55, v.y * 0.55, z + 0.2)) for v in outer]
        apex = Vector((0, 0, z + h))
        for i in range(sides):
            j = (i + 1) % sides
            p.face([outer[i], outer[j], apex], 'needle_blue')
            p.face([outer[j], outer[i], inner[i], inner[j]], 'needle_blue')
        p.face(list(reversed(inner)), 'needle_blue')
        z += (height - height * 0.12) / (tiers + 0.6)
    return p.finish()


def broadleaf(name, height, crown, seed, blobs=1, trunk=0.35, tile='leaf', squash=0.85, lod=False, bark='bark',
              branches=0):
    """Deciduous tree: a 5-sided trunk, optional limbs and one to three
    20-face crowns."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    base = height - crown * squash * 1.6
    p.cylinder(0, 0, -0.3, base + crown * 0.3, trunk * 1.2, trunk * 0.8, 4 if lod else 5, bark)
    if not lod:
        for k in range(branches):
            a = 2 * math.pi * k / branches + rng.random()
            p.limb((0, 0, base * 0.7), (math.cos(a) * crown * 0.6, math.sin(a) * crown * 0.6, base + crown * 0.25),
                   trunk * 0.5, trunk * 0.3, 4, bark)
    for b in range(1 if lod else blobs):
        a = rng.random() * 2 * math.pi
        off = 0 if b == 0 else crown * 0.55
        cx, cy = math.cos(a) * off, math.sin(a) * off
        r = crown * (1 if b == 0 else 0.7)
        lumpy(p, (cx, cy, base + r * squash * (0.9 if b == 0 else 0.6)), r, tile, seed + b, squash=squash,
              detail=1, amount=0.18, flat=False)
    return p.finish()


def birch(name, height, seed, lod=False):
    """Birch: a slim leaning white trunk and three small stacked crowns."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    lean = Vector((0.5 + rng.random() * 0.4, 0.2, 0))
    top = Vector((0, 0, height * 0.9)) + lean
    p.limb((0, 0, -0.3), top, 0.24, 0.12, 4 if lod else 6, 'birch_bark')
    for k in range(1 if lod else 3):
        t = 0.55 + 0.17 * k if not lod else 0.72
        c = Vector((0, 0, height * t)) + lean * t + Vector(((rng.random() - 0.5) * 1.2, (rng.random() - 0.5) * 1.2, 0))
        r = height * (0.2 - 0.04 * k) if not lod else height * 0.22
        lumpy(p, c, r, 'leaf', seed + k, squash=1.25, detail=1, amount=0.16, flat=False)
    return p.finish()


def maple(name, height, crown, seed, lod=False):
    """Autumn maple: straight trunk, two stacked faceted diamonds in orange."""
    p = Part(_name(name, lod))
    base = height - crown * 1.9
    p.cylinder(0, 0, -0.3, base + crown * 0.5, 0.42, 0.3, 4 if lod else 6, 'bark')
    bipyramid(p, (0, 0, base + crown * 0.55), crown, crown * 1.3, 5 if lod else 7, 'leaf_autumn', seed)
    if not lod:
        bipyramid(p, (0.3, -0.2, base + crown * 1.35), crown * 0.72, crown * 1.0, 6, 'leaf_autumn', seed + 1)
    return p.finish()


def cherry(name, seed, lod=False):
    """Cherry in blossom: a short V-forked trunk under a wide, flat canopy
    of four pink lobes."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    p.cylinder(0, 0, -0.3, 1.8, 0.38, 0.3, 4 if lod else 6, 'bark')
    for k in range(2):
        a = math.pi * k + 0.4
        p.limb((0, 0, 1.6), (math.cos(a) * 2.2, math.sin(a) * 2.2, 4.2), 0.26, 0.16, 4 if lod else 5, 'bark')
    lobes = [(0, 0, 4.9, 2.9)] + ([] if lod else [(math.cos(a) * 2.4, math.sin(a) * 2.4, 4.5, 2.0)
                                                   for a in (0.4, 0.4 + 2.1, 0.4 + 4.2)])
    for k, (x, y, z, r) in enumerate(lobes):
        lumpy(p, (x, y, z), r * (1.2 if lod else 1), 'blossom', seed + k, squash=0.55, detail=1, amount=0.2,
              flat=False)
    return p.finish()


def cypress(name, height, width, seed, lod=False):
    """Tall Mediterranean cypress: a single elongated 20-face spindle."""
    p = Part(_name(name, lod))
    p.cylinder(0, 0, -0.3, 1.2, 0.3, 0.25, 4 if lod else 5, 'bark')
    lumpy(p, (0, 0, height * 0.52), width, 'foliage', seed, squash=height / width / 2.0 * 0.95, detail=1,
          amount=0.12, flat=False)
    return p.finish()


def stone_pine(name, height, seed, lod=False):
    """Umbrella (stone) pine: a tall bare, slightly bent trunk with two
    limbs carrying one wide flat canopy."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    bend = Vector((1.2, 0.4, 0))
    mid = Vector((0, 0, height * 0.5)) + bend * 0.6
    top = Vector((0, 0, height * 0.78)) + bend
    p.limb((0, 0, -0.3), mid, 0.4, 0.33, 4 if lod else 6, 'bark')
    p.limb(mid, top, 0.33, 0.24, 4 if lod else 6, 'bark')
    if not lod:
        for a in (0.5, 3.4):
            p.limb(mid + Vector((0, 0, 1.0)), top + Vector((math.cos(a) * 2.6, math.sin(a) * 2.6, 0.2)), 0.2, 0.14, 4,
                   'bark')
    lumpy(p, top + Vector((0, 0, 0.9)), height * 0.42, 'foliage', seed, squash=0.3, detail=1, amount=0.14,
          flat=False)
    return p.finish()


def olive(name, seed, lod=False):
    """Olive: two twisted grey-brown trunks and a low, wide crown of small
    silver-green lobes."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    for k in range(1 if lod else 2):
        a = math.pi * k + 0.3
        knee = Vector((math.cos(a) * 0.5, math.sin(a) * 0.5, 1.1))
        top = Vector((math.cos(a) * 1.1, math.sin(a) * 0.9, 2.6))
        p.limb((math.cos(a) * 0.2, math.sin(a) * 0.2, -0.3), knee, 0.36, 0.3, 4 if lod else 5, 'bark')
        p.limb(knee, top, 0.3, 0.2, 4 if lod else 5, 'bark')
    lobes = 2 if lod else 5
    for k in range(lobes):
        a = 2 * math.pi * k / lobes + rng.random() * 0.5
        d = 0 if k == 0 else 1.7
        lumpy(p, (math.cos(a) * d, math.sin(a) * d, 3.4 + rng.random() * 0.4), 1.8 if k == 0 else 1.3,
              'olive', seed + k, squash=0.6, detail=1, amount=0.2, flat=False)
    return p.finish()


def palm(name, height, lean, fronds, seed, lod=False):
    """Coconut palm: a curved ringed trunk, drooping closed fronds and
    coconuts."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    segs = 3 if lod else 5
    sides = 4 if lod else 5
    rings = []
    for k in range(segs + 1):
        t = k / segs
        cx = lean * height * t * t
        z = height * t
        r = 0.32 - 0.1 * t
        rings.append([Vector((cx + math.cos(2 * math.pi * i / sides) * r, math.sin(2 * math.pi * i / sides) * r, z))
                      for i in range(sides)])
    for a, b in zip(rings, rings[1:]):
        p.poly_strip(a, b, 'palm_bark')
    p.face(list(reversed(rings[0])), 'palm_bark')
    p.face(rings[-1], 'palm_bark')
    top = Vector((lean * height, 0, height))
    count = 4 if lod else fronds
    for i in range(count):
        a = 2 * math.pi * i / count + rng.random() * 0.4
        d = Vector((math.cos(a), math.sin(a), 0))
        length = 3.6 + rng.random() * 0.8
        droop = 1.4 + rng.random() * 0.6
        if lod:
            spine = [top, top + d * length * 0.5 + Vector((0, 0, 0.4)), top + d * length - Vector((0, 0, droop))]
            widths = [0.2, 1.1, 0]
        else:
            spine = [top, top + d * length * 0.3 + Vector((0, 0, 0.55)), top + d * length * 0.62 + Vector((0, 0, 0.25)),
                     top + d * length - Vector((0, 0, droop))]
            widths = [0.2, 1.0, 0.8, 0]
        p.blade(spine, widths, 0.1, 'palm_leaf')
    if not lod:
        for k in range(3):
            a = 2 * math.pi * k / 3
            p.box(top.x + math.cos(a) * 0.3, math.sin(a) * 0.3, height - 0.7, 0.35, 0.35, 0.35, 'palm_bark')
    return p.finish()


def royal_palm(name, height, seed, lod=False):
    """Royal palm: a straight smooth pale trunk, a green crownshaft and a
    shuttlecock of long arching fronds."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    sides = 4 if lod else 6
    p.cylinder(0, 0, -0.3, height * 0.45, 0.45, 0.34, sides, 'concrete')
    p.cylinder(0, 0, height * 0.45, height * 0.78, 0.34, 0.3, sides, 'concrete')
    p.cylinder(0, 0, height * 0.78, height * 0.92, 0.32, 0.26, sides, 'jungle')
    top = Vector((0, 0, height * 0.92))
    count = 5 if lod else 9
    for i in range(count):
        a = 2 * math.pi * i / count + rng.random() * 0.3
        d = Vector((math.cos(a), math.sin(a), 0))
        up = 1.6 if i % 2 else 0.9
        L = 4.2 + rng.random()
        spine = [top, top + d * L * 0.35 + Vector((0, 0, up + 0.8)), top + d * L - Vector((0, 0, 0.6))]
        p.blade(spine, [0.15, 0.8, 0], 0.08, 'palm_leaf')
    return p.finish()


def fan_palm(name, height, seed, lod=False):
    """Fan palm: straight ringed trunk, a skirt of dry fronds under the
    crown and round fan leaves on stalks."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    p.cylinder(0, 0, -0.3, height * 0.86, 0.4, 0.34, 4 if lod else 6, 'palm_bark')
    p.cylinder(0, 0, height * 0.72, height * 0.9, 0.95, 0.4, 5 if lod else 7, 'thatch')
    top = Vector((0, 0, height * 0.9))
    count = 5 if lod else 11
    for i in range(count):
        a = 2 * math.pi * i / count + rng.random() * 0.3
        tilt = 0.3 + rng.random() * 0.9
        d = Vector((math.cos(a) * math.cos(tilt), math.sin(a) * math.cos(tilt), math.sin(tilt)))
        stalk = top + d * 1.4
        if lod:
            p.blade([top, stalk + d * 1.2, stalk + d * 2.5], [0.15, 1.8, 0], 0.1, 'palm_leaf')
        else:
            p.blade([top, stalk, stalk + d * 1.9, stalk + d * 2.5], [0.15, 0.25, 2.2, 0], 0.1, 'palm_leaf')
    return p.finish()


def banana(name, seed, lod=False):
    """Banana plant: a clump of three soft stems and broad paddle leaves
    that arch up and droop at the tip."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    stems = 1 if lod else 3
    tops = []
    for k in range(stems):
        a = 2 * math.pi * k / 3
        base = Vector((math.cos(a) * 0.5, math.sin(a) * 0.5, -0.2)) if k else Vector((0, 0, -0.2))
        top = base + Vector((0, 0, 2.6 + rng.random() * 1.2 if k else 3.4))
        p.limb(base, top, 0.26, 0.2, 4 if lod else 5, 'bamboo')
        tops.append(top)
    for k, top in enumerate(tops):
        count = 4 if lod else 4
        for i in range(count):
            a = 2 * math.pi * i / count + k + rng.random() * 0.3
            d = Vector((math.cos(a), math.sin(a), 0))
            spine = [top, top + d * 0.9 + Vector((0, 0, 0.9)), top + d * 2.0 + Vector((0, 0, 0.8)),
                     top + d * 2.8 - Vector((0, 0, 0.1))]
            p.blade(spine, [0.15, 0.9, 0.9, 0], 0.08, 'leaf', 'jungle2')
    return p.finish()


def kapok(name, height, seed, lod=False):
    """Rainforest giant: a tall trunk on plank buttresses with two flat
    tiers of dark canopy."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    p.cylinder(0, 0, -0.3, height * 0.97, 0.75, 0.32, 5 if lod else 7, 'bark')
    if not lod:
        for k in range(4):
            a = 2 * math.pi * k / 4 + 0.3
            d = Vector((math.cos(a), math.sin(a), 0))
            s = Vector((-d.y, d.x, 0)) * 0.12
            foot, top_in, base_in = d * 2.6 + Vector((0, 0, -0.3)), d * 0.5 + Vector((0, 0, 3.2)), d * 0.5 + Vector(
                (0, 0, -0.3))
            p.prism([base_in - s, foot - s, top_in - s], [base_in + s, foot + s, top_in + s], 'bark')
    for k, (z, r) in enumerate(((0.72, 0.5), (0.95, 0.34))[:1 if lod else 2]):
        lumpy(p, (0, 0, height * z), height * r * (0.5 if k == 0 else 0.5), 'leaf_dark', seed + k, squash=0.32,
              detail=1, amount=0.22, flat=False)
    return p.finish()


def mango(name, seed, lod=False):
    """Mango: a short thick trunk under one dense dome down to head height."""
    p = Part(_name(name, lod))
    p.cylinder(0, 0, -0.3, 4.8, 0.5, 0.36, 4 if lod else 6, 'bark')
    lumpy(p, (0, 0, 4.6), 3.6, 'leaf_dark', seed, squash=0.78, detail=1, amount=0.14, flat=True)
    if not lod:
        lumpy(p, (1.2, 0.6, 6.2), 2.0, 'jungle', seed + 1, squash=0.8, detail=1, amount=0.18, flat=False)
    return p.finish()


def tree_fern(name, height, seed, lod=False):
    """Tree fern: a thin shaggy trunk and a crown of long arching fronds."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    top = Vector((0.4, 0, height))
    p.limb((0, 0, -0.3), top, 0.26, 0.2, 4 if lod else 6, 'palm_bark')
    count = 5 if lod else 10
    for i in range(count):
        a = 2 * math.pi * i / count + rng.random() * 0.3
        d = Vector((math.cos(a), math.sin(a), 0))
        L = 2.6 + rng.random() * 0.6
        spine = [top, top + d * L * 0.4 + Vector((0, 0, 0.9)), top + d * L * 0.8 + Vector((0, 0, 0.5)),
                 top + d * L - Vector((0, 0, 0.3))]
        p.blade(spine, [0.1, 0.55, 0.45, 0], 0.06, 'foliage2', 'foliage')
    return p.finish()


def bamboo(name, seed, lod=False):
    """Bamboo clump: segmented culms of different heights, each topped by a
    tuft of narrow leaves."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    count = 3 if lod else 7
    for k in range(count):
        a = 2 * math.pi * k / count + rng.random()
        r = 0 if k == 0 else 0.5 + rng.random() * 0.5
        base = Vector((math.cos(a) * r, math.sin(a) * r, -0.3))
        top = base + Vector((math.cos(a) * 0.9, math.sin(a) * 0.9, 6.5 + rng.random() * 3.5))
        p.limb(base, top, 0.14, 0.1, 4 if lod else 5, 'bamboo')
        for i in range(2 if lod else 3):
            b = a + 2 * math.pi * i / 3
            d = Vector((math.cos(b), math.sin(b), 0))
            spine = [top - Vector((0, 0, 0.6)), top + d * 0.8 + Vector((0, 0, 0.1)), top + d * 1.7 - Vector((0, 0, 0.5))]
            p.blade(spine, [0.06, 0.4, 0], 0.05, 'jungle', 'jungle2')
    return p.finish()


def flame_tree(name, seed, lod=False):
    """Flame tree: a short trunk splitting into three limbs under a broad
    flat umbrella of scarlet blossom."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    p.cylinder(0, 0, -0.3, 2.2, 0.5, 0.4, 4 if lod else 6, 'bark')
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        p.limb((0, 0, 2.0), (math.cos(a) * 3.0, math.sin(a) * 3.0, 4.6), 0.3, 0.18, 4 if lod else 5, 'bark')
    lumpy(p, (0, 0, 5.2), 5.2, 'flame', seed, squash=0.32, detail=1, amount=0.18, flat=True)
    if not lod:
        lumpy(p, (0.8, -0.6, 6.3), 2.6, 'jungle', seed + 1, squash=0.45, detail=1, amount=0.2, flat=False)
    return p.finish()


def frangipani(name, seed, lod=False):
    """Frangipani: a candelabra of grey forking branches, each tip a small
    tuft of dark leaves with pale flowers."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    p.limb((0, 0, -0.3), (0, 0, 1.6), 0.3, 0.26, 4 if lod else 5, 'concrete')
    tips = []
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.2
        mid = Vector((math.cos(a) * 1.2, math.sin(a) * 1.2, 3.0))
        p.limb((0, 0, 1.5), mid, 0.22, 0.18, 4, 'concrete')
        for s in ((-0.5, 0.5) if not lod else (0,)):
            tip = mid + Vector((math.cos(a + s) * 1.0, math.sin(a + s) * 1.0, 1.2))
            p.limb(mid, tip, 0.17, 0.13, 4, 'concrete')
            tips.append(tip)
    for k, tip in enumerate(tips):
        lumpy(p, tip + Vector((0, 0, 0.3)), 0.9, 'leaf_dark', seed + k, squash=0.7, detail=1, amount=0.2,
              flat=False)
        if not lod:
            p.box(tip.x, tip.y, tip.z + 0.85, 0.35, 0.35, 0.22, 'sail')
    return p.finish()


def pandanus(name, seed, lod=False):
    """Screw pine: stilt roots, a leaning trunk that forks twice and spiky
    rosettes of strap leaves at the branch tips."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    hub = Vector((0, 0, 1.4))
    for k in range(3 if lod else 5):
        a = 2 * math.pi * k / (3 if lod else 5)
        p.limb(hub - Vector((0, 0, 0.2)), (math.cos(a) * 1.2, math.sin(a) * 1.2, -0.3), 0.1, 0.08, 4, 'palm_bark')
    top = Vector((0.8, 0, 4.2))
    p.limb(hub - Vector((0, 0, 0.4)), top, 0.28, 0.22, 4 if lod else 5, 'palm_bark')
    for k in range(2 if lod else 3):
        a = 2 * math.pi * k / 3 + 0.4
        tip = top + Vector((math.cos(a) * 1.8, math.sin(a) * 1.8, 1.6))
        p.limb(top, tip, 0.18, 0.14, 4, 'palm_bark')
        for i in range(4 if lod else 7):
            b = 2 * math.pi * i / (4 if lod else 7) + rng.random() * 0.4
            up = 0.6 + rng.random() * 0.8
            d = Vector((math.cos(b) * math.cos(up), math.sin(b) * math.cos(up), math.sin(up)))
            p.blade([tip, tip + d * 0.9, tip + d * 1.9 - Vector((0, 0, 0.25))], [0.12, 0.3, 0], 0.05, 'palm_leaf')
    return p.finish()


def dead_tree(name, height, seed, lod=False):
    """Charred tree from the ash slopes: a black trunk and bare forking
    branches, no leaves."""
    p = Part(_name(name, lod))
    rng = np.random.default_rng(seed)
    top = Vector((0.3, 0.2, height))
    p.limb((0, 0, -0.3), top, 0.38, 0.12, 4 if lod else 5, 'obsidian')
    for k in range(3 if lod else 5):
        t = 0.45 + 0.1 * k
        a = 2 * math.pi * k / 5 * 2.3 + rng.random()
        start = Vector((0, 0, -0.3)).lerp(top, t)
        end = start + Vector((math.cos(a) * 2.2, math.sin(a) * 2.2, 1.6 + rng.random()))
        p.limb(start, end, 0.16, 0.05, 4, 'obsidian')
        if not lod:
            mid = start.lerp(end, 0.6)
            p.limb(mid, mid + Vector((math.cos(a + 0.8) * 1.0, math.sin(a + 0.8) * 1.0, 1.0)), 0.08, 0.03, 4,
                   'obsidian')
    return p.finish()


def shrub_lowpoly(name, blobs, seed, tile='shrub', size=1.0, squash=0.75, flowers=None):
    """Bush from one to four 20-face lumps; `flowers` adds a few tile dots."""
    p = Part(name)
    rng = np.random.default_rng(seed)
    for b in range(blobs):
        a = 2 * math.pi * b / max(1, blobs) + rng.random()
        off = 0 if b == 0 else size * 0.7
        r = size * (1 if b == 0 else 0.7)
        lumpy(p, (math.cos(a) * off, math.sin(a) * off, r * squash * 0.6), r, tile, seed + b, squash=squash, detail=1,
              amount=0.2)
    if flowers:
        for k in range(5):
            a = 2 * math.pi * k / 5 + rng.random()
            p.box(math.cos(a) * size * 0.6, math.sin(a) * size * 0.6, size * squash * 1.05, 0.25, 0.25, 0.2, flowers)
    return p.finish()


def fern(name, leaves, length, seed, tile='foliage2', under='foliage'):
    """Ground fern: closed arching blades from one root."""
    p = Part(name)
    for i in range(leaves):
        a = 2 * math.pi * i / leaves + seed * 0.3
        d = Vector((math.cos(a), math.sin(a), 0))
        base = Vector((0, 0, 0.1))
        p.blade([base, base + d * length * 0.5 + Vector((0, 0, 0.5)), base + d * length + Vector((0, 0, 0.15))],
                [0.1, 0.6, 0], 0.06, tile, under)
    return p.finish()


def rock(name, size, seed, squash, tile='rock', top=None, spire=False, slab=False, slab_tile='cliff', slab_top='rock',
         detail=1):
    """Faceted boulder (20 faces at detail 1), spire or slab."""
    p = Part(name)
    if spire:
        lumpy(p, (0, 0, size * 0.6), size * 0.55, tile, seed, squash=2.0, amount=0.35, tile_top=top, detail=detail)
    elif slab:
        lumpy(p, (0, 0, size * 0.25), size, slab_tile, seed, squash=0.35, amount=0.22, tile_top=slab_top, detail=detail)
    else:
        lumpy(p, (0, 0, size * squash * 0.55), size, tile, seed, squash=squash, amount=0.36, tile_top=top, detail=detail)
    return p.finish()


def basalt_columns(name, count, height, seed, tile='basalt', top='basalt_top'):
    """Cluster of hexagonal basalt columns of varied height."""
    p = Part(name)
    rng = np.random.default_rng(seed)
    for k in range(count):
        a = 2 * math.pi * k / count + rng.random()
        d = 0 if k == 0 else 0.9 + rng.random() * 0.5
        h = height * (0.5 + rng.random() * 0.6) * (1.2 if k == 0 else 1)
        cx, cy = math.cos(a) * d, math.sin(a) * d
        ring_b = [(cx + math.cos(2 * math.pi * i / 6) * 0.55, cy + math.sin(2 * math.pi * i / 6) * 0.55, -0.4) for i in range(6)]
        ring_t = [(x, y, h) for x, y, _ in ring_b]
        p.prism(ring_b, ring_t, tile, tile, top)
    return p.finish()


def crystals(name, count, height, seed):
    """Cluster of glowing-red crystal spikes (hexagonal, pointed)."""
    p = Part(name)
    rng = np.random.default_rng(seed)
    for k in range(count):
        a = 2 * math.pi * k / count + rng.random()
        d = 0 if k == 0 else 0.5 + rng.random() * 0.4
        h = height * (0.5 + rng.random() * 0.5) * (1.3 if k == 0 else 1)
        tilt = Vector((math.cos(a), math.sin(a), 0)) * (0 if k == 0 else 0.35 * h)
        base = Vector((math.cos(a) * d, math.sin(a) * d, -0.2))
        r = 0.32 * (1.3 if k == 0 else 1)
        ring = [base + Vector((math.cos(2 * math.pi * i / 6) * r, math.sin(2 * math.pi * i / 6) * r, 0)) for i in range(6)]
        shoulder = [v + Vector((0, 0, h * 0.75)) + tilt * 0.75 for v in ring]
        tip = base + Vector((0, 0, h)) + tilt
        p.poly_strip(ring, shoulder, 'crystal')
        for i in range(6):
            p.face([shoulder[i], shoulder[(i + 1) % 6], tip], 'crystal')
        p.face(list(reversed(ring)), 'crystal')
    return p.finish()


SPECIES = {
    # name: (builder, kwargs) — the shared tree catalogue (§9 of the asset spec)
    'tree_pine': (pine, dict(height=11, tiers=3, width=4.2, trunk=0.4, seed=54)),
    'tree_spruce': (spruce, dict(height=13, width=2.6, seed=201)),
    'tree_oak': (broadleaf, dict(height=9.5, crown=3.4, seed=202, blobs=3, trunk=0.5, branches=2)),
    'tree_birch': (birch, dict(height=10, seed=203)),
    'tree_maple': (maple, dict(height=9, crown=2.8, seed=204)),
    'tree_cherry': (cherry, dict(seed=205)),
    'tree_cypress': (cypress, dict(height=12, width=1.6, seed=53)),
    'tree_stonepine': (stone_pine, dict(height=11, seed=206)),
    'tree_olive': (olive, dict(seed=207)),
    'palm_coconut': (palm, dict(height=9.5, lean=0.22, fronds=8, seed=91)),
    'palm_royal': (royal_palm, dict(height=13, seed=208)),
    'palm_fan': (fan_palm, dict(height=7.5, seed=209)),
    'tree_banana': (banana, dict(seed=210)),
    'tree_kapok': (kapok, dict(height=17, seed=211)),
    'tree_mango': (mango, dict(seed=212)),
    'tree_fern': (tree_fern, dict(height=4.5, seed=213)),
    'tree_bamboo': (bamboo, dict(seed=214)),
    'tree_flame': (flame_tree, dict(seed=215)),
    'tree_frangipani': (frangipani, dict(seed=216)),
    'tree_pandanus': (pandanus, dict(seed=217)),
    'tree_dead': (dead_tree, dict(height=7, seed=218)),
}


def species(*names):
    """Builds the named species from SPECIES with their far LODs."""
    objs = []
    for name in names:
        fn, kw = SPECIES[name]
        objs.append(fn(name, **kw))
        objs.append(fn(name, lod=True, **kw))
    return objs


# ---------------------------------------------------------------- mountains
def ridged(p, octaves=4):
    """Ridged fractal in 0..~0.94: sharp crests, soft valleys."""
    s, a, f = 0.0, 0.5, 1.0
    for _ in range(octaves):
        s += a * (1 - abs(noise.noise(p * f)))
        a *= 0.5
        f *= 2.1
    return s


def mountain(name, radius, height, seed, ridge=0.0, snow_line=0.7, sharp=1.4, res=28, tiles=None):
    """Displaced polar grid: natural silhouette, faceted, tiles by slope and
    height (snow cap, rock faces, forest-floor apron)."""
    tl = {'snow': 'snow', 'rock': 'rock', 'cliff': 'cliff', 'low': 'grass2', 'mid': 'moss'}
    tl.update(tiles or {})
    p = Part(name)
    rings = res
    seg = res * 2
    grid = []
    for r in range(rings + 1):
        f = r / rings
        row = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            x, y = math.cos(a) * radius * f, math.sin(a) * radius * f * (1 - ridge * 0.45)
            d = Vector((x / radius * 2.2 + seed, y / radius * 2.2, seed * 0.3))
            prof = (1 - f) ** sharp
            if ridge:
                prof = max(prof, max(0.0, 1 - abs(y) / (radius * 0.5)) ** 1.6 * (1 - f * 0.6) * ridge)
            gully = 1 + 0.12 * math.sin(a * 9 + noise.noise(d) * 3)
            hgt = height * prof * (0.5 + 0.75 * ridged(d)) * gully + 0.1 * height * noise.noise(d * 3.0) * prof
            if r == rings:
                hgt = -6
            row.append(Vector((x, y, max(-6, hgt))))
        grid.append(row)
    top = Vector((0, 0, height * (1 + 0.28 * noise.noise(Vector((seed, 0, seed * 0.3))))))
    for s in range(seg):
        a, b = grid[1][s], grid[1][(s + 1) % seg]
        p.face([top, a, b][::-1], tl['snow'] if top.z > height * snow_line else tl['rock'])
    for r in range(1, rings):
        for s in range(seg):
            t = (s + 1) % seg
            q = [grid[r][s], grid[r + 1][s], grid[r + 1][t], grid[r][t]]
            q = q[::-1]
            zc = sum(v.z for v in q) / 4
            nrm = (q[1] - q[0]).cross(q[2] - q[0]).normalized()
            nrm = nrm if nrm.z >= 0 else -nrm
            if zc > height * snow_line and nrm.z > 0.35:
                tile = tl['snow']
            elif nrm.z < 0.72:
                tile = tl['cliff'] if zc > height * 0.25 else tl['rock']
            elif zc < height * 0.3:
                tile = tl['low']
            else:
                tile = tl['mid']
            p.face(q, tile)
    # Closed underside (the outer ring sits below the terrain).
    p.face(list(reversed(grid[rings])), tl['rock'])
    return p.finish()


# ---------------------------------------------------------------- guardrails
def rails():
    out = []
    # Steel W-beam: post (origin at its foot) and a 1 m beam along +X.
    p = Part('rail_steel_post')
    p.box(0, 0, -0.3, 0.16, 0.16, 1.1, 'steel')
    out.append(p.finish())
    p = Part('rail_steel_beam')
    p.box(0.5, 0, 0.5, 1.0, 0.12, 0.34, 'steel')
    p.box(0.5, 0.0, 0.8, 1.0, 0.13, 0.07, 'kerb')
    out.append(p.finish())
    # Wooden ranch rail (village and forest).
    p = Part('rail_wood_post')
    p.cylinder(0, 0, -0.3, 1.15, 0.13, 0.11, 6, 'logs')
    out.append(p.finish())
    p = Part('rail_wood_beam')
    for z in (0.45, 0.85):
        p.box(0.5, 0, z, 1.0, 0.1, 0.2, 'planks')
    out.append(p.finish())
    # Concrete jersey barrier (bridge and tunnel), 1 m along +X.
    p = Part('rail_concrete_beam')
    prof = [(-0.3, 0), (-0.28, 0.08), (-0.12, 0.3), (-0.08, 0.81), (0.08, 0.81), (0.12, 0.3), (0.28, 0.08), (0.3, 0)]
    for i in range(len(prof) - 1):
        (y0, z0), (y1, z1) = prof[i], prof[i + 1]
        p.face([(0, y0, z0), (1, y0, z0), (1, y1, z1), (0, y1, z1)], 'concrete')
    p.face([(0, prof[-1][0], 0), (1, prof[-1][0], 0), (1, prof[0][0], 0), (0, prof[0][0], 0)], 'concrete')
    p.face([(0, y, z) for y, z in prof], 'concrete')
    p.face([(1, y, z) for y, z in reversed(prof)], 'concrete')
    p.face([(0.01, -0.13, 0.62), (0.99, -0.13, 0.62), (0.99, -0.11, 0.72), (0.01, -0.11, 0.72)], 'hazard', decal=True)
    p.face([(0.99, 0.13, 0.62), (0.01, 0.13, 0.62), (0.01, 0.11, 0.72), (0.99, 0.11, 0.72)], 'hazard', decal=True)
    out.append(p.finish())
    p = Part('rail_concrete_post')  # an end block so all three kinds share the API
    p.box(0, 0, 0, 0.62, 0.62, 0.86, 'concrete')
    out.append(p.finish())
    return out


# ---------------------------------------------------------------- material, export, sheet
def atlas_material(img):
    """Blender preview of the runtime sampling: fract(UVMap) inside the
    atlas cell named by the Tile UV. Exported as a plain material named
    PX_Atlas; the game swaps in its own shader (src/world/atlas.ts)."""
    mat = bpy.data.materials.new('PX_Atlas')
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1.0
    uv0 = nodes.new('ShaderNodeUVMap')
    uv0.uv_map = 'UVMap'
    uv1 = nodes.new('ShaderNodeUVMap')
    uv1.uv_map = 'Tile'
    s0 = nodes.new('ShaderNodeSeparateXYZ')
    s1 = nodes.new('ShaderNodeSeparateXYZ')
    links.new(uv0.outputs['UV'], s0.inputs[0])
    links.new(uv1.outputs['UV'], s1.inputs[0])

    def math_node(op, a, b=None, value=None):
        n = nodes.new('ShaderNodeMath')
        n.operation = op
        links.new(a, n.inputs[0])
        if b is not None:
            links.new(b, n.inputs[1])
        elif value is not None:
            n.inputs[1].default_value = value
        return n.outputs[0]

    S, C, P, T = atlas_mod.SIZE, atlas_mod.CELL, atlas_mod.PAD, atlas_mod.TILE
    fx = math_node('FRACT', s0.outputs['X'])
    fy = math_node('FRACT', s0.outputs['Y'])
    # u = (col*C + P + fx*T) / S
    u = math_node('DIVIDE', math_node('ADD', math_node('MULTIPLY', s1.outputs['X'], value=C),
                                      math_node('ADD', math_node('MULTIPLY', fx, value=T), value=P)), value=S)
    # row px from top = row*C + P + fy*T ; v = 1 - px/S
    py = math_node('ADD', math_node('MULTIPLY', s1.outputs['Y'], value=C),
                   math_node('ADD', math_node('MULTIPLY', fy, value=T), value=P))
    v = math_node('SUBTRACT', math_node('DIVIDE', py, value=S), value=1.0)
    v = math_node('MULTIPLY', v, value=-1.0)
    comb = nodes.new('ShaderNodeCombineXYZ')
    links.new(u, comb.inputs[0])
    links.new(v, comb.inputs[1])
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = img
    tex.interpolation = 'Closest'
    links.new(comb.outputs[0], tex.inputs['Vector'])
    links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def tree_sheet(objs, site):
    """Close-up of every tree species (kit-trees.png) and of its far LOD
    (kit-trees-lod.png) from a low camera looking slightly up, so crown
    undersides and the backs of fronds are on screen against a magenta
    sky: a hole would show magenta through the foliage."""
    trees = [o for o in objs if o.name.startswith(('tree', 'palm', 'pine')) and not o.name.endswith('_lod')]
    if not trees:
        return
    lods = {o.name[:-4]: o for o in objs if o.name.endswith('_lod')}
    gap = 11.0
    width = (len(trees) - 1) * gap
    sc = bpy.context.scene
    cam = bpy.data.objects.new('tree_cam', bpy.data.cameras.new('tree_cam'))
    sc.collection.objects.link(cam)
    cam.data.lens = 30
    cam.location = (width / 2, -width * 0.9 - 14, 2.0)
    cam.rotation_euler = (math.radians(93), 0, 0)
    sun = bpy.data.objects.new('tree_sun', bpy.data.lights.new('tree_sun', 'SUN'))
    sun.data.energy = 3.4
    sun.rotation_euler = (math.radians(50), math.radians(-15), math.radians(-35))
    sc.collection.objects.link(sun)
    world = bpy.data.worlds.new('tree_sky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.95, 0.3, 0.75, 1)
    sc.world = world
    sc.camera = cam
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items}
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x = 2400
    sc.render.resolution_y = 900
    sc.view_settings.view_transform = 'Standard'
    for suffix, pick in (('', lambda o: o), ('-lod', lambda o: lods.get(o.name))):
        for o in objs:
            o.hide_render = True
        for k, o in enumerate(trees):
            t = pick(o)
            if t is None:
                continue
            t.hide_render = False
            t.location = (k * gap, 0, 0)
            t.rotation_euler = (0, 0, 0.6)
        out = ROOT / f'screenshots/{site}/kit-trees{suffix}.png'
        out.parent.mkdir(parents=True, exist_ok=True)
        sc.render.filepath = str(out)
        bpy.ops.render.render(write_still=True)
    for o in objs:
        o.hide_render = False
        o.location = (0, 0, 0)
        o.rotation_euler = (0, 0, 0)
    bpy.data.objects.remove(cam)
    bpy.data.objects.remove(sun)


def contact_sheet(objs, site, large_names=('mountain', 'bridge', 'tunnel', 'island', 'ship', 'crane', 'fort', 'plume', 'ferris', 'factory', 'temple')):
    """Lay the props out in rows and render one orthographic sheet."""
    small = [o for o in objs if not o.name.startswith(large_names) and not o.name.endswith('_lod')]
    x = 0.0
    row_y = 0.0
    rows = [[], []]
    for o in small:
        (rows[0] if o.name.startswith(('pine', 'tree', 'palm', 'shrub', 'fern', 'rock', 'basalt', 'rail')) else rows[1]).append(o)
    for r, items in enumerate(rows):
        x = 0.0
        for o in items:
            w = max(v.co.x for v in o.data.vertices) - min(v.co.x for v in o.data.vertices)
            o.location = (x + w / 2 - min(v.co.x for v in o.data.vertices) - w / 2, r * 40.0, 0)
            x += w + 2.0
    width = max(sum(max(v.co.x for v in o.data.vertices) - min(v.co.x for v in o.data.vertices) + 2 for o in items)
                for items in rows)
    for o in objs:
        if o not in small:
            o.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=1, location=(width / 2, 20, -0.05))
    ground = bpy.context.object
    ground.scale = (width + 20, 120, 1)
    g = bpy.data.materials.new('ground')
    g.use_nodes = True
    g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.16, 0.3, 0.12, 1)
    ground.data.materials.append(g)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.4
    sun.rotation_euler = (math.radians(50), math.radians(-15), math.radians(-35))
    bpy.context.scene.collection.objects.link(sun)
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.45, 0.66, 0.85, 1)
    bpy.context.scene.world = world
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = width * 1.04
    bpy.context.scene.collection.objects.link(cam)
    cam.location = (width / 2, -105, 75)
    cam.rotation_euler = (math.radians(60), 0, 0)
    sc = bpy.context.scene
    sc.camera = cam
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items}
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x = 2400
    sc.render.resolution_y = 1100
    sc.view_settings.view_transform = 'Standard'
    out = ROOT / f'screenshots/{site}/kit-sheet.png'
    out.parent.mkdir(parents=True, exist_ok=True)
    sc.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    # Second sheet: mountains, bridge and portal at their own scale.
    for o in objs:
        o.hide_render = o in small
    big = [o for o in objs if o not in small]
    x = 0.0
    for o in big:
        lo = min(v.co.x for v in o.data.vertices)
        hi = max(v.co.x for v in o.data.vertices)
        o.location = (x - lo, 200, 0)
        x += hi - lo + 40
    for o in small:
        o.hide_render = True
    tp = next((o for o in big if o.name.startswith('tunnel_portal')), None)
    if tp:
        tp.scale = (3, 3, 3)
    ground.location = (x / 2, 200, -6)
    ground.scale = (x + 200, 900, 1)
    cam.data.ortho_scale = x * 1.02
    cam.location = (x / 2, 200 - 700, 520)
    sc.render.filepath = str(ROOT / f'screenshots/{site}/kit-sheet-large.png')
    bpy.ops.render.render(write_still=True)
    if tp:
        tp.scale = (1, 1, 1)
    for o in objs:
        o.hide_render = False
        o.location = (0, 0, 0)
    ground.hide_render = True
    bpy.data.objects.remove(ground)


# ---------------------------------------------------------------- run
def run(site, build_all):
    """Builds the kit for `site`, exports public/assets/<site>-kit.glb and
    .json, renders screenshots/<site>/kit-sheet*.png and saves the .blend."""
    global COL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    COL = bpy.data.collections.new(site + 'Kit')
    bpy.context.scene.collection.children.link(COL)
    img, meta = write_atlas()
    objs = build_all()
    # Environment Art V7: factory assets replace the mapped kit assets
    # (art/environment/factory/assets.json "sites"); old ones become _lod.
    import env_factory
    objs = env_factory.apply(site, objs)
    mat = atlas_material(img)
    report = {}
    for ob in objs:
        ob.data.materials.append(mat)
        me = ob.data
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        lo = [min(v.co[i] for v in me.vertices) for i in range(3)]
        hi = [max(v.co[i] for v in me.vertices) for i in range(3)]
        assert len(me.uv_layers) == 2, ob.name + ' needs UVMap and Tile'
        # Report in game axes (Y up): Blender (x, y, z) -> (x, z, -y).
        open_edges, flipped = CHECK.get(ob.name, (0, 0))
        report[ob.name] = {
            'tris': tris,
            'openEdges': open_edges,
            'flippedEdges': flipped,
            'min': [round(lo[0], 2), round(lo[2], 2), round(-hi[1], 2)],
            'max': [round(hi[0], 2), round(hi[2], 2), round(-lo[1], 2)],
        }
    out_dir = ROOT / 'public/assets'
    for ob in bpy.context.scene.objects:
        ob.select_set(ob in objs)
    bpy.ops.export_scene.gltf(
        filepath=str(out_dir / f'{site}-kit.glb'),
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='PLACEHOLDER',
        export_extras=False,
    )
    (out_dir / f'{site}-kit.json').write_text(json.dumps({
        'schemaVersion': 2, 'glb': f'{site}-kit.glb', 'atlas': 'pixel-atlas.json',
        'axis': {'up': '+Y', 'blenderToGame': '(x, y, z) -> (x, z, -y)'},
        'uv': {'UVMap': 'tiling coordinates, 1 tile = 4 m', 'Tile': 'atlas (col, 1 - row)'},
        'assets': report,
    }, indent=1))
    total = sum(r['tris'] for r in report.values())
    holes = {k: (r['openEdges'], r['flippedEdges']) for k, r in report.items() if r['openEdges'] or r['flippedEdges']}
    print('KIT', site, len(objs), 'assets', total, 'tris;', 'watertight' if not holes else 'NOT WATERTIGHT', holes)
    for k, r in report.items():
        print('  ', k.ljust(22), str(r['tris']).rjust(6), 'tris  size', [round(b - a, 1) for a, b in zip(r['min'], r['max'])])
    tree_sheet(objs, site)
    contact_sheet(objs, site)
    assert not holes, 'open or flipped edges: ' + json.dumps(holes)
    (ROOT / 'art/environments').mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / f'art/environments/{site}-kit.blend'))


