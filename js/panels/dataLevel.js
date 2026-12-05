import { bus, store, AppState } from '../state.js';

export function initDataLevel() {
  const container = document.getElementById('panel-dataLevel');
  if (!container) return;

  const checkboxes = [
    'อ้อย(ไม่ดี)',
    'อ้อย(ดี)',
    'อ้อย(ปัจจุบัน)',
    'บาก้าอินเด็กซ์ (สะสม-แถบสี)',
    'บาก้าอินเด็กซ์ (สะสม)',
    'บาก้าอินเด็กซ์ (ปัจจุบัน-แถบสี)',
    'บาก้าอินเด็กซ์ (ปัจจุบัน)',
    'เส้นขอบเขต'
  ];

  // Label and placement follow Designs/Processed.png: "ระดับข้อมูล", between BAKA ID and the map
  // mode toggle. The header folds the list away (ย่อ / ขยาย).
  container.innerHTML = `
    <div class="bg-white border border-gray-300 rounded shadow-md pointer-events-auto overflow-hidden" style="width: 230px;">
      <button id="data-level-header" type="button" class="w-full bg-blue-600 text-white px-3 py-1.5 flex items-center justify-between text-xs font-bold">
        <span class="flex items-center gap-1.5">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
          ระดับข้อมูล
        </span>
        <span id="data-level-toggle" class="font-normal">ย่อ</span>
      </button>
      <div id="data-level-body" class="p-2.5 bg-gray-50 flex flex-col gap-1.5 max-h-[220px] overflow-y-auto">
        ${checkboxes.map((label, idx) => `
          <label class="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
            <input type="checkbox" class="w-3.5 h-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500" ${idx >= 3 ? 'checked' : ''} />
            <span>${label}</span>
          </label>
        `).join('')}
      </div>
    </div>
  `;

  const body = container.querySelector('#data-level-body');
  const toggleLabel = container.querySelector('#data-level-toggle');
  let userChoice = null;   // null = automatic; true/false = the user folded / unfolded it
  const setCollapsed = (collapsed) => {
    body.classList.toggle('hidden', collapsed);
    toggleLabel.textContent = collapsed ? 'ขยาย' : 'ย่อ';
  };
  container.querySelector('#data-level-header').addEventListener('click', () => {
    userChoice = !body.classList.contains('hidden');
    setCollapsed(userChoice);
  });

  // Placement: between BAKA ID and the map-mode toggle when there is room (as in the design).
  // On a narrow map (results sidebar open) there is not, so it tucks under the BAKA ID box and
  // starts folded, unless the user unfolded it.
  const place = () => {
    if (container.classList.contains('hidden')) return;
    const map = container.offsetParent || document.body;
    const m = map.getBoundingClientRect();
    const baka = document.getElementById('panel-bakaId');
    const mode = document.getElementById('panel-mapMode');
    const b = baka && !baka.classList.contains('hidden') ? baka.getBoundingClientRect() : null;
    const r = mode ? mode.getBoundingClientRect() : { left: m.right - 16, top: m.top + 16 };
    const width = container.firstElementChild.getBoundingClientRect().width || 230;
    const gapLeft = b ? b.right + 8 : m.left + 16;
    const fits = r.left - 8 - gapLeft >= width;
    container.style.transform = 'none';
    container.style.right = 'auto';
    if (fits || !b) {
      container.style.left = `${Math.max(gapLeft, r.left - 8 - width) - m.left}px`;
      container.style.top = `${r.top - m.top}px`;
    } else {
      container.style.left = `${b.left - m.left}px`;
      container.style.top = `${b.bottom - m.top + 8}px`;
    }
    setCollapsed(userChoice !== null ? userChoice : !fits);
  };
  window.addEventListener('resize', place);
  // The BAKA ID box and the map-mode toggle slide (0.3s) and fold; follow them.
  document.addEventListener('transitionend', (e) => {
    if (e.target && (e.target.id === 'panel-mapMode' || e.target.id === 'panel-bakaId')) place();
  });
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => place());
    ['panel-bakaId', 'panel-mapMode'].forEach(id => { const n = document.getElementById(id); if (n) ro.observe(n); });
  }


  const updateVisibility = () => {
    if (store.currentState === AppState.PROCESSED) {
      container.classList.remove('hidden');
      place();
      setTimeout(place, 350);   // again after the map-mode panel finishes sliding (0.3s)
    } else {
      container.classList.add('hidden');
    }
  };

  updateVisibility();
  bus.on('state:change', updateVisibility);
}
