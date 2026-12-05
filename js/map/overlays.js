import { bus, store, AppState } from '../state.js';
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

// viewBox in photo space: assets/satellite.png is 1490x778, so 100 units tall = 191.5 units wide.
const VB_W = 191.5;
const VB_H = 100;

// The photo is centred on the visible map. On the main screen that is right of the left sidebar
// (325px wide), so the photo and this svg are both widened by that much past the map's right edge
// (clipped by overflow-hidden). With results shown the right sidebar covers the same width, so the
// extra width goes back to 0 (centred between the sidebars). Width animates like a map pan.
const PHOTO_SHIFT_PX = 325;

// Processed plots: a pixel grid in the legend's BAKA Index colours (0.0 … 0.7, js/panels/legend.js),
// clipped to the outline, like the real app's index raster.
const HEAT_COLORS = ['#7B1A00', '#E06000', '#F5C07A', '#FFFF00', '#AEDD8A', '#5CC44A', '#2A9A2A', '#006600'];
const HEAT_CELL = 1.2;       // viewBox units per raster cell

const CLOSE_DIST = 2;      // viewBox units: clicking this close to the first vertex closes the polygon
const DUP_DIST = 0.4;      // viewBox units: a click this close to the last vertex is ignored (dblclick)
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

// Ramer-Douglas-Peucker on a closed outline (viewBox units) to drop the near-collinear ray points.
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

// Rough area in ไร่ from viewBox units² (calibrated so preset plot 1 ≈ 3.9 ไร่). Fake but consistent.
const RAI_PER_UNIT2 = 0.0169;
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

    // Plot coordinates live in photo space: the viewBox has the photo's aspect ratio (1490x778 →
    // 191.5 x 100 units) and 'slice' scales it exactly like the photo's CSS background-size: cover
    // (centred), so plots stay pinned to the fields at any window size.
    this.svg.setAttribute('viewBox', `0 0 ${VB_W} ${VB_H}`);
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');

    // Ensure the SVG covers its container
    this.svg.style.height = '100%';
    this.svg.style.position = 'absolute';
    this.svg.style.top = '0';
    this.svg.style.left = '0';
    this.svg.classList.remove('inset-0', 'w-full');
    this.photo = document.querySelector('#map-container > .bg-cover');
    if (this.photo) {
      this.photo.classList.remove('inset-0');
      Object.assign(this.photo.style, { top: '0', left: '0', height: '100%' });
    }
    this.setPhotoShift(store.currentState !== AppState.PROCESSED);
    requestAnimationFrame(() => {
      [this.svg, this.photo].forEach(n => { if (n) n.style.transition = 'width 0.3s'; });
    });
    this.svg.style.zIndex = '10';

    // Preset plots (FAKE_DATA.polygons), shown in every state (see stylePlots).
    this.polygons = {};
    this.labels = {};

    // User-drawn / auto-detected shapes, visible in every state.
    this.shapes = new Map();   // shapeId -> { id, num, auto, points, g, poly, label }
    this.nextNum = Math.max(0, ...Object.keys(FAKE_DATA.polygons).map(Number).filter(n => !isNaN(n))) + 1;

    this.mode = null;          // active drawing mode (one of the TOOL_* modes) or null
    this.draft = [];           // vertices of the in-progress manual polygon
    this.cursorPt = null;      // last pointer position (viewBox units) for the rubber band
    this.drag = null;          // { shape, start, orig } while moving a shape in ขยับ mode

    this.renderInitialPolygons();
    this.renderDrawLayers();
    this.setupListeners();
    this.setupDrawing();
    this.applyMode(null);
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
        'paint-order': 'stroke'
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

  setPhotoShift(on) {
    const width = `calc(100% + ${on ? PHOTO_SHIFT_PX : 0}px)`;
    this.svg.style.width = width;
    if (this.photo) this.photo.style.width = width;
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
    // Grid anchored to the viewBox (not the plot) so cells line up like a real raster.
    const x0 = Math.floor(Math.min(...xs) / HEAT_CELL) * HEAT_CELL;
    const y0 = Math.floor(Math.min(...ys) / HEAT_CELL) * HEAT_CELL;
    const cells = [];
    for (let y = y0; y < Math.max(...ys); y += HEAT_CELL) {
      for (let x = x0; x < Math.max(...xs); x += HEAT_CELL) cells.push([x, y]);
    }
    // Smooth seeded noise per plot, then map ranks onto the plot's own histogram so the raster
    // matches the result card (fake data, js/data/plots.data.js).
    const rnd = prng(Number(id) * 7919 + 17);
    const ph = Array.from({ length: 6 }, () => rnd() * Math.PI * 2);
    const noise = cells.map(([x, y]) =>
      Math.sin(x * 0.35 + ph[0]) + Math.sin(y * 0.31 + ph[1]) +
      0.8 * Math.sin((x + y) * 0.22 + ph[2]) + 0.6 * Math.sin((x - y) * 0.5 + ph[3]) + rnd() * 0.9);
    const plot = FAKE_DATA.plots[id] || FAKE_DATA.makeDrawnPlot(id);
    const hist = (plot.histogramData && plot.histogramData.dataset1) || [0, 0, 1, 2, 3, 2, 1, 0, 0];
    const total = hist.reduce((a, b) => a + b, 0) || 1;
    const order = noise.map((n, i) => i).sort((a, b) => noise[a] - noise[b]);
    const value = new Array(cells.length);
    let bin = 0, cum = hist[0] / total;
    order.forEach((ci, rank) => {
      while ((rank + 0.5) / order.length > cum && bin < hist.length - 1) cum += hist[++bin] / total;
      value[ci] = bin; // histogram label index i = BAKA value 0.1 * (i + 1)
    });
    const size = (HEAT_CELL + 0.04).toFixed(2); // slight overlap: no hairline seams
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

    bus.on('state:change', ({ state }) => {
      this.setPhotoShift(state !== AppState.PROCESSED);
      this.stylePlots();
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
    if (tool) {
      this.svg.style.pointerEvents = 'auto';
      this.svg.style.cursor = MODE_CURSOR[tool];
      this.svg.dataset.ovMode = MODE_ATTR[tool];
    } else {
      this.svg.style.pointerEvents = 'none';
      this.svg.style.cursor = '';
      delete this.svg.dataset.ovMode;
    }
  }

  // Client px -> viewBox units (handles preserveAspectRatio letterboxing via the screen CTM).
  toSvg(clientX, clientY) {
    const ctm = this.svg.getScreenCTM();
    if (!ctm) return [0, 0];
    const pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const p = pt.matrixTransform(ctm.inverse());
    return [p.x, p.y];
  }

  // Visible part of the photo in viewBox units. With 'slice' (cover) the window crops the photo,
  // so shapes are clamped to what is actually on screen.
  visibleBounds() {
    const r = (document.getElementById('map-container') || this.svg).getBoundingClientRect();
    const [x0, y0] = this.toSvg(r.left, r.top);
    const [x1, y1] = this.toSvg(r.right, r.bottom);
    return {
      minX: Math.max(0, x0), maxX: Math.min(VB_W, x1),
      minY: Math.max(0, y0), maxY: Math.min(VB_H, y1)
    };
  }

  clampPoint([x, y], b = this.visibleBounds()) {
    return [
      Math.min(b.maxX, Math.max(b.minX, x)),
      Math.min(b.maxY, Math.max(b.minY, y))
    ];
  }

  setupDrawing() {
    this.svg.addEventListener('click', (e) => {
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

    // ขยับ: drag a drawn shape.
    this.svg.addEventListener('pointerdown', (e) => {
      if (this.mode !== TOOL_MOVE || e.button !== 0) return;
      const shape = this.shapeFromEvent(e);
      if (!shape) return;
      e.preventDefault();
      this.drag = {
        shape,
        start: this.toSvg(e.clientX, e.clientY),
        orig: shape.points.map(p => [...p]),
        bounds: this.visibleBounds(),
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
      // Keep the whole shape on screen: clamp the translation by the shape's bounding box.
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
    if (n && dist(pt, this.draft[n - 1]) < DUP_DIST) return;   // 2nd click of a dblclick
    if (n >= 3 && dist(pt, this.draft[0]) < CLOSE_DIST) {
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
    const nearFirst = this.cursorPt && pts.length >= 3 && dist(this.cursorPt, pts[0]) < CLOSE_DIST;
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
    const b = this.visibleBounds();
    const [cx, cy] = this.clampPoint(this.toSvg(clientX, clientY), b);
    this.playScan(cx, cy);
    const minWait = new Promise(r => setTimeout(r, SCAN_MS));
    let points = null;
    let fallback = false;
    try {
      const photoEl = this.photo || this.svg; // the (widened) photo element: its cover transform
      const outline = await detectFieldAt(FAKE_DATA.backgroundImage, photoEl.getBoundingClientRect(), clientX, clientY);
      if (outline) points = simplify(outline.map(([x, y]) => this.clampPoint(this.toSvg(x, y), b)), 0.18);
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
    const rx = 6 + rand() * 4;                         // elongated, like a cane field
    const ry = 4 + rand() * 3;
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

  addShape(points, auto) {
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
      class: 'ov-shape-label'
    });
    label.style.pointerEvents = 'none';
    label.textContent = String(num);

    g.append(poly, label);
    this.drawnGroup.appendChild(g);

    const shape = { id, num, auto, points, g, poly, label };
    this.shapes.set(id, shape);
    this.updateShapeGeometry(shape);

    // Brief "appear" flash so a freshly placed shape is noticeable.
    g.classList.add('ov-shape-new');
    setTimeout(() => g.classList.remove('ov-shape-new'), 700);

    const areaRai = Number((polygonArea(points) * RAI_PER_UNIT2).toFixed(2));
    bus.emit('draw:complete', { shapeId: id, plotId: num, auto, areaRai });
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
