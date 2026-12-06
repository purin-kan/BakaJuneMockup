// 1-click auto-bounding (UX report 3.2) for the map overlays.
//
// The map background is a single static photo (index.html #map-photo). overlays.js passes the
// on-screen rect of the whole displayed photo, so client px map to photo px by a plain scale and
// offset. This module reads the photo's pixels and finds the field around a click:
//
//   1. Precompute (once) at the photo's natural size: a lightly smoothed colour image and an edge
//      map (thin dark/light lines such as bunds and tracks, plus colour gradient).
//   2. Cast N rays from the click. Along each ray, score every radius by edge strength, plus a
//      reward for each pixel still like the clicked colour, minus penalties for pixels unlike it,
//      for strong edges already crossed (so the outline stops at the first field boundary) and a
//      small one for distance.
//   3. Pick one radius per ray with circular dynamic programming, so the outline follows strong
//      edges while staying smooth and closed, then return its convex hull (fields here are convex).
//   Clicks on busy texture (roads, villages, tree rows), bright teal water or very bright roofs,
//   and ragged or tiny outlines (canals, highway lanes), return null.
//
// Parameters are in natural photo px and were tuned on assets/satellite.png (2575x988, fields
// ~15-130 px across) against a hand-labelled set of 32 fields and 27 non-field clicks.
// Owned by map/overlays. No bus traffic here; overlays.js calls detectFieldAt().

const N_RAYS = 144;
const R_MIN = 3;             // px
const R_MAX = 90;            // px; the largest fields are ~130 px across
const MAX_STEP = 2;          // max radius change between neighbouring rays
const SMOOTH = 2;            // penalty per px of radius change between rays
const ALPHA = 2;             // weight of "crossed unlike pixels" penalty
const BETA = 0.5;            // reward per px of radius still like the clicked colour
const GAMMA = 1;             // penalty per unit of edge strength already crossed above EDGE_T
const EDGE_T = 16;           // edge strength that counts as a boundary when crossed.
                             // Measured on 32 test fields: interior p90 mostly 4-17 (up to 33 in
                             // fields with inner tracks); boundary median 9-38. Lowered from 18 on
                             // 6 Dec: cuts two leaks across faint bunds and keeps every accepted
                             // field; 15 starts dropping narrow strips, 12 drops 4 of 30 fields.
const NEAR = 0.15;           // penalty per px of radius (prefer the nearest strong edge)
const COLOR_TOL = 25;        // minimum colour tolerance (RGB distance)
const SM_R = 1;              // colour smoothing radius (the photo is 256-colour, so some banding)
const LINE_R = 3;            // background radius for the thin-line detector
const GRAD_W = 1;            // weight of colour gradient in the edge map
const MIN_AREA = 200;        // px²; smaller outlines mean "no field here" (smallest test field ~240)
const MAX_AREA = 15000;      // px²; larger outlines mean the trace leaked
const MIN_SOLIDITY = 0.8;    // outline area / hull area below this = ragged blob, not a field.
                             // Measured: fields 0.82-0.97; highway, canal, village blobs 0.67-0.81.
const TEX_MAX = 12;          // raw colour s.d. (5x5) around the click above this = road/village/trees
const WATER_GR = 12;         // green - red above this, and ...
const WATER_L = 95;          // ... luminance above this = the bright teal pond
const ROOF_L = 160;          // luminance above this = a roof or bare concrete. Measured: field clicks
                             // 42-132, factory roof 184.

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
  const w = img.naturalWidth;
  const h = img.naturalHeight;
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
  const sm = boxBlur(rgb, w, h, 3, SM_R);
  const l1 = boxBlur(lum, w, h, 1, 1);
  const lL = boxBlur(lum, w, h, 1, LINE_R);
  const edge = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      let g2 = 0;
      for (let c = 0; c < 3; c++) {
        const gx = sm[(i + 1) * 3 + c] - sm[(i - 1) * 3 + c];
        const gy = sm[(i + w) * 3 + c] - sm[(i - w) * 3 + c];
        g2 += gx * gx + gy * gy;
      }
      edge[i] = Math.abs(l1[i] - lL[i]) + GRAD_W * Math.sqrt(g2 / 3);
    }
  }
  return { w, h, sm, edge, raw: data };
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
    let crossed = 0, alike = 0, barrier = 0;
    for (let j = 0; j < nr; j++) {
      const r = R_MIN + j;
      const x = Math.round(sx + dx * r), y = Math.round(sy + dy * r);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      const i = y * w + x;
      const c = Math.hypot(sm[i * 3] - mu[0], sm[i * 3 + 1] - mu[1], sm[i * 3 + 2] - mu[2]);
      if (c > tol) crossed += (c - tol) / tol; else alike++;
      S[k * nr + j] = edge[i] + BETA * alike - ALPHA * crossed - GAMMA * barrier - NEAR * r;
      barrier += Math.max(0, edge[i] - EDGE_T);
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

// Clicks that cannot be a field: busy texture (roads, villages, tree rows) or bright teal water.
// Green crop fields are allowed; canal water has the same colour, so canals are caught later by
// the outline's size and shape instead.
function notField(f, sx, sy) {
  const { w, h, raw } = f;
  let n = 0, s2 = 0;
  const s1 = [0, 0, 0];
  for (let y = sy - 2; y <= sy + 2; y++) {
    for (let x = sx - 2; x <= sx + 2; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) { s1[c] += raw[i + c]; s2 += raw[i + c] * raw[i + c]; }
      n++;
    }
  }
  if (!n) return true;
  const m = s1.map(v => v / n);
  const sd = Math.sqrt(Math.max(0, s2 / (3 * n) - (m[0] * m[0] + m[1] * m[1] + m[2] * m[2]) / 3));
  if (sd > TEX_MAX) return true;
  const L = 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2];
  if (L > ROOF_L) return true;
  return m[1] - m[0] > WATER_GR && L > WATER_L;
}

// Convex hull (monotone chain).
function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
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

// Photo px → client px. `rect` is the whole displayed photo (from overlays.js), so this is just a
// scale and an offset.
function photoTransform(rect, natW) {
  return { s: rect.width / natW, ox: rect.left, oy: rect.top };
}

/**
 * Detect the field under a click.
 * @param {string} url      background photo URL
 * @param {{left:number, top:number, width:number, height:number}} rect
 *                          on-screen rect of the whole displayed photo (client px)
 * @param {number} clientX  click position (client px)
 * @param {number} clientY
 * @returns {Promise<Array<[number, number]>|null>} outline in client px, or null if no field found
 */
export async function detectFieldAt(url, rect, clientX, clientY) {
  const f = await prepareAutoBound(url);
  const { s, ox, oy } = photoTransform(rect, f.w);
  const sx = Math.round((clientX - ox) / s);
  const sy = Math.round((clientY - oy) / s);
  if (sx < 0 || sy < 0 || sx >= f.w || sy >= f.h) return null;
  if (notField(f, sx, sy)) return null;

  const pts = traceField(f, sx, sy);
  const area = polygonArea(pts);
  if (area < MIN_AREA || area > MAX_AREA) return null;
  const hull = convexHull(pts);
  if (area / polygonArea(hull) < MIN_SOLIDITY) return null; // ragged: canal, highway lane, village
  return hull.map(([x, y]) => [ox + x * s, oy + y * s]);
}
