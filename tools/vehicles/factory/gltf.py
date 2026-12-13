"""GLB Exporter (contract v3, docs/vehicles/VEHICLE_ASSET_SPEC.md).

Written directly (like tools/blender_smooth_cars.py) so the file holds exactly
the runtime contract: vertex colours, one material per runtime class, node
hierarchy with empties for sockets and wheels, glTF extras for metadata.
Pure Python: no bpy needed, so tests can import it too.
"""
import json
import struct

from materials import RUNTIME, hex_linear


def weld(gr):
    seen, pos, nrm, col, remap = {}, [], [], [], []
    for p, nr, c in zip(gr['pos'], gr['nrm'], gr['col']):
        k = (*(round(v, 5) for v in p), *(round(v, 4) for v in nr), *(round(v, 4) for v in c))
        if k not in seen:
            seen[k] = len(pos)
            pos.append(p)
            nrm.append(nr)
            col.append(c)
        remap.append(seen[k])
    idx = [remap[i] for i in gr['idx']]
    # Welding can fold a sliver onto itself: drop triangles with a repeated corner.
    tris = [idx[i:i + 3] for i in range(0, len(idx), 3)]
    return dict(pos=pos, nrm=nrm, col=col, idx=[i for t in tris if len(set(t)) == 3 for i in t])


def write(path, root, colours, generator):
    """root: {'name', 'mesh': {material: {pos, nrm, col, idx}} | None,
    'translation', 'rotation', 'extras', 'children': [...]}.
    colours: base colour hex per shaded material ('paint', 'paint2', 'decal');
    the paint material is named after its hex (runtime contract)."""
    binary = bytearray()
    views, accessors, materials, meshes, nodes = [], [], [], [], []
    mat_index = {}

    def view(data, target):
        while len(binary) % 4:
            binary.append(0)
        views.append(dict(buffer=0, byteOffset=len(binary), byteLength=len(data), target=target))
        binary.extend(data)
        return len(views) - 1

    def material(name):
        if name not in mat_index:
            label = colours['paint'] if name == 'paint' else name
            base = list(hex_linear(colours[name])) if name in colours else [1, 1, 1]
            m = dict(name=label, pbrMetallicRoughness=dict(baseColorFactor=base + [1], metallicFactor=0, roughnessFactor=0.85))
            if name == 'glass':
                m['alphaMode'] = 'BLEND'
                m['pbrMetallicRoughness']['baseColorFactor'][3] = 0.38
            if name == 'chrome':
                m['pbrMetallicRoughness'].update(metallicFactor=1, roughnessFactor=0.3)
            if name in ('glow', 'tail'):
                m['emissiveFactor'] = [1, 1, 1]
            materials.append(m)
            mat_index[name] = len(materials) - 1
        return mat_index[name]

    def add_mesh(name, groups):
        prims = []
        for mat in RUNTIME:
            if mat not in groups or not groups[mat]['idx']:
                continue
            gr = weld(groups[mat])
            flat = lambda key: [c for p in gr[key] for c in p]  # noqa: E731
            pos, nrm, col = flat('pos'), flat('nrm'), flat('col')
            count = len(gr['pos'])
            accessors.append(dict(bufferView=view(struct.pack(f'<{len(pos)}f', *pos), 34962), componentType=5126, count=count,
                                  type='VEC3', min=[min(pos[i::3]) for i in range(3)], max=[max(pos[i::3]) for i in range(3)]))
            accessors.append(dict(bufferView=view(struct.pack(f'<{len(nrm)}f', *nrm), 34962), componentType=5126, count=count, type='VEC3'))
            accessors.append(dict(bufferView=view(struct.pack(f'<{len(col)}f', *col), 34962), componentType=5126, count=count, type='VEC3'))
            accessors.append(dict(bufferView=view(struct.pack(f'<{len(gr["idx"])}I', *gr['idx']), 34963), componentType=5125,
                                  count=len(gr['idx']), type='SCALAR'))
            k = len(accessors)
            prims.append(dict(attributes=dict(POSITION=k - 4, NORMAL=k - 3, COLOR_0=k - 2), indices=k - 1, material=material(mat)))
        if not prims:
            return None
        meshes.append(dict(name=name, primitives=prims))
        return len(meshes) - 1

    def add_node(n):
        node = dict(name=n['name'])
        if n.get('translation') and any(abs(c) > 1e-9 for c in n['translation']):
            node['translation'] = [round(c, 5) for c in n['translation']]
        if n.get('rotation'):
            node['rotation'] = n['rotation']
        if n.get('mesh'):
            m = add_mesh(n['name'], n['mesh'])
            if m is not None:
                node['mesh'] = m
        if n.get('extras'):
            node['extras'] = n['extras']
        nodes.append(node)
        i = len(nodes) - 1
        kids = [add_node(c) for c in n.get('children', [])]
        if kids:
            nodes[i]['children'] = kids
        return i

    top = add_node(root)
    while len(binary) % 4:
        binary.append(0)
    doc = dict(asset=dict(version='2.0', generator=generator), scene=0, scenes=[dict(nodes=[top])], nodes=nodes, meshes=meshes,
               materials=materials, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(binary))])
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binary))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js
    out += struct.pack('<II', len(binary), 0x004E4942) + bytes(binary)
    path.write_bytes(out)
    return len(out)


def read(path):
    """(json document, binary chunk) of a GLB."""
    data = path.read_bytes()
    magic, _, _ = struct.unpack_from('<III', data, 0)
    assert magic == 0x46546C67, 'not a GLB'
    jlen, _ = struct.unpack_from('<II', data, 12)
    doc = json.loads(data[20:20 + jlen])
    blen, _ = struct.unpack_from('<II', data, 20 + jlen)
    return doc, data[28 + jlen:28 + jlen + blen]
