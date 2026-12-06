"""Build the Motorville soda station in metres and export its game module."""
from math import cos, pi, sin
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)


def paint(name, hex_color):
    def linear(channel):
        return channel / 12.92 if channel < 0.04045 else ((channel + 0.055) / 1.055) ** 2.4

    rgb = [linear(int(hex_color[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*rgb, 1)
    material.use_nodes = True
    material.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (*rgb, 1)
    return material


cream = paint("Enamel cream", "f5e6c8")
red = paint("Cherry enamel", "d94b3d")
teal = paint("Petrol teal", "419e9b")
deep = paint("Bottle green", "26645d")
ink = paint("Ink navy", "263447")
glass = paint("Window blue", "4d7481")
glint = paint("Window highlight", "92babb")
metal = paint("Galvanized steel", "959d93")
concrete = paint("Forecourt concrete", "bda988")
gold = paint("Mustard accents", "e8b84d")


def position(x, z, h):
    return (x, -z, h)


def panel(name, material, x, z, h, width, depth, height, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position(x, z, h))
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = (width, depth, height)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    if bevel:
        edge = obj.modifiers.new("Rolled enamel edge", "BEVEL")
        edge.width = bevel
        edge.segments = 2
    return obj


def letterboard(name, words, material, x, z, h, size):
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = words
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.size = size
    curve.extrude = 0.012
    curve.materials.append(material)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.location = position(x, z, h)
    obj.rotation_euler.x = pi / 2
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")


def turned(name, x, z, rings):
    vertices = [
        position(x + radius * cos(i * pi / 8), z + radius * sin(i * pi / 8), height)
        for height, radius, _ in rings for i in range(16)
    ]
    faces = [tuple(range(16))]
    for j in range(len(rings) - 1):
        for i in range(16):
            k = (i + 1) % 16
            faces.append((16 * j + i, 16 * (j + 1) + i, 16 * (j + 1) + k, 16 * j + k))
    faces.append(tuple(reversed(range(len(vertices) - 16, len(vertices)))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for _, _, material in rings:
        if material.name not in mesh.materials:
            mesh.materials.append(material)
    for face in mesh.polygons:
        ring = 0 if face.index == 0 else min((face.index - 1) // 16, len(rings) - 1)
        face.material_index = mesh.materials.find(rings[ring][2].name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    # Split material slots into individual meshes for the game's vertex-color batcher.
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.separate(type="MATERIAL")
    bpy.ops.object.mode_set(mode="OBJECT")


panel("Station shell", teal, 0, 0, 2, 13, 6, 4, 0.25)
panel("Concrete toe", concrete, 0, 0, 0.20, 13.08, 6.12, 0.40, 0.08)
panel("Roof shadow", deep, 0, 0.65, 3.87, 13.5, 7.65, 0.28, 0.12)
panel("Rolled fascia", red, 0, 0.61, 4.17, 14.1, 7.8, 0.52, 0.23)
panel("Ivory roof cap", cream, 0, 0.62, 4.46, 13.85, 7.58, 0.18, 0.08)
panel("Rooftop sign cabinet", ink, 0, 3.7, 5.05, 8.9, 0.38, 1.07, 0.16)
panel("Rooftop sign face", red, 0, 3.91, 5.05, 8.55, 0.08, 0.83, 0.12)
letterboard("Motorville lettering", "MOTORVILLE  GAS", cream, 0, 3.96, 5.05, 0.62)
for x in (-4.25, -1.92, 1.92, 4.25):
    panel("Window enamel trim", cream, x, 3.0, 2.15, 2.08, 0.18, 1.87, 0.08)
    panel("Recessed glass", glass, x, 3.10, 2.15, 1.83, 0.06, 1.62)
    panel("Glass reflection", glint, x - 0.24, 3.14, 2.61, 0.9, 0.02, 0.12)
    panel("Sill", metal, x, 3.13, 1.16, 2.12, 0.22, 0.12, 0.04)
panel("Door jamb", ink, 0, 3.04, 1.46, 1.64, 0.22, 2.92, 0.04)
panel("Door enamel", cream, 0, 3.17, 1.45, 1.44, 0.06, 2.69)
panel("Door glass", glass, 0, 3.22, 1.86, 1.15, 0.05, 1.55)
panel("Door handle", gold, 0.49, 3.27, 1.21, 0.24, 0.11, 0.10)
for side in (-1, 1):
    for z in (-1.58, 1.28):
        panel("Side window trim", cream, side * 6.46, z, 2.13, 0.16, 1.9, 1.52, 0.05)
        panel("Side glass", glass, side * 6.55, z, 2.13, 0.05, 1.68, 1.3)
    panel("Side enamel stripe", red, side * 6.49, 0, 0.82, 0.10, 5.9, 0.15)
for x in (-4, 4):
    panel("Pump island", concrete, x, 7, 0.095, 2.4, 1.65, 0.19, 0.08)
    panel("Pump body", red, x, 7, 1.0, 1.02, 0.82, 1.62, 0.14)
    panel("Pump meter housing", cream, x, 7, 2.05, 1.14, 0.96, 0.85, 0.13)
    panel("Meter glass", ink, x, 7.49, 2.13, 0.78, 0.06, 0.32, 0.03)
    letterboard("Fuel meter numerals", "000", cream, x, 7.53, 2.13, 0.22)
    panel("Pump bumper", metal, x, 7, 0.38, 1.12, 0.88, 0.16, 0.04)
    curve = bpy.data.curves.new("Fuel hose", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 8
    curve.bevel_depth = 0.045
    curve.bevel_resolution = 1
    spline = curve.splines.new("BEZIER")
    points = [(0.42, 7.44, 2.03), (0.66, 7.49, 1.72), (0.66, 7.51, 0.51), (0.42, 7.46, 1.09)]
    spline.bezier_points.add(len(points) - 1)
    for point, (dx, z, height) in zip(spline.bezier_points, points):
        point.co = position(x + dx, z, height)
        point.handle_left_type = point.handle_right_type = "AUTO"
    curve.materials.append(ink)
    hose = bpy.data.objects.new("Fuel hose", curve)
    bpy.context.collection.objects.link(hose)
    bpy.ops.object.select_all(action="DESELECT")
    hose.select_set(True)
    bpy.context.view_layer.objects.active = hose
    bpy.ops.object.convert(target="MESH")

for x in (6.9, 9.1):
    for z in (-2.1, 0.1):
        panel("Tower foot", concrete, x, z, 0.21, 0.62, 0.64, 0.42, 0.07)
        panel("Tower steel leg", ink, x, z, 1.98, 0.25, 0.25, 3.8, 0.025)
panel("Tank platform", metal, 8, -1, 3.83, 3.04, 3.04, 0.26, 0.08)
turned("Sculpted soda bottle", 8, -1, [
    (3.94, 1.12, deep), (4.17, 1.55, deep), (4.62, 1.71, teal),
    (5.38, 1.67, teal), (5.55, 1.69, cream), (5.67, 1.71, red),
    (7.47, 1.71, cream), (7.60, 1.69, teal), (8.25, 1.60, teal),
    (8.88, 1.27, teal), (9.57, 0.77, deep), (10.20, 0.63, teal),
    (11.17, 0.63, cream), (11.22, 0.77, gold), (11.49, 0.77, gold),
    (11.59, 0.68, gold),
])
# The plate and lettering sit on the approach-facing side of the bottle.
panel("POP enamel plaque", red, 8, 0.59, 6.57, 2.58, 0.23, 1.53, 0.16)
letterboard("POP bottle label", "POP!", cream, 8, 0.72, 6.61, 0.94)

bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "art/environments/motorville-soda-station.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(ROOT / "public/assets/motorville-soda-station.glb"),
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_materials="EXPORT",
)
