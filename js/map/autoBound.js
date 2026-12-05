// 1-click auto-bounding (UX report 3.2) for the map overlays.
//
// The map background is a single static photo (index.html: #map-container > .bg-cover, CSS
// background-size: cover, centred). This module reads that photo's pixels and finds the field
// around a click:
//
//   1. Precompute (once) at a fixed working width: a smoothed colour image and an edge map
//      (thin dark/light lines such as bunds and tree rows, plus brightness gradient).
//   2. Cast N rays from the click. Along each ray, score every radius by edge strength, minus a
//      penalty for having crossed pixels unlike the clicked colour, minus a small preference for
//      nearer edges.
//   3. Pick one radius per ray with circular dynamic programming, so the outline follows strong
//      edges while staying smooth and closed (fields here are convex, so a star-shaped outline fits).
//
// Parameters were tuned on assets/satellite.png at WORK_W = 745 px; keep them in step with WORK_W.
// Owned by map/overlays. No bus traffic here; overlays.js calls detectFieldAt().

const WORK_W = 745;          // working width in px (photo is 1490 wide → half scale)
const N_RAYS = 120;
const R_MIN = 4;             // working px
const R_MAX = 150;
const MAX_STEP = 3;          // max radius change between neighbouring rays
const ALPHA = 2;             // weight of "crossed unlike pixels" penalty
const COLOR_TOL = 25;        // minimum colour tolerance (RGB distance)
const SMOOTH = 3;            // penalty per px of radius change between rays
const NEAR = 0.1;            // penalty per px of radius (prefer the nearest strong edge)
const MIN_AREA = 300;        // working px²; smaller results mean "no field here"
const VEG_MARGIN = -5;       // click colour with green - red above this is a tree/water, not a field.
                             // Sampled on satellite.png: fields -14..-30, trees/pond +7..+29.
const TREE_DARK = 55;        // smoothed luminance below this counts as tree canopy/shadow
const TREE_GR = -10;         // green - red above this counts as tree/water when measuring an outline
const MAX_VEG_SHARE = 0.1;   // reject an outline whose inside is more than this share trees/water.
                             // Measured in-browser on satellite.png: tree-row outline 0.16, fields 0.

let fieldPromise = null;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${url}`));
    img.src = url;
  });
}

// Separable box blur (radius r, edge-clamped) over `ch` interleaved channels.
function boxBlur(src, w, h, ch, r) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    for (let c = 0; c < ch; c++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[(y * w + Math.min(w - 1, Math.max(0, i))) * ch + c];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * ch + c] = s / n;
        const add = Math.min(w - 1, x + r + 1);
        const sub = Math.max(0, x - r);
        s += src[(y * w + add) * ch + c] - src[(y * w + sub) * ch + c];
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < ch; c++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += tmp[(Math.min(h - 1, Math.max(0, i)) * w + x) * ch + c];
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * ch + c] = s / n;
        const add = Math.min(h - 1, y + r + 1);
        const sub = Math.max(0, y - r);
        s += tmp[(add * w + x) * ch + c] - tmp[(sub * w + x) * ch + c];
      }
    }
  }
  return out;
}

async function buildField(url) {
  const img = await loadImage(url);
  const w = WORK_W;
  const h = Math.round(img.naturalHeight * (WORK_W / img.naturalWidth));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const rgb = new Float32Array(w * h * 3);
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b;
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  const sm = boxBlur(rgb, w, h, 3, 2);
  const l1 = boxBlur(lum, w, h, 1, 1);
  const l2 = boxBlur(lum, w, h, 1, 2);
  const l5 = boxBlur(lum, w, h, 1, 5);
  const edge = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const gx = x > 0 && x < w - 1 ? l2[i + 1] - l2[i - 1] : 0;
      const gy = y > 0 && y < h - 1 ? l2[i + w] - l2[i - w] : 0;
      edge[i] = Math.abs(l1[i] - l5[i]) + 0.5 * Math.hypot(gx, gy);
    }
  }
  return { w, h, natW: img.naturalWidth, natH: img.naturalHeight, sm, edge };
}

// Start loading/precomputing early (e.g. when the auto-draw tool is picked) so the first click is fast.
export function prepareAutoBound(url) {
  if (!fieldPromise) {
    fieldPromise = buildField(url).catch(err => {
      fieldPromise = null; // allow a retry on the next click
      throw err;
    });
  }
  return fieldPromise;
}

function traceField(f, sx, sy) {
  const { w, h, sm, edge } = f;
  // Clicked colour and its local spread (textured fields get a wider tolerance).
  let mu = [0, 0, 0], cnt = 0;
  for (let y = sy - 6; y <= sy + 6; y++) {
    for (let x = sx - 6; x <= sx + 6; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = (y * w + x) * 3;
      mu[0] += sm[i]; mu[1] += sm[i + 1]; mu[2] += sm[i + 2]; cnt++;
    }
  }
  mu = mu.map(v => v / cnt);
  let spread = 0;
  for (let y = sy - 6; y <= sy + 6; y++) {
    for (let x = sx - 6; x <= sx + 6; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = (y * w + x) * 3;
      spread += Math.hypot(sm[i] - mu[0], sm[i + 1] - mu[1], sm[i + 2] - mu[2]);
    }
  }
  const tol = Math.max(COLOR_TOL, 2.5 * spread / cnt);

  // Score table S[k][j] for ray k at radius R_MIN + j.
  const nr = R_MAX - R_MIN;
  const S = new Float32Array(N_RAYS * nr).fill(-1e9);
  for (let k = 0; k < N_RAYS; k++) {
    const t = (2 * Math.PI * k) / N_RAYS;
    const dx = Math.cos(t), dy = Math.sin(t);
    let crossed = 0;
    for (let j = 0; j < nr; j++) {
      const r = R_MIN + j;
      const x = Math.round(sx + dx * r), y = Math.round(sy + dy * r);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      const i = y * w + x;
      const c = Math.hypot(sm[i * 3] - mu[0], sm[i * 3 + 1] - mu[1], sm[i * 3 + 2] - mu[2]);
      crossed += Math.max(0, c - tol) / tol;
      S[k * nr + j] = edge[i] - ALPHA * crossed - NEAR * r;
    }
  }

  // Circular DP: run three laps and keep the middle one, so start/end meet smoothly.
  const K = 3 * N_RAYS;
  let prev = new Float64Array(nr);
  for (let j = 0; j < nr; j++) prev[j] = S[j];
  const back = new Int16Array(K * nr);
  for (let k = 1; k < K; k++) {
    const cur = new Float64Array(nr);
    const row = (k % N_RAYS) * nr;
    for (let j = 0; j < nr; j++) {
      let best = -Infinity, arg = j;
      for (let d = -MAX_STEP; d <= MAX_STEP; d++) {
        const s = j + d;
        if (s < 0 || s >= nr) continue;
        const v = prev[s] - SMOOTH * Math.abs(d);
        if (v > best) { best = v; arg = s; }
      }
      cur[j] = best + S[row + j];
      back[k * nr + j] = arg;
    }
    prev = cur;
  }
  let j = 0;
  for (let i = 1; i < nr; i++) if (prev[i] > prev[j]) j = i;
  const path = new Int16Array(K);
  for (let k = K - 1; k >= 0; k--) {
    path[k] = j;
    j = back[k * nr + j];
  }

  const pts = [];
  for (let k = 0; k < N_RAYS; k++) {
    const t = (2 * Math.PI * k) / N_RAYS;
    const r = R_MIN + path[N_RAYS + k];
    pts.push([sx + Math.cos(t) * r, sy + Math.sin(t) * r]);
  }
  return pts;
}

// Trees and the pond are green-dominant; the dry cane fields in this photo are brown (red > green).
function isVegetation(f, sx, sy) {
  let r = 0, g = 0, n = 0;
  for (let y = sy - 2; y <= sy + 2; y++) {
    for (let x = sx - 2; x <= sx + 2; x++) {
      if (x < 0 || y < 0 || x >= f.w || y >= f.h) continue;
      const i = (y * f.w + x) * 3;
      r += f.sm[i]; g += f.sm[i + 1]; n++;
    }
  }
  return n > 0 && (g - r) / n > VEG_MARGIN;
}

// Share of tree/water pixels (green-ish or dark) inside the outline, sampled along each ray.
function vegetationShare(f, sx, sy, pts) {
  let veg = 0, n = 0;
  for (const [px, py] of pts) {
    for (const t of [0.25, 0.5, 0.75, 0.9]) {
      const x = Math.round(sx + (px - sx) * t), y = Math.round(sy + (py - sy) * t);
      if (x < 0 || y < 0 || x >= f.w || y >= f.h) continue;
      const i = (y * f.w + x) * 3;
      const r = f.sm[i], g = f.sm[i + 1], b = f.sm[i + 2];
      if (g - r > TREE_GR || 0.299 * r + 0.587 * g + 0.114 * b < TREE_DARK) veg++;
      n++;
    }
  }
  return n ? veg / n : 0;
}

function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

// How the photo is laid out on screen: CSS background-size: cover, background-position: center.
function coverTransform(rect, natW, natH) {
  const s = Math.max(rect.width / natW, rect.height / natH);
  return {
    s,
    ox: rect.left + (rect.width - natW * s) / 2,
    oy: rect.top + (rect.height - natH * s) / 2
  };
}

/**
 * Detect the field under a click.
 * @param {string} url      background photo URL
 * @param {DOMRect} rect    on-screen rect of the element showing the photo (background-size: cover)
 * @param {number} clientX  click position (client px)
 * @param {number} clientY
 * @returns {Promise<Array<[number, number]>|null>} outline in client px, or null if no field found
 */
export async function detectFieldAt(url, rect, clientX, clientY) {
  const f = await prepareAutoBound(url);
  const { s, ox, oy } = coverTransform(rect, f.natW, f.natH);
  const k = f.w / f.natW; // natural px → working px
  const sx = Math.round(((clientX - ox) / s) * k);
  const sy = Math.round(((clientY - oy) / s) * k);
  if (sx < 0 || sy < 0 || sx >= f.w || sy >= f.h) return null;
  if (isVegetation(f, sx, sy)) return null;

  const pts = traceField(f, sx, sy);
  if (polygonArea(pts) < MIN_AREA) return null;
  if (vegetationShare(f, sx, sy, pts) > MAX_VEG_SHARE) return null; // mostly trees, e.g. a tree row
  return pts.map(([x, y]) => [ox + (x / k) * s, oy + (y / k) * s]);
}
