# Auto-draw test harness

Test set and scripts used on 6 Dec 2026 to tune `js/map/autoBound.js` on `assets/satellite.png`.
Not loaded by the app. The original 32-field label set from the first tuning was lost with temp
files; this set replaces it.

## Test set

`clicks.json`: 42 clicks in natural photo px. `F*` are field clicks (30, kinds `field`, `strip`,
`green`); `N*` are clicks that must return no field (12: ponds, canals, roads, villages, trees, a
factory roof). Clicks were picked and graded by eye, not traced as outlines, so scores are pass
counts, not overlap scores.

| Version | Fields accepted | Non-fields refused | Results |
|---|---|---|---|
| Original (commit 2277699) | 28 / 30 | 10 / 12 | `res_original.json`, `sheets/original_fields.jpg` |
| Current (roof check, EDGE_T 16) | 28 / 30 | 11 / 12 | `res_current.json`, `sheets/current_*.jpg` |
| Rectangle prototype (dropped) | 28 / 30 | 10 / 12 | `sheets/rect_prototype_fields.jpg` |

The rectangle prototype (`rect.js`) aligned far better with field edges but only draws rectangles;
the project owner kept polygons and accepted the limits listed in `CLAUDE.md`. `flood.js` is a
region-fill prototype that scored 20 to 24 fields and was also dropped.

## Running

Needs Node 22+ (global `WebSocket`), Microsoft Edge at the default path, Python with Pillow and NumPy.
Run from a scratch folder, not from the repo:

1. Copy this folder's files and `assets/satellite.png` into the scratch folder.
2. `node mkparam.mjs <repo>/js/map/autoBound.js ab.js` builds `ab.js`, a copy of the detector
   with its constants in an adjustable `P` object plus a `debugAt()` that reports why a click was
   refused. Append `rect.js` or `flood.js` to `ab.js` to try a prototype.
3. `bash sweep.sh <name> '<params>' ...` runs every click in headless Edge, for example
   `bash sweep.sh base '{}' t16 '{EDGE_T:16}'`, writing `res_<name>.json`. Use `{MODE:"rect"}`
   for the rectangle prototype.
4. `python cmp.py base t16` prints a per-click table and pass counts.
5. `python render.py satellite.png res_t16.json sheet.png F1,F3,...` draws a contact sheet of
   outlines for grading by eye. `stats.py` prints colour stats at each click; `crop.py` and
   `labelsheet.py` render gridded crops for picking clicks.
