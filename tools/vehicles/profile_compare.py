"""Draws each blueprint's side profile (body line, wheels, sockets) under the
master side view at the same length, for a quick proportion check.
Writes references/vehicles/master/crops/blueprint_compare.png (gitignored).
Run: python3 tools/vehicles/profile_compare.py
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
CROPS = ROOT / 'references/vehicles/master/crops'
W, PAD = 620, 20


def side(bp):
    d, scale = bp['dimensions'], (W - 2 * PAD) / bp['dimensions']['length']
    h = int((3.2) * scale) + 2 * PAD
    img = Image.new('RGB', (W, h), (246, 240, 228))
    g = ImageDraw.Draw(img)
    to = lambda z, y: (PAD + (d['nose'] - z) * scale, h - PAD - y * scale)  # nose on the left like the masters
    g.line([to(d['nose'] + 0.3, 0), to(d['tail'] - 0.3, 0)], fill=(120, 110, 100), width=1)
    pts = [to(z, y) for z, y in bp['profile']['top']] + [to(z, y) for z, y in reversed(bp['profile']['bottom'])]
    g.polygon(pts, fill=(200, 80, 70), outline=(40, 30, 30))
    for z, w in ((d['wheelbase'] / 2, bp['wheels']['front']), (-d['wheelbase'] / 2, bp['wheels']['rear'])):
        cx, cy = to(z, w['radius'])
        r = w['radius'] * scale
        g.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(40, 40, 44))
        g.ellipse([cx - r * 0.6, cy - r * 0.6, cx + r * 0.6, cy + r * 0.6], fill=(230, 214, 186))
    for name, s in bp['sockets'].items():
        x, y, z = s['pos']
        cx, cy = to(z, y)
        g.rectangle([cx - 4, cy - 4, cx + 4, cy + 4], outline=(0, 150, 220), width=2)
        g.text((cx + 6, cy - 6), name.replace('Socket', ''), fill=(0, 110, 170))
    g.text((PAD, 4), f"{bp['id']} {bp['name']}  L {d['length']}  WB {d['wheelbase']}  roof {d['roof']} (blueprint, estimated)", fill=(30, 30, 30))
    return img


def main():
    rows = []
    for f in sorted((ROOT / 'tools/vehicles/blueprints').glob('*.json')):
        bp = json.loads(f.read_text())
        master = Image.open(CROPS / bp['master']['sheet'] / 'side.png').convert('RGB')
        master = master.resize((W, int(master.height * W / master.width)))
        rows.append((master, side(bp)))
    out = Image.new('RGB', (W * 2, sum(max(a.height, b.height) for a, b in rows)), 'white')
    y = 0
    for a, b in rows:
        out.paste(a, (0, y))
        out.paste(b, (W, y))
        y += max(a.height, b.height)
    out.save(CROPS / 'blueprint_compare.png')
    print('wrote', CROPS / 'blueprint_compare.png', out.size)


if __name__ == '__main__':
    main()
