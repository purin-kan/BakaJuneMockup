# Colour stats around each click: 5x5 raw mean/sd (as notField), luminance, g-r, b-r, 13x13 mean.
import json, numpy as np
from PIL import Image
a = np.asarray(Image.open('satellite.png').convert('RGB')).astype(float)
for c in json.load(open('clicks.json')):
    x, y = c['x'], c['y']
    p = a[y-2:y+3, x-2:x+3].reshape(-1, 3)
    m = p.mean(0)
    sd = np.sqrt(max(0, (p**2).mean() - (m**2).mean()))
    L = 0.299*m[0] + 0.587*m[1] + 0.114*m[2]
    q = a[y-6:y+7, x-6:x+7].reshape(-1, 3)
    sd13 = np.sqrt(((q - q.mean(0))**2).sum(1).mean())
    print(f"{c['id']:4} {c['k']:7} rgb=({m[0]:3.0f},{m[1]:3.0f},{m[2]:3.0f}) L={L:5.1f} g-r={m[1]-m[0]:5.1f} b-r={m[2]-m[0]:5.1f} b-g={m[2]-m[1]:5.1f} sd5={sd:4.1f} sd13={sd13:4.1f}")
