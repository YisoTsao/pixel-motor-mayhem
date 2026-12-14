"""Asset Validator for factory GLBs (contract v3, docs/vehicles/VEHICLE_ASSET_SPEC.md).

Reads public/assets/vehicles/<slug>.glb against its blueprint and checks:
  nodes      VehicleRoot, LOD0-2 with Body and Glass, wheel templates per LOD,
             Wheel_FL/FR/RL/RR, every blueprint socket
  placement  wheel axles and sockets within 5 mm of the blueprint
  budget     triangles per LOD (body + 2 x each wheel template) inside the
             blueprint budget (below the minimum is a warning for blockouts)
  materials  only runtime names (paint hex, paint2, decal, trim, chrome, glow, tail, glass)
  geometry   no degenerate triangles, nothing below the ground, length and
             width within 8 % of the blueprint, no Body/Chassis vertex inside a
             tyre (static and at the car's full front steering lock)
Also writes the shop card (<slug>-card.webp) from the render and updates the
asset manifest (tools/vehicles/manifest.json, copied to docs/vehicles/).

Run: python3 tools/vehicles/validate_asset.py [slug ...]   (exit 1 on failure)
"""
import json
import math
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/vehicles/factory'))
import gltf  # noqa: E402
from materials import RUNTIME  # noqa: E402

ASSETS = ROOT / 'public/assets/vehicles'
SLUGS = {'thunder-bull': 'V04', 'midnight-tofu': 'V05', 'alpine-fox': 'V06', 'neon-phantom': 'V07', 'hot-devil': 'V11', 'sugar-rush': 'V12'}


def accessor(doc, binary, i):
    a = doc['accessors'][i]
    view = doc['bufferViews'][a['bufferView']]
    off = view.get('byteOffset', 0) + a.get('byteOffset', 0)
    if a['componentType'] == 5126:
        n = {'VEC3': 3, 'SCALAR': 1}[a['type']] * a['count']
        return struct.unpack_from(f'<{n}f', binary, off)
    return struct.unpack_from(f'<{a["count"]}I', binary, off)


def mesh_tris(doc, binary, node):
    """World-space (node translation only) triangles of a node's mesh, with material names."""
    if 'mesh' not in node:
        return []
    t = node.get('translation', [0, 0, 0])
    out = []
    for prim in doc['meshes'][node['mesh']]['primitives']:
        pos = accessor(doc, binary, prim['attributes']['POSITION'])
        idx = accessor(doc, binary, prim['indices'])
        mat = doc['materials'][prim['material']]['name']
        for k in range(0, len(idx), 3):
            out.append((mat, [tuple(pos[3 * idx[k + j] + c] + t[c] for c in range(3)) for j in range(3)]))
    return out


def validate(slug):
    vid = SLUGS[slug]
    bp = json.loads((ROOT / f'tools/vehicles/blueprints/{vid}.json').read_text())
    meta_path = ASSETS / f'{slug}.json'
    meta = json.loads(meta_path.read_text())
    doc, binary = gltf.read(ASSETS / f'{slug}.glb')
    nodes = doc['nodes']
    by_name = {n['name']: n for n in nodes}
    errors, warnings = [], []
    blockout = meta.get('status') == 'blockout'

    def children(name):
        return [nodes[i] for i in by_name[name].get('children', [])] if name in by_name else []

    for required in ['VehicleRoot', 'LOD0', 'LOD1', 'LOD2', 'WheelTemplates', 'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR', *bp['sockets']]:
        if required not in by_name:
            errors.append(f'missing node {required}')
    for lod in range(3):
        sfx = f'_LOD{lod}' if lod else ''
        names = {n['name'] for n in children(f'LOD{lod}')}
        for need in ('Body', 'Glass'):
            if need + sfx not in names:
                errors.append(f'LOD{lod} lacks {need}')
        for t in ('Tire_Front', 'Rim_Front', 'Tire_Rear', 'Rim_Rear'):
            if t + sfx not in by_name:
                errors.append(f'missing wheel template {t + sfx}')

    # Placement against the blueprint.
    d = bp['dimensions']
    track_front = d.get('trackFront', d['track'])
    for name, x, axle in (('Wheel_FL', track_front / 2, 'front'), ('Wheel_FR', -track_front / 2, 'front'),
                          ('Wheel_RL', d['track'] / 2, 'rear'), ('Wheel_RR', -d['track'] / 2, 'rear')):
        want = (x, bp['wheels'][axle]['radius'], d['wheelbase'] / 2 * (1 if axle == 'front' else -1))
        got = by_name.get(name, {}).get('translation', [0, 0, 0])
        if max(abs(a - b) for a, b in zip(want, got)) > 0.005:
            errors.append(f'{name} at {got}, blueprint {want}')
    for name, sock in bp['sockets'].items():
        got = by_name.get(name, {}).get('translation', [0, 0, 0])
        if max(abs(a - b) for a, b in zip(sock['pos'], got)) > 0.005:
            errors.append(f'socket {name} at {got}, blueprint {sock["pos"]}')

    # Triangles per LOD and materials.
    allowed = set(RUNTIME) | {meta['colours']['paint']}
    for m in doc['materials']:
        if m['name'] not in allowed:
            errors.append(f'material {m["name"]} not in the runtime library')
    counts, degenerate, below = {}, 0, 0
    lod0 = []
    for lod in range(3):
        sfx = f'_LOD{lod}' if lod else ''
        total = 0
        for n in children(f'LOD{lod}'):
            tris = mesh_tris(doc, binary, n)
            # Body kits are alternatives to stock nodes, not extra load.
            if not n['name'].startswith('Kit_'):
                total += len(tris)
            if lod == 0:
                lod0 += [(n['name'], tri) for _, tri in tris]
            for _, (a, b, c) in tris:
                u = [b[i] - a[i] for i in range(3)]
                w = [c[i] - a[i] for i in range(3)]
                cross = (u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0])
                if math.sqrt(sum(x * x for x in cross)) < 1e-9:
                    degenerate += 1
                below += sum(1 for p in (a, b, c) if p[1] < -0.01)
        for t in ('Tire_Front', 'Rim_Front', 'Tire_Rear', 'Rim_Rear'):
            if t + sfx in by_name:
                total += 2 * len(mesh_tris(doc, binary, by_name[t + sfx]))
        lo, hi = bp['budget'][f'lod{lod}'][:2]
        counts[f'lod{lod}'] = total
        if total > hi:
            errors.append(f'LOD{lod} {total} triangles over budget {hi}')
        elif total < lo:
            (warnings if blockout else errors).append(f'LOD{lod} {total} triangles under budget minimum {lo}')
    if degenerate:
        errors.append(f'{degenerate} degenerate triangles')
    if below:
        errors.append(f'{below} vertices below the ground')

    # Overall size (LOD0 without mirrors, wheels at their axles).
    # Mirrors and the van's awnings stand out from the body like accessories.
    pts = [p for name, tri in lod0 if not name.startswith(('Mirrors', 'ServiceWindow', 'Kit_')) for p in tri]
    for _, x, axle in (('', track_front / 2, 'front'), ('', d['track'] / 2, 'rear')):
        w = bp['wheels'][axle]
        pts.append((x + w['width'] / 2, 0, 0))
        pts.append((-x - w['width'] / 2, 0, 0))
        # Tyre front and back: a hot rod's tyres are its nose and tail.
        z = d['wheelbase'] / 2 * (1 if axle == 'front' else -1)
        pts.append((0, 0, z + w['radius']))
        pts.append((0, 0, z - w['radius']))
    size = {k: max(p[i] for p in pts) - min(p[i] for p in pts) for k, i in (('width', 0), ('length', 2))}
    for k in size:
        if abs(size[k] - d[k]) / d[k] > 0.08:
            errors.append(f'{k} {size[k]:.2f} m vs blueprint {d[k]} m')

    # Tyres clear of the bodywork, straight and at full lock (front).
    chassis = json.loads((ROOT / 'tools/vehicles/chassis.generated.json').read_text())['chassis'][vid]
    lock_max = math.radians(35 * chassis['steering'])  # same as factory config.max_lock
    clash = {}
    shell = [p for name, tri in lod0 if name.startswith(('Body', 'Chassis', 'FrontBumper', 'RearBumper', 'Bumper', 'Splitter')) for p in tri]
    for wname in ('Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'):
        n = by_name.get(wname)
        if not n:
            continue
        cx, cy, cz = n['translation']
        r, w = n['extras']['radius'], n['extras']['width']
        locks = (0, lock_max, -lock_max) if n['extras'].get('steer') else (0,)
        hits = 0
        for lock in locks:
            ca, sa = math.cos(lock), math.sin(lock)
            for x, y, z in shell:
                dx, dz = x - cx, z - cz
                ax, az = dx * ca - dz * sa, dx * sa + dz * ca  # into the wheel frame
                if abs(ax) < w / 2 - 0.01 and math.hypot(y - cy, az) < r - 0.01:
                    hits += 1
        if hits:
            clash[wname] = hits
    if clash:
        errors.append(f'body vertices inside tyres: {clash}')

    card = ROOT / 'art/vehicles' / slug / 'card.png'
    if card.exists():
        from PIL import Image
        im = Image.open(card)
        box = im.getbbox()
        im = im.crop(box) if box else im
        im.thumbnail((400, 250))
        out = Image.new('RGBA', (400, 250), (0, 0, 0, 0))
        out.paste(im, ((400 - im.width) // 2, (250 - im.height) // 2))
        out.save(ASSETS / f'{slug}-card.webp', quality=88)
    else:
        warnings.append('no card.png render (run render.py)')

    result = dict(ok=not errors, errors=errors, warnings=warnings, triangles=counts, size={k: round(v, 3) for k, v in size.items()})
    meta['validation'] = result
    meta_path.write_text(json.dumps(meta, indent=1) + '\n')
    return vid, meta, result


def main():
    slugs = sys.argv[1:] or [s for s in SLUGS if (ASSETS / f'{s}.glb').exists()]
    manifest_path = ROOT / 'tools/vehicles/manifest.json'
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {'vehicles': {}}
    failed = False
    for slug in slugs:
        vid, meta, r = validate(slug)
        art = ROOT / 'art/vehicles' / slug
        manifest['vehicles'][vid] = dict(
            slug=slug, status=meta['status'], blueprint=meta['blueprint'], glb=meta['glb'], bytes=meta['bytes'], source=meta['source'],
            card=f'public/assets/vehicles/{slug}-card.webp', previews=sorted(str(p.relative_to(ROOT)) for p in art.glob('preview-*.png')),
            triangles=r['triangles'], valid=r['ok'])
        print(f'{slug}: {"PASS" if r["ok"] else "FAIL"} {r["triangles"]} size {r["size"]}')
        for e in r['errors']:
            print('  error:', e)
        for w in r['warnings']:
            print('  warning:', w)
        if meta['status'] == 'blockout' and not r['ok']:
            print('  (blockout: expected until the car module replaces it in Phase 5; not counted)')
        else:
            failed |= not r['ok']
    text = json.dumps(manifest, indent=1) + '\n'
    manifest_path.write_text(text)
    docs = ROOT / 'docs/vehicles/VEHICLE_ASSET_MANIFEST.json'
    docs.write_text(text)
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
