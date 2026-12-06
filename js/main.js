import { bus, store, AppState, setState } from './state.js';

// Import Panels. Every panel/module exposes a single initX() entry point (no self-execution),
// so this file is the one place panels are wired up. To add a panel: import its init here and
// call it in the init block below (append-only — keeps merge conflicts minimal).
import { initLeftSidebar } from './panels/leftSidebar.js';
import { initBakaId } from './panels/bakaId.js';
import { initMapMode } from './panels/mapMode.js';
import { initRightSidebar } from './panels/rightSidebar.js';
import { initLegend } from './panels/legend.js';
import { initProcessing } from './panels/processing.js';
import { initUserManual } from './panels/userManual.js';
import { initDataLevel } from './panels/dataLevel.js';
import { initMapOverlays } from './map/overlays.js';
// import { initDevToolbar } from './devToolbar.js';

// Global Toast Handler
const toastContainer = document.getElementById('toast-container');
bus.on('toast', ({ message, ms = 2000 }) => {
  const el = document.createElement('div');
  el.className = 'toast-msg';
  el.textContent = message;
  toastContainer.appendChild(el);
  
  // Animate in
  requestAnimationFrame(() => {
    el.classList.add('show');
  });

  // Animate out and remove
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, ms);
});

// Fullscreen Modal Handler for Charts
const modalContainer = document.getElementById('modal-container');
const modalClose = document.getElementById('modal-close');
const modalCanvas = document.getElementById('modal-canvas');
let currentModalChart = null;

const modalTitle = document.getElementById('modal-title');

bus.on('chart:expand', ({ chartId, config, title }) => {
  if (modalTitle) modalTitle.textContent = title || 'กราฟ';
  modalContainer.classList.remove('hidden', 'pointer-events-none');
  requestAnimationFrame(() => {
    modalContainer.classList.remove('opacity-0');
    modalContainer.classList.add('opacity-100');
  });

  if (currentModalChart) {
    currentModalChart.destroy();
  }

  currentModalChart = new Chart(modalCanvas, config);
});

// The overlay fades out over 200ms; it stops catching clicks at once so the first click after
// closing reaches the page underneath.
function closeModal() {
  if (modalContainer.classList.contains('hidden')) return;
  modalContainer.classList.add('pointer-events-none');
  modalContainer.classList.remove('opacity-100');
  modalContainer.classList.add('opacity-0');
  setTimeout(() => {
    modalContainer.classList.add('hidden');
    if (currentModalChart) {
      currentModalChart.destroy();
      currentModalChart = null;
    }
  }, 200);
}
modalClose.addEventListener('click', closeModal);
modalContainer.addEventListener('click', (e) => { if (e.target === modalContainer) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// Header search box ("Search places"): Enter searches like the BAKA ID box. A place name or
// lat,long pans the map, an @ BAKA ID goes to a drawn plot (map/overlays handles search:submit).
const headerSearch = document.querySelector('header .search-textbox');
if (headerSearch) {
  headerSearch.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const query = headerSearch.value.trim();
    if (!query) return;
    let kind = 'place';
    if (query.startsWith('@')) {
      if (!/^@[A-Z0-9]{16}$/i.test(query)) {
        bus.emit('toast', { message: 'รูปแบบ BAKA ID ไม่ถูกต้อง เช่น @DSMN06SOLFSGREFL', ms: 2600 });
        return;
      }
      kind = 'baka';
    } else if (/^-?\d{1,3}(\.\d+)?\s*,\s*-?\d{1,3}(\.\d+)?$/.test(query)) {
      kind = 'latlng';
    }
    bus.emit('search:submit', { query, kind });
    headerSearch.value = '';
    headerSearch.blur();
  });
}

// Kick off
document.addEventListener('DOMContentLoaded', () => {
  // Initialize every panel (each is idempotent / self-contained).
  initLeftSidebar();
  initBakaId();
  initMapMode();
  initRightSidebar();
  initLegend();
  initProcessing();
  initUserManual();
  initDataLevel();
  initMapOverlays();
  // initDevToolbar();

  // Start app in HOME state
  setState(AppState.HOME);
});
