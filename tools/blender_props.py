"""Import the nature kit into Blender, save the editable .blend and render a
contact sheet for art review.

Run after voxel_props.py:
  Blender --background --factory-startup --python-exit-code 1 --python tools/blender_props.py

Writes art/environments/nature-kit.blend and screenshots/nature-kit.png.
The GLB stays the game's source of truth; the .blend is the reviewable copy.
"""
from math import radians
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT / 'public/assets/nature-kit.glb'))
kit = [o for o in bpy.context.scene.objects if o.type == 'MESH']
assert kit, 'nature-kit.glb has no mesh'
for o in kit:
    for poly in o.data.polygons:
        poly.use_smooth = False
lo = Vector((min(v[0] for o in kit for v in o.bound_box), min(v[1] for o in kit for v in o.bound_box), 0))
hi = Vector((max(v[0] for o in kit for v in o.bound_box), max(v[1] for o in kit for v in o.bound_box),
             max(v[2] for o in kit for v in o.bound_box)))
print('kit bounds', tuple(round(v, 2) for v in lo), tuple(round(v, 2) for v in hi))

# Ground card in the fairground grass colour.
bpy.ops.mesh.primitive_plane_add(size=1, location=((lo.x + hi.x) / 2, 0, -0.01))
ground = bpy.context.object
ground.scale = (hi.x - lo.x + 6, 24, 1)
grass = bpy.data.materials.new('grass')
grass.use_nodes = True
grass.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.19, 0.33, 0.14, 1)
ground.data.materials.append(grass)

# Warm key from the upper left, cool fill (docs/ART_DIRECTION.md section 3).
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3.2
sun.data.color = (1.0, 0.95, 0.85)
sun.rotation_euler = (radians(50), radians(-20), radians(-35))
bpy.context.collection.objects.link(sun)
world = bpy.data.worlds.new('sky')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.42, 0.62, 0.78, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
bpy.context.scene.world = world

# The kit is one long row: render it in three orthographic strips.
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'
bpy.context.collection.objects.link(cam)
scene = bpy.context.scene
scene.camera = cam
engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items}
scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x = 2400
scene.render.resolution_y = 600
scene.view_settings.view_transform = 'Standard'
strips = 3
span = (hi.x - lo.x) / strips
for i in range(strips):
    cam.data.ortho_scale = span * 1.04
    cam.location = (lo.x + span * (i + 0.5), -60, 30)
    cam.rotation_euler = (radians(68), 0, 0)
    scene.render.filepath = str(ROOT / f'screenshots/nature-kit-{i}.png')
    bpy.ops.render.render(write_still=True)

bpy.context.preferences.filepaths.save_version = 0
out = ROOT / 'art/environments/nature-kit.blend'
out.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out), compress=True)
print('saved', out)
