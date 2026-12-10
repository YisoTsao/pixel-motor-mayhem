"""Environment material library builder (Environment Art V7, Phase 2).

Run with Blender (npm run env:materials):
  Blender --background --factory-startup --python tools/env_materials.py -- [--only a,b] [--no-board] [--board-only] [--size 512]

1. Reads art/environment/materials/materials.json.
2. For every material, runs its recipe (tools/env_recipes.py) at 512 px and
   writes art/environment/materials/<name>/{basecolor,normal,roughness,ao,height}.png
   (seamless, 4 m per tile, OpenGL normal convention).
3. Packs the runtime atlases in the kit tile order (tools/pixel_atlas.py
   TILES + 'extra'), hi (256 px tiles) and lo (128 px tiles):
   art/environment/build/env-atlas-<q>-{color,normal}.png + public/assets/env-atlas-<q>.json.
   color = stylized base colour with AO baked in; normal = (nx, ny, height).
   No alpha channel: browsers premultiply alpha on decode.
   tools/env_pack.py converts the PNGs to WebP for the game.
4. Renders the preview board (Cycles, displaced bevelled cubes like
   ENV_ART_005) to art/environment/materials/board.png.
"""
import json
import os
import struct
import sys
import time
import zlib
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
import env_texlib as tl  # noqa: E402
import env_recipes as rc  # noqa: E402
import pixel_atlas as legacy  # noqa: E402

LIB = ROOT / 'art/environment/materials'
BUILD = ROOT / 'art/environment/build'


def write_png(path, arr):
    """Minimal PNG writer (8-bit gray / RGB / RGBA), no dependencies."""
    a = np.ascontiguousarray(arr)
    if a.dtype != np.uint8:
        a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    if a.ndim == 2:
        a = a[..., None]
    h, w, ch = a.shape
    ctype = {1: 0, 3: 2, 4: 6}[ch]
    raw = b''.join(b'\x00' + a[y].tobytes() for y in range(h))

    def chunk(t, d):
        c = struct.pack('>I', len(d)) + t + d
        return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, ctype, 0, 0, 0))
    data += chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def srgb_to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def legacy_tile(name, n, p):
    """The hand-drawn pixel tile, re-rendered at n px with soft edges + bevel."""
    i = legacy.TILES.index(name)
    tile = legacy.DRAW[name](1000 + i).rgb().astype(np.float32) / 255.0
    if name == 'barn':
        tile = np.ascontiguousarray(np.transpose(tile, (1, 0, 2)))
    s = n // tile.shape[0]
    big = np.repeat(np.repeat(tile, s, 0), s, 1)
    r = int(p.get('blur', 2) * n / 512)
    soft = np.stack([tl.blur(big[..., c], r) for c in range(3)], -1) if r > 0 else big
    lum = soft @ np.array([0.3, 0.55, 0.15], np.float32)
    h = tl.blur(lum, max(1, r))
    cv = tl.Canvas(n, soft.mean((0, 1)))
    cv.c, cv.h = soft.astype(np.float32), h.astype(np.float32)
    cv.r[:] = 0.7
    return cv, p.get('bevel', 1.0) * 2.0, max(2, int(4 * n / 512)), dict(edge=0.25, cavity=0.4, ao_mix=0.4)


def build_material(name, spec, n):
    rng = tl.Rng(spec.get('seed', 1))
    if spec['recipe'] == 'legacy':
        cv, nstr, aor, sty = legacy_tile(name, n, spec.get('params', {}))
    else:
        cv, nstr, aor, sty = rc.RECIPES[spec['recipe']](n, spec.get('params', {}), rng)
    h = cv.h.astype(np.float32)
    h = (h - h.min()) / max(1e-6, float(h.max() - h.min()))
    ao = tl.ambient_occlusion(h, aor, 3.0)
    base = np.clip(cv.c, 0, 1)
    styl = tl.stylize(base, h, ao, **sty)
    normal = tl.normal_from_height(h, nstr * n / 64.0)
    return dict(base=base, styl=styl, h=h, ao=ao, normal=normal, rough=np.clip(cv.r, 0, 1))


def downsample(a, f):
    if f == 1:
        return a
    s = a.shape
    return a.reshape(s[0] // f, f, s[1] // f, f, *s[2:]).mean((1, 3))


def pack_atlas(order, maps, n, quality, tile, pad):
    cols = 10
    cell = tile + 2 * pad
    size = cols * cell
    color = np.zeros((size, size, 3), np.float32)
    normal = np.zeros((size, size, 3), np.float32)
    normal[..., :] = (0.5, 0.5, 0.0)
    tiles = {}
    for idx, name in enumerate(order):
        m = maps[name]
        f = n // tile
        c = downsample(m['styl'], f)
        nn = downsample(m['normal'], f)
        nn = nn / np.linalg.norm(nn, axis=-1, keepdims=True)
        hh = downsample(m['h'], f)
        pk = np.dstack([nn[..., 0] * 0.5 + 0.5, nn[..., 1] * 0.5 + 0.5, hh])
        col, row = idx % cols, idx // cols
        y0, x0 = row * cell, col * cell
        color[y0:y0 + cell, x0:x0 + cell] = np.pad(c, ((pad, pad), (pad, pad), (0, 0)), mode='wrap')
        normal[y0:y0 + cell, x0:x0 + cell] = np.pad(pk, ((pad, pad), (pad, pad), (0, 0)), mode='wrap')
        mean = c.reshape(-1, 3).mean(0)
        tiles[name] = {'col': col, 'row': row, 'mean': '#%02x%02x%02x' % tuple(int(round(v * 255)) for v in mean)}
    BUILD.mkdir(parents=True, exist_ok=True)
    write_png(BUILD / f'env-atlas-{quality}-color.png', color)
    write_png(BUILD / f'env-atlas-{quality}-normal.png', normal)
    meta = {
        'schemaVersion': 1,
        'image': f'env-atlas-{quality}-color.webp',
        'normal': 'env-atlas-normal.webp',
        'size': size, 'tile': tile, 'pad': pad, 'cell': cell, 'cols': cols,
        'texelsPerMetre': tile // 4,
        'tiles': tiles,
        'source': 'art/environment/materials/materials.json (tools/env_materials.py)',
    }
    (ROOT / f'public/assets/env-atlas-{quality}.json').write_text(json.dumps(meta, indent=1))
    return meta


# ---------------------------------------------------------------- board


def render_board(names, out, cfg_size):
    import bpy
    import math as m
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1672, 941 if len(names) <= 18 else 1254
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.52, 0.5, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    cols = 6
    rows = (len(names) + cols - 1) // cols
    for i, name in enumerate(names):
        r, c = divmod(i, cols)
        x, y = (c - (cols - 1) / 2) * 2.6, -(r - (rows - 1) / 2) * 4.4
        bpy.ops.mesh.primitive_cube_add(size=2, location=(x, y, 0))
        ob = bpy.context.object
        ob.name = name
        bev = ob.modifiers.new('bev', 'BEVEL')
        bev.width, bev.segments = 0.08, 3
        sub = ob.modifiers.new('sub', 'SUBSURF')
        sub.subdivision_type = 'SIMPLE'
        sub.levels = sub.render_levels = 5
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes['Principled BSDF']
        d = LIB / name
        tex = {}
        for key in ('basecolor', 'normal', 'roughness', 'height', 'ao'):
            img = bpy.data.images.load(str(d / f'{key}.png'))
            if key != 'basecolor':
                img.colorspace_settings.name = 'Non-Color'
            node = nt.nodes.new('ShaderNodeTexImage')
            node.image = img
            node.projection = 'BOX'
            node.projection_blend = 0.15
            tex[key] = node
        coord = nt.nodes.new('ShaderNodeTexCoord')
        mapping = nt.nodes.new('ShaderNodeMapping')
        mapping.inputs['Scale'].default_value = (0.5, 0.5, 0.5)  # a 2 m cube shows half a 4 m tile
        nt.links.new(coord.outputs['Object'], mapping.inputs['Vector'])
        for node in tex.values():
            nt.links.new(mapping.outputs['Vector'], node.inputs['Vector'])
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 0.6
        nt.links.new(tex['basecolor'].outputs['Color'], mix.inputs['A'])
        nt.links.new(tex['ao'].outputs['Color'], mix.inputs['B'])
        nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
        nt.links.new(tex['roughness'].outputs['Color'], bsdf.inputs['Roughness'])
        nmap = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tex['normal'].outputs['Color'], nmap.inputs['Color'])
        nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
        disp = nt.nodes.new('ShaderNodeDisplacement')
        disp.inputs['Scale'].default_value = 0.12
        disp.inputs['Midlevel'].default_value = 0.5
        nt.links.new(tex['height'].outputs['Color'], disp.inputs['Height'])
        nt.links.new(disp.outputs['Displacement'], nt.nodes['Material Output'].inputs['Displacement'])
        mat.displacement_method = 'BOTH'
        ob.data.materials.append(mat)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -1.0))
    floor = bpy.context.object
    fm = bpy.data.materials.new('floor')
    fm.use_nodes = True
    fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.42, 0.4, 0.38, 1)
    floor.data.materials.append(fm)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.color = (1.0, 0.93, 0.82)
    sun.data.angle = m.radians(8)
    sun.rotation_euler = (m.radians(48), m.radians(-18), m.radians(-38))
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = cols * 2.6 + 0.6
    cam.location = (0, -30, 26)
    cam.rotation_euler = (m.radians(49), 0, 0)
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_y = int(scene.render.resolution_x * (rows * 4.4 * 0.78 + 1.4) / (cols * 2.6 + 0.6)) + 40
    scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


def main(argv):
    cfg = json.loads((LIB / 'materials.json').read_text())
    only = None
    board = True
    n = cfg.get('size', 512)
    it = iter(argv)
    for a in it:
        if a == '--only':
            only = set(next(it).split(','))
        elif a == '--no-board':
            board = False
        elif a == '--board-only':
            render_board(cfg['showcase'], LIB / 'board.png', n)
            return
        elif a == '--size':
            n = int(next(it))
    order = list(legacy.TILES) + [t for t in cfg['extra'] if t not in legacy.TILES]
    assert len(order) <= 100, 'atlas has 100 cells'
    missing = [t for t in order if t not in cfg['materials']]
    assert not missing, 'materials.json lacks ' + ', '.join(missing)
    maps = {}
    report = {}
    t_all = time.time()
    for name in order:
        spec = cfg['materials'][name]
        d = LIB / name
        if only is not None and name not in only and (d / 'height.png').exists():
            maps[name] = load_maps(d)
            continue
        t0 = time.time()
        mp = build_material(name, spec, n)
        maps[name] = mp
        write_png(d / 'basecolor.png', mp['styl'])
        write_png(d / 'normal.png', mp['normal'] * 0.5 + 0.5)
        write_png(d / 'roughness.png', mp['rough'])
        write_png(d / 'ao.png', mp['ao'])
        write_png(d / 'height.png', mp['h'])
        report[name] = round(time.time() - t0, 2)
        print(f'material {name:16s} {spec["recipe"]:10s} {report[name]:6.2f}s', flush=True)
    for q, r in cfg['runtime'].items():
        meta = pack_atlas(order, maps, n, q, r['tile'], r['pad'])
        print('atlas', q, meta['size'], 'px', flush=True)
    (BUILD / 'materials-report.json').write_text(json.dumps({'seconds': report, 'total': round(time.time() - t_all, 1), 'size': n}, indent=1))
    if board:
        render_board(cfg['showcase'], LIB / 'board.png', n)
        print('board', LIB / 'board.png')


def load_maps(d):
    """Reads a previously built material back (for partial rebuilds)."""
    import bpy

    def read(key, ch):
        img = bpy.data.images.load(str(d / f'{key}.png'))
        img.colorspace_settings.name = 'Non-Color'
        w, h = img.size
        a = np.array(img.pixels[:], np.float32).reshape(h, w, 4)[::-1]
        bpy.data.images.remove(img)
        return a[..., :ch] if ch > 1 else a[..., 0]
    nrm = read('normal', 3) * 2 - 1
    return dict(styl=read('basecolor', 3), normal=nrm, h=read('height', 1), ao=read('ao', 1), rough=read('roughness', 1))


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    main(args)
