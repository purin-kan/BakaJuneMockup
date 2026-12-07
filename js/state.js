export const AppState = {
  HOME: 'home',
  PROCESSING: 'processing',
  PROCESSED: 'processed'
};

class EventBus {
  constructor() {
    this.listeners = {};
  }
  on(event, callback) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }
  emit(event, payload = {}) {
    console.log(`[EventBus] ${event}`, payload);
    if (this.listeners[event]) {
      this.listeners[event].forEach(cb => cb(payload));
    }
  }
}

export const bus = new EventBus();

export const store = {
  currentState: AppState.HOME,
  selectedPlots: {},   // plotId -> bool. Starts empty: there are no preset plots, the user draws them.
  activeTool: null,
  activeFunction: null,
  dateRange: { start: '', end: '' },
  cloudCover: '',
  mapMode: 'แผนที่', // memory persisted across processing
  mapLayers: { 'ที่ลาดชัน': false, 'ป้ายชื่อ': false },
  searchHistory: ['ไร่โชคประดิษฐ์', '@DSMN06SOLFSGREFL'],
  cloudSource: 'auto', // 'auto' (from date/season) | 'manual' (user override)
  drawnShapes: 0,      // count of user-drawn/auto-drawn shapes currently on the map
  drawnPlots: {},      // plotId -> { auto, areaRai } for every drawn shape; drawn plots are real
                       // plots: they appear in selectedPlots, the sidebar checkboxes and the results
  results: [],         // results bank, newest first: { rid, plotId, fn, cloud, dateRange:{start,end}, run, name? };
                       // a combined entry has plotId: null and plotIds: [...] instead.
                       // Results accumulate across runs (UX report 1a): a rerun of the same plot with
                       // another function adds a card; the same plot+function+dates+cloud refreshes
                       // its entry and moves it to the top. ยกเลิก in the processed state clears them.
  processedPlots: {},  // DERIVED from results (do not write elsewhere): plotId -> function key of that
                       // plot's newest result. Read by map/overlays (heat raster).
  plotNames: {}        // plotId -> user-given display name (plot:rename). Missing = default "แปลง N".
};

let nextRid = 1;
let runNo = 0;   // stamped on each entry a run adds or refreshes (entry.run), so rightSidebar rebuilds refreshed cards

// Display name of a plot: the user's name (plot:rename) or the default "แปลง N". The map label keeps
// showing the plot number. Names are user text: escape them before inserting into HTML.
export function plotName(id) {
  const n = store.plotNames[id];
  return n ? n : `แปลง ${id}`;
}

function recomputeProcessed() {
  const map = {};
  store.results.forEach(r => { if (r.plotId != null && !(r.plotId in map)) map[r.plotId] = r.fn; });
  store.processedPlots = map;
}

// With no results left there is nothing to show in the processed state: go back to home (the
// results sidebar hides; plots stay on the map).
function leaveEmptyProcessed() {
  if (!store.results.length && store.currentState === AppState.PROCESSED) setState(AppState.HOME);
}

// ---------------------------------------------------------------------------
// Event contract additions (UX report features):
//   tool:select   { tool }  tool is one of 'วาด' | 'วาดอัตโนมัติ' | 'ย้อนจุด' | 'ขยับ' | 'ลบ' | null.
//                 'วาด', 'วาดอัตโนมัติ', 'ขยับ', 'ลบ' are modes (stay active until another tool is picked
//                 or the same button is clicked again → tool: null). 'ย้อนจุด' is a one-shot action
//                 (map/overlays removes the last vertex of the in-progress or most recent shape);
//                 the sidebar emits it but does not keep it highlighted.
//   draw:complete { shapeId, plotId, auto, areaRai, bakaId }  emitted by map/overlays when a shape is
//                 finished; bakaId is set when the plot was drawn from a BAKA ID's saved field.
//                 plotId is a running number starting at 1 (there are no preset plots). The store adds it
//                 to drawnPlots and selects it (selectedPlots[plotId] = true) before panels hear it.
//   draw:removed  { shapeId, plotId }  emitted by map/overlays when a shape is deleted; the store
//                 drops the plot from drawnPlots and selectedPlots.
//   cloud:manual  { value }           user typed their own cloud-cover value (overrides auto).
//   process:complete adds a result entry per selected plot to store.results (the results bank, newest
//                 first); an entry with the same plot, function, dates and cloud is refreshed and moved
//                 to the top instead. A run of 2+ plots also adds a combined entry on top
//                 ({ plotId: null, plotIds: [...] }, rightSidebar's ผลรวม card), matched the same way
//                 on its set of plots. store.processedPlots is recomputed from plot entries only.
//   process:cancel   while processing → back to the previous screen; while processed → clear results.
//   result:remove { rid }             the ✕ on a result card: drops that bank entry only. When the last
//                 entry goes while processed, the state returns to home.
//   result:rename { rid, name }       rename one result card (rightSidebar ✎ or double-click on its title);
//                 stored as entry.name, an empty name resets to the default title (the plot's name, or
//                 "ผลรวม N แปลง"). A rerun that refreshes the entry keeps its name.
//   plot:rename   { id, name }        rename a plot (leftSidebar); an empty name resets to "แปลง N".
//                 Use plotName(id) for the display name. Deleting a plot drops its name.
//   map:focusPlots { ids }            pan/zoom the map so these plot numbers fill the map area left
//                 free by the sidebars (leftSidebar's กลับไปที่แปลง; handled by map/overlays).
//   search:submit { query, kind }     BAKA ID box search; kind 'baka' | 'latlng' | 'place'. map/overlays
//                 draws a BAKA ID's saved plot (or goes to it if already on the map) and pans to a
//                 fixed spot for a location, and shows the toast.
//   map:mapOnly   { on }              the ⛶ button (map/overlays) hid / restored all floating panels
//                 (body.map-only; css/panels/overlays.css). Panels need not react.
//   func:select   { key, group, desc } selecting a function only shows its description; it does NOT
//                 start processing. Processing starts with process:start from an explicit start button.
// ---------------------------------------------------------------------------

export function setState(newState) {
  store.currentState = newState;
  bus.emit('state:change', { state: newState });
}

// State Machine transitions
bus.on('process:start', () => {
  // No "clear previous results?" prompt: new results are added to the ones already shown.
  setState(AppState.PROCESSING);
});

bus.on('process:cancel', () => {
  // Cancelling a run in progress returns to whatever was on screen before it; ยกเลิก while results
  // are shown clears all accumulated results.
  if (store.currentState === AppState.PROCESSING && store.results.length) {
    setState(AppState.PROCESSED);
    return;
  }
  store.results = [];
  recomputeProcessed();
  setState(AppState.HOME);
});

bus.on('process:complete', () => {
  const fn = (store.activeFunction && store.activeFunction.key) || '';
  const cloud = store.cloudCover;
  const dateRange = { start: store.dateRange.start, end: store.dateRange.end };
  const run = ++runNo;
  // Highest id first, each put on top, so the run's plots end up in ascending order at the top.
  const ids = Object.keys(store.selectedPlots).filter(id => store.selectedPlots[id])
    .map(Number).sort((a, b) => b - a);
  const sameRun = r => r.fn === fn && r.cloud === cloud &&
    r.dateRange.start === dateRange.start && r.dateRange.end === dateRange.end;
  ids.forEach(plotId => {
    const i = store.results.findIndex(r => r.plotId === plotId && sameRun(r));
    const old = i >= 0 ? store.results.splice(i, 1)[0] : null;
    const rid = old ? old.rid : nextRid++;
    store.results.unshift({ rid, plotId, fn, cloud, dateRange: { ...dateRange }, run, ...(old && old.name ? { name: old.name } : {}) });
  });
  // Two or more plots: a combined entry for the run goes on top of its plot entries. Same plots and
  // settings refresh it, like a plot entry.
  if (ids.length > 1) {
    const plotIds = [...ids].sort((a, b) => a - b);
    const key = plotIds.join(',');
    const i = store.results.findIndex(r => r.plotIds && r.plotIds.join(',') === key && sameRun(r));
    const old = i >= 0 ? store.results.splice(i, 1)[0] : null;
    const rid = old ? old.rid : nextRid++;
    store.results.unshift({ rid, plotId: null, plotIds, fn, cloud, dateRange: { ...dateRange }, run, ...(old && old.name ? { name: old.name } : {}) });
  }
  recomputeProcessed();
  setState(AppState.PROCESSED);
});

bus.on('result:remove', ({ rid }) => {
  store.results = store.results.filter(r => r.rid !== Number(rid));
  recomputeProcessed();
  leaveEmptyProcessed();
});

bus.on('result:rename', ({ rid, name }) => {
  const entry = store.results.find(r => r.rid === Number(rid));
  if (!entry) return;
  const n = String(name ?? '').trim().slice(0, 40);
  if (n) entry.name = n;
  else delete entry.name;
});

bus.on('plot:rename', ({ id, name }) => {
  const n = String(name ?? '').trim().slice(0, 40);
  if (n) store.plotNames[id] = n;
  else delete store.plotNames[id];
});

// Update store based on events
bus.on('plot:toggle', ({ id, on }) => {
  store.selectedPlots[id] = on;
});

bus.on('tool:select', ({ tool }) => {
  store.activeTool = tool;
});

bus.on('func:select', ({ key, group, desc }) => {
  store.activeFunction = { key, group, desc };
});

bus.on('date:change', ({ which, value }) => {
  store.dateRange[which] = value;
});

bus.on('cloud:auto', ({ value }) => {
  // An automatic value never overwrites a manual override.
  if (store.cloudSource === 'manual') return;
  store.cloudCover = value;
});

bus.on('cloud:manual', ({ value }) => {
  if (value === '' || value === null || value === undefined) {
    store.cloudSource = 'auto';
    return;
  }
  store.cloudSource = 'manual';
  store.cloudCover = String(value);
});

bus.on('draw:complete', ({ plotId, auto, areaRai, bakaId }) => {
  store.drawnShapes += 1;
  if (plotId !== undefined && plotId !== null) {
    store.drawnPlots[plotId] = { auto: !!auto, areaRai: Number(areaRai) || 0, bakaId: bakaId || null };
    store.selectedPlots[plotId] = true;
  }
});

bus.on('draw:removed', ({ plotId }) => {
  store.drawnShapes = Math.max(0, store.drawnShapes - 1);
  if (plotId !== undefined && plotId !== null) {
    delete store.drawnPlots[plotId];
    delete store.selectedPlots[plotId];
    delete store.plotNames[plotId];
    const pid = Number(plotId);
    store.results = store.results.filter(r => r.plotId !== pid);
    // A combined entry loses the deleted plot (rebuilt with a new run stamp) and closes below 2 plots.
    store.results.forEach(r => {
      if (r.plotIds && r.plotIds.includes(pid)) { r.plotIds = r.plotIds.filter(x => x !== pid); r.run = ++runNo; }
    });
    store.results = store.results.filter(r => !r.plotIds || r.plotIds.length > 1);
    recomputeProcessed();
    leaveEmptyProcessed();
  }
});

bus.on('mapmode:change', ({ mode }) => {
  store.mapMode = mode;
});

bus.on('maplayer:toggle', ({ layer, on }) => {
  store.mapLayers[layer] = on;
});

bus.on('search:submit', ({ query }) => {
  // Session search history: most recent first, no duplicates.
  const q = String(query).trim();
  if (!q) return;
  store.searchHistory = [q, ...store.searchHistory.filter(item => item !== q)];
});
