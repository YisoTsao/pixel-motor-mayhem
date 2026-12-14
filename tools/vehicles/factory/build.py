"""Vehicle Production Factory entry point (Blender background mode).

  Blender -b --factory-startup --python-exit-code 1 --python tools/vehicles/factory/build.py -- V05 [V04 ...]

Per car: blueprint -> car module (cars/<slug>.py, or cars/blockout.py) ->
LOD0/1/2 Parts -> Blender objects (live Bevel + Boolean arch modifiers) ->
evaluated triangles -> GLB contract v3 + asset json + editable .blend.
Previews: render.py; validation and thumbnails: tools/vehicles/validate_asset.py.
"""
import importlib
import json
import math
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bmesh  # noqa: E402
import bpy  # noqa: E402

import gltf  # noqa: E402
import wheels as W  # noqa: E402
from body import tag  # noqa: E402
from config import ROOT, Vehicle  # noqa: E402
from geom import legacy  # noqa: E402
from materials import resolve, trim  # noqa: E402

OUT = Path(os.environ['PMM_OUT']) if 'PMM_OUT' in os.environ else ROOT / 'public/assets/vehicles'
ART = Path(os.environ['PMM_OUT']) if 'PMM_OUT' in os.environ else ROOT / 'art/vehicles'
LOD_DISTANCE = ((0, 15), (15, 45), (45, None))
SWAPPABLE = {'Spoiler', 'Exhaust', 'Roof', 'Engine', 'Blower', 'Cone', 'ServiceWindow', 'Hood', 'Splitter', 'Bumper', 'RearBumper'}
MODULES = {'V04': 'thunder_bull', 'V05': 'midnight_tofu', 'V06': 'alpine_fox', 'V07': 'neon_phantom', 'V11': 'hot_devil', 'V12': 'sugar_rush'}


def realise(parts, collection, cutter_cache, cutters_col):
    """Parts -> objects with live modifiers (Bevel, then Boolean arch cuts)."""
    objects = []
    for i, part in enumerate(parts):
        bmesh.ops.recalc_face_normals(part.bm, faces=part.bm.faces)
        me = bpy.data.meshes.new(f'{part.node}.{i:03d}')
        part.bm.to_mesh(me)
        part.bm.free()
        ob = bpy.data.objects.new(me.name, me)
        collection.objects.link(ob)
        ob['colour'], ob['node'] = part.colour, part.node
        if part.bevel > 0:
            mod = ob.modifiers.new('Bevel', 'BEVEL')
            mod.width, mod.segments = part.bevel, part.segments
            mod.limit_method, mod.angle_limit = 'ANGLE', math.radians(30)
            mod.use_clamp_overlap = True
        for cutter in getattr(part, 'cutters', ()):
            if id(cutter) not in cutter_cache:
                bmesh.ops.recalc_face_normals(cutter.bm, faces=cutter.bm.faces)
                cm = bpy.data.meshes.new('ArchCutter')
                cutter.bm.to_mesh(cm)
                cutter.bm.free()
                co = bpy.data.objects.new('ArchCutter', cm)
                cutters_col.objects.link(co)
                co.display_type = 'WIRE'
                cutter_cache[id(cutter)] = co
            mod = ob.modifiers.new('Arch', 'BOOLEAN')
            mod.operation, mod.solver, mod.object = 'DIFFERENCE', 'EXACT', cutter_cache[id(cutter)]
        objects.append(ob)
    return objects


def harvest(objects, origin=(0, 0, 0)):
    """Evaluated triangles grouped by runtime material, game coords relative
    to `origin`; also counts non-manifold edges (open or over-shared)."""
    groups, open_edges = {}, 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    ox, oy, oz = origin
    for ob in objects:
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(depsgraph))
        bm = bmesh.new()
        bm.from_mesh(me)
        open_edges += sum(1 for e in bm.edges if len(e.link_faces) != 2)
        bm.free()
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(38))
        me.calc_loop_triangles()
        normals = me.corner_normals
        mat, col = resolve(ob['colour'])
        gr = groups.setdefault(mat, dict(pos=[], nrm=[], col=[], idx=[]))
        for tri in me.loop_triangles:
            if tri.area < 1e-9:  # Boolean and bevel slivers
                continue
            for vi, li in zip(tri.vertices, tri.loops):
                co, no = me.vertices[vi].co, normals[li].vector
                gr['idx'].append(len(gr['pos']))
                gr['pos'].append((co.x - ox, co.z - oy, -co.y - oz))
                gr['nrm'].append((no.x, no.z, -no.y))
                gr['col'].append(col)
        bpy.data.meshes.remove(me)
    return groups, open_edges


def tris(groups):
    return sum(len(g['idx']) // 3 for g in groups.values())


def wheel_parts(v, spec, axle, lod):
    w = v.front if axle == 'front' else v.rear
    tyre = [tag(p, f'Tire_{axle.title()}') for p in W.tyre(w['radius'], w['width'], spec['tyre'], lod)]
    rim = [tag(p, f'Rim_{axle.title()}') for p in W.rim(w['radius'], w['width'], spec['rim'], spec['rimColour'], spec['cap'], lod)]
    return tyre + rim


def build(vid):
    v = Vehicle(vid)
    mod = importlib.import_module('cars.' + MODULES.get(vid, 'blockout'))
    status = getattr(mod, 'STATUS', 'draft') if vid in MODULES else 'blockout'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    cutters_col = bpy.data.collections.new('Cutters')
    scene.collection.children.link(cutters_col)
    cutters_col.hide_render = True
    report = dict(id=vid, slug=v.slug, status=status, lods={})
    lod_nodes, templates = [], []
    budget = v.bp['budget']
    for lod in range(3):
        col = bpy.data.collections.new(f'LOD{lod}')
        scene.collection.children.link(col)
        cache = {}
        body_parts = mod.build(v, lod)
        pivots = mod.nodes(v, lod)
        spec = mod.WHEELS
        wheel_list = wheel_parts(v, spec, 'front', lod) + wheel_parts(v, spec, 'rear', lod)
        by_node = {}
        for ob in realise(body_parts + wheel_list, col, cache, cutters_col):
            by_node.setdefault(ob['node'], []).append(ob)
        pivot_objects = []
        for p in pivots:
            obs = realise(p['parts'], col, cache, cutters_col)
            pivot_objects.append((p, obs))
        # Body kits (shop bodykit slot): alternative nodes, hidden until fitted.
        kit_objects = []
        for k in (mod.kits(v, lod) if hasattr(mod, 'kits') else []):
            obs = realise(k['parts'], col, cache, cutters_col)
            kit_objects.append((k, obs))
        suffix = f'_LOD{lod}' if lod else ''

        def harvest_all():
            children, count, opened, wheel_tris = [], 0, 0, 0
            temps = []
            for node, obs in sorted(by_node.items()):
                groups, o = harvest(obs)
                opened += o
                if node.startswith(('Tire_', 'Rim_')):
                    wheel_tris += 2 * tris(groups)  # each template is used on both sides
                    temps.append(dict(name=node + suffix, mesh=groups, extras=dict(smooth=True, lod=lod)))
                    continue
                count += tris(groups)
                children.append(dict(name=node + suffix, mesh=groups, extras=dict(smooth=True)))
            for p, obs in pivot_objects:
                groups, o = harvest(obs)
                opened += o
                count += tris(groups)
                children.append(dict(name=p['name'] + suffix, mesh=groups, translation=list(p['origin']),
                                     extras=dict(smooth=True, **p.get('extras', {}))))
            kit_tris.clear()
            for k, obs in kit_objects:
                groups, o = harvest(obs)  # built in the node's local frame
                opened += o
                kit_tris[k['name']] = tris(groups)
                children.append(dict(name=k['name'] + suffix, mesh=groups, translation=list(k['origin']),
                                     extras=dict(smooth=True, **k.get('extras', {}))))
            return children, temps, count + wheel_tris, wheel_tris, opened

        kit_tris = {}
        children, temps, total, wheel_tris, opened = harvest_all()
        per_node = {c['name']: tris(c['mesh']) for c in children + temps}
        decimated = None
        lo, hi = budget[f'lod{lod}']
        if total > hi:
            # LOD Generator fallback: collapse-decimate the whole LOD to fit.
            decimated = round(hi / total * 0.97, 3)
            for obs in [*by_node.values(), *(o for _, o in pivot_objects), *(o for _, o in kit_objects)]:
                for ob in obs:
                    d = ob.modifiers.new('LOD', 'DECIMATE')
                    d.ratio = decimated
            children, temps, total, wheel_tris, opened = harvest_all()
        report['lods'][lod] = dict(triangles=total, wheels=wheel_tris, budget=[lo, hi], decimate=decimated, openEdges=opened,
                                   sourceByNode=per_node, kits=dict(kit_tris))
        lod_nodes.append(dict(name=f'LOD{lod}', children=children,
                              extras=dict(lod=lod, near=LOD_DISTANCE[lod][0], far=LOD_DISTANCE[lod][1])))
        templates += temps
        if lod:
            col.hide_viewport = col.hide_render = True
        print(f'{vid} LOD{lod}: {total} triangles (wheels {wheel_tris}), budget {lo}-{hi}, decimate {decimated}, open edges {opened}')

    # Wheel axles and sockets as empties.
    empties = []
    for axle, z, w, track in v.axles:
        for side, s in (('L', 1), ('R', -1)):
            name = f'Wheel_{axle[0].upper()}{side}'
            empties.append(dict(name=name, translation=[s * track / 2, w['radius'], z],
                                extras=dict(wheel=True, axle=axle, side=side, radius=w['radius'], width=w['width'],
                                            steer=axle == 'front', mirror=s < 0, tire=f'Tire_{axle.title()}', rim=f'Rim_{axle.title()}')))
    for name, sock in v.sockets.items():
        extras = dict(socket=True, **{k: sock[k] for k in sock if k != 'pos'})
        empties.append(dict(name=name, translation=list(sock['pos']), extras=extras))
    for e in empties:
        ob = bpy.data.objects.new(e['name'], None)
        x, y, z = e['translation']
        ob.location = legacy.to_blender((x, y, z))
        ob.empty_display_type, ob.empty_display_size = 'ARROWS', 0.15
        scene.collection.objects.link(ob)

    colours = dict(paint=v.paint_hex, paint2=v.colour('paint2', '#404044'), decal=v.colour('decal', '#F5E6C8'))
    # Stock nodes a shop part can hide (spoiler, tips, roof item, kit targets).
    named = {c['name'] for n in lod_nodes for c in n['children']}
    swappable = sorted(n for n in named if n in SWAPPABLE)
    root = dict(name='VehicleRoot', extras=dict(vehicle=vid, contract=3, status=status, unit='m', up='+Y', forward='+Z', swappable=swappable),
                children=lod_nodes + [dict(name='WheelTemplates', children=templates)] + empties)
    OUT.mkdir(parents=True, exist_ok=True)
    glb = OUT / f'{v.slug}.glb'
    size = gltf.write(glb, root, colours, 'pixel-motor-mayhem tools/vehicles/factory')
    blend = ART / v.slug / f'{v.slug}.blend'
    blend.parent.mkdir(parents=True, exist_ok=True)
    rel = lambda p: str(p.relative_to(ROOT)) if p.is_relative_to(ROOT) else str(p)  # noqa: E731
    report.update(glb=rel(glb), bytes=size, source=rel(blend), colours=colours,
                  blueprint=f'tools/vehicles/blueprints/{vid}.json')
    (OUT / f'{v.slug}.json').write_text(json.dumps(report, indent=1) + '\n')
    bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    print(f'{vid}: wrote {glb.name} ({size / 1024:.0f} KiB) and {blend.name}')


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for vid in argv or ['V05']:
        build(vid)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        import traceback
        traceback.print_exc()
        sys.exit(1)
