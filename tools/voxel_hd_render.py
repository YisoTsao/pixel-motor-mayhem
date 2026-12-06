"""Cycles preview of a tools/voxel_hd.py GLB (LOD0 only; vertex colours x paint).

Run: npm run render:voxel-hd
"""
import bpy, sys, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
glb, out = argv[0], argv[1]
views = argv[2:] if len(argv) > 2 else ['beauty']
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
body = bpy.data.objects['Body']; wheel = bpy.data.objects.get('Wheel')
for ob in [o for o in (body, wheel) if o]:
    for slot in ob.material_slots:
        m = slot.material; m.use_nodes = True
        nt = m.node_tree
        base = tuple(nt.nodes['Principled BSDF'].inputs[0].default_value) if 'Principled BSDF' in nt.nodes else (1, 1, 1, 1)
        nt.nodes.clear()
        attr = nt.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Color'
        rgb = nt.nodes.new('ShaderNodeRGB')
        lin = lambda c: ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92
        col = tuple(lin(int(m.name[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,) if m.name.startswith('#') else (1, 1, 1, 1)
        rgb.outputs[0].default_value = col
        mul = nt.nodes.new('ShaderNodeMixRGB'); mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
        nt.links.new(attr.outputs[0], mul.inputs[1]); nt.links.new(rgb.outputs[0], mul.inputs[2])
        o = nt.nodes.new('ShaderNodeOutputMaterial')
        if m.name.startswith('glow'):
            e = nt.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value = 3
            nt.links.new(mul.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0])
        else:
            b = nt.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = 0.45
            if m.name.startswith('glass'):
                b.inputs['Alpha'].default_value = 0.55; b.inputs['Roughness'].default_value = 0.1
            nt.links.new(mul.outputs[0], b.inputs[0]); nt.links.new(b.outputs[0], o.inputs[0])
track, base, radius = [float(v) for v in (argv.pop(2) if len(argv) > 2 and ',' in argv[2] else '1.68,2.35,0.43').split(',')]
views = argv[2:] if len(argv) > 2 else ['beauty']
for x in (track / 2, -track / 2) if wheel else ():
    for z in (base / 2, -base / 2):
        w = wheel.copy(); bpy.context.collection.objects.link(w)
        # glTF +Z forward -> Blender -Y ; +Y up -> +Z
        w.location = (x, -z, radius); w.scale = (1 if x > 0 else -1, 1, 1)
if wheel: wheel.hide_render = True
else:  # shop-part wheels (V01): plain stand-ins so the stance reads in the preview
    for x in (track / 2, -track / 2):
        for z in (base / 2, -base / 2):
            for r, d, c, off in ((radius, 0.31, (0.03, 0.03, 0.035, 1), 0), (radius * 0.68, 0.05, (0.35, 0.37, 0.4, 1), 0.14)):
                bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, vertices=20, location=(x + (off if x > 0 else -off), -z, radius), rotation=(0, math.pi / 2, 0))
                mt = bpy.data.materials.new('tyre'); mt.diffuse_color = c; mt.use_nodes = True
                mt.node_tree.nodes['Principled BSDF'].inputs[0].default_value = c
                bpy.context.object.data.materials.append(mt)
for o in bpy.data.objects:
    if o.name.endswith('Lod1'): o.hide_render = True
bpy.ops.mesh.primitive_plane_add(size=40)
floor = bpy.context.object
fm = bpy.data.materials.new('floor'); fm.use_nodes = True
fm.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (0.05, 0.055, 0.065, 1)
floor.data.materials.append(fm)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = 96; sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1280, 900
sc.view_settings.view_transform = 'AgX'
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.08, 0.09, 0.11, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
for loc, energy, size in [((4, -5, 6), 900, 3), ((-5, 3, 4), 350, 4), ((0, 6, 2), 200, 3)]:
    bpy.ops.object.light_add(type='AREA', location=loc)
    l = bpy.context.object; l.data.energy = energy; l.data.size = size
    l.rotation_euler = (Vector((0, 0, 0.9)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam)
sc.camera = cam; cam.data.lens = 50
poses = {'beauty': (-35, 22, 8.5), 'rear': (150, 20, 8.5), 'side': (-90, 5, 9), 'top': (-35, 60, 9)}
for v in views:
    yaw, pitch, dist = poses[v]
    a, p = math.radians(yaw), math.radians(pitch)
    # yaw measured from car front (+glTF Z = Blender -Y)
    d = Vector((math.sin(a) * math.cos(p), -math.cos(a) * math.cos(p), math.sin(p)))
    cam.location = Vector((0, 0, 0.9)) + d * dist
    cam.rotation_euler = (Vector((0, 0, 0.85)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = out.replace('.png', f'-{v}.png')
    bpy.ops.render.render(write_still=True)
