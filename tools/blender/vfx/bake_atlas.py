"""Packs the Blender VFX renders into the runtime atlases and manifest.

Reads art-source/vfx/renders (written by generate.py) and writes:
  public/assets/vfx/smoke_{chunky,layered,trailing}_atlas.png  1024x512, 4x2, sRGB RGBA
  public/assets/vfx/skid_{thin,standard,heavy}.png             256x512, linear mask
  public/assets/vfx/nitro_{short,medium,long}_mask_atlas.png   1024x512, 4x2, linear mask
                                                                (R silhouette, G main, B core)
  public/assets/vfx/sparks_atlas.png                           512x512, 2x4, sRGB RGBA
  public/assets/vfx/manifest.json
  art-source/vfx/previews/*_sheet.png                          contact sheets on a dark plate

Transparent pixels get the colour of their nearest visible neighbour
(dilation), so mipmaps and bilinear filtering do not pull black or white
fringes into the edges. Every atlas cell keeps an 8 px empty border.
  python3 tools/blender/vfx/bake_atlas.py
"""
import json
import os
import hashlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
RENDERS = os.path.join(ROOT, 'art-source', 'vfx', 'renders')
PREVIEWS = os.path.join(ROOT, 'art-source', 'vfx', 'previews')
OUT = os.path.join(ROOT, 'public', 'assets', 'vfx')
PAD = 8
VERSION = '1.0.0'


def load(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255.0


def dilate(rgba, passes=12):
    """Spread visible colours into fully transparent pixels (alpha kept)."""
    rgb = rgba[..., :3].copy()
    known = rgba[..., 3] > 0.02
    for _ in range(passes):
        acc = np.zeros_like(rgb)
        cnt = np.zeros(known.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                k = np.roll(np.roll(known, dy, 0), dx, 1)
                c = np.roll(np.roll(rgb, dy, 0), dx, 1)
                acc += c * k[..., None]
                cnt += k
        grow = (~known) & (cnt > 0)
        rgb[grow] = acc[grow] / cnt[grow][:, None]
        known = known | grow
    # Anything still unknown takes the average visible colour.
    if (~known).any() and known.any():
        rgb[~known] = rgb[known].mean(0)
    out = rgba.copy()
    out[..., :3] = rgb
    return out


def clear_border(cell, pad=PAD):
    """Enforces the empty border; returns how many pixels had to be cleared."""
    a = cell[..., 3]
    mask = np.ones_like(a, bool)
    mask[pad:-pad, pad:-pad] = False
    leaked = int((a[mask] > 1 / 255).sum())
    cell[..., 3][mask] = 0
    return leaked


def save(rgba, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(np.clip(rgba * 255 + 0.5, 0, 255).astype(np.uint8), 'RGBA').save(path, optimize=True)
    return os.path.getsize(path)


def grid(cells, cols, rows, cw, ch):
    atlas = np.zeros((rows * ch, cols * cw, 4), np.float32)
    for i, c in enumerate(cells):
        x, y = (i % cols) * cw, (i // cols) * ch
        atlas[y:y + ch, x:x + cw] = c
    return atlas


def entry(id_, file, kind, **extra):
    path = os.path.join(OUT, file)
    with open(path, 'rb') as fh:
        digest = hashlib.sha1(fh.read()).hexdigest()[:12]
    e = {'id': id_, 'url': 'assets/vfx/' + file, 'kind': kind, 'bytes': os.path.getsize(path), 'sha1': digest,
         'version': VERSION}
    e.update(extra)
    return e


def plate(w, h, colour=(27, 34, 54)):
    return Image.new('RGBA', (w, h), colour + (255,))


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(PREVIEWS, exist_ok=True)
    manifest = {'version': VERSION, 'source': 'tools/blender/vfx/generate.py (Blender 5.2.3, EEVEE), reference docs/vfx/POLISH_ART_005.png', 'assets': []}
    log = {}

    # Smoke: 8 frames, 4 x 2, straight alpha, sRGB.
    for kind in ('chunky', 'layered', 'trailing'):
        cells, leaks = [], 0
        for f in range(8):
            c = load(os.path.join(RENDERS, f'smoke_{kind}', f'f{f}.png'))
            leaks += clear_border(c)
            cells.append(dilate(c))
        atlas = grid(cells, 4, 2, 256, 256)
        file = f'smoke_{kind}_atlas.png'
        save(atlas, os.path.join(OUT, file))
        log[file] = {'borderLeakPixels': leaks}
        manifest['assets'].append(entry(f'smoke_{kind}', file, 'flipbook', cols=4, rows=2, frames=8,
                                        frameOrder='row-major, top-left first', fps=None,
                                        playback='life-normalised (frame = age / life * 8)',
                                        colorSpace='srgb', alpha='straight', padding=PAD,
                                        tones=['#F7F2E7', '#D2D3DC', '#97A0BA', '#6F7895']))

    # Skid marks: R coverage -> alpha, G granule detail -> grey.
    for kind in ('thin', 'standard', 'heavy'):
        src = load(os.path.join(RENDERS, 'skid', f'{kind}.png'))
        cov, grain = src[..., 0], src[..., 1]
        grey = 0.72 + 0.28 * np.clip(grain, 0, 1)
        out = np.dstack([grey, grey, grey, cov])
        file = f'skid_{kind}.png'
        save(out, os.path.join(OUT, file))
        # Tiling check: last and first rows should match closely.
        seam = float(np.abs(cov[0] - cov[-1]).mean())
        log[file] = {'seamDelta': round(seam, 4), 'meanCoverage': round(float(cov.mean()), 3)}
        manifest['assets'].append(entry(f'skid_{kind}', file, 'strip', wrapT='repeat', axis='v along travel',
                                        colorSpace='linear', alpha='coverage', tint='runtime'))

    # Nitro: R silhouette (outer + main + core), G main + core, B core.
    for name in ('short', 'medium', 'long'):
        cells = []
        for f in range(8):
            o = load(os.path.join(RENDERS, f'nitro_{name}', f'f{f}_outer.png'))[..., 3]
            m = load(os.path.join(RENDERS, f'nitro_{name}', f'f{f}_main.png'))[..., 3]
            c = load(os.path.join(RENDERS, f'nitro_{name}', f'f{f}_core.png'))[..., 3]
            r = np.maximum(np.maximum(o, m), c)
            g = np.maximum(m, c)
            soft = lambda ch, rad: np.asarray(Image.fromarray((ch * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))).astype(np.float32) / 255
            r = np.maximum(r * 0.85, soft(r, 2.2))
            g = np.maximum(g * 0.9, soft(g, 1.2))
            c = soft(c, 1.0)
            cell = np.dstack([r, g, c, r])
            clear_border(cell)
            cell[..., 0] *= cell[..., 3] > 0
            cells.append(cell)
        file = f'nitro_{name}_mask_atlas.png'
        save(grid(cells, 4, 2, 256, 256), os.path.join(OUT, file))
        manifest['assets'].append(entry(f'nitro_{name}', file, 'flipbook-mask', cols=4, rows=2, frames=8, fps=24,
                                        loop=True, colorSpace='linear', channels={'r': 'outer silhouette', 'g': 'main layer', 'b': 'white core'},
                                        axis='+u along the jet, nozzle at u = 8/256', padding=PAD))

    # Sparks: 8 shapes, 2 columns x 4 rows of 256 x 128.
    names = sorted(os.listdir(os.path.join(RENDERS, 'sparks')), key=lambda n: int(n.split('_')[0]))
    cells, leaks = [], 0
    for n in names:
        c = load(os.path.join(RENDERS, 'sparks', n))
        leaks += clear_border(c)
        cells.append(dilate(c))
    save(grid(cells, 2, 4, 256, 128), os.path.join(OUT, 'sparks_atlas.png'))
    log['sparks_atlas.png'] = {'borderLeakPixels': leaks}
    manifest['assets'].append(entry('sparks', 'sparks_atlas.png', 'sprite-atlas', cols=2, rows=4, cells=[n[:-4].split('_', 1)[1] for n in names],
                                    axis='+u = velocity direction (head)', colorSpace='srgb', alpha='straight', padding=PAD))
    manifest['sockets'] = {
        'exhaust': 'per car and exhaust part in src/vfx/sockets.ts (model space, metres; +z forward, jet along -z)',
        'wheel': 'rear tyre contact points from the physics raycast (Car.wheelPoint)',
    }
    with open(os.path.join(OUT, 'manifest.json'), 'w') as fh:
        json.dump(manifest, fh, indent=2)
    with open(os.path.join(ROOT, 'art-source', 'vfx', 'bake-log.json'), 'w') as fh:
        json.dump(log, fh, indent=2)
    sheets()
    print(json.dumps(log, indent=1))


NITRO_PROFILES = [
    ('standard', '#368CFF', '#1747D8', 'short'),
    ('enhanced', '#25E8FF', '#147CFF', 'medium'),
    ('performance', '#C34DFF', '#FF45A8', 'medium'),
    ('racing', '#FFAB35', '#FF5622', 'long'),
    ('hyper', '#49DFFF', '#E74AFF', 'long'),
]


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def shade_nitro(mask, main, outer, core='#FFF8EC'):
    """Same mapping as the game shader (src/vfx/nitro.ts)."""
    r, g, b = mask[..., 0], mask[..., 1], mask[..., 2]
    col = rgb(outer)[None, None] * (1 - g[..., None]) + rgb(main)[None, None] * g[..., None]
    col = col * (1 - b[..., None]) + rgb(core)[None, None] * b[..., None]
    return np.dstack([col * r[..., None], r])


def sheets():
    """Contact sheets on the dark board colour for review against the reference."""
    bg = np.array([27, 34, 54], np.float32) / 255
    def comp(rgba):
        a = rgba[..., 3:4]
        return np.clip(rgba[..., :3] * a + bg * (1 - a), 0, 1)
    rows = []
    for kind in ('chunky', 'layered', 'trailing'):
        a = load(os.path.join(OUT, f'smoke_{kind}_atlas.png'))
        rows.append(np.concatenate([a[0:256], a[256:512]], 1))
    img = np.concatenate([comp(r) for r in rows], 0)
    Image.fromarray((img * 255).astype(np.uint8)).save(os.path.join(PREVIEWS, 'smoke_sheet.png'))
    # Nitro: each profile, frames 0-3 of its length.
    tiles = []
    for pid, main, outer, length in NITRO_PROFILES:
        m = load(os.path.join(OUT, f'nitro_{length}_mask_atlas.png'))[0:256]
        shaded = shade_nitro(m, main, outer)
        tiles.append(np.clip(shaded[..., :3] + bg * (1 - shaded[..., 3:4]), 0, 1))
    Image.fromarray((np.concatenate(tiles, 0) * 255).astype(np.uint8)).save(os.path.join(PREVIEWS, 'nitro_sheet.png'))
    s = load(os.path.join(OUT, 'sparks_atlas.png'))
    Image.fromarray((comp(s) * 255).astype(np.uint8)).save(os.path.join(PREVIEWS, 'sparks_sheet.png'))
    road = np.ones((512, 3 * 256 + 40, 3), np.float32) * (np.array([58, 61, 70], np.float32) / 255)
    for i, kind in enumerate(('thin', 'standard', 'heavy')):
        k = load(os.path.join(OUT, f'skid_{kind}.png'))
        a = k[..., 3:4] * 0.75
        tint = np.array([0.16, 0.16, 0.17], np.float32) * k[..., :3]
        x = 10 + i * 266
        road[:, x:x + 256] = road[:, x:x + 256] * (1 - a) + tint * a
    Image.fromarray((road * 255).astype(np.uint8)).save(os.path.join(PREVIEWS, 'skid_sheet.png'))


if __name__ == '__main__':
    main()
