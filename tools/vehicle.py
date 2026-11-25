"""Create the authored Cherry Bomb volume, slice atlas and merged exterior faces."""
import json
from pathlib import Path
from PIL import Image
from math import hypot

out = Path('public/assets')
out.mkdir(exist_ok=True, parents=True)
palette = ['#AC3335','#C63832','#E14E3E','#F5E6C8','#263447','#233F55','#3B6078','#A8B1B0','#813838','#E8B84D']
size = (34, 24, 68)
voxels = {}
for i in range(size[0]):
    for k in range(size[2]):
        x, z = (i-16.5)/16, (k-33.5)/16
        edge = max(0, abs(z)-1.75)
        width = .93 + .08*max(0, 1-abs(abs(z)-1.32)*2) - .47*edge
        for j in range(size[1]):
            y = (j+.5)/16
            color = None
            arch = hypot(abs(z)-1.325, y-.34)
            top = .81 + .13*max(0, 1-abs(abs(z)-1.325)) - .12*edge
            top += .075*max(0,1-abs(abs(x)-.76)*6)*max(0,1-abs(abs(z)-1.325)*1.6)
            if abs(x)<width and .27<y<top and (abs(x)<.65 or arch>.405):
                color = 0 if y<.46 else 1
                if top-y<.08: color=2
                if .11<abs(x)<.28 and top-y<.13: color=3
                if abs(x)>.84 and .51<y<.57: color=7
                if z>1.99 and .44<y<.76:
                    color=3 if hypot(abs(x)-.63,y-.65)<.113 else (7 if j%2 else 4)
                if z<-1.99 and .52<y<.69: color=8 if abs(x)<.56 else 9
            h=max(0,y-.82)
            if y>=.78 and y<1.45 and -1.36+h*.78<z<.64-h*1.04 and abs(x)<.87-h*.4:
                color=5 if y<1.36 else (3 if .11<abs(x)<.28 else 1)
                if y<1.36 and (abs(z+.4)<.08 or (z < -1.22+h*.78 and abs(x)>.58)): color=1
                if y<1.36 and abs(x)<.61 and z>.46-h*1.04: color=6
            if abs(z)>2.00 and abs(x)<.86 and .32<y<.45: color=7
            if color is not None: voxels[i,j,k]=color
atlas=Image.new('RGBA',(38*6,72*4))
rects=[]
for j in range(24):
    ox,oy=(j%6)*38+2,(j//6)*72+2
    rects.append(dict(layer=j,page=0,rect=[ox,oy,34,68]))
for (x,y,z),c in voxels.items():
    ox,oy,*_=rects[y]['rect']
    atlas.putpixel((ox+x,oy+67-z),tuple(bytes.fromhex(palette[c][1:]))+(255,))
atlas.save(out/'cherry-stack.png')
# Merge coplanar adjacent cells of one color into rectangles.
quads=[]
for axis in range(3):
    u,v=(axis+1)%3,(axis+2)%3
    for sign in (-1,1):
        planes={}
        for p,c in voxels.items():
            n=list(p); n[axis]+=sign
            if tuple(n) not in voxels:
                planes.setdefault(p[axis]+int(sign>0),{})[p[u],p[v]]=c
        for layer,cells in planes.items():
            while cells:
                a,b=next(iter(cells)); c=cells[a,b]; w=h=1
                while cells.get((a+w,b))==c:w+=1
                while all(cells.get((a+i,b+h))==c for i in range(w)):h+=1
                for i in range(w):
                    for j in range(h):del cells[a+i,b+j]
                corners=[]
                for du,dv in [(0,0),(w,0),(w,h),(0,h)]:
                    p=[0,0,0];p[axis]=layer;p[u]=a+du;p[v]=b+dv
                    corners.append([(p[0]-17)/16,p[1]/16,(p[2]-34)/16])
                quads.append([c,corners if sign>0 else corners[::-1]])
asset=dict(schemaVersion=1,assetId='vehicle_cherry_bomb_body',unit='m',axis=dict(up='+Y',forward='+Z',sliceOrder='bottom_to_top',imageRowDirection='-Z'),voxelSize=1/16,sliceSize=[34,68],layerCount=24,gridOrigin=[-17/16,0,-34/16],pivot=[0,0,0],atlas=dict(pages=['cherry-stack.png'],padding=2,layout='explicit_rects'),slices=rects,palette=palette,quads=quads,sockets=dict(cockpit_eye=[0,1.16,.08],rear_kit=[0,.89,-1.85],**{f'wheel_{a}{b}':[x,.34,z] for a,z in [('F',1.325),('R',-1.325)] for b,x in [('L',.8),('R',-.8)]}),collider=dict(shape='roundCuboid',halfExtents=[.88,.24,1.91],offset=[0,.52,0]))
asset.update(mesh='cherry.glb',bounds=dict(min=[min(p[a] for _,quad in quads for p in quad) for a in range(3)],max=[max(p[a] for _,quad in quads for p in quad) for a in range(3)]))
asset['collider']['roundRadius']=.055
(out/'cherry.json').write_text(json.dumps(asset,separators=(',',':')))
print(len(voxels),'occupied cells,',len(quads),'merged quads')
