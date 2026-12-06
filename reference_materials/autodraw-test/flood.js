
// ---- Prototype: region growing bounded by edges, with an opening to cut thin leak bridges ----
P.F_EDGE = 14;     // edge strength that acts as a wall
P.F_TOL = 1.0;     // colour tolerance multiplier on the ray-method tol
P.F_RAD = 100;     // search box half-size (px)
P.F_OPEN = 2;      // opening radius (px) to cut leak bridges
P.F_SEED = 2;      // seed window half-size for the clicked colour
P.F_GROW = 1;      // px to grow the final mask (bund centre)
P.MODE = 'flood';

function traceFlood(f, sx, sy) {
  const { w, h, sm, edge } = f;
  const R = P.F_RAD;
  const x0 = Math.max(0, sx - R), y0 = Math.max(0, sy - R);
  const x1 = Math.min(w - 1, sx + R), y1 = Math.min(h - 1, sy + R);
  const W = x1 - x0 + 1, H = y1 - y0 + 1;
  // Seed colour and tolerance.
  let mu = [0, 0, 0], cnt = 0;
  for (let y = sy - P.F_SEED; y <= sy + P.F_SEED; y++) for (let x = sx - P.F_SEED; x <= sx + P.F_SEED; x++) {
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const i = (y * w + x) * 3; mu[0] += sm[i]; mu[1] += sm[i + 1]; mu[2] += sm[i + 2]; cnt++;
  }
  mu = mu.map(v => v / cnt);
  let spread = 0, sc = 0;
  for (let y = sy - 4; y <= sy + 4; y++) for (let x = sx - 4; x <= sx + 4; x++) {
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const i = (y * w + x) * 3; spread += Math.hypot(sm[i] - mu[0], sm[i + 1] - mu[1], sm[i + 2] - mu[2]); sc++;
  }
  const tol = P.F_TOL * Math.max(P.COLOR_TOL, 2.5 * spread / sc);
  // Passable mask.
  const ok = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gi = (y + y0) * w + (x + x0);
    const c = Math.hypot(sm[gi * 3] - mu[0], sm[gi * 3 + 1] - mu[1], sm[gi * 3 + 2] - mu[2]);
    ok[y * W + x] = (edge[gi] < P.F_EDGE && c < tol) ? 1 : 0;
  }
  const lx = sx - x0, ly = sy - y0;
  // Opening (erode then flood from the click within the eroded mask, then dilate).
  const erode = (m, r) => {
    if (r <= 0) return m;
    // separable min filter with a square window
    const t = new Uint8Array(W * H), o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 1; for (let d = -r; d <= r && v; d++) { const xx = x + d; if (xx < 0 || xx >= W || !m[y * W + xx]) v = 0; } t[y * W + x] = v;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 1; for (let d = -r; d <= r && v; d++) { const yy = y + d; if (yy < 0 || yy >= H || !t[yy * W + x]) v = 0; } o[y * W + x] = v;
    }
    return o;
  };
  const dilate = (m, r) => {
    if (r <= 0) return m;
    const t = new Uint8Array(W * H), o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 0; for (let d = -r; d <= r && !v; d++) { const xx = x + d; if (xx >= 0 && xx < W && m[y * W + xx]) v = 1; } t[y * W + x] = v;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 0; for (let d = -r; d <= r && !v; d++) { const yy = y + d; if (yy >= 0 && yy < H && t[yy * W + x]) v = 1; } o[y * W + x] = v;
    }
    return o;
  };
  const er = erode(ok, P.F_OPEN);
  // Start at the click, or the nearest eroded-mask pixel within 4 px.
  let start = -1, bd = 1e9;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const x = lx + dx, y = ly + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue;
    if (er[y * W + x] && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; start = y * W + x; }
  }
  if (start < 0) return { pts: null, touches: false, n: 0 };
  const reg = new Uint8Array(W * H);
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  q[qt++] = start; reg[start] = 1;
  let touches = false;
  while (qh < qt) {
    const i = q[qh++]; const x = i % W, y = (i - x) / W;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) touches = true;
    const nb = [i - 1, i + 1, i - W, i + W];
    const okn = [x > 0, x < W - 1, y > 0, y < H - 1];
    for (let k = 0; k < 4; k++) if (okn[k] && er[nb[k]] && !reg[nb[k]]) { reg[nb[k]] = 1; q[qt++] = nb[k]; }
  }
  let m = dilate(reg, P.F_OPEN);
  for (let i = 0; i < W * H; i++) m[i] = m[i] && ok[i] ? 1 : 0;
  m = dilate(m, P.F_GROW);
  // Boundary pixels -> points for the hull; count pixels for area.
  const pts = []; let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!m[y * W + x]) continue; n++;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || !m[y * W + x - 1] || !m[y * W + x + 1] || !m[(y - 1) * W + x] || !m[(y + 1) * W + x])
      pts.push([x + x0 + 0.5, y + y0 + 0.5]);
  }
  return { pts, touches, n };
}

export async function debugFlood(url, sx, sy) {
  const f = await prepareAutoBound(url);
  if (notField(f, sx, sy)) return { why: 'notField' };
  const r = traceFlood(f, sx, sy);
  if (!r.pts) return { why: 'noseed' };
  const hull = convexHull(r.pts);
  const ha = polygonArea(hull);
  const sol = r.n / Math.max(1, ha);
  let why = 'ok';
  if (r.touches) why = 'big';
  else if (r.n < P.MIN_AREA) why = 'small'; else if (r.n > P.MAX_AREA) why = 'big'; else if (sol < P.MIN_SOLIDITY) why = 'ragged';
  return { why, area: r.n, sol: +sol.toFixed(2), hull: hull.map(([x, y]) => [+x.toFixed(1), +y.toFixed(1)]) };
}
