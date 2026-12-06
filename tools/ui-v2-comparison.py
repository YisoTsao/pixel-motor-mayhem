"""Compare the local UI masters with the Playwright captures (requires Pillow)."""
from pathlib import Path

from PIL import Image, ImageDraw

BASE = Path("screenshots/ui-v2")
MASTER = Path("references")
PAIRS = [
    ("HOME", "home-1280x720.png"),
    ("TRACK_SELECT", "events-1280x720.png"),
    ("GARAGE", "garage-1280x720.png"),
    ("RESULTS", "results-1280x720.png"),
]
ROW = 385
sheet = Image.new("RGB", (1280, 34 + ROW * len(PAIRS)), "#203247")
draw = ImageDraw.Draw(sheet)
draw.text((12, 12), "UI ART MASTER", fill="#f3e5c8")
draw.text((652, 12), "PLAYABLE BUILD AT 1280 x 720", fill="#f3e5c8")
for index, (name, shot) in enumerate(PAIRS, start=1):
    y = 34 + (index - 1) * ROW
    for x, source in [(12, MASTER / f"UI_{index:03}_{name}.png"), (652, BASE / shot)]:
        draw.text((x, y), name.replace("_", " "), fill="#f3e5c8")
        if not source.exists():
            draw.text((x, y + 38), "Capture pending", fill="#f5bb40")
            continue
        with Image.open(source) as im:
            im.thumbnail((616, 350))
            sheet.paste(im, (x, y + 20))
sheet.save(BASE / "master-comparison.jpg", quality=91)
