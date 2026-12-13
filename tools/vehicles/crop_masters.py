"""Crops the vehicle master sheets into per-view reference images.

Boxes live in tools/vehicles/master_crops.json (source pixels, picked by eye).
Writes <out>/<sheet>/<view>.png, a contact sheet per master and
<out>/crops.json with the boxes and the SHA-256 of each source sheet, so a
replaced master shows up as a hash change. Originals are never modified.

Run: python3 tools/vehicles/crop_masters.py
"""
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
CONFIG = json.loads((ROOT / 'tools/vehicles/master_crops.json').read_text())


def main():
    src, out = ROOT / CONFIG['source'], ROOT / CONFIG['out']
    report = {'source': CONFIG['source'], 'sheets': {}}
    for sheet, spec in CONFIG['sheets'].items():
        path = src / f'{sheet}.png'
        data = path.read_bytes()
        image = Image.open(path).convert('RGB')
        folder = out / sheet
        folder.mkdir(parents=True, exist_ok=True)
        overlay = image.copy()
        draw = ImageDraw.Draw(overlay)
        for view, box in spec['crops'].items():
            left, top, right, bottom = box
            assert 0 <= left < right <= image.width and 0 <= top < bottom <= image.height, (sheet, view, box)
            image.crop(box).save(folder / f'{view}.png')
            draw.rectangle(box, outline=(255, 0, 160), width=3)
            draw.text((left + 5, top + 3), view, fill=(255, 0, 160))
        overlay.save(folder / '_boxes.png')
        report['sheets'][sheet] = {**spec, 'size': list(image.size), 'sha256': hashlib.sha256(data).hexdigest()}
        print(f'{sheet}: {len(spec["crops"])} crops')
    (out / 'crops.json').write_text(json.dumps(report, indent=1))


if __name__ == '__main__':
    main()
