import { bus, store, AppState } from '../state.js';

const COLORS = [
  { value: '0.0', color: '#7B1A00' },
  { value: '0.1', color: '#E06000' },
  { value: '0.2', color: '#F5C07A' },
  { value: '0.3', color: '#FFFF00' },
  { value: '0.4', color: '#AEDD8A' },
  { value: '0.5', color: '#5CC44A' },
  { value: '0.6', color: '#2A9A2A' },
  { value: '0.7', color: '#006600' },
];

export function initLegend() {
  const container = document.getElementById('panel-legend');
  if (!container) return;

  // Two sections: the plot-selection symbols (UX report 3a, shown whenever the map can be
  // edited) and the BAKA Index colour scale (only once results exist).
  container.innerHTML = `
    <div class="bg-white border border-gray-300 shadow-md pointer-events-auto" style="min-width: 150px;">
      <div id="legend-select-header" class="px-3 py-1.5 text-xs font-semibold text-gray-900" style="background:#fde047;">
        กรุณาเลือกแปลงที่จะประมวลผล
      </div>
      <div class="px-3 pt-2 pb-1">
        <div id="legend-body">
          <div id="legend-select">
            <div class="font-bold text-sm text-gray-800 mb-2">สัญลักษณ์</div>
            <div class="flex items-center gap-2 mb-1">
              <div style="width:18px; height:14px; background:rgba(34,197,94,0.45); border:2px solid #16a34a; flex-shrink:0;"></div>
              <span class="text-xs text-gray-700">เลือกแล้ว</span>
            </div>
            <div class="flex items-center gap-2 mb-1">
              <div style="width:18px; height:14px; background:rgba(148,163,184,0.15); border:2px dashed #64748b; flex-shrink:0;"></div>
              <span class="text-xs text-gray-700">ไม่ได้เลือก</span>
            </div>
          </div>
          <div id="legend-baka" class="mt-2">
            <div class="font-bold text-sm text-gray-800 mb-2">บาก้าอินเด็กซ์</div>
            ${COLORS.map(({ value, color }) => `
              <div class="flex items-center gap-2 mb-1">
                <div style="width:16px; height:16px; background:${color}; flex-shrink:0;"></div>
                <span class="text-xs text-gray-700">${value}</span>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="flex justify-end mt-1">
          <button id="legend-toggle" class="text-xs border border-gray-300 px-2 py-0.5 rounded text-gray-500 hover:bg-gray-100 bg-white">ย่อ</button>
        </div>
      </div>
    </div>
  `;

  let collapsed = false;
  const body = container.querySelector('#legend-body');
  const btn = container.querySelector('#legend-toggle');
  btn.addEventListener('click', () => {
    collapsed = !collapsed;
    body.style.display = collapsed ? 'none' : '';
    btn.textContent = collapsed ? 'ขยาย' : 'ย่อ';
  });

  const header = container.querySelector('#legend-select-header');
  const baka = container.querySelector('#legend-baka');

  const updateVisibility = () => {
    const state = store.currentState;
    container.classList.toggle('hidden', state === AppState.PROCESSING);
    header.classList.toggle('hidden', state !== AppState.HOME);
    baka.classList.toggle('hidden', state !== AppState.PROCESSED);
  };

  updateVisibility();
  bus.on('state:change', updateVisibility);
}
