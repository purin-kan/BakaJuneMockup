import { bus, store, AppState } from '../state.js';

export function initMapMode() {
  const mountPoint = document.getElementById('panel-mapMode');
  if (!mountPoint) return;

  // Render UI
  mountPoint.innerHTML = `
    <div class="pointer-events-auto bg-white border border-gray-300 shadow-md overflow-hidden" id="mapMode-content">
      <!-- Mode tabs row -->
      <div class="flex mode-row">
        <button data-mode="แผนที่" title="แผนที่" aria-label="แผนที่" class="mode-btn px-4 py-1.5 text-sm font-bold text-gray-800 border-r border-gray-300 transition-colors">
          <span class="mode-label">แผนที่</span><svg class="mode-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>
        </button>
        <button data-mode="ภาพถ่ายดาวเทียม" title="ภาพถ่ายดาวเทียม" aria-label="ภาพถ่ายดาวเทียม" class="mode-btn px-4 py-1.5 text-sm font-bold text-gray-800 transition-colors">
          <span class="mode-label">ภาพถ่ายดาวเทียม</span><svg class="mode-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m13 7 4-4 4 4-4 4z"/><path d="m3 17 4-4 4 4-4 4z"/><path d="m9 11 4 4"/><path d="M15 13l2 2M11 9 9 7"/><path d="M16 21a5 5 0 0 0 5-5"/></svg>
        </button>
      </div>
      <!-- Layer + fullscreen row -->
      <div class="hidden border-t border-gray-300 flex items-center justify-between" id="mapMode-layers">
        <label class="flex items-center gap-2 px-3 py-1.5 text-sm font-bold text-gray-800 cursor-pointer hover:bg-gray-50" id="mapMode-layer-terrain">
          <input type="checkbox" data-layer="ที่ลาดชัน" class="layer-checkbox w-4 h-4 cursor-pointer">
          <span>ที่ลาดชัน</span>
        </label>
        <label class="hidden items-center gap-2 px-3 py-1.5 text-sm font-bold text-gray-800 cursor-pointer hover:bg-gray-50" id="mapMode-layer-labels">
          <input type="checkbox" data-layer="ป้ายชื่อ" class="layer-checkbox w-4 h-4 cursor-pointer">
          <span>ป้ายชื่อ</span>
        </label>
      </div>
    </div>
  `;

  const modeBtns = mountPoint.querySelectorAll('.mode-btn');
  const layerCheckboxes = mountPoint.querySelectorAll('.layer-checkbox');
  const panelContent = mountPoint.querySelector('#mapMode-content');

  const updateUI = () => {
    // Update Mode Tabs
    modeBtns.forEach(btn => {
      const isActive = btn.dataset.mode === store.mapMode;
      btn.style.backgroundColor = isActive ? '#D9D9D9' : '#ffffff';
    });

    // Update Checkboxes
    layerCheckboxes.forEach(cb => {
      const layer = cb.dataset.layer;
      cb.checked = !!store.mapLayers[layer];
    });
  };

  // Initial Sync
  updateUI();

  const layersRow = mountPoint.querySelector('#mapMode-layers');
  const layerTerrain = mountPoint.querySelector('#mapMode-layer-terrain');
  const layerLabels = mountPoint.querySelector('#mapMode-layer-labels');

  const updateLayerRow = () => {
    layersRow.classList.remove('hidden');
    if (store.mapMode === 'แผนที่') {
      layerTerrain.classList.remove('hidden');
      layerTerrain.classList.add('flex');
      layerLabels.classList.add('hidden');
      layerLabels.classList.remove('flex');
    } else {
      layerLabels.classList.remove('hidden');
      layerLabels.classList.add('flex');
      layerTerrain.classList.add('hidden');
      layerTerrain.classList.remove('flex');
    }
  };

  // Event Listeners: Mode toggle
  modeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (store.mapMode !== mode) {
        bus.emit('mapmode:change', { mode });
        setTimeout(() => { updateUI(); updateLayerRow(); }, 0);
      } else {
        const isVisible = !layersRow.classList.contains('hidden');
        if (isVisible) {
          layersRow.classList.add('hidden');
        } else {
          updateLayerRow();
        }
      }
    });
  });

  // Event Listeners: Layer toggle
  layerCheckboxes.forEach(cb => {
    cb.addEventListener('change', (e) => {
      const layer = e.target.dataset.layer;
      const on = e.target.checked;
      // The slope (ที่ลาดชัน) checkbox is intentionally inert per todo.md:
      // it still ticks/unticks visually but has no effect on the map.
      if (layer === 'ที่ลาดชัน') return;
      bus.emit('maplayer:toggle', { layer, on });
      setTimeout(updateUI, 0);
    });
  });

  // Compact mode: when the full toggle would run into the BAKA ID box (narrow map, results
  // sidebar open), fold it to a 32px icon column in line with the fullscreen/zoom buttons.
  // Uses target positions (inline left/right), not animated rects, and the BAKA box's nominal
  // 320px width, so it does not feed back on the BAKA box narrowing itself to fit.
  const BAKA_W = 320, GAP = 8;
  let fullW = 0;
  const fit = () => {
    const host = mountPoint.offsetParent;
    if (!host) return;
    if (!panelContent.classList.contains('mapMode-compact')) fullW = panelContent.offsetWidth;
    if (!fullW) return;
    const baka = document.getElementById('panel-bakaId');
    const bakaLeft = baka ? (parseFloat(baka.style.left) || baka.offsetLeft) : 0;
    const right = parseFloat(mountPoint.style.right) || 16;
    const fullLeft = host.clientWidth - right - fullW;
    const compact = fullLeft - GAP < bakaLeft + BAKA_W;
    if (compact !== panelContent.classList.contains('mapMode-compact')) {
      panelContent.classList.toggle('mapMode-compact', compact);
      layersRow.classList.add('hidden');
    }
  };
  window.addEventListener('resize', fit);
  const mo = new MutationObserver(fit);
  mo.observe(mountPoint, { attributes: true, attributeFilter: ['style'] });
  const bakaMount = document.getElementById('panel-bakaId');
  if (bakaMount) mo.observe(bakaMount, { attributes: true, attributeFilter: ['style'] });
  requestAnimationFrame(fit);

  // Contract: Listen to state:change 
  // We keep it visible across all states as instructed, 
  // but registering the listener to satisfy the contract.
  bus.on('state:change', ({ state }) => {
    // The Map Mode is preserved across processing, keeping it fully visible
    // and interactive in HOME, PROCESSING, and PROCESSED states.
  });
}
