import sys
from PIL import Image, ImageDraw
src, x0, y0, w, h, z, out = sys.argv[1], *map(int, sys.argv[2:7]), sys.argv[7]
im = Image.open(src).convert('RGB').crop((x0, y0, x0 + w, y0 + h)).resize((w * z, h * z), Image.NEAREST)
d = ImageDraw.Draw(im)
step = 10
for gx in range((x0 // step + 1) * step, x0 + w, step):
    X = (gx - x0) * z
    d.line([(X, 0), (X, h * z)], fill=(255, 255, 0) if gx % 50 == 0 else (70, 70, 0), width=1)
    if gx % 50 == 0:
        d.text((X + 2, 2), str(gx), fill=(255, 255, 0))
for gy in range((y0 // step + 1) * step, y0 + h, step):
    Y = (gy - y0) * z
    d.line([(0, Y), (w * z, Y)], fill=(255, 255, 0) if gy % 50 == 0 else (70, 70, 0), width=1)
    if gy % 50 == 0:
        d.text((2, Y + 2), str(gy), fill=(255, 255, 0))
im.save(out)
