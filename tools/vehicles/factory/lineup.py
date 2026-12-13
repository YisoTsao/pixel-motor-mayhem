"""Line-up render: several car GLBs side by side at true scale (same camera,
same light) to judge proportions against the cars already in the game.

  Blender -b --factory-startup --python-exit-code 1 --python tools/vehicles/factory/lineup.py -- out.png a.glb b.glb ...

Contract v3 (factory) cars use LOD0 and their wheel templates; contract v2
(tools/blender_smooth_cars.py) cars get plain tyres at their json wheel sockets,
since their wheels are built at runtime.
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gltf  # noqa: E402

argv = sys.argv[sys.argv.index('--') + 1:]
out, files = argv[0], [Path(f) for f in argv[1:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
cars = []  # top-level objects of each car


def flat(name, rgba):
    m = bpy.data.materials.new(name)
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = rgba
    return m

for f in files:
    doc, _ = gltf.read(f)
    base_colour = {m['name']: m['pbrMetallicRoughness']['baseColorFactor'] for m in doc['materials']}
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(f))
    new = [o for o in bpy.data.objects if o not in before]
    for m in {s.material for o in new if o.type == 'MESH' for s in o.material_slots if s.material}:
        name = m.name.split('.')[0]
        nt = m.node_tree
        nt.nodes.clear()
        vc = nt.nodes.new('ShaderNodeVertexColor')
        rgb = nt.nodes.new('ShaderNodeRGB')
        rgb.outputs[0].default_value = tuple(base_colour.get(name, [1, 1, 1, 1])[:3]) + (1,)
        mul = nt.nodes.new('ShaderNodeMix')
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1
        nt.links.new(vc.outputs['Color'], mul.inputs[6])
        nt.links.new(rgb.outputs[0], mul.inputs[7])
        o = nt.nodes.new('ShaderNodeOutputMaterial')
        if name in ('glow', 'tail'):
            e = nt.nodes.new('ShaderNodeEmission')
            nt.links.new(mul.outputs[2], e.inputs['Color'])
            nt.links.new(e.outputs[0], o.inputs[0])
            continue
        b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        b.inputs['Roughness'].default_value = 0.42
        if name == 'glass':
            b.inputs['Alpha'].default_value = 0.4
            m.surface_render_method = 'BLENDED'
        nt.links.new(mul.outputs[2], b.inputs['Base Color'])
        nt.links.new(b.outputs[0], o.inputs[0])
    names = {o.name: o for o in new}
    v3 = any(o.name == 'VehicleRoot' for o in new)
    keep = set()
    if v3:
        lod0 = next(o for o in new if o.name == 'LOD0')
        keep = {lod0, *lod0.children_recursive}
        for o in new:
            if o.type == 'EMPTY' and o.name.startswith('Wheel_'):
                axle = o['axle'].title()
                for part in (f'Tire_{axle}', f'Rim_{axle}'):
                    t = next((n for n in new if n.name.startswith(part) and '_LOD' not in n.name), None)
                    if t:
                        c = t.copy()
                        c.parent = None
                        bpy.context.collection.objects.link(c)
                        c.matrix_world = o.matrix_world.copy()
                        if o.get('mirror'):
                            c.scale.x = -1
                        new.append(c)
                        keep.add(c)
    else:
        meta = json.loads(f.with_suffix('.json').read_text())
        keep = {o for o in new if o.name.split('.')[0] == 'Body'}
        width = 0.31
        for name, (x, y, z) in meta['sockets'].items():
            r = y
            bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=width, vertices=28, location=(x, -z, y), rotation=(0, math.pi / 2, 0))
            tyre = bpy.context.object
            tyre.data.materials.append(flat('tyre', (0.03, 0.03, 0.035, 1)))
            bpy.ops.mesh.primitive_cylinder_add(radius=r * 0.62, depth=width + 0.02, vertices=20, location=(x, -z, y), rotation=(0, math.pi / 2, 0))
            hub = bpy.context.object
            hub.data.materials.append(flat('hub', (0.75, 0.72, 0.64, 1)))
            new += [tyre, hub]
            keep |= {tyre, hub}
    for o in new:
        if o.type == 'MESH' and o not in keep:
            o.hide_render = True
    cars.append([(o, o.location.copy()) for o in new if o.parent is None])


def place(axis, gap):
    """Row of cars along Blender x (side by side) or y (nose to tail)."""
    for i, car in enumerate(cars):
        for o, home in car:
            o.location = home + Vector((i * gap, 0, 0) if axis == 'x' else (0, i * gap, 0))
    return Vector(((len(cars) - 1) * gap / 2, 0, 0.8) if axis == 'x' else (0, (len(cars) - 1) * gap / 2, 0.8))

bpy.ops.mesh.primitive_plane_add(size=80)
floor = bpy.context.object
floor.data.materials.append(flat('floor', (0.45, 0.43, 0.4, 1)))
for engine in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'CYCLES'):
    try:
        sc.render.engine = engine
        break
    except TypeError:
        continue
sc.render.resolution_x, sc.render.resolution_y = 1600, 800
world = bpy.data.worlds.new('w')
sc.world = world
world.node_tree.nodes['Background'].inputs[0].default_value = (0.93, 0.9, 0.85, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 2.6
sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
sc.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
for view, d, ortho, axis, gap in (('side', (1, 0, 0), True, 'y', 5.0), ('front', (0, -1, 0), True, 'x', 2.6),
                                  ('three', (0.9, -1.0, 0.45), False, 'x', 2.8)):
    centre = place(axis, gap)
    d = Vector(d).normalized()
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    cam.data.ortho_scale = (len(cars) * gap + 1) if ortho else 7
    cam.data.lens = 38
    cam.location = centre + d * (30 if ortho else 10 + len(cars) * 1.6)
    cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = out.replace('.png', f'-{view}.png')
    bpy.ops.render.render(write_still=True)
print('lineup', out)
