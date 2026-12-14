"""Driftfizz V4 garage kit — Blender 5.x background build.

Builds the bright showroom garage of docs/redesign-v4/GARAGE_ENVIRONMENT_SPEC.md
(GAR01–GAR13) from code: tiled floor, teal/white tiled walls with windows, a
gable skylight roof with red rafters, pendant lamps, tool cabinets, workbench
and pegboard, tyre stacks, arcade cabinet, jukebox, trophies, plants, crates,
cones, an oil drum, signs/posters and the lit turntable.

All props are UV-mapped into one pixel atlas (tools/garage_v4/atlas.py), then
joined by material so the whole room draws in a handful of calls:
  GarageLit (lit atlas), GarageFloor (lit, slight gloss), GarageGlow (unlit),
  GarageGlowAdd (additive floor bounce), TurntableLit, TurntableGlow.

Layout is written in three.js space (x right, y up, z towards the camera),
metres, car length ≈ 4.24 m, turntable centre (0, 0, 0.35), deck top y 0.375.

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
    --python-exit-code 1 --python tools/garage_v4/build.py -- [--no-render]
Output: public/assets/garage-v4.glb, public/assets/garage-v4.json,
        art-source/garage-v4/garage-v4.blend, art-source/garage-v4/preview.png
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'art-source', 'garage-v4')
ATLAS_PNG = os.path.join(SRC, 'garage-atlas.png')
ATLAS = json.load(open(os.path.join(SRC, 'garage-atlas.json')))
SIZE = ATLAS['size']
CELLS = ATLAS['cells']
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

bpy.ops.wm.read_factory_settings(use_empty=True)

# --- materials ---------------------------------------------------------------
image = bpy.data.images.load(ATLAS_PNG)
image.pack()


def make_material(name, emissive=False, rough=0.8):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.interpolation = 'Closest'
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = rough
    if emissive:
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 1.0
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    m.blend_method = 'CLIP' if hasattr(m, 'blend_method') else None
    return m


MATS = {
    'GarageLit': make_material('GarageLit'),
    'GarageFloor': make_material('GarageFloor', rough=0.5),
    'GarageGlow': make_material('GarageGlow', emissive=True),
    'GarageGlowAdd': make_material('GarageGlowAdd', emissive=True),
    'TurntableLit': make_material('TurntableLit', rough=0.55),
    'TurntableGlow': make_material('TurntableGlow', emissive=True),
}

# --- helpers -----------------------------------------------------------------
parts = []  # (object, group, prop id)


def V(x, y, z):
    """three.js (x, y-up, z-toward-camera) → Blender (x, y-forward, z-up)."""
    return Vector((x, -z, y))


def cell_uv(name):
    x, y, w, h = CELLS[name]
    i = 0.5
    return ((x + i) / SIZE, 1 - (y + h - i) / SIZE, (x + w - i) / SIZE, 1 - (y + i) / SIZE)


def swatch_uv(name):
    x, y, w, h = CELLS['sw_' + name]
    return ((x + w / 2) / SIZE, 1 - (y + h / 2) / SIZE)


def axis_of(n):
    a = max(range(3), key=lambda k: abs(n[k]))
    return a, (1 if n[a] > 0 else -1)


# three.js face keys → Blender axis/sign
FACE_KEY = {(0, 1): '+x', (0, -1): '-x', (2, 1): '+y', (2, -1): '-y', (1, -1): '+z', (1, 1): '-z'}


def uv_faces(bm, faces, obj_rot, default, mapping, flip_u=False):
    """Assign atlas UVs: each face is classified by its (world) normal; textured
    faces are projected to their own bounds and stretched over the cell."""
    uv = bm.loops.layers.uv.verify()
    rot = obj_rot
    for f in bm.faces:
        n = rot @ f.normal
        a, s = axis_of(n)
        key = FACE_KEY.get((a, s))
        spec = mapping.get(key) if (key and abs(n[a]) > 0.9) else None
        if spec is None:
            u0, v0 = swatch_uv(default) if not default.startswith('@') else (None, None)
            if default.startswith('@'):
                spec = default[1:]
            else:
                for l in f.loops:
                    l[uv].uv = (u0, v0)
                continue
        if spec.startswith('sw:'):
            u0, v0 = swatch_uv(spec[3:])
            for l in f.loops:
                l[uv].uv = (u0, v0)
            continue
        ua, va, us, vs = 0, 2, 1, 1
        w = [rot @ l.vert.co for l in f.loops]
        if a == 2:  # top/bottom: u = x, v = -y(blender) for top
            ua, va = 0, 1
            vs = 1 if s > 0 else -1
        elif a == 0:  # ±x faces: u along -y for +x (right when outside)
            ua, va = 1, 2
            us = 1 if s > 0 else -1
        else:  # ±y(blender) faces
            ua, va = 0, 2
            us = 1 if s < 0 else -1
        us = -us if flip_u else us
        us_vals = [p[ua] * us for p in w]
        vs_vals = [p[va] * vs for p in w]
        umin, umax = min(us_vals), max(us_vals)
        vmin, vmax = min(vs_vals), max(vs_vals)
        cu0, cv0, cu1, cv1 = cell_uv(spec)
        for l, uu, vv in zip(f.loops, us_vals, vs_vals):
            tu = (uu - umin) / max(1e-6, umax - umin)
            tv = (vv - vmin) / max(1e-6, vmax - vmin)
            l[uv].uv = (cu0 + (cu1 - cu0) * tu, cv0 + (cv1 - cv0) * tv)


def finish(bm, name, group, pid, loc, rot_y=0.0, default='white', mapping=None, flip_u=False):
    # Faces are classified in the object's own frame, so a rotated prop keeps
    # its textures on its own front/top.
    rot = Matrix.Identity(3)
    uv_faces(bm, bm.faces, rot, default, mapping or {}, flip_u)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.rotation_euler = (0, 0, rot_y)
    me.materials.append(MATS[group])
    bpy.context.scene.collection.objects.link(ob)
    parts.append((ob, group, pid))
    return ob


def box(pid, x, y, z, w, h, d, default, mapping=None, group='GarageLit', bevel=0.0, rot_y=0.0, flip_u=False):
    """Box centred at three.js (x, y, z) of size (w, h, d)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((w, d, h)), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(w, h, d) * 0.3), segments=2,
                        affect='EDGES', profile=0.5)
    return finish(bm, pid + '_box', group, pid, V(x, y, z), rot_y, default, mapping, flip_u)


def quad(pid, center, right, up, w, h, cell, group='GarageLit', both=False):
    """Flat quad (three.js vectors) mapped to a whole cell."""
    c, r, u = V(*center), V(*right).normalized(), V(*up).normalized()
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.verify()
    pts = [c - r * w / 2 - u * h / 2, c + r * w / 2 - u * h / 2, c + r * w / 2 + u * h / 2, c - r * w / 2 + u * h / 2]
    vs = [bm.verts.new(p) for p in pts]
    faces = [bm.faces.new(vs)]
    if both:
        faces.append(bm.faces.new(list(reversed([bm.verts.new(p) for p in pts]))))
    cu0, cv0, cu1, cv1 = cell_uv(cell) if not cell.startswith('sw:') else (*swatch_uv(cell[3:]), *swatch_uv(cell[3:]))
    corners = [(cu0, cv0), (cu1, cv0), (cu1, cv1), (cu0, cv1)]
    for l, co in zip(faces[0].loops, corners):
        l[uvl].uv = co
    if both:
        for l, co in zip(faces[1].loops, list(reversed(corners))):
            l[uvl].uv = co
    me = bpy.data.meshes.new(pid + '_quad')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(pid + '_quad', me)
    me.materials.append(MATS[group])
    bpy.context.scene.collection.objects.link(ob)
    parts.append((ob, group, pid))
    return ob


def cyl(pid, x, y, z, r1, r2, h, default, segs=24, group='GarageLit', top=None, axis='y', rot_y=0.0, mapping=None):
    """Cylinder/cone centred at (x, y, z) along three.js y (or x / z)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    if axis == 'x':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'))
    elif axis == 'z':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    m = dict(mapping or {})
    if top:
        m['+y'] = top
    return finish(bm, pid + '_cyl', group, pid, V(x, y, z), rot_y, default, m)


def lathe(pid, x, y, z, profile, default, segs=20, group='GarageLit'):
    """Surface of revolution from [(radius, height)] bottom→top."""
    bm = bmesh.new()
    rings = []
    for (r, hgt) in profile:
        ring = []
        for k in range(segs):
            a = 2 * math.pi * k / segs
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), hgt)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(segs):
            a, b = rings[i][k], rings[i][(k + 1) % segs]
            c, d = rings[i + 1][(k + 1) % segs], rings[i + 1][k]
            bm.faces.new((a, b, c, d))
    bm.faces.new(list(reversed(rings[0])))
    if profile[-1][0] > 0.001:
        bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, pid + '_lathe', group, pid, V(x, y, z), 0.0, default)


def torus(pid, x, y, z, R, r, default, segs=20, rsegs=8, upright=False, rot_y=0.0, mapping=None):
    bm = bmesh.new()
    rings = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        ring = []
        for k in range(rsegs):
            b = 2 * math.pi * k / rsegs
            rr = R + r * math.cos(b)
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), r * math.sin(b))))
        rings.append(ring)
    for i in range(segs):
        for k in range(rsegs):
            a = rings[i][k]
            b = rings[(i + 1) % segs][k]
            c = rings[(i + 1) % segs][(k + 1) % rsegs]
            d = rings[i][(k + 1) % rsegs]
            bm.faces.new((a, b, c, d))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if upright:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    return finish(bm, pid + '_torus', 'GarageLit', pid, V(x, y, z), rot_y, default, mapping)


def blob(pid, x, y, z, r, default, subdiv=1, squash=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    bmesh.ops.scale(bm, vec=Vector((1, 1, squash)), verts=bm.verts)
    return finish(bm, pid + '_blob', 'GarageLit', pid, V(x, y, z), 0.0, default)


# =============================================================================
# Room shell
# =============================================================================
XL, XR = -9.0, 9.0
ZB, ZF = -6.3, 9.0
WALL_H = 4.4
RIDGE = 7.0
TEAL_H = 1.4

# GAR01 floor tiles (0.6 m), white / light grey checker.
bm = bmesh.new()
uvl = bm.loops.layers.uv.verify()
T = 0.6
nx = int(round((XR - XL) / T))
nz = int(math.ceil((ZF - ZB) / T))
for i in range(nx):
    for k in range(nz):
        x0, z0 = XL + i * T, ZB + k * T
        x1, z1 = x0 + T, min(ZF, z0 + T)
        vs = [bm.verts.new(V(x0, 0, z1)), bm.verts.new(V(x1, 0, z1)), bm.verts.new(V(x1, 0, z0)), bm.verts.new(V(x0, 0, z0))]
        f = bm.faces.new(vs)
        cell = 'floor_b' if (i + k) % 2 else 'floor_a'
        cu0, cv0, cu1, cv1 = cell_uv(cell)
        frac = (z1 - z0) / T
        for l, co in zip(f.loops, [(cu0, cv0), (cu1, cv0), (cu1, cv0 + (cv1 - cv0) * frac), (cu0, cv0 + (cv1 - cv0) * frac)]):
            l[uvl].uv = co
me = bpy.data.meshes.new('floor')
bm.to_mesh(me)
bm.free()
ob = bpy.data.objects.new('GAR01_floor', me)
me.materials.append(MATS['GarageFloor'])
bpy.context.scene.collection.objects.link(ob)
parts.append((ob, 'GarageFloor', 'GAR01'))


def wall_strip(pid, x0, z0, x1, z1, y0, y1, cell, step=1.0, holes=()):
    """Vertical tiled wall from (x0,z0) to (x1,z1), facing the room's inside
    (left side when walking from p0 to p1). One atlas cell per step × (y1-y0)."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.verify()
    L = math.hypot(x1 - x0, z1 - z0)
    n = max(1, int(round(L / step)))
    rows = max(1, int(round((y1 - y0) / step)))
    cu0, cv0, cu1, cv1 = cell_uv(cell)
    for i in range(n):
        for j in range(rows):
            a, b = i / n, (i + 1) / n
            ya, yb = y0 + (y1 - y0) * j / rows, y0 + (y1 - y0) * (j + 1) / rows
            pa = (x0 + (x1 - x0) * a, z0 + (z1 - z0) * a)
            pb = (x0 + (x1 - x0) * b, z0 + (z1 - z0) * b)
            mid = ((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (ya + yb) / 2)
            if any(h[0] <= mid[0] <= h[1] and h[2] <= mid[1] <= h[3] and h[4] <= mid[2] <= h[5] for h in holes):
                continue
            vs = [bm.verts.new(V(pa[0], ya, pa[1])), bm.verts.new(V(pb[0], ya, pb[1])),
                  bm.verts.new(V(pb[0], yb, pb[1])), bm.verts.new(V(pa[0], yb, pa[1]))]
            f = bm.faces.new(vs)
            for l, co in zip(f.loops, [(cu0, cv0), (cu1, cv0), (cu1, cv1), (cu0, cv1)]):
                l[uvl].uv = co
    me = bpy.data.meshes.new(pid)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(pid, me)
    me.materials.append(MATS['GarageLit'])
    bpy.context.scene.collection.objects.link(ob)
    parts.append((ob, 'GarageLit', 'GAR02'))


# GAR02 walls: teal tile wainscot, red trim, white tile upper.
TRIM = 0.1
LEFT_WINDOWS = [(-3.2, -0.8), (0.6, 3.0)]   # z spans on the left wall
WIN_Y = (1.9, 3.7)
holes_left = [(-9.5, -8.5, z0, z1, WIN_Y[0], WIN_Y[1]) for (z0, z1) in LEFT_WINDOWS]
# back wall (faces +z): walk from left to right
wall_strip('GAR02_back_teal', XL, ZB, XR, ZB, 0, TEAL_H, 'wall_teal', step=0.9)
wall_strip('GAR02_back_white', XL, ZB, XR, ZB, TEAL_H + TRIM, WALL_H, 'wall_white', step=0.97)
# left wall (faces +x): walk from front to back
wall_strip('GAR02_left_teal', XL, ZF, XL, ZB, 0, TEAL_H, 'wall_teal', step=0.9)
wall_strip('GAR02_left_white', XL, ZF, XL, ZB, TEAL_H + TRIM, WALL_H, 'wall_white', step=0.97, holes=holes_left)
# right wall (faces -x): walk from back to front
wall_strip('GAR02_right_teal', XR, ZB, XR, ZF, 0, TEAL_H, 'wall_teal', step=0.9)
wall_strip('GAR02_right_white', XR, ZB, XR, ZF, TEAL_H + TRIM, WALL_H, 'wall_white', step=0.97)
# red trim rails and skirting
box('GAR02', 0, TEAL_H + TRIM / 2, ZB + 0.03, XR - XL, TRIM, 0.08, 'red')
box('GAR02', XL + 0.03, TEAL_H + TRIM / 2, (ZB + ZF) / 2, 0.08, TRIM, ZF - ZB, 'red')
box('GAR02', XR - 0.03, TEAL_H + TRIM / 2, (ZB + ZF) / 2, 0.08, TRIM, ZF - ZB, 'red')
box('GAR02', 0, 0.06, ZB + 0.04, XR - XL, 0.12, 0.08, 'teal_dark')
# back gable (white tile triangle) — fan of strips up to the ridge
bm = bmesh.new()
uvl = bm.loops.layers.uv.verify()
cu0, cv0, cu1, cv1 = cell_uv('wall_white')
steps = 18
for i in range(steps):
    xa = XL + (XR - XL) * i / steps
    xb = XL + (XR - XL) * (i + 1) / steps
    ya = WALL_H + (RIDGE - WALL_H) * (1 - abs(xa) / XR)
    yb = WALL_H + (RIDGE - WALL_H) * (1 - abs(xb) / XR)
    vs = [bm.verts.new(V(xa, WALL_H, ZB)), bm.verts.new(V(xb, WALL_H, ZB)), bm.verts.new(V(xb, yb, ZB)), bm.verts.new(V(xa, ya, ZB))]
    f = bm.faces.new(vs)
    for l, co in zip(f.loops, [(cu0, cv0), (cu1, cv0), (cu1, cv0 + (cv1 - cv0) * min(1, (yb - WALL_H) / 1.0)), (cu0, cv0 + (cv1 - cv0) * min(1, (ya - WALL_H) / 1.0))]):
        l[uvl].uv = co
me = bpy.data.meshes.new('gable')
bm.to_mesh(me)
bm.free()
ob = bpy.data.objects.new('GAR02_gable', me)
me.materials.append(MATS['GarageLit'])
bpy.context.scene.collection.objects.link(ob)
parts.append((ob, 'GarageLit', 'GAR02'))

# Left wall windows: white frame, cross mullions and the bright view.
for (z0, z1) in LEFT_WINDOWS:
    zc, wz = (z0 + z1) / 2, z1 - z0
    yc, hy = (WIN_Y[0] + WIN_Y[1]) / 2, WIN_Y[1] - WIN_Y[0]
    quad('GAR02', (XL + 0.02, yc, zc), (0, 0, -1), (0, 1, 0), wz, hy, 'window_view', group='GarageGlow')
    for (dz, dy, sw, sh) in [(0, hy / 2, wz + 0.16, 0.12), (0, -hy / 2, wz + 0.2, 0.16), (wz / 2, 0, 0.12, hy), (-wz / 2, 0, 0.12, hy), (0, 0, 0.07, hy), (0, 0, wz, 0.07)]:
        box('GAR02', XL + 0.08, yc + dy, zc + dz, 0.12, sh, sw, 'cream', bevel=0.02)
    box('GAR02', XL + 0.16, WIN_Y[0] - 0.1, zc, 0.3, 0.06, wz + 0.3, 'cream', bevel=0.02)

# =============================================================================
# GAR03 roof: gable skylight with red rafters, purlins and glass panes.
# =============================================================================
slope_len = math.hypot(XR, RIDGE - WALL_H)
BAY = 2.0
bays = []
z = ZB
while z < ZF - 0.01:
    bays.append((z, min(ZF, z + BAY)))
    z += BAY


def roof_point(side, t, zz):
    """t = 0 at the eave, 1 at the ridge, side ±1."""
    x = side * XR * (1 - t)
    y = WALL_H + (RIDGE - WALL_H) * t
    return (x, y, zz)


for side in (-1, 1):
    for (za, zb_) in bays:
        # solid cream eave band (t 0..0.28), glass (0.28..0.9), solid near ridge
        for (t0, t1, cell, grp) in [(0.0, 0.3, 'sw:cream_shadow', 'GarageLit'), (0.3, 0.92, 'sky', 'GarageGlow'), (0.92, 1.0, 'sw:cream_shadow', 'GarageLit')]:
            pa = roof_point(side, t0, za)
            pb = roof_point(side, t1, za)
            pc = roof_point(side, t1, zb_)
            pd = roof_point(side, t0, zb_)
            bm = bmesh.new()
            uvl = bm.loops.layers.uv.verify()
            pts = [V(*pa), V(*pd), V(*pc), V(*pb)] if side < 0 else [V(*pa), V(*pb), V(*pc), V(*pd)]
            vs = [bm.verts.new(p) for p in pts]
            f = bm.faces.new(vs)
            if cell.startswith('sw:'):
                u0, v0 = swatch_uv(cell[3:])
                for l in f.loops:
                    l[uvl].uv = (u0, v0)
            else:
                cu0, cv0, cu1, cv1 = cell_uv(cell)
                for l, co in zip(f.loops, [(cu0, cv0), (cu1, cv0), (cu1, cv1), (cu0, cv1)]):
                    l[uvl].uv = co
            # face the room (normal down-inwards)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            nrm = f.normal
            if nrm.z > 0:
                f.normal_flip()
            me = bpy.data.meshes.new('roof')
            bm.to_mesh(me)
            bm.free()
            ob = bpy.data.objects.new('GAR03_roof', me)
            me.materials.append(MATS[grp])
            bpy.context.scene.collection.objects.link(ob)
            parts.append((ob, grp, 'GAR03'))

# rafters (along the slope) at each bay line, purlins along z, ridge, tie beams
ang = math.atan2(RIDGE - WALL_H, XR)
for zz in [b[0] for b in bays] + [ZF]:
    for side in (-1, 1):
        cx = side * XR / 2
        cy = (WALL_H + RIDGE) / 2 - 0.12
        ob = box('GAR03', cx, cy + 0.04, zz, slope_len + 0.2, 0.16, 0.14, 'beam', bevel=0.02)
        ob.rotation_euler = (0, side * ang, 0)
# Tie beams only over the back half: near the camera they would hide the skylight.
for zz in [ZB + 0.15, ZB + 4.0]:
    box('GAR03', 0, WALL_H - 0.05, zz, XR - XL, 0.22, 0.18, 'beam', bevel=0.02)
box('GAR03', 0, RIDGE - 0.12, (ZB + ZF) / 2, 0.26, 0.26, ZF - ZB, 'beam', bevel=0.02)
for side in (-1, 1):
    for t in (0.3, 0.61, 0.92):
        x, y, _ = roof_point(side, t, 0)
        ob = box('GAR03', x, y - 0.1, (ZB + ZF) / 2, 0.12, 0.12, ZF - ZB, 'charcoal')
for side in (-1, 1):
    box('GAR03', side * (XR - 0.1), WALL_H - 0.05, (ZB + ZF) / 2, 0.24, 0.24, ZF - ZB, 'beam', bevel=0.02)

# =============================================================================
# Back wall dressing
# =============================================================================
BW = ZB + 0.02
# GAR13 big checker sign (back wall, left of centre)
quad('GAR13', (-3.0, 3.35, BW + 0.06), (1, 0, 0), (0, 1, 0), 4.0, 1.6, 'sign_garage')
box('GAR13', -3.0, 3.35, BW + 0.02, 3.9, 1.12, 0.05, 'navy')
# posters
quad('GAR13', (0.9, 2.85, BW + 0.04), (1, 0, 0), (0, 1, 0), 1.05, 1.05, 'poster_sunset')
quad('GAR13', (2.25, 2.95, BW + 0.04), (1, 0, 0), (0, 1, 0), 1.05, 1.05, 'poster_df')

# GAR06 pegboard with wrenches, workbench under it
PX = 5.2
box('GAR06', PX, 2.25, BW + 0.04, 2.9, 1.15, 0.05, 'charcoal', mapping={'+z': 'pegboard'})
for i in range(11):
    x = PX - 1.25 + i * 0.25
    long = 0.42 + (i % 3) * 0.08
    col = 'chrome' if i % 4 else 'orange'
    box('GAR06', x, 2.3 - (0.5 - long) / 2, BW + 0.09, 0.05, long, 0.03, col)
    cyl('GAR06', x, 2.3 + long / 2 - 0.02 + 0.03, BW + 0.09, 0.055, 0.055, 0.03, col, segs=10, axis='z')
for i in range(4):
    box('GAR06', PX - 1.0 + i * 0.6, 1.88, BW + 0.12, 0.12, 0.22, 0.08, 'red' if i % 2 else 'stripe', bevel=0.01)
# bench
box('GAR06', PX, 0.92, BW + 0.42, 3.0, 0.08, 0.72, 'wood', mapping={'+y': 'wood', '+z': 'wood'}, bevel=0.02)
for dx in (-1.38, 1.38):
    box('GAR06', PX + dx, 0.45, BW + 0.42, 0.1, 0.9, 0.62, 'red', bevel=0.02)
box('GAR06', PX - 0.6, 0.62, BW + 0.42, 1.3, 0.5, 0.62, 'red', mapping={'+z': 'drawers'}, bevel=0.02)
box('GAR06', PX, 0.12, BW + 0.42, 2.9, 0.06, 0.6, 'red_dark')
# bench clutter: toolbox, vise, lamp, can
box('GAR06', PX + 0.8, 1.1, BW + 0.4, 0.6, 0.26, 0.3, 'red', bevel=0.03)
box('GAR06', PX + 0.8, 1.26, BW + 0.4, 0.3, 0.04, 0.05, 'chrome')
box('GAR06', PX - 0.9, 1.06, BW + 0.45, 0.3, 0.18, 0.2, 'steel', bevel=0.02)
cyl('GAR06', PX + 0.1, 1.07, BW + 0.5, 0.08, 0.08, 0.22, 'gold', segs=12)

# GAR10 trophy shelf above the pegboard
box('GAR10', PX, 3.08, BW + 0.2, 2.9, 0.08, 0.38, 'wood', bevel=0.02)
for dx in (-1.2, 1.2):
    box('GAR10', PX + dx, 2.92, BW + 0.12, 0.06, 0.26, 0.2, 'charcoal')
for (dx, col, s) in [(-0.85, 'brass', 1.0), (-0.1, 'brass', 1.2), (0.65, 'silver', 1.0)]:
    x = PX + dx
    prof = [(0.13 * s, 0), (0.13 * s, 0.06 * s), (0.08 * s, 0.07 * s), (0.04 * s, 0.1 * s), (0.035 * s, 0.2 * s),
            (0.07 * s, 0.24 * s), (0.15 * s, 0.3 * s), (0.17 * s, 0.42 * s), (0.155 * s, 0.44 * s), (0.0, 0.44 * s)]
    lathe('GAR10', x, 3.12, BW + 0.2, prof, col, segs=16)
    for side in (-1, 1):
        torus('GAR10', x + side * 0.17 * s, 3.12 + 0.36 * s, BW + 0.2, 0.06 * s, 0.015 * s, col, segs=10, rsegs=4, upright=True)
    box('GAR10', x, 3.15, BW + 0.2, 0.3 * s, 0.06, 0.3 * s, 'wood_dark')
box('GAR10', PX + 1.15, 3.27, BW + 0.2, 0.42, 0.3, 0.3, 'cream_shadow', bevel=0.02)

# GAR05 red tool cabinets
for (cx, w, h) in [(1.2, 1.1, 1.0), (7.75, 1.2, 1.15)]:
    box('GAR05', cx, h / 2 + 0.08, BW + 0.35, w, h, 0.6, 'red', mapping={'+z': 'drawers'}, bevel=0.03)
    box('GAR05', cx, h + 0.12, BW + 0.35, w + 0.04, 0.06, 0.62, 'charcoal', bevel=0.01)
    for dx in (-w / 2 + 0.1, w / 2 - 0.1):
        cyl('GAR05', cx + dx, 0.05, BW + 0.55, 0.05, 0.05, 0.05, 'rubber', segs=10, axis='x')
    box('GAR05', cx, h + 0.36, BW + 0.33, w * 0.86, 0.42, 0.48, 'red', mapping={'+z': 'drawers'}, bevel=0.03)
    box('GAR05', cx, h + 0.6, BW + 0.33, w * 0.4, 0.04, 0.06, 'chrome')

# GAR11 potted plants
for (x, z, s) in [(2.9, BW + 0.45, 1.0), (-0.4, BW + 0.4, 0.8), (8.3, 3.8, 0.9)]:
    lathe('GAR11', x, 0, z, [(0.18 * s, 0), (0.24 * s, 0.4 * s), (0.27 * s, 0.42 * s), (0.27 * s, 0.48 * s), (0.0, 0.48 * s)], 'pot', segs=14)
    for (dx, dy, dz, r) in [(0, 0.75, 0, 0.32), (0.18, 0.62, 0.1, 0.24), (-0.18, 0.66, -0.05, 0.25), (0.05, 0.98, -0.08, 0.22), (-0.1, 0.55, 0.16, 0.2)]:
        blob('GAR11', x + dx * s, dy * s, z + dz * s, r * s, 'leaf' if r > 0.22 else 'leaf_dark', subdiv=1)

# =============================================================================
# Left side: arcade, tyres, crates, cones, oil drum, banner, neon
# =============================================================================
# GAR08 arcade cabinet facing +x on the left wall
AX, AZ = XL + 0.5, 4.6
box('GAR08', AX, 0.85, AZ, 0.8, 1.7, 0.8, 'purple', mapping={'+x': 'sw:navy'}, bevel=0.03)
box('GAR08', AX + 0.1, 1.85, AZ, 0.6, 0.35, 0.82, 'navy', mapping={'+x': 'marquee'}, flip_u=False)
quad('GAR08', (AX + 0.36, 1.35, AZ), (0, 0, -1), (0, 0.6, 0.0), 0.62, 0.5, 'arcade_screen', group='GarageGlow')
box('GAR08', AX + 0.45, 0.98, AZ, 0.3, 0.08, 0.82, 'charcoal', bevel=0.02)
for dz in (-0.2, 0.15):
    cyl('GAR08', AX + 0.48, 1.07, AZ + dz, 0.035, 0.035, 0.1, 'orange', segs=10)
    blob('GAR08', AX + 0.48, 1.14, AZ + dz, 0.045, 'orange', subdiv=1)
for side in (-1, 1):
    box('GAR08', AX, 0.85, AZ + side * 0.42, 0.82, 1.72, 0.04, 'pink')

# GAR07 tyre stacks
for (x, z, n) in [(-7.6, -4.9, 4), (-6.7, -5.3, 3), (3.9, -4.5, 3)]:
    for k in range(n):
        torus('GAR07', x, 0.15 + k * 0.27, z, 0.3, 0.14, 'rubber', segs=18, rsegs=8)
        cyl('GAR07', x, 0.15 + k * 0.27, z, 0.19, 0.19, 0.2, 'steel', segs=12)
# crates
for (x, y, z, s, r) in [(-8.0, 0.3, -3.2, 0.6, 0.1), (-7.4, 0.3, -2.6, 0.6, -0.15), (-7.8, 0.85, -3.0, 0.5, 0.2), (7.9, 0.3, 1.2, 0.6, 0.3)]:
    box('GAR11', x, y, z, s, s, s, 'wood', mapping={'+x': 'wood', '-x': 'wood', '+z': 'wood', '-z': 'wood', '+y': 'wood'}, bevel=0.02, rot_y=r)
# cones
for (x, z) in [(-6.5, 3.0), (-6.0, 3.6), (6.8, 5.6)]:
    cyl('GAR11', x, 0.03, z, 0.26, 0.26, 0.06, 'cone', segs=4, rot_y=math.pi / 4)
    lathe('GAR11', x, 0.06, z, [(0.18, 0), (0.06, 0.62), (0.0, 0.64)], 'cone', segs=14)
    lathe('GAR11', x, 0.26, z, [(0.135, 0), (0.105, 0.16), (0.0, 0.16)], 'white', segs=14)
# oil drum
cyl('GAR11', -7.7, 0.48, 0.8, 0.32, 0.32, 0.96, 'stripe', segs=20, top='sw:steel', mapping={'+z': 'drum', '+x': 'drum'})
# banner on the left wall + neon on the left wall
quad('GAR13', (XL + 0.04, 3.0, -5.0), (0, 0, -1), (0, 1, 0), 0.8, 1.6, 'banner')
box('GAR13', XL + 0.12, 3.82, -5.0, 0.05, 0.05, 1.0, 'charcoal')
quad('GAR13', (XL + 0.05, 3.95, 1.8), (0, 0, -1), (0, 1, 0), 3.2, 0.8, 'neon_club', group='GarageGlow')

# =============================================================================
# Right side: jukebox, neon sign, more cabinets
# =============================================================================
# GAR09 jukebox in the back-right corner, facing the turntable
JX, JZ = 8.15, -4.9
jrot = -0.55
box('GAR09', JX, 0.62, JZ, 0.9, 1.24, 0.6, 'red', mapping={'+z': 'sw:red'}, bevel=0.04, rot_y=jrot)
# glowing front (arched) panel
fx, fz = JX - math.sin(-jrot) * 0.31, JZ + math.cos(jrot) * 0.31
quad('GAR09', (fx, 0.85, fz), (math.cos(jrot), 0, -math.sin(jrot)), (0, 1, 0), 0.86, 1.6, 'jukebox', group='GarageGlow')
lathe_ob = cyl('GAR09', JX, 1.3, JZ, 0.45, 0.45, 0.6, 'pink', segs=20, axis='z', rot_y=jrot)
lathe_ob.scale = (1, 1, 1)
box('GAR09', JX, 0.06, JZ, 0.96, 0.12, 0.64, 'charcoal', rot_y=jrot)

# GAR13 neon on the right wall
quad('GAR13', (XR - 0.05, 3.2, -1.2), (0, 0, 1), (0, 1, 0), 4.0, 2.0, 'neon_garage', group='GarageGlow')
# checker flags crossed on the right wall
for s in (-1, 1):
    ob = box('GAR13', XR - 0.08, 2.4, 1.6 + s * 0.25, 0.03, 0.9, 0.03, 'charcoal')
    ob.rotation_euler = (s * 0.5, 0, 0)
    quad('GAR13', (XR - 0.07, 2.75, 1.6 + s * 0.55), (0, 0, 1), (0, 1, 0), 0.6, 0.42, 'checker')
# poster on right wall
quad('GAR13', (XR - 0.04, 2.6, 4.2), (0, 0, 1), (0, 1, 0), 1.1, 1.1, 'poster_sunset')

# =============================================================================
# GAR04 pendant lamps
# =============================================================================
for (x, y, z) in [(1.6, 4.55, -1.8), (5.4, 4.35, -3.6), (-3.8, 4.55, -2.6), (-1.0, 4.65, 3.2)]:
    top = WALL_H + (RIDGE - WALL_H) * (1 - abs(x) / XR) - 0.05
    box('GAR04', x, (y + top) / 2 + 0.2, z, 0.025, top - y - 0.3, 0.025, 'charcoal')
    lathe('GAR04', x, y, z, [(0.42, 0), (0.4, 0.06), (0.16, 0.3), (0.1, 0.42), (0.0, 0.44)], 'navy', segs=20)
    quad('GAR04', (x, y + 0.01, z), (1, 0, 0), (0, 0, -1), 0.62, 0.62, 'glow_lamp', group='GarageGlow')
    blob('GAR04', x, y + 0.02, z, 0.13, 'lamp', subdiv=1)

# =============================================================================
# GAR12 turntable (rotates with the car)
# =============================================================================
TZ = 0.35
R = 3.3
cyl('GAR12', 0, 0.12, TZ, R + 0.12, R + 0.18, 0.24, 'charcoal', segs=64, group='TurntableLit')
cyl('GAR12', 0, 0.255, TZ, R + 0.1, R + 0.1, 0.03, 'gold', segs=64, group='TurntableLit')
cyl('GAR12', 0, 0.31, TZ, R, R + 0.02, 0.09, 'charcoal', segs=64, group='TurntableLit', top='sw:platform')
cyl('GAR12', 0, 0.36, TZ, R - 0.28, R - 0.26, 0.03, 'steel', segs=64, group='TurntableLit', top='sw:platform')
torus('GAR12', 0, 0.357, TZ, R - 0.14, 0.03, 'gold', segs=64, rsegs=4)
# lamp blocks around the rim (side face of the plinth)
for i in range(28):
    a = 2 * math.pi * i / 28
    x, z = math.sin(a) * (R + 0.16), TZ + math.cos(a) * (R + 0.16)
    box('GAR12', x, 0.13, z, 0.26, 0.11, 0.04, 'lamp', mapping={'+z': 'glow_amber', '-z': 'glow_amber'}, group='TurntableGlow', rot_y=a)
# GarageGlowAdd: soft floor bounce under the ring
for i in range(14):
    a = 2 * math.pi * i / 14
    x, z = math.sin(a) * (R + 0.7), TZ + math.cos(a) * (R + 0.7)
    quad('GAR12', (x, 0.012, z), (math.cos(a), 0, -math.sin(a)), (math.sin(a), 0, math.cos(a)), 1.7, 1.1, 'floor_glow', group='GarageGlowAdd')
# =============================================================================
# Join by group, report, export
# =============================================================================
report = {'generator': 'tools/garage_v4/build.py', 'blender': bpy.app.version_string, 'props': {}, 'groups': {}}
for ob, grp, pid in parts:
    me = ob.data
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    report['props'].setdefault(pid, 0)
    report['props'][pid] += tris

bpy.ops.object.select_all(action='DESELECT')
joined = {}
for grp in MATS:
    obs = [ob for ob, g, _ in parts if g == grp]
    if not obs:
        continue
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = grp
    ob.data.name = grp
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.select_all(action='DESELECT')
    joined[grp] = ob
    report['groups'][grp] = sum(len(p.vertices) - 2 for p in ob.data.polygons)

report['trianglesTotal'] = sum(report['groups'].values())
report['bounds'] = {'x': [XL, XR], 'z': [ZB, ZF], 'wallHeight': WALL_H, 'ridge': RIDGE}
report['turntable'] = {'center': [0, 0, TZ], 'radius': R, 'deckTop': 0.375}
report['atlas'] = 'art-source/garage-v4/garage-atlas.png (512×512, nearest)'

os.makedirs(SRC, exist_ok=True)
glb = os.path.join(ROOT, 'public', 'assets', 'garage-v4.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_yup=True, export_apply=True,
                          export_materials='EXPORT', export_image_format='AUTO')
report['glbBytes'] = os.path.getsize(glb)
with open(os.path.join(ROOT, 'public', 'assets', 'garage-v4.json'), 'w') as f:
    json.dump(report, f, indent=1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, 'garage-v4.blend'))
print('GARAGE_V4', json.dumps(report))

# --- Cycles preview (area/sun lights here are for the preview only) ----------
if '--no-render' not in ARGS:
    scn = bpy.context.scene
    scn.render.engine = 'CYCLES'
    scn.cycles.samples = 48
    scn.cycles.device = 'CPU'
    scn.render.resolution_x, scn.render.resolution_y = 1280, 720
    scn.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (1.0, 0.95, 0.88, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    scn.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(40), math.radians(-25), math.radians(20))
    scn.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 24
    cam.location = V(-2.8, 2.6, 8.6)
    scn.collection.objects.link(cam)
    target = V(1.0, 1.4, -1.5)
    d = target - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    scn.camera = cam
    for grp in ('GarageGlow', 'TurntableGlow', 'GarageGlowAdd'):
        m = MATS[grp]
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        if bsdf:
            bsdf.inputs['Emission Strength'].default_value = 1.6
    scn.render.filepath = os.path.join(SRC, 'preview.png')
    bpy.ops.render.render(write_still=True)
    print('preview', scn.render.filepath)
