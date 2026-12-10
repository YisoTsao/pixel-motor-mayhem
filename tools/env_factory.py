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


KINDS = {'conifer': conifer, 'broadleaf': broadleaf, 'boulder': boulder, 'clump': clump, 'shrub': shrub,
         'retaining_wall': retaining_wall}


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
            print('FACTORY skip', site, kit_name, '(not in kit)')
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
