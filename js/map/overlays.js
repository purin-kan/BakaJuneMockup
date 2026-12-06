import { bus, store, AppState, plotName } from '../state.js';
import { FAKE_DATA } from '../data.js';
import { detectFieldAt, prepareAutoBound } from './autoBound.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Tool names (Thai labels are the tool ids on the bus, see js/state.js).
const TOOL_DRAW = 'วาด';
const TOOL_AUTO = 'วาดอัตโนมัติ';
const TOOL_UNDO = 'ย้อนจุด';
const TOOL_MOVE = 'ขยับ';
const TOOL_DELETE = 'ลบ';

// CSS-friendly mode names written to <svg data-ov-mode="..."> (styling lives in css/panels/overlays.css).
const MODE_ATTR = {
  [TOOL_DRAW]: 'draw',
  [TOOL_AUTO]: 'auto',
  [TOOL_MOVE]: 'move',
  [TOOL_DELETE]: 'delete'
};
const MODE_CURSOR = {
  [TOOL_DRAW]: 'crosshair',
  [TOOL_AUTO]: 'crosshair',
  [TOOL_MOVE]: 'default',
  [TOOL_DELETE]: 'default'
};

// Coordinate systems (the map is a pannable, zoomable view of one photo):
//   natural px  pixels of assets/satellite.png (NAT_W x NAT_H).
//   plot units  natural px / PLOT_UNIT_PX. All plot geometry (drawn shapes, heat rasters, the svg
//               viewBox, every *_DIST / stroke / font constant below) is in plot units, so the
//               photo is PLOT_W x PLOT_H units. At the default zoom (2 screen px per natural px)
//               one unit is 10 screen px.
//   client px   screen position. The view state {scale, tx, ty} maps natural px to px inside
//               #map-container: x = tx + natX * scale (scale = screen px per natural px).
// The photo div gets background-size/position from the view, and the svg (covering
// #map-container exactly) gets the visible region as its viewBox, so plots stay pinned.
const NAT_W = 2575;
const NAT_H = 988;
const PLOT_UNIT_PX = 5;
const PLOT_W = NAT_W / PLOT_UNIT_PX;   // 515
const PLOT_H = NAT_H / PLOT_UNIT_PX;   // 197.6

const MAX_SCALE = 3;          // 3x natural; the minimum is "photo just covers the map"
const DEFAULT_SCALE = 2;
const ZOOM_STEP = 1.25;       // +/- buttons
const PAN_THRESHOLD_PX = 4;   // a press that moves less than this is still a click
const LEFT_SIDEBAR_PX = 325;  // initial view is centred on the map area right of the left sidebar
const START_POINT = [NAT_W / 2, NAT_H / 2];   // natural px shown at that centre

// Processed plots: a pixel grid in the legend's BAKA Index colours (0.0 … 0.7, js/panels/legend.js),
// clipped to the outline, like the real app's index raster.
const HEAT_COLORS = ['#7B1A00', '#E06000', '#F5C07A', '#FFFF00', '#AEDD8A', '#5CC44A', '#2A9A2A', '#006600'];
const HEAT_CELL = 1.0;       // plot units per raster cell (5 natural px: ~8 cells across a 40 px field)
const HEAT_MAX_CELLS = 4000; // cap per plot: larger plots get coarser cells

const CLOSE_PX = 20;       // screen px: clicking this close to the first vertex closes the polygon
const DUP_PX = 4;          // screen px: a click this close to the last vertex is ignored (dblclick)
const SCAN_MS = 600;       // auto-detect "scanning" animation duration

const DRAWN_FILL = 'rgba(34, 197, 94, 0.25)';
const DRAWN_STROKE = '#22c55e';

// Plot selection view (UX report 3a): every plot is on the map in every state, numbered.
// Selected = solid green, not selected = dashed outline, has results (processed) = BAKA heatmap.
const SEL_FILL = 'rgba(34, 197, 94, 0.45)';
const SEL_STROKE = '#16a34a';
const UNSEL_FILL = 'rgba(255, 255, 255, 0.12)';
const UNSEL_STROKE = '#ffffff';
const UNSEL_DASH = '1.2 0.9';

function el(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  return node;
}

function fmt(points) {
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

// Ramer-Douglas-Peucker on a closed outline (plot units) to drop the near-collinear ray points.
function simplify(points, eps) {
  if (points.length < 8) return points;
  const rdp = (pts) => {
    const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
    const len = Math.hypot(bx - ax, by - ay) || 1e-9;
    let maxD = -1, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i];
      const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD <= eps) return [pts[0], pts[pts.length - 1]];
    return [...rdp(pts.slice(0, idx + 1)).slice(0, -1), ...rdp(pts.slice(idx))];
  };
  // Split the ring into two halves (points 0 and n/2 lie on opposite sides) and simplify each.
  const mid = Math.floor(points.length / 2);
  const out = [...rdp(points.slice(0, mid + 1)).slice(0, -1), ...rdp([...points.slice(mid), points[0]]).slice(0, -1)];
  return out.length >= 3 ? out : points;
}

// Rough area in ไร่ from plot units² (a 40x60 natural px field = 8x12 units ≈ 5 ไร่). Fake but consistent.
const RAI_PER_UNIT2 = 0.052;
function polygonArea(points) {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

function centroid(points) {
  const n = points.length || 1;
  return [
    points.reduce((s, p) => s + p[0], 0) / n,
    points.reduce((s, p) => s + p[1], 0) / n
  ];
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

// Small deterministic PRNG (mulberry32) so an auto-detected shape is reproducible for a given click.
function prng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

class MapOverlays {
  constructor() {
    this.svg = document.getElementById('map-overlays');
    if (!this.svg) return;

    // The svg covers #map-container exactly; its viewBox (plot units) is the visible part of the
    // photo, set from the view state in renderView(). The svg always takes the pointer: it is the
    // map's pan / zoom / click surface (floating panels sit above it).
    this.map = document.getElementById('map-container') || this.svg.parentNode;
    this.svg.setAttribute('preserveAspectRatio', 'none');
    Object.assign(this.svg.style, {
      position: 'absolute', top: '0', left: '0', width: '100%', height: '100%',
      zIndex: '10', pointerEvents: 'auto', touchAction: 'none', userSelect: 'none'
    });
    this.photo = document.getElementById('map-photo');
    if (this.photo) this.photo.style.backgroundRepeat = 'no-repeat';

    // View state: scale = screen px per natural px; (tx, ty) = photo origin in px from the map's top-left.
    this.view = { scale: DEFAULT_SCALE, tx: 0, ty: 0 };
    this.viewSize = null;        // map size the view was last laid out for: { w, h }
    this.renderQueued = false;
    this.pan = null;             // { pointerId, x0, y0, tx0, ty0, active } while a press may pan
    this.suppressClick = false;  // the click that ends a pan must not act as a click
    this.initView();

    // Preset plots (FAKE_DATA.polygons, now empty): the preset path is kept only for that data.
    this.polygons = {};
    this.labels = {};

    // User-drawn / auto-detected shapes, visible in every state.
    this.shapes = new Map();   // shapeId -> { id, num, auto, points, g, poly, label }
    this.nextNum = Math.max(0, ...Object.keys(FAKE_DATA.polygons).map(Number).filter(n => !isNaN(n))) + 1;

    this.mode = null;          // active drawing mode (one of the TOOL_* modes) or null
    this.draft = [];           // vertices of the in-progress manual polygon
    this.cursorPt = null;      // last pointer position (plot units) for the rubber band
    this.drag = null;          // { shape, start, orig } while moving a shape in ขยับ mode

    this.renderInitialPolygons();
    this.renderDrawLayers();
    this.setupListeners();
    this.setupDrawing();
    this.setupPanZoom();
    this.setupMapOnly();
    this.setupSearch();
    this.applyMode(null);
    this.renderView();
  }

  // ---------------------------------------------------------------------------
  // Map-only view (the ⛶ button at the right edge): hides every floating panel so only the map,
  // its plots and the zoom buttons stay. Done with a class on <body> (css/panels/overlays.css), so
  // no panel's own show/hide state is touched. The button or Esc restores the panels.
  // ---------------------------------------------------------------------------

  setupMapOnly() {
    const btn = document.getElementById('btn-fullscreen');
    if (!btn) return;
    const ICON_ENTER = '<path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/>';
    const ICON_EXIT = '<path d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3"/>';
    const svg = btn.querySelector('svg');
    const set = (on) => {
      document.body.classList.toggle('map-only', on);
      btn.title = on ? 'แสดงแผงทั้งหมด' : 'ซ่อนแผงทั้งหมด (ดูแผนที่เต็มจอ)';
      btn.setAttribute('aria-pressed', String(on));
      if (svg) svg.innerHTML = on ? ICON_EXIT : ICON_ENTER;
      bus.emit('map:mapOnly', { on });
    };
    set(false);
    btn.addEventListener('click', () => set(!document.body.classList.contains('map-only')));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !document.body.classList.contains('map-only')) return;
      const modal = document.getElementById('modal-container');
      if (modal && !modal.classList.contains('hidden')) return;   // Esc closes the chart dialog first
      if (this.mode === TOOL_DRAW && this.draft.length) return;   // Esc cancels the outline first
      const t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
      set(false);
    });
  }

  // ---------------------------------------------------------------------------
  // Search (BAKA ID box): a BAKA ID draws its saved plot, a place name or lat,long pans the map.
  // A BAKA ID works like a stored shortcut to a drawn plot: the first search adds its saved field
  // (FAKE_DATA.savedPlots) as a new, ticked plot; while that plot exists, searching again goes to it.
  // The mockup has no real gazetteer, so a location maps to a fixed spot on the photo derived from
  // the text (the same search always lands in the same place).
  // ---------------------------------------------------------------------------

  setupSearch() {
    const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
    bus.on('search:submit', ({ query, kind }) => {
      const q = String(query || '').trim();
      if (!q) return;
      if (kind === 'baka') {
        const existing = [...this.shapes.values()].find(s => s.bakaId === q);
        if (existing) {
          this.flyToPlots([existing.num]);
          this.flashPlot(existing.num);
          bus.emit('toast', { message: `${q} : ${plotName(existing.num)}`, ms: 2400 });
          return;
        }
        if (store.currentState === AppState.PROCESSING) {
          bus.emit('toast', { message: 'รอให้ประมวลผลเสร็จก่อนเพิ่มแปลงจาก BAKA ID', ms: 2600 });
          return;
        }
        const field = this.savedFieldFor(q, hash);
        if (field < 0) {
          bus.emit('toast', { message: `ไม่พบแปลงที่บันทึกไว้ของ ${q}`, ms: 2600 });
          return;
        }
        const points = FAKE_DATA.savedPlots.fields[field].map(p => [...p]);
        const shape = this.addShape(points, false, { bakaId: q, savedField: field });
        this.flyToPlots([shape.num]);
        this.flashPlot(shape.num);
        bus.emit('toast', { message: `เพิ่ม${plotName(shape.num)} จาก ${q}`, ms: 2600 });
        return;
      }
      // Location: a spot inside the photo, away from its edges.
      const h = hash(q.toLowerCase()), h2 = hash('y' + q.toLowerCase());
      const nx = 300 + (h % (NAT_W - 600)), ny = 150 + (h2 % (NAT_H - 300));
      this.flyToPoint(nx, ny);
      bus.emit('toast', { message: `ไปยัง ${q}`, ms: 2000 });
    });
  }

  // Index of the saved field for a BAKA ID, or -1 if none is free. A demo ID has its own field;
  // any other ID starts from a field picked by its text and takes the next one not already on the
  // map as a BAKA ID plot, skipping the demo IDs' fields while others are free.
  savedFieldFor(q, hash) {
    const { fields, ids } = FAKE_DATA.savedPlots;
    if (q in ids) return ids[q];
    const used = new Set([...this.shapes.values()].filter(s => s.bakaId).map(s => s.savedField));
    const reserved = new Set(Object.values(ids));
    const start = hash(q) % fields.length;
    for (const skipReserved of [true, false]) {
      for (let k = 0; k < fields.length; k++) {
        const i = (start + k) % fields.length;
        if (!used.has(i) && !(skipReserved && reserved.has(i))) return i;
      }
    }
    return -1;
  }

  // Centre a natural-px point in the free map area, keeping the zoom (animated).
  flyToPoint(nx, ny) {
    const a = this.freeArea();
    const s = this.view.scale;
    this.animateView(s, (a.left + a.right) / 2 - nx * s, (a.top + a.bottom) / 2 - ny * s);
  }

  // Like focusPlots, but animated.
  flyToPlots(ids) {
    const from = { ...this.view };
    if (!this.focusPlots(ids)) return;
    const to = { ...this.view };
    this.view = from;
    this.animateView(to.scale, to.tx, to.ty);
  }

  // Ease the view to (scale, tx, ty) over ms; the final view is always set, even if animation
  // frames are throttled (background tab).
  animateView(scale, tx, ty, ms = 450) {
    const from = { ...this.view };
    const token = this.animToken = (this.animToken || 0) + 1;
    const t0 = performance.now();
    const step = (now) => {
      if (token !== this.animToken) return;
      const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      // Interpolate in log-scale so a zoom feels even; keep the point at the map centre on a path.
      const s = from.scale * Math.pow(scale / from.scale, e);
      this.setView(s, from.tx + (tx - from.tx) * e, from.ty + (ty - from.ty) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { if (token === this.animToken) { this.animToken++; this.setView(scale, tx, ty); } }, ms + 120);
  }

  // Short highlight on a plot's outline.
  flashPlot(num) {
    const shape = [...this.shapes.values()].find(s => s.num === num);
    if (!shape || !shape.g) return;
    shape.g.classList.remove('ov-flash');
    void shape.g.getBoundingClientRect();
    shape.g.classList.add('ov-flash');
    clearTimeout(shape.flashTimer);
    shape.flashTimer = setTimeout(() => shape.g.classList.remove('ov-flash'), 1800);
  }

  // ---------------------------------------------------------------------------
  // View state (pan / zoom)
  // ---------------------------------------------------------------------------

  mapSize() {
    return { w: this.map.clientWidth, h: this.map.clientHeight };
  }

  minScale({ w, h } = this.mapSize()) {
    return Math.max(w / NAT_W, h / NAT_H);
  }

  initView() {
    const size = this.mapSize();
    if (!size.w || !size.h) return;   // not laid out yet: the ResizeObserver lays it out
    const scale = Math.min(MAX_SCALE, Math.max(this.minScale(size), DEFAULT_SCALE));
    const cx = Math.min(size.w, LEFT_SIDEBAR_PX) + (size.w - Math.min(size.w, LEFT_SIDEBAR_PX)) / 2;
    this.viewSize = size;
    this.setView(scale, cx - START_POINT[0] * scale, size.h / 2 - START_POINT[1] * scale);
  }

  // Set the view (clamped so the photo always covers the map) and schedule a render.
  setView(scale, tx, ty) {
    const size = this.viewSize || this.mapSize();
    const s = Math.min(MAX_SCALE, Math.max(this.minScale(size), scale));
    this.view = {
      scale: s,
      tx: Math.min(0, Math.max(size.w - NAT_W * s, tx)),
      ty: Math.min(0, Math.max(size.h - NAT_H * s, ty))
    };
    if (!this.renderQueued) {
      this.renderQueued = true;
      requestAnimationFrame(() => { this.renderQueued = false; this.renderView(); });
    }
  }

  // Zoom by factor k about a point given in px from the map's top-left.
  zoomAt(k, px, py) {
    const { scale, tx, ty } = this.view;
    const size = this.viewSize || this.mapSize();
    const s = Math.min(MAX_SCALE, Math.max(this.minScale(size), scale * k));
    const nx = (px - tx) / scale, ny = (py - ty) / scale;   // natural px under the point
    this.setView(s, px - nx * s, py - ny * s);
  }

  // Map area not covered by the side panels (and, unless legend is false, the legend), in px from the
  // map's top-left: { left, right, top, bottom }.
  freeArea({ legend = true } = {}) {
    const m = this.map.getBoundingClientRect();
    const area = { left: 0, right: m.width, top: 0, bottom: m.height };
    const visible = (node) => node && !node.classList.contains('hidden') && node.getClientRects().length;
    const left = document.getElementById('panel-leftSidebar');
    const right = document.getElementById('panel-rightSidebar');
    if (visible(left)) area.left = Math.max(0, Math.min(m.width, left.getBoundingClientRect().right - m.left));
    if (visible(right)) area.right = Math.max(area.left, Math.min(m.width, right.getBoundingClientRect().left - m.left));
    if (area.right - area.left < 120) { area.left = 0; area.right = m.width; }   // panels cover it all
    // The legend sits in the bottom-left corner: keep to its right (the space above it is taken by
    // the top-row panels), unless that leaves too narrow a strip.
    const L = legend && this.legendRect();
    if (L && L.top < area.bottom && L.right > area.left && L.left < area.right && area.right - L.right >= 120) {
      area.left = L.right;
    }
    return area;
  }

  // The visible legend's rect in px from the map's top-left, or null.
  legendRect() {
    const legend = document.getElementById('panel-legend');
    if (!legend || legend.classList.contains('hidden') || !legend.getClientRects().length) return null;
    const m = this.map.getBoundingClientRect(), r = legend.getBoundingClientRect();
    return { left: r.left - m.left, right: r.right - m.left, top: r.top - m.top, bottom: r.bottom - m.top };
  }

  // Natural-px bounding box of the given plot numbers' outlines, or null.
  plotsBox(ids) {
    const want = new Set(ids.map(String));
    let box = null;
    this.shapes.forEach(shape => {
      if (!want.has(String(shape.num))) return;
      shape.points.forEach(([x, y]) => {
        const nx = x * PLOT_UNIT_PX, ny = y * PLOT_UNIT_PX;
        box = box
          ? { minX: Math.min(box.minX, nx), maxX: Math.max(box.maxX, nx), minY: Math.min(box.minY, ny), maxY: Math.max(box.maxY, ny) }
          : { minX: nx, maxX: nx, minY: ny, maxY: ny };
      });
    });
    return box;
  }

  // Show the given plots in the free map area (between the visible sidebars). keepScale: only pan,
  // unless the plots do not fit at the current zoom. Returns false if none of them exist.
  focusPlots(ids, { keepScale = false } = {}) {
    const box = this.plotsBox(ids);
    if (!box) return false;
    const a = this.freeArea();
    const pad = Math.max(10, Math.min(60, (a.right - a.left) / 10, (a.bottom - a.top) / 10));   // less on a narrow strip
    const bw = Math.max(1, box.maxX - box.minX), bh = Math.max(1, box.maxY - box.minY);
    const fit = Math.min((a.right - a.left - 2 * pad) / bw, (a.bottom - a.top - 2 * pad) / bh);
    const scale = keepScale ? Math.min(this.view.scale, fit) : fit;
    const size = this.viewSize || this.mapSize();
    const s = Math.min(MAX_SCALE, Math.max(this.minScale(size), scale));
    // Too far apart to fit even fully zoomed out: centre on the first plot rather than the empty
    // middle between them, so at least one shows.
    if (s > fit + 1e-9 && ids.length > 1) return this.focusPlots([ids[0]], { keepScale: true });
    const cx = (a.left + a.right) / 2, cy = (a.top + a.bottom) / 2;
    this.setView(s, cx - (box.minX + box.maxX) / 2 * s, cy - (box.minY + box.maxY) / 2 * s);
    return true;
  }

  // True if any part of a plot's outline is outside the free map area on screen or under the legend.
  plotsHidden(ids) {
    const box = this.plotsBox(ids);
    if (!box) return false;
    const a = this.freeArea({ legend: false }), L = this.legendRect();
    const { scale, tx, ty } = this.view;
    const r = { left: tx + box.minX * scale, right: tx + box.maxX * scale, top: ty + box.minY * scale, bottom: ty + box.maxY * scale };
    const underLegend = L && r.left < L.right && r.right > L.left && r.top < L.bottom && r.bottom > L.top;
    return r.left < a.left || r.right > a.right || r.top < a.top || r.bottom > a.bottom || !!underLegend;
  }

  // Keep the natural point at the map centre in the centre when the map changes size.
  onResize() {
    const size = this.mapSize();
    if (!size.w || !size.h) return;
    if (!this.viewSize) { this.initView(); return; }
    const { scale, tx, ty } = this.view;
    const nx = (this.viewSize.w / 2 - tx) / scale, ny = (this.viewSize.h / 2 - ty) / scale;
    this.viewSize = size;
    const s = Math.max(this.minScale(size), scale);
    this.setView(s, size.w / 2 - nx * s, size.h / 2 - ny * s);
    this.renderView();   // render now so nothing lags a frame behind the resized layout
  }

  renderView() {
    if (!this.viewSize) return;
    const { scale, tx, ty } = this.view;
    const { w, h } = this.viewSize;
    if (this.photo) {
      this.photo.style.backgroundSize = `${(NAT_W * scale).toFixed(2)}px ${(NAT_H * scale).toFixed(2)}px`;
      this.photo.style.backgroundPosition = `${tx.toFixed(2)}px ${ty.toFixed(2)}px`;
    }
    const u = PLOT_UNIT_PX * scale;   // screen px per plot unit
    this.svg.setAttribute('viewBox',
      `${(-tx / u).toFixed(4)} ${(-ty / u).toFixed(4)} ${(w / u).toFixed(4)} ${(h / u).toFixed(4)}`);
    this.sizeLabels();
  }

  // Plot numbers: 14-26 screen px whatever the zoom, so they stay readable from min zoom to 3x.
  sizeLabels() {
    const u = this.unitPx();
    const fontPx = Math.min(26, Math.max(14, 13 * this.view.scale));
    const fs = (fontPx / u).toFixed(3), sw = (fontPx / u * 0.12).toFixed(3);
    this.svg.querySelectorAll('.ov-label').forEach(t => {
      t.setAttribute('font-size', fs);
      t.setAttribute('stroke-width', sw);
    });
  }

  // Screen px per plot unit at the current zoom.
  unitPx() {
    return PLOT_UNIT_PX * this.view.scale;
  }

  // Client rect of the whole displayed photo (used by auto-draw's detectFieldAt).
  photoClientRect(view = this.view) {
    const r = this.map.getBoundingClientRect();
    return {
      left: r.left + view.tx, top: r.top + view.ty,
      width: NAT_W * view.scale, height: NAT_H * view.scale
    };
  }

  setupPanZoom() {
    if (window.ResizeObserver) new ResizeObserver(() => this.onResize()).observe(this.map);
    else window.addEventListener('resize', () => this.onResize());

    this.svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      // No zoom while a shape is being moved in ขยับ: its drag offset is in plot units.
      if (this.drag) return;
      this.animToken = (this.animToken || 0) + 1;   // the user takes over from a search animation
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      const r = this.map.getBoundingClientRect();
      this.zoomAt(Math.exp(-dy * 0.0015), e.clientX - r.left, e.clientY - r.top);
      // A press that may pan keeps going from the zoomed view (setView updates this.view now).
      if (this.pan) {
        Object.assign(this.pan, { x0: e.clientX, y0: e.clientY, tx0: this.view.tx, ty0: this.view.ty });
      }
    }, { passive: false });

    const zoomCentre = (k) => {
      this.animToken = (this.animToken || 0) + 1;
      const { w, h } = this.viewSize || this.mapSize();
      this.zoomAt(k, w / 2, h / 2);
    };
    const zin = document.getElementById('zoom-in');
    const zout = document.getElementById('zoom-out');
    if (zin) zin.addEventListener('click', () => zoomCentre(ZOOM_STEP));
    if (zout) zout.addEventListener('click', () => zoomCentre(1 / ZOOM_STEP));

    // Pan: a primary-button press anywhere on the map (except a shape being moved in ขยับ) pans
    // once it travels PAN_THRESHOLD_PX; shorter presses stay clicks.
    const endPan = (e) => {
      const p = this.pan;
      if (!p || (e && e.pointerId !== p.pointerId)) return;
      if (p.active) {
        this.svg.classList.remove('ov-panning');
        this.lastPanEnd = performance.now();
        this.renderView();   // land the final position now rather than on the next frame
        try { this.svg.releasePointerCapture(p.pointerId); } catch (_) { /* ignore */ }
      }
      this.pan = null;
    };
    this.svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.suppressClick = false;
      if (this.drag) return;   // ขยับ started moving a shape (listener registered earlier)
      this.animToken = (this.animToken || 0) + 1;   // the user takes over from a search animation
      this.pan = { pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, tx0: this.view.tx, ty0: this.view.ty, active: false };
    });
    this.svg.addEventListener('pointermove', (e) => {
      const p = this.pan;
      if (!p || e.pointerId !== p.pointerId) return;
      // The button was released somewhere the svg did not hear about (over a panel, outside the
      // window): stop rather than pan with no button held.
      if (!(e.buttons & 1)) { endPan(); return; }
      const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
      if (!p.active) {
        if (Math.hypot(dx, dy) < PAN_THRESHOLD_PX) return;
        p.active = true;
        this.suppressClick = true;
        this.svg.classList.add('ov-panning');
        try { this.svg.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }
      this.setView(this.view.scale, p.tx0 + dx, p.ty0 + dy);
    });

    // On window, not the svg: a short press released over a panel never reaches the svg.
    window.addEventListener('pointerup', endPan);
    window.addEventListener('pointercancel', endPan);
  }

  renderInitialPolygons() {
    const defs = el('defs');
    this.defs = defs;
    this.svg.appendChild(defs);

    this.plotGroup = el('g', { class: 'ov-presets' });
    this.svg.appendChild(this.plotGroup);

    Object.entries(FAKE_DATA.polygons).forEach(([id, points]) => {

      const g = el('g', { class: 'ov-plot' });
      g.dataset.plotId = id;
      const polygon = el('polygon', {
        points,
        'stroke-width': '0.5',
        'stroke-linejoin': 'round',
        class: 'ov-plot-poly'
      });

      const pts = points.split(' ').map(p => p.split(',').map(Number));
      const [cx, cy] = centroid(pts);

      const label = el('text', {
        x: cx,
        y: cy,
        fill: 'white',
        'font-size': '3',
        'font-weight': 'bold',
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
        stroke: 'rgba(0, 0, 0, 0.45)',
        'stroke-width': '0.35',
        'paint-order': 'stroke',
        class: 'ov-label'
      });
      label.style.pointerEvents = 'none';
      label.textContent = id;   // plot numbers are always shown (selection view)

      g.appendChild(polygon);
      g.appendChild(label);
      this.plotGroup.appendChild(g);

      this.polygons[id] = polygon;
      this.labels[id] = label;
    });
    this.stylePlots();
  }

  // One styling pass for preset and drawn plots.
  stylePlots() {
    const processed = store.currentState === AppState.PROCESSED;
    const paint = (poly, g, id) => {
      const heat = processed && store.processedPlots && id in store.processedPlots;
      const selected = !!store.selectedPlots[id];
      this.setHeat(g, poly, id, heat);
      // Transparent (not 'none') so the plot stays clickable over the raster.
      poly.setAttribute('fill', heat ? 'rgba(0,0,0,0)' : selected ? SEL_FILL : UNSEL_FILL);
      poly.setAttribute('stroke', heat ? 'none' : selected ? SEL_STROKE : UNSEL_STROKE);
      if (!heat && !selected) poly.setAttribute('stroke-dasharray', UNSEL_DASH);
      else poly.removeAttribute('stroke-dasharray');
      g.classList.toggle('ov-plot-selected', selected);
      g.classList.toggle('ov-plot-unselected', !selected && !heat);
    };
    Object.entries(this.polygons).forEach(([id, poly]) => paint(poly, poly.parentNode, id));
    this.shapes && this.shapes.forEach(shape => paint(shape.poly, shape.g, String(shape.num)));
  }

  // Add, refresh or remove a plot's index raster. Rebuilt only when its outline changes.
  setHeat(g, poly, id, on) {
    let heat = g.querySelector(':scope > .ov-heat');
    const clipId = `ov-heat-clip-${id}`;
    if (!on) {
      if (heat) heat.remove();
      const clip = this.defs && this.defs.querySelector(`#${clipId}`);
      if (clip) clip.remove();
      return;
    }
    const pointsAttr = poly.getAttribute('points');
    if (heat && heat.dataset.points === pointsAttr) return;
    if (heat) heat.remove();
    let clip = this.defs.querySelector(`#${clipId}`);
    if (!clip) {
      clip = el('clipPath', { id: clipId });
      clip.appendChild(el('polygon', {}));
      this.defs.appendChild(clip);
    }
    clip.firstChild.setAttribute('points', pointsAttr);

    heat = el('g', { class: 'ov-heat', 'clip-path': `url(#${clipId})`, 'shape-rendering': 'crispEdges' });
    heat.style.pointerEvents = 'none';
    heat.dataset.points = pointsAttr;
    const pts = pointsAttr.trim().split(/\s+/).map(p => p.split(',').map(Number));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    // Cells grow for very large plots so one raster stays at most ~HEAT_MAX_CELLS <rect>s.
    const bboxArea = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    const cell = Math.max(HEAT_CELL, Math.sqrt(bboxArea / HEAT_MAX_CELLS));
    // Grid anchored to the photo (not the plot) so cells line up like a real raster.
    const x0 = Math.floor(Math.min(...xs) / cell) * cell;
    const y0 = Math.floor(Math.min(...ys) / cell) * cell;
    const cells = [];
    for (let y = y0; y < Math.max(...ys); y += cell) {
      for (let x = x0; x < Math.max(...xs); x += cell) cells.push([x, y]);
    }
    // Smooth seeded noise per plot, then map ranks onto the plot's own histogram so the raster
    // matches the result card (fake data, js/data/plots.data.js).
    const rnd = prng(Number(id) * 7919 + 17);
    const ph = Array.from({ length: 6 }, () => rnd() * Math.PI * 2);
    const noise = cells.map(([x, y]) =>
      Math.sin(x * 0.35 + ph[0]) + Math.sin(y * 0.31 + ph[1]) +
      0.8 * Math.sin((x + y) * 0.22 + ph[2]) + 0.6 * Math.sin((x - y) * 0.5 + ph[3]) + rnd() * 0.9);
    const plot = FAKE_DATA.makeDrawnPlot(id);
    const hist = (plot.histogramData && plot.histogramData.dataset1) || [0, 0, 1, 2, 3, 2, 1, 0, 0];
    const total = hist.reduce((a, b) => a + b, 0) || 1;
    const order = noise.map((n, i) => i).sort((a, b) => noise[a] - noise[b]);
    const value = new Array(cells.length);
    let bin = 0, cum = hist[0] / total;
    order.forEach((ci, rank) => {
      while ((rank + 0.5) / order.length > cum && bin < hist.length - 1) cum += hist[++bin] / total;
      value[ci] = bin; // histogram label index i = BAKA value 0.1 * (i + 1)
    });
    const size = (cell + 0.04).toFixed(2); // slight overlap: no hairline seams
    cells.forEach(([x, y], i) => {
      heat.appendChild(el('rect', {
        x: x.toFixed(2), y: y.toFixed(2), width: size, height: size,
        fill: HEAT_COLORS[Math.min(HEAT_COLORS.length - 1, value[i] + 1)]
      }));
    });
    g.insertBefore(heat, poly);
  }

  // Layers for drawn shapes (above presets), the in-progress draft, and transient effects.
  renderDrawLayers() {
    this.drawnGroup = el('g', { class: 'ov-drawn' });
    this.svg.appendChild(this.drawnGroup);

    this.draftGroup = el('g', { class: 'ov-draft' });
    this.draftGroup.style.pointerEvents = 'none';
    this.draftFill = el('polygon', { fill: 'rgba(34, 197, 94, 0.12)', stroke: 'none' });
    this.draftLine = el('polyline', {
      fill: 'none', stroke: DRAWN_STROKE, 'stroke-width': '0.4',
      'stroke-linejoin': 'round', 'stroke-linecap': 'round'
    });
    this.rubberBand = el('line', {
      stroke: DRAWN_STROKE, 'stroke-width': '0.3', 'stroke-dasharray': '1 0.8', 'stroke-linecap': 'round'
    });
    this.handleGroup = el('g');
    this.draftGroup.append(this.draftFill, this.draftLine, this.rubberBand, this.handleGroup);
    this.svg.appendChild(this.draftGroup);

    this.fxGroup = el('g', { class: 'ov-fx' });
    this.fxGroup.style.pointerEvents = 'none';
    this.svg.appendChild(this.fxGroup);

    this.renderDraft();
  }

  setupListeners() {
    // Plot numbers are always on the map (selection view), so the ป้ายชื่อ layer, like ที่ลาดชัน,
    // has no visual effect in this mockup.
    bus.on('plot:toggle', () => this.stylePlots());
    bus.on('draw:removed', () => this.stylePlots());
    // Closing a result card (results bank) can leave a plot with no result: drop its heat raster.
    bus.on('result:remove', () => this.stylePlots());

    bus.on('map:focusPlots', ({ ids }) => this.focusPlots(ids || []));

    bus.on('state:change', ({ state }) => {
      this.stylePlots();
      // Results: if a processed plot sits under the results sidebar (or the left one), bring the
      // processed plots into the free area. Measured a frame later, once the sidebar has shown.
      if (state === AppState.PROCESSED) {
        requestAnimationFrame(() => {
          const ids = Object.keys(store.processedPlots);
          if (this.plotsHidden(ids)) this.focusPlots(ids, { keepScale: true });
        });
      }
      // The sidebar (and its tool buttons) is disabled while processing, so exit any active
      // drawing mode through the bus; leftSidebar clears its highlight from the same event.
      if (state === AppState.PROCESSING && (this.mode || store.activeTool)) {
        bus.emit('tool:select', { tool: null });
      }
    });

    bus.on('tool:select', ({ tool }) => {
      if (tool === TOOL_UNDO) {
        // One-shot action: never changes the current mode (leftSidebar re-emits the previous mode).
        this.undoVertex();
        return;
      }
      this.applyMode(MODE_ATTR[tool] ? tool : null);
      // Warm up the image analysis as soon as auto-draw is picked so the first click is quick.
      if (tool === TOOL_AUTO) prepareAutoBound(FAKE_DATA.backgroundImage).catch(() => {});
    });
  }

  // ---------------------------------------------------------------------------
  // Mode handling
  // ---------------------------------------------------------------------------

  applyMode(tool) {
    if (tool !== TOOL_DRAW && this.draft.length) {
      // Leaving วาด with an outline in progress: keep the work if it is already a polygon
      // (3+ points) by closing it; otherwise say why it was dropped. While processing starts the
      // draft is simply discarded so no plot appears mid-run.
      if (this.draft.length >= 3 && store.currentState !== AppState.PROCESSING) {
        this.finishDraft();
      } else {
        if (store.currentState !== AppState.PROCESSING) {
          bus.emit('toast', { message: 'ยกเลิกการวาด: ต้องมีอย่างน้อย 3 จุดเพื่อสร้างแปลง', ms: 2500 });
        }
        this.cancelDraft();
      }
    } else if (tool !== TOOL_DRAW) {
      this.cancelDraft();
    }
    if (tool !== TOOL_MOVE) this.endDrag();

    this.mode = tool;
    // The svg always takes the pointer (pan / zoom); with no tool the map shows a grab cursor.
    if (tool) {
      this.svg.style.cursor = MODE_CURSOR[tool];
      this.svg.dataset.ovMode = MODE_ATTR[tool];
    } else {
      this.svg.style.cursor = 'grab';
      delete this.svg.dataset.ovMode;
    }
  }

  // Client px -> plot units, from the view state (or a snapshot of it, see autoDetect).
  toSvg(clientX, clientY, view = this.view) {
    const r = this.map.getBoundingClientRect();
    const u = PLOT_UNIT_PX * view.scale;
    return [(clientX - r.left - view.tx) / u, (clientY - r.top - view.ty) / u];
  }

  // Plot units -> client px.
  toClient(x, y, view = this.view) {
    const r = this.map.getBoundingClientRect();
    const u = PLOT_UNIT_PX * view.scale;
    return [r.left + view.tx + x * u, r.top + view.ty + y * u];
  }

  // Shapes are clamped to the photo (the user can pan, so not to what is on screen).
  photoBounds() {
    return { minX: 0, maxX: PLOT_W, minY: 0, maxY: PLOT_H };
  }

  clampPoint([x, y], b = this.photoBounds()) {
    return [
      Math.min(b.maxX, Math.max(b.minX, x)),
      Math.min(b.maxY, Math.max(b.minY, y))
    ];
  }

  setupDrawing() {
    this.svg.addEventListener('click', (e) => {
      // The press was a pan, not a click. Remember whether each click of a possible double-click
      // was a pan's release: the dblclick listener ignores a pair that includes one.
      const wasPan = this.suppressClick;
      if (e.detail <= 1) this.pairStartPan = wasPan;
      this.lastClickPan = wasPan;
      if (wasPan) { this.suppressClick = false; return; }
      // The 2nd click of a double-click is handled by the dblclick listener (draw: close polygon;
      // auto: avoid placing two shapes).
      if (e.detail > 1 && (this.mode === TOOL_DRAW || this.mode === TOOL_AUTO)) return;
      if (!this.mode) {
        // No tool active: clicking a plot selects / deselects it (same as its sidebar checkbox).
        if (store.currentState === AppState.PROCESSING) return;
        const id = this.plotIdFromEvent(e);
        if (id != null) bus.emit('plot:toggle', { id, on: !store.selectedPlots[id] });
      } else if (this.mode === TOOL_DRAW) {
        this.addVertex(this.clampPoint(this.toSvg(e.clientX, e.clientY)));
      } else if (this.mode === TOOL_AUTO) {
        this.autoDetect(e.clientX, e.clientY);
      } else if (this.mode === TOOL_DELETE) {
        const shape = this.shapeFromEvent(e);
        if (shape) this.removeShape(shape.id);
      }
    });

    // A fast second click would otherwise select page text (e.g. the title) while drawing.
    this.svg.addEventListener('mousedown', (e) => {
      if (e.detail > 1) e.preventDefault();
    });

    this.svg.addEventListener('dblclick', (e) => {
      if (this.mode !== TOOL_DRAW) return;
      e.preventDefault();
      if (this.pairStartPan || this.lastClickPan) return;   // one of the two clicks ended a pan
      this.finishDraft();
    });

    this.svg.addEventListener('pointermove', (e) => {
      if (this.mode === TOOL_DRAW && this.draft.length) {
        this.cursorPt = this.clampPoint(this.toSvg(e.clientX, e.clientY));
        this.renderDraft();
      }
    });

    this.svg.addEventListener('pointerleave', () => {
      if (this.cursorPt) {
        this.cursorPt = null;
        this.renderDraft();
      }
    });

    // ขยับ: drag a drawn shape (a press on empty map pans instead, see setupPanZoom).
    this.svg.addEventListener('pointerdown', (e) => {
      if (this.mode !== TOOL_MOVE || e.button !== 0) return;
      const shape = this.shapeFromEvent(e);
      if (!shape) return;
      e.preventDefault();
      this.drag = {
        shape,
        start: this.toSvg(e.clientX, e.clientY),
        orig: shape.points.map(p => [...p]),
        bounds: this.photoBounds(),   // the photo
        pointerId: e.pointerId
      };
      shape.g.classList.add('ov-dragging');
      try { this.svg.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });

    this.svg.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const { shape, start, orig, bounds } = this.drag;
      const [x, y] = this.toSvg(e.clientX, e.clientY);
      let dx = x - start[0];
      let dy = y - start[1];
      // Keep the whole shape on the photo: clamp the translation by the shape's bounding box.
      const xs = orig.map(p => p[0]);
      const ys = orig.map(p => p[1]);
      dx = Math.min(bounds.maxX - Math.max(...xs), Math.max(bounds.minX - Math.min(...xs), dx));
      dy = Math.min(bounds.maxY - Math.max(...ys), Math.max(bounds.minY - Math.min(...ys), dy));
      shape.points = orig.map(([px, py]) => [px + dx, py + dy]);
      this.updateShapeGeometry(shape);
    });

    const endDrag = () => this.endDrag();
    this.svg.addEventListener('pointerup', endDrag);
    this.svg.addEventListener('pointercancel', endDrag);

    document.addEventListener('keydown', (e) => {
      if (this.mode !== TOOL_DRAW || !this.draft.length) return;
      // Keys typed into another panel's fields (date, cloud, search) must not close/cancel the draft.
      const t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
      if (e.key === 'Escape') {
        this.cancelDraft();
      } else if (e.key === 'Enter') {
        this.finishDraft();
      }
    });
  }

  // Plot number (preset or drawn) under the pointer, or null.
  plotIdFromEvent(e) {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return null;
    const preset = t.closest('[data-plot-id]');
    if (preset) return Number(preset.dataset.plotId);
    const shape = this.shapeFromEvent(e);
    return shape ? shape.num : null;
  }

  shapeFromEvent(e) {
    const node = e.target && e.target.closest ? e.target.closest('[data-shape-id]') : null;
    return node ? this.shapes.get(node.dataset.shapeId) : null;
  }

  endDrag() {
    if (!this.drag) return;
    this.drag.shape.g.classList.remove('ov-dragging');
    try { this.svg.releasePointerCapture(this.drag.pointerId); } catch (_) { /* ignore */ }
    this.drag = null;
  }

  // ---------------------------------------------------------------------------
  // วาด: manual polygon
  // ---------------------------------------------------------------------------

  addVertex(pt) {
    const n = this.draft.length;
    const u = this.unitPx();
    if (n && dist(pt, this.draft[n - 1]) < DUP_PX / u) return;   // 2nd click of a dblclick
    if (n >= 3 && dist(pt, this.draft[0]) < CLOSE_PX / u) {
      this.finishDraft();
      return;
    }
    this.draft.push(pt);
    this.renderDraft();
  }

  undoVertex() {
    if (!this.draft.length) {
      bus.emit('toast', { message: 'ไม่มีจุดให้ย้อนกลับ', ms: 2000 });
      return;
    }
    this.draft.pop();
    this.renderDraft();
  }

  cancelDraft() {
    if (!this.draft.length && !this.cursorPt) return;
    this.draft = [];
    this.cursorPt = null;
    this.renderDraft();
  }

  finishDraft() {
    if (this.draft.length < 3) {
      if (this.draft.length) {
        bus.emit('toast', { message: 'ต้องมีอย่างน้อย 3 จุดเพื่อสร้างแปลง', ms: 2000 });
      }
      return;
    }
    const points = this.draft.map(p => [...p]);
    this.draft = [];
    this.cursorPt = null;
    this.renderDraft();
    this.addShape(points, false);
  }

  renderDraft() {
    const pts = this.draft;
    const has = pts.length > 0;
    this.draftGroup.style.display = has ? '' : 'none';

    this.draftLine.setAttribute('points', fmt(pts));
    this.draftFill.setAttribute('points', pts.length >= 3 ? fmt(pts) : '');

    const last = pts[pts.length - 1];
    const nearFirst = this.cursorPt && pts.length >= 3 && dist(this.cursorPt, pts[0]) < CLOSE_PX / this.unitPx();
    if (has && this.cursorPt) {
      const target = nearFirst ? pts[0] : this.cursorPt;
      this.rubberBand.setAttribute('x1', last[0]);
      this.rubberBand.setAttribute('y1', last[1]);
      this.rubberBand.setAttribute('x2', target[0]);
      this.rubberBand.setAttribute('y2', target[1]);
      this.rubberBand.style.display = '';
    } else {
      this.rubberBand.style.display = 'none';
    }

    this.handleGroup.replaceChildren(...pts.map((p, i) => {
      const first = i === 0;
      return el('circle', {
        cx: p[0], cy: p[1],
        r: first && nearFirst ? '1.3' : (first ? '0.9' : '0.7'),
        fill: first ? DRAWN_STROKE : '#ffffff',
        stroke: first ? '#ffffff' : DRAWN_STROKE,
        'stroke-width': '0.3'
      });
    }));
  }

  // ---------------------------------------------------------------------------
  // วาดอัตโนมัติ (อัตโนมัติ button): 1-click boundary detection from the background photo (autoBound.js)
  // ---------------------------------------------------------------------------

  // 1-click auto-bounding: find the field under the click in the background photo (autoBound.js).
  // The scan animation plays at least SCAN_MS; if the photo cannot be read (e.g. opened via file://)
  // fall back to a procedural outline so the mockup still demonstrates the flow.
  async autoDetect(clientX, clientY) {
    if (this.autoBusy) return;
    this.autoBusy = true;
    const b = this.photoBounds();
    const view = { ...this.view };   // the view at click time (the user may pan while it scans)
    const [cx, cy] = this.clampPoint(this.toSvg(clientX, clientY, view), b);
    this.playScan(cx, cy);
    const minWait = new Promise(r => setTimeout(r, SCAN_MS));
    let points = null;
    let fallback = false;
    try {
      // The rect of the whole displayed photo: autoBound's photo transform is then a direct mapping.
      const outline = await detectFieldAt(FAKE_DATA.backgroundImage, this.photoClientRect(view), clientX, clientY);
      if (outline) points = simplify(outline.map(([x, y]) => this.clampPoint(this.toSvg(x, y, view), b)), 0.18);
    } catch (err) {
      console.warn('auto-bound: image analysis unavailable, using a procedural outline', err);
      points = this.detectedShape(cx, cy, b);
      fallback = true;
    }
    await minWait;
    this.autoBusy = false;
    if (this.mode !== TOOL_AUTO) return; // tool switched while scanning
    if (!points || points.length < 3) {
      bus.emit('toast', { message: 'ไม่พบขอบเขตแปลงที่ตำแหน่งนี้ ลองคลิกกลางแปลง หรือใช้เครื่องมือ "วาด"', ms: 3000 });
      return;
    }
    this.addShape(points, true);
    if (fallback) bus.emit('toast', { message: 'ตรวจจับจากภาพไม่ได้ ใช้ขอบเขตโดยประมาณแทน', ms: 2500 });
  }

  playScan(cx, cy) {
    const rings = [0, 180].map(delay => {
      const ring = el('circle', {
        cx, cy, r: '0', fill: 'rgba(34, 197, 94, 0.15)', stroke: DRAWN_STROKE, 'stroke-width': '0.35'
      });
      this.fxGroup.appendChild(ring);
      return { ring, delay };
    });
    const dot = el('circle', { cx, cy, r: '0.7', fill: DRAWN_STROKE, stroke: '#ffffff', 'stroke-width': '0.25' });
    this.fxGroup.appendChild(dot);

    const t0 = performance.now();
    const tick = (now) => {
      const t = now - t0;
      rings.forEach(({ ring, delay }) => {
        const k = Math.min(1, Math.max(0, (t - delay) / (SCAN_MS - 180)));
        ring.setAttribute('r', (k * 11).toFixed(2));
        ring.setAttribute('opacity', (1 - k).toFixed(2));
      });
      if (t < SCAN_MS) {
        requestAnimationFrame(tick);
      } else {
        rings.forEach(({ ring }) => ring.remove());
        dot.remove();
      }
    };
    requestAnimationFrame(tick);
  }

  // Irregular, field-like polygon around (cx, cy), seeded by the click position so the same click
  // always yields the same "detected" boundary.
  detectedShape(cx, cy, bounds) {
    const seed = (Math.round(cx * 10) * 73856093) ^ (Math.round(cy * 10) * 19349663);
    const rand = prng(seed);

    const n = 10 + Math.floor(rand() * 5);            // 10-14 vertices
    const rx = 4 + rand() * 2;                         // elongated, like a cane field (plot units)
    const ry = 2.5 + rand() * 1.5;
    const rot = rand() * Math.PI;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    // Smooth radial noise: random per-vertex factors averaged with neighbours.
    const raw = Array.from({ length: n }, () => 0.78 + rand() * 0.4);
    const radial = raw.map((v, i) => (raw[(i + n - 1) % n] + 2 * v + raw[(i + 1) % n]) / 4);

    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * (Math.PI / n) * 0.8;
      // Squarish superellipse profile so it reads as a plot rather than a blob.
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sq = 0.55;
      const ex = Math.sign(ca) * Math.pow(Math.abs(ca), sq) * rx * radial[i];
      const ey = Math.sign(sa) * Math.pow(Math.abs(sa), sq) * ry * radial[i];
      const x = cx + ex * cosR - ey * sinR;
      const y = cy + ex * sinR + ey * cosR;
      pts.push(this.clampPoint([x, y], bounds));
    }
    return pts;
  }

  // ---------------------------------------------------------------------------
  // Drawn shapes
  // ---------------------------------------------------------------------------

  // extra: { bakaId, savedField } for a plot drawn from a BAKA ID's saved field (setupSearch).
  addShape(points, auto, { bakaId = null, savedField = null } = {}) {
    const num = this.nextNum++;
    const id = `shape-${num}`;

    const g = el('g', { class: auto ? 'ov-shape ov-shape-auto' : 'ov-shape' });
    g.dataset.shapeId = id;

    const poly = el('polygon', {
      fill: DRAWN_FILL,
      stroke: DRAWN_STROKE,
      'stroke-width': '0.5',
      'stroke-linejoin': 'round',
      class: 'ov-shape-poly'
    });

    const label = el('text', {
      fill: 'white',
      'font-size': '3',
      'font-weight': 'bold',
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
      stroke: 'rgba(0, 0, 0, 0.45)',
      'stroke-width': '0.35',
      'paint-order': 'stroke',
      class: 'ov-shape-label ov-label'
    });
    label.style.pointerEvents = 'none';
    label.textContent = String(num);

    g.append(poly, label);
    this.drawnGroup.appendChild(g);
    this.sizeLabels();

    const shape = { id, num, auto, points, g, poly, label, bakaId, savedField };
    this.shapes.set(id, shape);
    this.updateShapeGeometry(shape);

    // Brief "appear" flash so a freshly placed shape is noticeable.
    g.classList.add('ov-shape-new');
    setTimeout(() => g.classList.remove('ov-shape-new'), 700);

    const areaRai = Number((polygonArea(points) * RAI_PER_UNIT2).toFixed(2));
    bus.emit('draw:complete', { shapeId: id, plotId: num, auto, areaRai, bakaId });
    this.stylePlots();   // after draw:complete so the new plot shows as selected
    return shape;
  }

  updateShapeGeometry(shape) {
    shape.poly.setAttribute('points', fmt(shape.points));
    if (shape.g.querySelector(':scope > .ov-heat')) this.setHeat(shape.g, shape.poly, String(shape.num), true);
    const [cx, cy] = centroid(shape.points);
    shape.label.setAttribute('x', cx.toFixed(2));
    shape.label.setAttribute('y', cy.toFixed(2));
  }

  removeShape(id) {
    const shape = this.shapes.get(id);
    if (!shape) return;
    if (this.drag && this.drag.shape === shape) this.endDrag();
    shape.g.remove();
    this.shapes.delete(id);
    bus.emit('draw:removed', { shapeId: id, plotId: shape.num });
  }
}

let mapOverlaysInstance = null;
export function initMapOverlays() {
  // Idempotent: only ever create one instance (main.js is the sole initializer).
  if (mapOverlaysInstance) return mapOverlaysInstance;
  if (document.getElementById('map-overlays')) {
    mapOverlaysInstance = new MapOverlays();
  }
  return mapOverlaysInstance;
}
