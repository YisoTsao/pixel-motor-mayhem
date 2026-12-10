"""Converts the env material atlases to WebP for the game (Environment Art V7).

  python3 tools/env_pack.py

art/environment/build/env-atlas-<q>-{color,normal}.png -> public/assets/env-atlas-<q>-{color,normal}.webp
Colour is lossy (q 88). The normal/height pack is lossless at 7 bits per
channel (max error 1/255): lossy WebP subsamples chroma, which measured a
mean error of 13/255 on the normals. Both tiers share the lo (1440 px)
normal pack: the hi atlas is exactly twice the lo layout, so normalised
UVs line up. Needs Pillow with
WebP (system python3, not Blender's).
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / 'art/environment/build'
OUT = ROOT / 'public/assets'
import numpy as np

report = {}
jobs = [('env-atlas-hi-color.png', 'env-atlas-hi-color.webp'), ('env-atlas-lo-color.png', 'env-atlas-lo-color.webp'),
        ('env-atlas-lo-normal.png', 'env-atlas-normal.webp')]
for src, name in jobs:
    dst = OUT / name
    im = Image.open(BUILD / src).convert('RGB')
    if 'color' in name:
        im.save(dst, 'WEBP', quality=88, method=6)
    else:
        a = np.asarray(im).astype(np.int32)
        a = np.clip(((a >> 1) << 1) + 1, 0, 255).astype(np.uint8)
        Image.fromarray(a).save(dst, 'WEBP', lossless=True, quality=100, method=6)
    report[name] = {'px': im.size[0], 'bytes': dst.stat().st_size}
    print(name, im.size[0], 'px', round(dst.stat().st_size / 1e6, 2), 'MB')
for q in ('hi', 'lo'):
    meta_path = OUT / f'env-atlas-{q}.json'
    meta = json.loads(meta_path.read_text())
    meta['normal'] = 'env-atlas-normal.webp'
    meta_path.write_text(json.dumps(meta, indent=1))
(BUILD / 'pack-report.json').write_text(json.dumps(report, indent=1))
