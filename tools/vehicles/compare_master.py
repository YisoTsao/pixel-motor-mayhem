"""Visual QA sheet: each master view (CAR_ART_00x crops) beside the matching
factory render, both trimmed to the car and scaled to the same height.

Run: python3 tools/vehicles/compare_master.py <slug> [out.png]
Writes art/vehicles/<slug>/compare-master.png by default.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SLUGS = {'thunder-bull': 'V04', 'midnight-tofu': 'V05', 'alpine-fox': 'V06', 'neon-phantom': 'V07', 'hot-devil': 'V11', 'sugar-rush': 'V12'}
PAIRS = [('hero', 'hero'), ('front', 'front'), ('side', 'side'), ('rear', 'rear'), ('top', 'top')]
H = 300


def trim(im):
    """Crop to the car: alpha if the render is transparent, else whatever
    differs from the corner colour (master sheets)."""
    if im.mode == 'RGBA':
        box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        flat = Image.new('RGB', im.size, (236, 232, 224))
        flat.paste(im, mask=im.getchannel('A'))
        return flat.crop(box) if box else flat
    im = im.convert('RGB')
    bg = Image.new('RGB', im.size, im.getpixel((2, 2)))
    diff = ImageChops.difference(im, bg).convert('L').point(lambda v: 255 if v > 24 else 0)
    box = diff.getbbox()
    return im.crop(box) if box else im


def main():
    slug = sys.argv[1]
    bp = json.loads((ROOT / f'tools/vehicles/blueprints/{SLUGS[slug]}.json').read_text())
    sheet = bp['master']['sheet']
    art = ROOT / 'art/vehicles' / slug
    rows = []
    for master_view, render_view in PAIRS:
        m = ROOT / 'references/vehicles/master/crops' / sheet / f'{master_view}.png'
        r = art / f'preview-{render_view}.png'
        if not (m.exists() and r.exists()):
            continue
        pair = [trim(Image.open(m)), trim(Image.open(r))]
        pair = [p.resize((max(1, int(p.width * H / p.height)), H)) for p in pair]
        rows.append((master_view, pair))
    width = max(a.width + b.width for _, (a, b) in rows) + 30
    out = Image.new('RGB', (width, len(rows) * (H + 24)), (250, 246, 238))
    d = ImageDraw.Draw(out)
    for i, (name, (a, b)) in enumerate(rows):
        y = i * (H + 24)
        d.text((6, y + 4), f'{name}: {sheet} (left) / factory render (right)', fill=(40, 40, 40))
        out.paste(a, (10, y + 20))
        out.paste(b, (20 + a.width, y + 20))
    dest = Path(sys.argv[2]) if len(sys.argv) > 2 else art / 'compare-master.png'
    out.save(dest)
    print('wrote', dest, out.size)


if __name__ == '__main__':
    main()
