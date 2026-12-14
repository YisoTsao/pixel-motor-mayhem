"""Preview Renderer: imports a factory GLB with Blender's own glTF importer
(so every preview also proves the file loads in a standard importer), puts the
wheel templates on the Wheel_xx empties and renders the review set:

  front side rear top (orthographic, for master comparison)
  front34 rear34 (perspective), wireframe (side), card (transparent, shop)

  Blender -b --factory-startup --python-exit-code 1 --python tools/vehicles/factory/render.py -- <slug> [lod]

Writes art/vehicles/<slug>/preview-<view>[-lodN].png.
"""
import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gltf  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
argv = sys.argv[sys.argv.index('--') + 1:]
slug, lod = argv[0], int(argv[1]) if len(argv) > 1 else 0
lamps_open = 'open' in argv[2:]
glb = Path(os.environ['PMM_OUT']) / f'{slug}.glb' if 'PMM_OUT' in os.environ else ROOT / 'public/assets/vehicles' / f'{slug}.glb'
out = Path(os.environ['PMM_OUT']) / slug if 'PMM_OUT' in os.environ else ROOT / 'art/vehicles' / slug
suffix = f'_LOD{lod}' if lod else ''

bpy.ops.wm.read_factory_settings(use_empty=True)
# Base colours straight from the file: the importer wires COLOR_0 into Base
# Color, so the node's default value no longer holds the factor.
doc, _ = gltf.read(glb)
base_colour = {m['name']: m['pbrMetallicRoughness']['baseColorFactor'] for m in doc['materials']}
bpy.ops.import_scene.gltf(filepath=str(glb))
objs = {o.name: o for o in bpy.data.objects}


def under(name):
    root = objs.get(name)
    return [root, *root.children_recursive] if root else []


keep = set(under(f'LOD{lod}'))
if lamps_open:
    # Pop-up lamps: the node origin is the hinge; extras.popup.open is the
    # angle about the car's +x axis (game and Blender share x).
    for o in keep:
        if 'popup' in o:
            o.rotation_mode = 'XYZ'
            o.rotation_euler.x += o['popup']['open']
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o not in keep:
        o.hide_render = True

# Materials: vertex colour x base colour; lamps emit; glass see-through.
for m in bpy.data.materials:
    if m.name.split('.')[0] not in base_colour:
        continue
    base = tuple(base_colour[m.name.split('.')[0]][:3]) + (1,)
    nt = m.node_tree
    nt.nodes.clear()
    vc = nt.nodes.new('ShaderNodeVertexColor')
    rgb = nt.nodes.new('ShaderNodeRGB')
    rgb.outputs[0].default_value = base
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1
    nt.links.new(vc.outputs['Color'], mul.inputs[6])
    nt.links.new(rgb.outputs[0], mul.inputs[7])
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    if m.name in ('glow', 'tail'):
        e = nt.nodes.new('ShaderNodeEmission')
        e.inputs['Strength'].default_value = 2.5
        nt.links.new(mul.outputs[2], e.inputs['Color'])
        nt.links.new(e.outputs[0], o.inputs[0])
        continue
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    b.inputs['Roughness'].default_value = 0.25 if m.name == 'chrome' else 0.42
    if m.name == 'chrome':
        b.inputs['Metallic'].default_value = 0.9
    if m.name == 'glass':
        b.inputs['Alpha'].default_value = 0.4
        b.inputs['Roughness'].default_value = 0.05
        m.surface_render_method = 'BLENDED'
    nt.links.new(mul.outputs[2], b.inputs['Base Color'])
    nt.links.new(b.outputs[0], o.inputs[0])

# Wheels: copy the LOD's tyre and rim templates onto each Wheel_xx empty.
for name, ob in list(objs.items()):
    if not name.startswith('Wheel_') or ob.type != 'EMPTY':
        continue
    axle = ob.get('axle', 'front').title()
    for part in (f'Tire_{axle}{suffix}', f'Rim_{axle}{suffix}'):
        t = objs.get(part)
        if not t:
            continue
        c = t.copy()
        c.parent = None
        c.hide_render = False
        bpy.context.collection.objects.link(c)
        c.matrix_world = ob.matrix_world.copy()
        if ob.get('mirror'):
            c.scale.x = -1
for o in under('WheelTemplates'):
    o.hide_render = True

meshes = [o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render]
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
centre, size = (lo + hi) / 2, hi - lo

bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
floor = bpy.context.object
fm = bpy.data.materials.new('floor')
fm.use_nodes = True
fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.42, 0.4, 0.38, 1)
floor.data.materials.append(fm)

sc = bpy.context.scene
for engine in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'CYCLES'):
    try:
        sc.render.engine = engine
        break
    except TypeError:
        continue
if sc.render.engine == 'CYCLES':
    sc.cycles.samples = 64
sc.render.resolution_x, sc.render.resolution_y = 1280, 800
sc.view_settings.view_transform = 'Standard'
world = bpy.data.worlds.new('w')
sc.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.93, 0.9, 0.85, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.angle = 2.4, math.radians(8)
sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
sc.collection.objects.link(sun)
fill = bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'AREA'))
fill.data.energy, fill.data.size = 500, 6
fill.location = (5, -2, 3)
fill.rotation_euler = (centre - fill.location).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(fill)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
# Blender: car nose = -Y, left = +X, up = +Z.
views = {
    'front': ((0, -1, 0.0), True), 'side': ((1, 0, 0.0), True), 'rear': ((0, 1, 0.0), True), 'top': ((0, 0, 1), True),
    'front34': ((0.75, -1, 0.45), False), 'rear34': ((-0.8, 1, 0.45), False),
    # Master sheets shoot the hero from the car's front right.
    'hero': ((-1.05, -0.95, 0.55), False),
}


def shoot(view, path, transparent=False):
    d, ortho = views[view]
    d = Vector(d).normalized()
    target = centre.copy()
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho:
        aspect = sc.render.resolution_x / sc.render.resolution_y
        # ortho_scale spans the image width; keep the vertical extent in frame too.
        across = size.y if view == 'side' else size.x
        upright = size.y if view == 'top' else size.z
        cam.data.ortho_scale = max(across, upright * aspect) * 1.12
    else:
        cam.data.lens = 50
    cam.location = target + d * (max(size) * (1.5 if view == 'hero' else 2.6) + 1.5)
    up = 'Y' if view != 'top' else 'Y'
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', up).to_euler()
    if view == 'top':
        cam.rotation_euler = (0, 0, 0)
    sc.render.film_transparent = transparent
    floor.hide_render = transparent
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


tag = (f'-lod{lod}' if lod else '') + ('-open' if lamps_open else '')
for v in (('front34', 'front') if lamps_open else views):
    # Orthographic views are transparent so they overlay the master sheets.
    shoot(v, out / f'preview-{v}{tag}.png', transparent=views[v][1] or v == 'hero')
if lamps_open:
    sys.exit(0)
if not lod and not lamps_open:
    sc.render.resolution_x, sc.render.resolution_y = 800, 500
    shoot('front34', out / 'card.png', transparent=True)
    sc.render.resolution_x, sc.render.resolution_y = 1280, 800
# Wireframe: replace every mesh by its edges, side view.
dark = bpy.data.materials.new('wire')
dark.use_nodes = True
dark.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.05, 0.06, 1)
for o in meshes:
    w = o.modifiers.new('Wire', 'WIREFRAME')
    w.thickness, w.use_replace = 0.006, True
    o.data.materials.clear()
    o.data.materials.append(dark)
shoot('side', out / f'preview-wireframe{tag}.png')
print('rendered', slug, 'lod', lod)
