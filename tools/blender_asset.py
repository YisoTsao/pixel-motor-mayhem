"""Run after vehicle.py via Blender --background --factory-startup --python."""
import bpy, json
from pathlib import Path
data=json.loads(Path('public/assets/cherry.json').read_text())
verts=[]; faces=[]; colors=[]; lookup={}
for color,quad in data['quads']:
    face=[]
    for x,y,z in quad:
        point=(x,-z,y)
        if point not in lookup:
            lookup[point]=len(verts); verts.append(point)
        face.append(lookup[point])
    faces.append(face); colors.append(color)
bpy.ops.object.select_all(action='DESELECT')
mesh=bpy.data.meshes.new('Cherry Bomb exterior')
mesh.from_pydata(verts,[],faces)
assert not mesh.validate()
obj=bpy.data.objects.new(data['assetId'],mesh)
bpy.context.collection.objects.link(obj)
for hexcolor in data['palette']:
    mat=bpy.data.materials.new(hexcolor)
    rgb=[n/255 for n in bytes.fromhex(hexcolor[1:])]
    mat.diffuse_color=[((v+.055)/1.055)**2.4 if v>.04045 else v/12.92 for v in rgb]+[1]
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=mat.diffuse_color
    shader.inputs['Roughness'].default_value=.85
    mesh.materials.append(mat)
for poly,index in zip(mesh.polygons,colors):poly.material_index=index
obj.select_set(True)
# Separate flush opaque glazing prevents each volume slice from reading as a
# horizontal windshield louvre. All panels share the underlying cabin profile.
from mathutils import Vector
glass_faces=[];glass_verts=[];glass_colors=[]
def panel(corners,material):
    points=list(map(Vector,corners))
    if (points[1]-points[0]).cross(points[2]-points[0]).dot(outward)<0:
        corners=corners[::-1]
    first=len(glass_verts)
    glass_verts.extend((x,-z,y) for x,y,z in corners)
    glass_faces.append(tuple(range(first,first+len(corners))))
    glass_colors.append(material)
def windshield(u,v,depth=0):
    h=.035+.51*v
    return ((2*u-1)*(.87-.4*h),.82+h,.64-1.04*h+.069+depth)
def sidewindow(side):
    def point(u,v,depth=0):
        h=.035+.51*v
        rear=-1.36+.78*h
        return (side*(.87-.4*h+.051+depth),.82+h,rear+(1.98-1.82*h)*u)
    return point
for point,outward in [(windshield,Vector((0,0,1))),(sidewindow(-1),Vector((-1,0,0))),(sidewindow(1),Vector((1,0,0)))]:
    def pane(u0,v0,u1,v1,mat,depth=0):
        panel([point(u0,v0,depth),point(u1,v0,depth),point(u1,v1,depth),point(u0,v1,depth)],mat)
    pane(0,0,1,1,7)
    pane(.025,.065,.975,.935,4,.004)
    panel([point(.06,.075,.006),point(.25,.075,.006),point(.47,.925,.006),point(.28,.925,.006)],5)
    if point!=windshield:pane(.35,.04,.381,.96,7,.009)
glass=bpy.data.meshes.new('Fitted glass and window channels')
glass.from_pydata(glass_verts,[],glass_faces)
for material in mesh.materials:glass.materials.append(material)
for poly,mat_index in zip(glass.polygons,glass_colors):poly.material_index=mat_index
windows=bpy.data.objects.new('Opaque glazing',glass)
bpy.context.collection.objects.link(windows);windows.parent=obj;windows.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(Path('public/assets/cherry.glb').resolve()),use_selection=True)

# The editable body and named mounts can be inspected without the live editor.
for name,point in data['sockets'].items():
    socket=bpy.data.objects.new(name,None)
    socket.empty_display_type='ARROWS'
    socket.empty_display_size=.16
    socket.location=(point[0],-point[2],point[1])
    socket.parent=obj
    bpy.context.collection.objects.link(socket)
for item in list(bpy.context.scene.objects):
    if item!=obj and item.parent!=obj:
        bpy.data.objects.remove(item,do_unlink=True)
bpy.context.view_layer.objects.active=obj
bpy.context.preferences.filepaths.save_version=1
source=Path('art/vehicles/cherry-bomb-body.blend')
source.parent.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.save_as_mainfile(filepath=str(source.resolve()),compress=True)
