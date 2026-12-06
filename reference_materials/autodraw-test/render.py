# python render.py <photo> <results.json> <out.png> [ids comma list]
# Contact sheet: one 3x-zoomed 120x120 px crop per click, with the outline, click dot and result label.
import sys, json
from PIL import Image, ImageDraw
photo, resf, out = sys.argv[1:4]
only = set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None
im = Image.open(photo).convert('RGB')
res = json.load(open(resf))['out']
if only: res = [r for r in res if r['id'] in only]
Z, H = 3, 60  # zoom, half-size of crop in photo px
cell = 2 * H * Z
cols = 5
rows = (len(res) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cell, rows * (cell + 16)), (20, 20, 20))
for n, r in enumerate(res):
    x0, y0 = r['x'] - H, r['y'] - H
    c = im.crop((x0, y0, x0 + 2 * H, y0 + 2 * H)).resize((cell, cell), Image.LANCZOS)
    d = ImageDraw.Draw(c)
    if r.get('hull'):
        pts = [((px - x0) * Z, (py - y0) * Z) for px, py in r['hull']]
        col = (0, 255, 0) if r['why'] == 'ok' else (255, 80, 80)
        d.line(pts + [pts[0]], fill=col, width=2)
    d.ellipse([H * Z - 4, H * Z - 4, H * Z + 4, H * Z + 4], fill=(255, 255, 0))
    cx, cy = (n % cols) * cell, (n // cols) * (cell + 16)
    sheet.paste(c, (cx, cy + 16))
    ImageDraw.Draw(sheet).text((cx + 3, cy + 2), f"{r['id']} {r['k']} {r['why']} a={r.get('area','')} s={r.get('sol','')}", fill=(255, 255, 255))
sheet.save(out)
