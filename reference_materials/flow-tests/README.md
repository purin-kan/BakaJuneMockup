# Demo flow tests

Scripted runs of the demo flows in `../DEMO_FLOW.md`, driving headless Microsoft Edge over the
Chrome DevTools Protocol. Each script prints PASS or FAIL per step, then `FAILS <n>` and any console
errors. No packages needed: Node 22+ (built-in `WebSocket` and `fetch`) and Edge at its default
Windows path (`lib.mjs`).

| Script | Covers |
|--------|--------|
| `A.mjs` | Flow A, steps 1 to 24 |
| `B.mjs` | Flow B, steps 1 to 15 |
| `E.mjs` | Flow E, steps 1 to 9 (a fresh load) |
| `rename.mjs` | Renaming result cards: ✎, double-click, Esc, blur, plot rename, rerun, empty name |
| `lib.mjs`, `base.mjs` | Shared helpers: launch Edge, click and drag at map coordinates, read the store |

## Run

From the project root, serve the app on port 8790, then run a script from any folder:

```powershell
python -m http.server 8790
node reference_materials\flow-tests\A.mjs
```

`PORT` or `URL` points the scripts at another server. Screenshots go to `shots/` (git-ignored).

## Notes

- The scripts reach into the app through `window.__o` (map overlays) and `window.__s` (`state.js`),
  which `lib.mjs` sets up after the page loads, to read state and place clicks in map units.
- Map clicks use fixed photo coordinates at 1920x950 (`A.mjs` also frames the map for 1024 wide via
  `W`/`H`, untested since 6 Dec). Flow A step 7 (auto-draw) depends on the photo and the auto-draw
  thresholds: a retune can move or break it.
- In `A.mjs` step 24 the first delete click can miss a thin triangle (the click aims at the centre
  of its bounding box), so the script retries at the centroid and logs `dbg` lines.
- Flow B step 3 expects the default date range (one year back to today) from the page's clock;
  step 7 sets fixed dates.
