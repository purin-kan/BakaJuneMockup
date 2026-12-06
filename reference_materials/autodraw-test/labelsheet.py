# python labelsheet.py <photo> <clicks.json> <out.png> <ids> [labels.json]
# Gridded crops for hand-labelling corners. Grid lines every 10 photo px, cell-local offsets
# 0..150 printed on the top and left edges (corner = click - 75 + offset). If labels.json is
# given, draws the labelled quad in cyan for checking.
import sys, json
from PIL import Image, ImageDraw
photo, cf, out, ids = sys.argv[1:5]
labels = json.load(open(sys.argv[5])) if len(sys.argv) > 5 else {}
ids = ids.split(',')
im = Image.open(photo).convert('RGB')
clicks = {c['id']: c for c in json.load(open(cf))}
Z, H = 3, 75
cell = 2 * H * Z
cols = 4
rows = (len(ids) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cell, rows * (cell + 16)), (20, 20, 20))
for n, i in enumerate(ids):
    c = clicks[i]
    x0, y0 = c['x'] - H, c['y'] - H
    t = im.crop((x0, y0, x0 + 2 * H, y0 + 2 * H)).resize((cell, cell), Image.LANCZOS)
    d = ImageDraw.Draw(t)
    for o in range(0, 2 * H + 1, 10):
        col = (255, 255, 0) if o % 50 == 0 else (110, 110, 40)
        d.line([(o * Z, 0), (o * Z, cell)], fill=col, width=1)
        d.line([(0, o * Z), (cell, o * Z)], fill=col, width=1)
        if o % 20 == 0:
            d.text((o * Z + 1, 1), str(o), fill=(255, 255, 255))
            d.text((1, o * Z + 1), str(o), fill=(255, 255, 255))
    if i in labels:
        pts = [((px - x0) * Z, (py - y0) * Z) for px, py in labels[i]]
        d.line(pts + [pts[0]], fill=(0, 255, 255), width=2)
    d.ellipse([H * Z - 4, H * Z - 4, H * Z + 4, H * Z + 4], fill=(255, 0, 255))
    cx, cy = (n % cols) * cell, (n // cols) * (cell + 16)
    sheet.paste(t, (cx, cy + 16))
    ImageDraw.Draw(sheet).text((cx + 3, cy + 2), f"{i} click=({c['x']},{c['y']}) origin=({x0},{y0})", fill=(255, 255, 255))
sheet.save(out)
