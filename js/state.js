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
  processedPlots: {}   // plotId -> function key it was last processed with. Results accumulate
                       // across runs (UX report 1a); ยกเลิก in the processed state clears them.
};

// ---------------------------------------------------------------------------
// Event contract additions (UX report features):
//   tool:select   { tool }  tool is one of 'วาด' | 'วาดอัตโนมัติ' | 'ย้อนจุด' | 'ขยับ' | 'ลบ' | null.
//                 'วาด', 'วาดอัตโนมัติ', 'ขยับ', 'ลบ' are modes (stay active until another tool is picked
//                 or the same button is clicked again → tool: null). 'ย้อนจุด' is a one-shot action
//                 (map/overlays removes the last vertex of the in-progress or most recent shape);
//                 the sidebar emits it but does not keep it highlighted.
//   draw:complete { shapeId, plotId, auto, areaRai }  emitted by map/overlays when a shape is finished.
//                 plotId is a running number starting at 1 (there are no preset plots). The store adds it
//                 to drawnPlots and selects it (selectedPlots[plotId] = true) before panels hear it.
//   draw:removed  { shapeId, plotId }  emitted by map/overlays when a shape is deleted; the store
//                 drops the plot from drawnPlots and selectedPlots.
//   cloud:manual  { value }           user typed their own cloud-cover value (overrides auto).
//   process:complete adds every selected plot to store.processedPlots (results accumulate).
//   process:cancel   while processing → back to the previous screen; while processed → clear results.
//   map:focusPlots { ids }            pan/zoom the map so these plot numbers fill the map area left
//                 free by the sidebars (leftSidebar's กลับไปที่แปลง; handled by map/overlays).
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
  if (store.currentState === AppState.PROCESSING && Object.keys(store.processedPlots).length) {
    setState(AppState.PROCESSED);
    return;
  }
  store.processedPlots = {};
  setState(AppState.HOME);
});

bus.on('process:complete', () => {
  const fn = store.activeFunction && store.activeFunction.key;
  Object.keys(store.selectedPlots).forEach(id => {
    if (store.selectedPlots[id]) store.processedPlots[id] = fn || '';
  });
  setState(AppState.PROCESSED);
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

bus.on('draw:complete', ({ plotId, auto, areaRai }) => {
  store.drawnShapes += 1;
  if (plotId !== undefined && plotId !== null) {
    store.drawnPlots[plotId] = { auto: !!auto, areaRai: Number(areaRai) || 0 };
    store.selectedPlots[plotId] = true;
  }
});

bus.on('draw:removed', ({ plotId }) => {
  store.drawnShapes = Math.max(0, store.drawnShapes - 1);
  if (plotId !== undefined && plotId !== null) {
    delete store.drawnPlots[plotId];
    delete store.selectedPlots[plotId];
    delete store.processedPlots[plotId];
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
