
// ---- Prototype: oriented rectangle snapped to bund lines ----
P.Q_WIN = 40;       // orientation window radius (px)
P.Q_ABS = 10;       // a side stops at a line whose mean edge is at least this ...
P.Q_K = 1.8;        // ... and at least this times the median edge inside the field so far
P.Q_CT = 1.0;       // or where the mean colour along the side differs from the seed by > Q_CT * tol
P.Q_SHRINK = 0.15;  // ignore this fraction at each end of a side (corner bunds)
P.Q_ITERS = 4;
P.Q_MAX = 110;      // a side further than this = leak
P.Q_FILL = 0;       // min fraction of interior pixels within tol of the seed colour

function orientation(f, sx, sy) {
  const { w, h, sm } = f;
  let C = 0, S = 0;
  const R = P.Q_WIN;
  for (let y = Math.max(1, sy - R); y < Math.min(h - 1, sy + R); y++) {
    for (let x = Math.max(1, sx - R); x < Math.min(w - 1, sx + R); x++) {
      const i = y * w + x;
      let gx = 0, gy = 0;
      for (let c = 0; c < 3; c++) { gx += sm[(i + 1) * 3 + c] - sm[(i - 1) * 3 + c]; gy += sm[(i + w) * 3 + c] - sm[(i - w) * 3 + c]; }
      const m2 = gx * gx + gy * gy;
      if (m2 < 1) continue;
      const phi = Math.atan2(gy, gx);
      const wgt = Math.sqrt(m2);
      C += wgt * Math.cos(4 * phi); S += wgt * Math.sin(4 * phi);
    }
  }
  return Math.atan2(S, C) / 4;
}

function traceRect(f, sx, sy) {
  const { w, h, sm, edge } = f;
  const th = orientation(f, sx, sy);
  const cu = Math.cos(th), su = Math.sin(th);
  const at = (u, v) => {
    const x = Math.round(sx + u * cu - v * su), y = Math.round(sy + u * su + v * cu);
    if (x < 0 || y < 0 || x >= w || y >= h) return -1;
    return y * w + x;
  };
  // seed colour
  let mu = [0, 0, 0], n = 0;
  for (let y = sy - 2; y <= sy + 2; y++) for (let x = sx - 2; x <= sx + 2; x++) {
    const i = (y * w + x) * 3; mu[0] += sm[i]; mu[1] += sm[i + 1]; mu[2] += sm[i + 2]; n++;
  }
  mu = mu.map(v => v / n);
  let spread = 0; n = 0;
  for (let y = sy - 4; y <= sy + 4; y++) for (let x = sx - 4; x <= sx + 4; x++) {
    const i = (y * w + x) * 3; spread += Math.hypot(sm[i] - mu[0], sm[i + 1] - mu[1], sm[i + 2] - mu[2]); n++;
  }
  const tol = Math.max(P.COLOR_TOL, 2.5 * spread / n);
  // ext: [u-, u+, v-, v+] distances (positive)
  const ext = [6, 6, 6, 6];
  const sideScan = (s) => {
    // s: 0 => -u, 1 => +u, 2 => -v, 3 => +v
    const along = s < 2 ? [ -ext[2], ext[3] ] : [ -ext[0], ext[1] ];
    const len = along[1] - along[0];
    const a0 = along[0] + P.Q_SHRINK * len, a1 = along[1] - P.Q_SHRINK * len;
    const prof = [], col = [];
    for (let t = 2; t <= P.Q_MAX + 2; t++) {
      let e = 0, cd = 0, k = 0;
      for (let a = a0; a <= a1 + 1e-6; a += 1) {
        const [u, v] = s === 0 ? [-t, a] : s === 1 ? [t, a] : s === 2 ? [a, -t] : [a, t];
        const i = at(u, v); if (i < 0) continue;
        e += edge[i]; cd += Math.hypot(sm[i * 3] - mu[0], sm[i * 3 + 1] - mu[1], sm[i * 3 + 2] - mu[2]); k++;
      }
      if (!k) { prof.push(-1); col.push(1e9); break; }
      prof.push(e / k); col.push(cd / k);
    }
    for (let j = 1; j < prof.length - 1; j++) {
      const t = j + 2;
      if (prof[j] < 0) return t;
      const inner = prof.slice(0, j).slice().sort((a, b) => a - b);
      const med = inner.length ? inner[inner.length >> 1] : 0;
      const isPeak = prof[j] >= prof[j - 1] && prof[j] >= prof[j + 1];
      if (isPeak && prof[j] >= P.Q_ABS && prof[j] >= P.Q_K * med) return t;
      if (col[j] > P.Q_CT * tol) return t;
    }
    return P.Q_MAX + 10;
  };
  for (let it = 0; it < P.Q_ITERS; it++) {
    const nx = [0, 1, 2, 3].map(sideScan);
    for (let s = 0; s < 4; s++) ext[s] = nx[s];
  }
  const corners = [[-ext[0], -ext[2]], [ext[1], -ext[2]], [ext[1], ext[3]], [-ext[0], ext[3]]]
    .map(([u, v]) => [sx + u * cu - v * su, sy + u * su + v * cu]);
  let inside = 0, tot = 0;
  for (let u = -ext[0] + 1; u < ext[1]; u += 1) for (let v = -ext[2] + 1; v < ext[3]; v += 1) {
    const i = at(u, v); if (i < 0) continue; tot++;
    if (Math.hypot(sm[i * 3] - mu[0], sm[i * 3 + 1] - mu[1], sm[i * 3 + 2] - mu[2]) < tol) inside++;
  }
  return { corners, ext, th, fill: tot ? inside / tot : 0 };
}

export async function debugRect(url, sx, sy) {
  const f = await prepareAutoBound(url);
  if (notField(f, sx, sy)) return { why: 'notField' };
  const r = traceRect(f, sx, sy);
  const area = polygonArea(r.corners);
  let why = 'ok';
  if (Math.max(...r.ext) > P.Q_MAX) why = 'big';
  else if (area < P.MIN_AREA) why = 'small'; else if (area > P.MAX_AREA) why = 'big';
  else if (r.fill < P.Q_FILL) why = 'mixed';
  return { why, fill: +r.fill.toFixed(2), area: Math.round(area), sol: +(r.th * 180 / Math.PI).toFixed(0), hull: r.corners.map(([x, y]) => [+x.toFixed(1), +y.toFixed(1)]) };
}
