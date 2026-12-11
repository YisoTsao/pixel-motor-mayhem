"""Checks the shipped VFX atlases against RACING_VFX_SPEC section 9.

  python3 tools/blender/vfx/validate.py      (exit 1 on any failure)
Writes art-source/vfx/validate-report.json.
"""
import json
import os
import sys
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'vfx')
PAD = 8
fails, report = [], {}


def check(cond, msg):
    if not cond:
        fails.append(msg)
    return cond


def cells(a, cols, rows):
    h, w = a.shape[0] // rows, a.shape[1] // cols
    return [a[r * h:(r + 1) * h, c * w:(c + 1) * w] for r in range(rows) for c in range(cols)]


manifest = json.load(open(os.path.join(OUT, 'manifest.json')))
for e in manifest['assets']:
    path = os.path.join(ROOT, 'public', e['url'])
    r = report[e['id']] = {}
    if not check(os.path.exists(path), f"{e['id']}: missing {e['url']}"):
        continue
    check(os.path.getsize(path) == e['bytes'], f"{e['id']}: manifest size out of date")
    img = Image.open(path)
    check(img.mode == 'RGBA', f"{e['id']}: not RGBA")
    a = np.asarray(img.convert('RGBA')).astype(np.float32) / 255
    r['size'] = list(img.size)
    if e['kind'] in ('flipbook', 'flipbook-mask'):
        check(img.size == (1024, 512), f"{e['id']}: expected 1024x512, got {img.size}")
    if e['kind'] == 'strip':
        check(img.size == (256, 512), f"{e['id']}: expected 256x512")
        cov = a[..., 3]
        seam = float(np.abs(cov[0] - cov[-1]).mean())
        inner = float(np.abs(np.diff(cov, axis=0)).mean())
        r['seam'] = round(seam, 4)
        r['rowDelta'] = round(inner, 4)
        # The wrap seam should look like any other pair of neighbouring rows.
        check(seam < inner * 1.6 + 0.01, f"{e['id']}: tiling seam {seam:.3f} vs rows {inner:.3f}")
        continue
    if e['kind'] == 'sprite-atlas':
        cs = cells(a, e['cols'], e['rows'])
    else:
        cs = cells(a, e['cols'], e['rows'])
    coverage = []
    for i, c in enumerate(cs):
        alpha = c[..., 3]
        border = np.ones(alpha.shape, bool)
        border[PAD:-PAD, PAD:-PAD] = False
        check(alpha[border].max() <= 1 / 255, f"{e['id']} cell {i}: alpha inside the {PAD}px border")
        cov = float((alpha > 0.05).mean())
        coverage.append(round(cov, 3))
        check(cov > 0.002, f"{e['id']} cell {i}: empty")
        if e['kind'] != 'flipbook-mask':
            # Dilation: transparent pixels next to the shape carry its colour (no black fringe).
            edge = (alpha == 0)
            if edge.any() and (alpha > 0.5).any():
                lum_t = c[..., :3][edge].mean()
                lum_v = c[..., :3][alpha > 0.5].mean()
                check(abs(lum_t - lum_v) < 0.35, f"{e['id']} cell {i}: transparent colour {lum_t:.2f} far from visible {lum_v:.2f}")
        else:
            rch, gch, bch = c[..., 0], c[..., 1], c[..., 2]
            check(float((gch > rch + 0.08).mean()) < 0.01, f"{e['id']} cell {i}: main layer outside silhouette")
            check(float((bch > gch + 0.12).mean()) < 0.01, f"{e['id']} cell {i}: core outside main layer")
    r['coverage'] = coverage
total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
report['totalBytes'] = total
check(total < 3_000_000, f'vfx folder {total} bytes (budget 3 MB)')
report['failures'] = fails
json.dump(report, open(os.path.join(ROOT, 'art-source', 'vfx', 'validate-report.json'), 'w'), indent=1)
print(json.dumps({k: v for k, v in report.items() if k != 'failures'}, indent=None)[:1500])
print('FAIL' if fails else 'PASS', *fails, sep='\n')
sys.exit(1 if fails else 0)
