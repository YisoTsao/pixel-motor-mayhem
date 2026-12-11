"""Racing VFX asset generator (docs/vfx/RACING_VFX_SPEC.md).

Builds the four core racing effects in Blender and renders their atlas
frames with an orthographic camera on a transparent film:

  smoke   three cartoon cloud clusters (chunky / layered / trailing): 5-12
          overlapping smooth lobes each, three-tone toon shading (cream,
          light grey, blue grey) with crease shading where lobes meet and an
          inverted-hull comic outline; 8 frames from forming to breaking up.
  skid    three tileable tire-mark strips (thin / standard / heavy): two
          scrub edges, tread grooves and broken rubber granules, periodic
          along the long axis.
  nitro   short / medium / long energy flames: core, main and outer layers
          rendered separately (they become the B, G and R channels of a
          linear mask the game colours per nitro part), 8-frame loop.
  sparks  eight comic metal-scrape spark shapes coloured core #FFF5CF,
          main #FFB13B, tail #F46928.

Frames land in art-source/vfx/renders/<asset>/; tools/blender/vfx/bake_atlas.py
packs them into public/assets/vfx atlases. Each asset also saves its .blend
under art-source/vfx/ and a beauty preview under art-source/vfx/previews/.

  Blender -b --factory-startup --python-exit-code 1 \
      --python tools/blender/vfx/generate.py -- [smoke|skid|nitro|sparks|all]
"""
import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
SRC = os.path.join(ROOT, 'art-source', 'vfx')
RENDERS = os.path.join(SRC, 'renders')
PREVIEWS = os.path.join(SRC, 'previews')
CELL = 256
PAD = 8


def hex_rgb(h):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    # Emission colours are linear; convert so the Standard view shows the hex.
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb) + (1.0,)


def reset(view='Standard'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'BLENDER_EEVEE'
    s.render.film_transparent = True
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.image_settings.color_depth = '8'
    s.view_settings.view_transform = view
    s.view_settings.look = 'None'
    s.render.filter_size = 1.2
    try:
        s.eevee.taa_render_samples = 32
    except AttributeError:
        pass
    world = bpy.data.worlds.new('World')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.0
    s.world = world
    return s


def ortho_camera(s, centre=(0, 0), scale=2.0, res=(CELL, CELL)):
    """Front view: camera on -Y looking +Y; X right, Z up."""
    cam_data = bpy.data.cameras.new('VFXCam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = scale
    cam = bpy.data.objects.new('VFXCam', cam_data)
    s.collection.objects.link(cam)
    cam.location = (centre[0], -20, centre[1])
    cam.rotation_euler = (math.pi / 2, 0, 0)
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = res
    s.render.resolution_percentage = 100
    return cam


def render(s, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def emission_material(name, color, strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = color
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def polygon(name, points, material, y=0.0):
    """A flat filled polygon in the XZ plane (fan from its first point)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, z)) for x, z in points]
    for i in range(1, len(verts) - 1):
        try:
            bm.faces.new((verts[0], verts[i], verts[i + 1]))
        except ValueError:
            pass
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = False
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


# --------------------------------------------------------------------------
# Drift smoke
# --------------------------------------------------------------------------

SMOKE_LIGHT = '#F7F2E7'  # cream white (lit)
SMOKE_MID = '#CDCEDD'    # grey white
SMOKE_SHADOW = '#9099BA'  # blue grey
SMOKE_LINE = '#6F7895'   # comic outline / crease


def toon_material():
    """Three-tone cel ramp on N.L, crease darkening from ambient occlusion."""
    m = bpy.data.materials.new('SmokeToon')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    dot = nt.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    light = Vector((-0.45, -0.62, 0.64)).normalized()
    dot.inputs[1].default_value = light
    nt.links.new(geo.outputs['Normal'], dot.inputs[0])
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = 0.35
    ao.samples = 16
    # term = N.L * 0.5 + 0.5, pushed down in creases.
    half = nt.nodes.new('ShaderNodeMath')
    half.operation = 'MULTIPLY_ADD'
    half.inputs[1].default_value = 0.5
    half.inputs[2].default_value = 0.5
    nt.links.new(dot.outputs['Value'], half.inputs[0])
    crease = nt.nodes.new('ShaderNodeMath')
    crease.operation = 'MULTIPLY'
    aomap = nt.nodes.new('ShaderNodeMapRange')
    aomap.inputs['From Min'].default_value = 0.0
    aomap.inputs['From Max'].default_value = 1.0
    aomap.inputs['To Min'].default_value = 0.55
    aomap.inputs['To Max'].default_value = 1.0
    nt.links.new(ao.outputs['AO'], aomap.inputs['Value'])
    nt.links.new(half.outputs[0], crease.inputs[0])
    nt.links.new(aomap.outputs[0], crease.inputs[1])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    r = ramp.color_ramp
    r.interpolation = 'EASE'
    r.elements[0].position = 0.46
    r.elements[0].color = hex_rgb(SMOKE_SHADOW)
    r.elements[1].position = 0.52
    r.elements[1].color = hex_rgb(SMOKE_MID)
    e = r.elements.new(0.68)
    e.color = hex_rgb(SMOKE_MID)
    e = r.elements.new(0.74)
    e.color = hex_rgb(SMOKE_LIGHT)
    nt.links.new(crease.outputs[0], ramp.inputs['Fac'])
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(ramp.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def outline_material():
    m = emission_material('SmokeLine', hex_rgb(SMOKE_LINE))
    m.use_backface_culling = True
    return m


def smoke_lobes(kind, seed):
    """Base lobes (x, z, radius, y) of one cloud variant, before animation."""
    rnd = random.Random(seed)
    lobes = []
    if kind == 'chunky':
        # Dome: a broad base row, a second row and one or two crowns.
        for i in range(4):
            lobes.append((-0.95 + i * 0.63 + rnd.uniform(-0.06, 0.06), 0.0, rnd.uniform(0.42, 0.52)))
        for i in range(3):
            lobes.append((-0.62 + i * 0.62 + rnd.uniform(-0.08, 0.08), 0.48 + rnd.uniform(-0.05, 0.05), rnd.uniform(0.44, 0.58)))
        lobes.append((-0.12 + rnd.uniform(-0.1, 0.1), 0.92, rnd.uniform(0.40, 0.48)))
        lobes.append((0.42, 0.82, 0.30))
    elif kind == 'layered':
        # Stacked tiers, wider than tall, smaller lobes.
        for i in range(6):
            lobes.append((-1.25 + i * 0.5 + rnd.uniform(-0.05, 0.05), 0.0, rnd.uniform(0.27, 0.36)))
        for i in range(4):
            lobes.append((-0.8 + i * 0.52 + rnd.uniform(-0.06, 0.06), 0.36, rnd.uniform(0.30, 0.40)))
        lobes.append((-0.3, 0.68, 0.32))
        lobes.append((0.22, 0.66, 0.28))
    else:  # trailing: big head, lobes shrinking toward a wispy tail on +x
        for i in range(9):
            t = i / 8
            lobes.append((-1.05 + t * 2.4, 0.18 * math.sin(t * 3.0) + t * 0.22 + rnd.uniform(-0.05, 0.05), 0.55 - 0.38 * t + rnd.uniform(-0.03, 0.03)))
        lobes.append((-0.75, 0.45, 0.38))
        lobes.append((-0.25, 0.38, 0.30))
    return [(x, z, r, rnd.uniform(-0.25, 0.25), rnd.uniform(0.6, 1.4), rnd.uniform(0, math.tau)) for x, z, r in lobes]


def smooth_step(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def smoke_frame(lobes, f, frames=8):
    """Lobes at frame f: tight -> swelling -> breaking apart (spec section 3)."""
    t = f / (frames - 1)
    form = smooth_step(0.0, 0.3, t)
    spread = 0.6 + 0.45 * smooth_step(0.0, 0.75, t)
    out = []
    cx = sum(l[0] for l in lobes) / len(lobes)
    cz = sum(l[1] for l in lobes) / len(lobes)
    for x, z, r, y, k, phase in lobes:
        dx, dz = x - cx, z - cz
        # Break-up: lobes drift apart (and up) after 55 % of the life.
        late = smooth_step(0.55, 1.0, t)
        drift = 0.16 * late * k
        px = cx + dx * spread + math.cos(phase) * drift
        pz = cz + dz * spread + abs(math.sin(phase)) * drift * 0.8 + 0.25 * late
        radius = r * (0.62 + 0.38 * form)
        # Each lobe shrinks away at its own pace near the end.
        radius *= max(0.0, 1.0 - smooth_step(0.5, 1.0, t) * (0.22 + 0.42 * k))
        if radius > 0.06:
            out.append((px, y * (0.8 + 0.4 * t), pz, radius))
    return out


def build_cloud(lobes, toon, line, outline=0.045):
    objs = []
    for i, (x, y, z, r) in enumerate(lobes):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=(x, y, z))
        o = bpy.context.active_object
        o.name = f'Lobe{i}'
        bpy.ops.object.shade_smooth()
        o.data.materials.append(toon)
        objs.append(o)
        # Inverted hull: a slightly larger flipped shell, front faces culled.
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r + outline, location=(x, y + 0.02, z))
        h = bpy.context.active_object
        h.name = f'Lobe{i}Line'
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.flip_normals()
        bpy.ops.object.mode_set(mode='OBJECT')
        bpy.ops.object.shade_smooth()
        h.data.materials.append(line)
        objs.append(h)
    return objs


def clear_objects(objs):
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)


def gen_smoke():
    variants = {'chunky': 11, 'layered': 23, 'trailing': 37}
    for kind, seed in variants.items():
        s = reset()
        toon, line = toon_material(), outline_material()
        base = smoke_lobes(kind, seed)
        frames = [smoke_frame(base, f) for f in range(8)]
        # One camera for all frames so the atlas shows the real growth.
        xs = [v for fr in frames for (x, y, z, r) in fr for v in (x - r, x + r)]
        zs = [v for fr in frames for (x, y, z, r) in fr for v in (z - r, z + r)]
        w, h = max(xs) - min(xs) + 0.2, max(zs) - min(zs) + 0.2
        centre = ((max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2)
        ortho_camera(s, centre, max(w, h) * CELL / (CELL - 2 * PAD - 4))
        for f, lobes in enumerate(frames):
            objs = build_cloud(lobes, toon, line)
            render(s, os.path.join(RENDERS, f'smoke_{kind}', f'f{f}.png'))
            clear_objects(objs)
        # Keep the mature frame (3) in the .blend for inspection and GLB.
        build_cloud(frames[3], toon, line)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, f'smoke_{kind}.blend'))
        if kind == 'chunky':
            # Optional low-poly comparison mesh (lab only, never used on phones).
            for o in list(s.objects):
                o.select_set(o.type == 'MESH' and not o.name.endswith('Line'))
            bpy.ops.export_scene.gltf(filepath=os.path.join(SRC, 'smoke_chunky_mesh.glb'), use_selection=True, export_apply=True)
    smoke_preview()


def smoke_preview():
    """Perspective beauty shot: the three variants side by side on asphalt."""
    s = reset()
    s.render.film_transparent = False
    s.world.node_tree.nodes['Background'].inputs[0].default_value = hex_rgb('#1B2236')
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    toon, line = toon_material(), outline_material()
    for i, (kind, seed) in enumerate({'chunky': 11, 'layered': 23, 'trailing': 37}.items()):
        for f, frame in ((1, 0), (3, 1), (7, 2)):
            lobes = [(x + i * 3.4 - 3.4, y + frame * 3.0, z, r) for x, y, z, r in smoke_frame(smoke_lobes(kind, seed), f)]
            build_cloud(lobes, toon, line)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 4, -0.55))
    bpy.context.active_object.data.materials.append(emission_material('Asphalt', hex_rgb('#2E3240')))
    cam_data = bpy.data.cameras.new('Preview')
    cam_data.lens = 35
    cam = bpy.data.objects.new('Preview', cam_data)
    s.collection.objects.link(cam)
    cam.location = (0, -9.5, 4.2)
    cam.rotation_euler = (math.radians(72), 0, 0)
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = 1280, 640
    render(s, os.path.join(PREVIEWS, 'smoke_preview.png'))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, 'smoke_preview.blend'))


# --------------------------------------------------------------------------
# Skid marks: tileable strip, rendered as a linear mask (R coverage, G detail)
# --------------------------------------------------------------------------

def skid_material(kind):
    """Coverage in R and granule detail in G from periodic 3D noise."""
    m = bpy.data.materials.new('Skid_' + kind)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    tc = N('ShaderNodeTexCoord')
    sep = N('ShaderNodeSeparateXYZ')
    L(tc.outputs['UV'], sep.inputs[0])
    # Periodic along v: wrap v (0..1) onto a circle of circumference 4 units.
    ang = N('ShaderNodeMath'); ang.operation = 'MULTIPLY'; ang.inputs[1].default_value = math.tau
    L(sep.outputs['Y'], ang.inputs[0])
    cos = N('ShaderNodeMath'); cos.operation = 'COSINE'
    sin = N('ShaderNodeMath'); sin.operation = 'SINE'
    L(ang.outputs[0], cos.inputs[0]); L(ang.outputs[0], sin.inputs[0])
    rc = N('ShaderNodeMath'); rc.operation = 'MULTIPLY'; rc.inputs[1].default_value = 0.64
    rs = N('ShaderNodeMath'); rs.operation = 'MULTIPLY'; rs.inputs[1].default_value = 0.64
    L(cos.outputs[0], rc.inputs[0]); L(sin.outputs[0], rs.inputs[0])
    ux = N('ShaderNodeMath'); ux.operation = 'MULTIPLY'; ux.inputs[1].default_value = 2.0
    L(sep.outputs['X'], ux.inputs[0])
    comb = N('ShaderNodeCombineXYZ')
    L(ux.outputs[0], comb.inputs[0]); L(rc.outputs[0], comb.inputs[1]); L(rs.outputs[0], comb.inputs[2])
    grain = N('ShaderNodeTexNoise'); grain.inputs['Scale'].default_value = 26.0
    grain.inputs['Detail'].default_value = 3.0; grain.inputs['Roughness'].default_value = 0.7
    L(comb.outputs[0], grain.inputs['Vector'])
    breaks = N('ShaderNodeTexNoise'); breaks.inputs['Scale'].default_value = 2.6
    breaks.inputs['Detail'].default_value = 1.0
    L(comb.outputs[0], breaks.inputs['Vector'])
    # Across the strip: soft side falloff, two darker scrub edges, grooves.
    u = sep.outputs['X']
    centred = N('ShaderNodeMath'); centred.operation = 'SUBTRACT'; centred.inputs[1].default_value = 0.5
    L(u, centred.inputs[0])
    au = N('ShaderNodeMath'); au.operation = 'ABSOLUTE'
    L(centred.outputs[0], au.inputs[0])
    width = {'thin': 0.30, 'standard': 0.40, 'heavy': 0.46}[kind]
    side = N('ShaderNodeMapRange')
    side.inputs['From Min'].default_value = width - 0.022
    side.inputs['From Max'].default_value = width
    side.inputs['To Min'].default_value = 1.0
    side.inputs['To Max'].default_value = 0.0
    side.interpolation_type = 'SMOOTHSTEP'
    L(au.outputs[0], side.inputs['Value'])
    edge = N('ShaderNodeMapRange')  # peak near the two scrub edges
    edge.inputs['From Min'].default_value = width - 0.10
    edge.inputs['From Max'].default_value = width - 0.03
    edge.inputs['To Min'].default_value = 0.0
    edge.inputs['To Max'].default_value = 1.0
    edge.interpolation_type = 'SMOOTHSTEP'
    L(au.outputs[0], edge.inputs['Value'])
    grooves = N('ShaderNodeTexWave')
    grooves.wave_type = 'BANDS'
    grooves.bands_direction = 'X'
    grooves.inputs['Scale'].default_value = {'thin': 4.0, 'standard': 6.0, 'heavy': 7.0}[kind]
    grooves.inputs['Distortion'].default_value = 0.0
    L(tc.outputs['UV'], grooves.inputs['Vector'])
    groove = N('ShaderNodeMapRange')
    groove.inputs['From Min'].default_value = 0.0
    groove.inputs['From Max'].default_value = 1.0
    groove.inputs['To Min'].default_value = 0.62
    groove.inputs['To Max'].default_value = 1.0
    L(grooves.outputs['Fac'], groove.inputs['Value'])
    # Granules: broken rubber, more holes on the thin (grip loss) mark.
    gmap = N('ShaderNodeMapRange')
    lo = {'thin': 0.50, 'standard': 0.44, 'heavy': 0.38}[kind]
    gmap.inputs['From Min'].default_value = lo
    gmap.inputs['From Max'].default_value = lo + 0.12
    gmap.inputs['To Min'].default_value = 0.25
    gmap.inputs['To Max'].default_value = 1.0
    L(grain.outputs['Fac'], gmap.inputs['Value'])
    bmap = N('ShaderNodeMapRange')
    bmap.inputs['From Min'].default_value = 0.3
    bmap.inputs['From Max'].default_value = 0.6
    bmap.inputs['To Min'].default_value = {'thin': 0.35, 'standard': 0.6, 'heavy': 0.82}[kind]
    bmap.inputs['To Max'].default_value = 1.0
    L(breaks.outputs['Fac'], bmap.inputs['Value'])
    body = N('ShaderNodeMath'); body.operation = 'MULTIPLY'
    L(groove.outputs[0], body.inputs[0]); L(gmap.outputs[0], body.inputs[1])
    edged = N('ShaderNodeMath'); edged.operation = 'MAXIMUM'
    eboost = N('ShaderNodeMath'); eboost.operation = 'MULTIPLY'; eboost.inputs[1].default_value = 0.95
    L(edge.outputs[0], eboost.inputs[0])
    L(body.outputs[0], edged.inputs[0]); L(eboost.outputs[0], edged.inputs[1])
    cov = N('ShaderNodeMath'); cov.operation = 'MULTIPLY'
    L(edged.outputs[0], cov.inputs[0]); L(side.outputs[0], cov.inputs[1])
    cov2 = N('ShaderNodeMath'); cov2.operation = 'MULTIPLY'; cov2.use_clamp = True
    L(cov.outputs[0], cov2.inputs[0]); L(bmap.outputs[0], cov2.inputs[1])
    rgb = N('ShaderNodeCombineColor')
    L(cov2.outputs[0], rgb.inputs[0])
    L(grain.outputs['Fac'], rgb.inputs[1])
    em = N('ShaderNodeEmission')
    L(rgb.outputs[0], em.inputs['Color'])
    L(em.outputs[0], out.inputs[0])
    return m


def gen_skid():
    for kind in ('thin', 'standard', 'heavy'):
        s = reset('Raw')
        s.render.film_transparent = False
        s.render.filter_size = 0.8
        bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0), rotation=(math.pi / 2, 0, 0))
        plane = bpy.context.active_object
        plane.scale = (1, 2, 1)
        plane.data.materials.append(skid_material(kind))
        ortho_camera(s, (0, 0), 2.0, (256, 512))
        render(s, os.path.join(RENDERS, 'skid', f'{kind}.png'))
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, f'skid_marks_{kind}.blend'))
    # Keep the spec name for the combined source file too.
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, 'skid_marks.blend'))


# --------------------------------------------------------------------------
# Nitro flames: three layers -> R outer, G main, B core (linear mask)
# --------------------------------------------------------------------------

def flame_layers(length, f, frames=8):
    """2D outlines (x along the jet, z across) of the three flame layers.

    Every moving term is periodic in f / frames, so the 8 frames loop.
    """
    ph = math.tau * f / frames
    layers = {'outer': [], 'main': [], 'core': []}

    def tongue(lt, base_w, centre0, centre1, bend, power=1.5, n=36):
        top, bot = [], []
        for i in range(n + 1):
            t = i / n
            x = t * lt
            centre = centre0 + (centre1 - centre0) * t + bend * math.sin(math.pi * t)
            # Round shoulder at the nozzle, long needle tip.
            w = base_w * min(1.0, (t + 0.04) / 0.16) ** 0.5 * (1 - t) ** power
            top.append((x, centre + w))
            bot.append((x, centre - w))
        return [(0.0, centre0)] + top + list(reversed(bot))

    # Core: a white comet head hugging the nozzle with a pointed tail.
    lc = 0.34 * length * (1 + 0.05 * math.sin(ph))
    layers['core'].append(tongue(lc, 0.085, 0.0, 0.0, 0.0, power=1.1))
    # Main: a slim energy cone, sides rippling backwards along the jet.
    lm = 0.66 * length * (1 + 0.05 * math.sin(ph * 2 + 0.5))
    layers['main'].append(tongue(lm, 0.13, 0.0, 0.0, 0.012 * math.sin(ph * 2), power=1.25))
    # Outer: long sharp tongues (nearly parallel) of different reach.
    for k, (off, reach, p, w) in enumerate([(0.0, 1.0, 0.2, 0.15), (0.055, 0.86, 1.4, 0.075),
                                             (-0.06, 0.80, 2.6, 0.075), (0.10, 0.62, 3.7, 0.05),
                                             (-0.105, 0.58, 4.9, 0.05)]):
        lt = length * reach * (0.93 + 0.07 * math.sin(ph + p))
        layers['outer'].append(tongue(lt, w, off * 0.4, off * 1.25, 0.025 * math.sin(ph + p * 1.7), power=1.6))
    # Trailing energy shards sliding down the jet over the loop.
    for k in range(3):
        u = ((f / frames) + k / 3) % 1.0
        x = length * (0.66 + 0.32 * u)
        z = (0.075 if k % 2 else -0.06) * (1 + 0.6 * u)
        sz = 0.032 * (1 - u) + 0.01
        layers['outer'].append([(x - sz * 3.2, z), (x, z + sz), (x + sz * 3.2, z), (x, z - sz)])
    return layers


def gen_nitro():
    white = None
    for name, length in (('short', 1.0), ('medium', 1.35), ('long', 1.7)):
        s = reset('Raw')
        white = emission_material('Mask', (1, 1, 1, 1))
        # Flame from x=0 to x=length: fill the cell width.
        ortho_camera(s, (length / 2, 0), length * CELL / (CELL - 2 * PAD - 4))
        for f in range(8):
            for layer, outlines in flame_layers(length, f).items():
                objs = [polygon(f'{layer}{i}', pts, white) for i, pts in enumerate(outlines)]
                render(s, os.path.join(RENDERS, f'nitro_{name}', f'f{f}_{layer}.png'))
                clear_objects(objs)
        for layer, outlines in flame_layers(length, 0).items():
            for i, pts in enumerate(outlines):
                polygon(f'{layer}{i}', pts, white, y={'core': -0.02, 'main': -0.01, 'outer': 0.0}[layer])
        if name == 'medium':
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, 'nitro_flames.blend'))
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, f'nitro_flames_{name}.blend'))


# --------------------------------------------------------------------------
# Collision sparks: 8 shapes, 2 columns x 4 rows of 256 x 128 cells
# --------------------------------------------------------------------------

SPARK_CORE, SPARK_MAIN, SPARK_TAIL = '#FFF5CF', '#FFB13B', '#F46928'


def spark_material(radial=False):
    m = bpy.data.materials.new('SparkRadial' if radial else 'SparkLinear')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    r = ramp.color_ramp
    if radial:
        # Distance from the object origin: white core -> gold -> orange rim.
        length = nt.nodes.new('ShaderNodeVectorMath')
        length.operation = 'LENGTH'
        nt.links.new(tc.outputs['Object'], length.inputs[0])
        scale = nt.nodes.new('ShaderNodeMath')
        scale.operation = 'MULTIPLY'
        scale.inputs[1].default_value = 1.0 / 0.55
        nt.links.new(length.outputs['Value'], scale.inputs[0])
        nt.links.new(scale.outputs[0], ramp.inputs['Fac'])
        r.elements[0].position = 0.12
        r.elements[0].color = hex_rgb(SPARK_CORE)
        r.elements[1].position = 0.9
        r.elements[1].color = hex_rgb(SPARK_TAIL)
        e = r.elements.new(0.42)
        e.color = hex_rgb(SPARK_MAIN)
    else:
        # Along the streak (object x from -1 tail to +1 head).
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(tc.outputs['Object'], sep.inputs[0])
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = -1.0
        mr.inputs['From Max'].default_value = 1.0
        nt.links.new(sep.outputs['X'], mr.inputs['Value'])
        nt.links.new(mr.outputs[0], ramp.inputs['Fac'])
        r.elements[0].position = 0.0
        r.elements[0].color = hex_rgb(SPARK_TAIL)
        r.elements[1].position = 0.86
        r.elements[1].color = hex_rgb(SPARK_CORE)
        e = r.elements.new(0.45)
        e.color = hex_rgb(SPARK_MAIN)
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(ramp.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def streak(length, width, curve=0.0, head=0.82):
    """Tapered streak from (-length, 0) tail to (+length*?, 0) head."""
    pts = []
    n = 24
    top, bot = [], []
    for i in range(n + 1):
        t = i / n  # 0 tail .. 1 head
        x = -1 + 2 * t
        w = width * (t ** 1.6 if t < head else (1 - (t - head) / (1 - head)) ** 0.6)
        z = curve * (1 - (2 * t - 1) ** 2)
        top.append((x, z + w))
        bot.append((x, z - w))
    pts = [(1.0, 0.0)] + list(reversed(top)) + bot
    return [(x * length, z) for x, z in pts]


def star(points, outer, inner, rot=0.0):
    pts = [(0.0, 0.0)]
    for i in range(points * 2 + 1):
        a = rot + math.pi * i / points
        r = outer if i % 2 == 0 else inner
        pts.append((math.cos(a) * r, math.sin(a) * r))
    return pts


def gen_sparks():
    s = reset()
    linear, radial = spark_material(), spark_material(True)
    shapes = [
        ('streak_long', [(streak(1.0, 0.07), linear)]),
        ('streak_medium', [(streak(0.8, 0.10), linear)]),
        ('wedge', [(streak(0.62, 0.20, head=0.7), linear)]),
        ('star4', [(star(4, 0.55, 0.10), radial)]),
        ('burst', [(star(6, 0.40, 0.13, 0.3), radial), (star(3, 0.26, 0.06, 0.1), radial)]),
        ('dots', [(star(8, 0.13, 0.11), radial)]),
        ('chip', [([(0, 0), (-0.32, -0.12), (0.06, -0.22), (0.38, 0.02), (0.1, 0.24), (-0.3, 0.14), (-0.32, -0.12)], radial)]),
        ('arc', [(streak(0.9, 0.05, curve=0.16), linear)]),
    ]
    ortho_camera(s, (0, 0), 2.0 * CELL / (CELL - 2 * PAD), (256, 128))
    for i, (name, parts) in enumerate(shapes):
        objs = []
        for k, (pts, mat) in enumerate(parts):
            if name == 'dots':
                for j, (dx, dz, r) in enumerate([(-0.5, 0.05, 0.7), (0.1, -0.1, 1.0), (0.6, 0.12, 0.55)]):
                    o = polygon(f'{name}{j}', [(x * r, z * r) for x, z in pts], mat)
                    o.location = (dx, -0.01 * j, dz)
                    objs.append(o)
                continue
            o = polygon(f'{name}{k}', pts, mat, y=-0.01 * k)
            if name in ('star4', 'burst', 'chip'):
                o.scale = (1.5, 1, 1.0) if name == 'star4' else (1.1, 1, 1.1)
            objs.append(o)
        render(s, os.path.join(RENDERS, 'sparks', f'{i}_{name}.png'))
        if i < len(shapes) - 1:
            clear_objects(objs)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, 'collision_sparks.blend'))


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    which = argv[0] if argv else 'all'
    os.makedirs(SRC, exist_ok=True)
    os.makedirs(PREVIEWS, exist_ok=True)
    jobs = {'smoke': gen_smoke, 'skid': gen_skid, 'nitro': gen_nitro, 'sparks': gen_sparks}
    for name, job in jobs.items():
        if which in (name, 'all'):
            print('[vfx] generating', name)
            job()
    print('[vfx] done', which)


main()
