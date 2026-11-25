"""Compare the exported atlas and mesh quad coverage at native grid resolution."""
from collections import Counter
from pathlib import Path
from PIL import Image
import json,struct
p=Path('public/assets')
d=json.loads((p/'cherry.json').read_text())
palette=[tuple(bytes.fromhex(c[1:]))+(255,) for c in d['palette']]
voxels={}
with Image.open(p/d['atlas']['pages'][0]) as im:
    assert im.mode=='RGBA'
    for j,s in enumerate(d['slices']):
        ox,oy,w,h=s['rect'];assert s['layer']==j and 0<=ox<=im.width-w and 0<=oy<=im.height-h
        for i in range(w):
            for k in range(h):
                rgba=im.getpixel((ox+i,oy+h-1-k));assert rgba[3] in (0,255)
                if rgba[3]:voxels[i,j,k]=palette.index(rgba)
expected=Counter()
for cell,col in voxels.items():
    for a in range(3):
        for side in [-1,1]:
            n=list(cell);n[a]+=side
            if tuple(n) not in voxels:expected[cell,a,side,col]+=1
actual=Counter()
for color,corners in d['quads']:
    pts=[[round((v-o)/d['voxelSize']) for v,o in zip(pt,d['gridOrigin'])] for pt in corners]
    axis=next(a for a in range(3) if len({pt[a] for pt in pts})==1);u,v=(axis+1)%3,(axis+2)%3
    du=pts[1][u]-pts[0][u];dv=pts[1][v]-pts[0][v]
    cross=du*(pts[2][v]-pts[0][v])-dv*(pts[2][u]-pts[0][u]);side=1 if cross>0 else -1
    for i in range(min(pt[u] for pt in pts),max(pt[u] for pt in pts)):
        for j in range(min(pt[v] for pt in pts),max(pt[v] for pt in pts)):
            q=pts[0].copy();q[axis]-=int(side>0);q[u]=i;q[v]=j
            actual[tuple(q),axis,side,color]+=1
assert actual==expected,'surface winding, overlap, palette or coverage differs from atlas'
b=(p/'cherry.glb').read_bytes()
assert b[:4]==b'glTF'
glb=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
for mat in glb['materials']:
    rgb=bytes.fromhex(mat['name'][1:])
    linear=[((n/255+.055)/1.055)**2.4 if n/255>.04045 else n/255/12.92 for n in rgb]
    assert max(abs(a-b) for a,b in zip(mat['pbrMetallicRoughness']['baseColorFactor'],linear))<1e-5
print(f'{len(voxels)} occupied cells; {sum(actual.values())} exposed unit faces; {len(actual)} unique; GLB palette verified')
