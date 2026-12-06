import { bus, store, AppState } from '../state.js';

let isCollapsed = false;
let isSearching = false;

// Real BAKA IDs: '@' followed by 16 uppercase letters/digits, e.g. @DSMN06SOLFSGREFL.
const BAKA_ID_RE = /^@[A-Z0-9]{16}$/i;
const LATLNG_RE = /^(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/;

// Classify a query: 'baka' | 'baka-invalid' | 'latlng' | 'place'.
function classifyQuery(query) {
  const q = query.trim();
  if (q.startsWith('@')) return BAKA_ID_RE.test(q) ? 'baka' : 'baka-invalid';
  const m = q.match(LATLNG_RE);
  if (m) {
    const lat = parseFloat(m[1]);
    const lng = parseFloat(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return 'latlng';
  }
  return 'place';
}

const TYPE_BADGE = {
  baka: { label: 'BAKA ID', cls: 'bg-green-100 text-green-800 border-green-300' },
  latlng: { label: 'พิกัด', cls: 'bg-sky-100 text-sky-800 border-sky-300' },
  place: { label: 'สถานที่', cls: 'bg-gray-100 text-gray-700 border-gray-300' }
};

export function initBakaId() {
  const container = document.getElementById('panel-bakaId');
  if (!container) return;

  container.innerHTML = `
    <div id="bakaId-box" class="flex flex-col pointer-events-auto" style="width: 320px;">
    <div class="bg-white shadow-md overflow-hidden border border-gray-200">
      <!-- Header -->
      <div class="px-2 py-1.5 bg-white border-b border-gray-200 flex justify-between items-center">
        <span class="text-xs font-bold text-gray-800">BAKA ID</span>
        <button id="bakaId-collapse-btn" class="text-xs border border-gray-300 px-2 py-0.5 rounded text-gray-500 hover:bg-gray-200 bg-white">ย่อ</button>
      </div>

      <!-- Body -->
      <div id="bakaId-body" class="bg-gray-100 px-2 pt-2 pb-2">
        <form id="bakaId-search-form" class="flex gap-1" novalidate>
          <input id="bakaId-search-input" type="text" placeholder="@DSMN06SOLFSGREFL หรือ 13.75,100.50"
            title="เช่น @DSMN06SOLFSGREFL หรือ ละติจูด,ลองจิจูด (13.75,100.50) หรือชื่อสถานที่"
            aria-describedby="bakaId-search-help bakaId-search-error"
            class="flex-1 min-w-0 border border-gray-300 rounded px-2 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-green-500">
          <button type="submit" id="bakaId-search-btn" aria-label="ค้นหา" title="ค้นหา"
            class="bg-white border border-gray-300 rounded px-1.5 py-1 text-xs hover:bg-gray-50 flex items-center justify-center">
            <span id="bakaId-search-icon">🔍</span>
            <div id="bakaId-spinner" class="hidden w-3 h-3 border-2 border-gray-400 border-t-green-600 rounded-full animate-spin"></div>
          </button>
        </form>
        <div id="bakaId-search-help" class="bakaId-help text-gray-500 mt-0.5">
          BAKA ID: @ ตามด้วยตัวอักษร/ตัวเลข 16 ตัว · พิกัด: 13.75,100.50 · หรือชื่อสถานที่
        </div>
        <div id="bakaId-search-error" class="bakaId-help hidden text-red-600 mt-0.5" role="alert"></div>

        <div class="text-xs text-gray-500 mt-2 mb-1">ประวัติการค้นหา</div>
        <ul id="bakaId-history-list" class="max-h-40 overflow-y-auto bg-white border border-gray-200 rounded"></ul>
      </div>
    </div>

    </div>
  `;

  const collapseBtn = document.getElementById('bakaId-collapse-btn');
  const bodyDiv = document.getElementById('bakaId-body');
  const searchForm = document.getElementById('bakaId-search-form');
  const searchInput = document.getElementById('bakaId-search-input');
  const searchBtn = document.getElementById('bakaId-search-btn');
  const searchIcon = document.getElementById('bakaId-search-icon');
  const spinner = document.getElementById('bakaId-spinner');
  const errorEl = document.getElementById('bakaId-search-error');
  const historyList = document.getElementById('bakaId-history-list');

  const showError = (msg) => {
    errorEl.textContent = msg;
    errorEl.classList.remove('hidden');
    searchInput.classList.add('border-red-400');
    searchInput.classList.remove('border-gray-300');
  };
  const clearError = () => {
    errorEl.textContent = '';
    errorEl.classList.add('hidden');
    searchInput.classList.remove('border-red-400');
    searchInput.classList.add('border-gray-300');
  };

  // Shared spinner flow for both typed searches and history re-runs.
  const runSearch = (query, onDone) => {
    if (isSearching) return;
    isSearching = true;
    searchIcon.classList.add('hidden');
    spinner.classList.remove('hidden');
    searchInput.disabled = true;
    searchBtn.disabled = true;
    historyList.classList.add('bakaId-busy');

    setTimeout(() => {
      isSearching = false;
      searchIcon.classList.remove('hidden');
      spinner.classList.add('hidden');
      searchInput.disabled = false;
      searchBtn.disabled = false;
      historyList.classList.remove('bakaId-busy');
      if (onDone) onDone();

      // state.js (registered first) moves the query to the top of store.searchHistory,
      // then our own search:submit listener re-renders the list.
      // kind: 'baka' | 'latlng' | 'place'. map/overlays moves the map (a BAKA ID goes to a drawn
      // plot, a location pans) and shows the toast saying where it went.
      bus.emit('search:submit', { query, kind: classifyQuery(query) });
    }, 1000);
  };

  renderHistory(historyList, runSearch);

  collapseBtn.addEventListener('click', () => {
    isCollapsed = !isCollapsed;
    if (isCollapsed) {
      bodyDiv.classList.add('hidden');
      collapseBtn.textContent = 'ขยาย';
    } else {
      bodyDiv.classList.remove('hidden');
      collapseBtn.textContent = 'ย่อ';
    }
  });

  searchInput.addEventListener('input', clearError);

  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = searchInput.value.trim();
    if (!query) return;

    // Only malformed BAKA IDs are blocked; lat,long and free-text place names pass through.
    if (classifyQuery(query) === 'baka-invalid') {
      showError('รูปแบบ BAKA ID ไม่ถูกต้อง: ต้องเป็น @ ตามด้วยตัวอักษรหรือตัวเลข 16 ตัว เช่น @DSMN06SOLFSGREFL');
      return;
    }
    clearError();

    runSearch(query, () => { searchInput.value = ''; });
  });

  bus.on('search:submit', () => {
    renderHistory(historyList, runSearch);
  });

  bus.on('state:change', ({ state }) => {
    container.classList.toggle('hidden', state === AppState.PROCESSING);
  });

  // Narrow maps (e.g. 1024px with the results sidebar open): shrink from 320px, down to 260px,
  // so the box keeps clear of the map-mode toggle. Reads target positions (inline left/right),
  // not mid-animation rects.
  const box = container.querySelector('#bakaId-box');
  const mode = document.getElementById('panel-mapMode');
  const fitWidth = () => {
    const host = container.offsetParent;
    if (!host || !mode) return;
    const left = parseFloat(container.style.left) || container.offsetLeft;
    const modeLeft = host.clientWidth - (parseFloat(mode.style.right) || 16) - mode.offsetWidth;
    const w = Math.max(260, Math.min(320, modeLeft - 8 - left));
    box.style.width = `${w}px`;
  };
  window.addEventListener('resize', fitWidth);
  const mo = new MutationObserver(fitWidth);
  mo.observe(container, { attributes: true, attributeFilter: ['style'] });
  if (mode) mo.observe(mode, { attributes: true, attributeFilter: ['style'] });
  if (mode && window.ResizeObserver) new ResizeObserver(fitWidth).observe(mode);
  requestAnimationFrame(fitWidth);
}

function renderHistory(containerEl, runSearch) {
  containerEl.innerHTML = '';

  if (!store.searchHistory.length) {
    const empty = document.createElement('li');
    empty.className = 'py-2 px-2 text-xs text-gray-400 text-center';
    empty.textContent = 'ยังไม่มีประวัติการค้นหา';
    containerEl.appendChild(empty);
    return;
  }

  store.searchHistory.forEach((item) => {
    const type = classifyQuery(item);
    const badge = TYPE_BADGE[type] || TYPE_BADGE.place;

    const li = document.createElement('li');
    li.className = 'py-1.5 px-2 border-b border-gray-100 text-xs cursor-pointer transition-colors hover:bg-gray-50 flex items-center gap-2';
    li.title = 'คลิกเพื่อค้นหาอีกครั้ง';

    const badgeEl = document.createElement('span');
    badgeEl.className = `bakaId-badge shrink-0 border rounded px-1 ${badge.cls}`;
    badgeEl.textContent = badge.label;

    const text = document.createElement('span');
    text.className = 'truncate text-gray-800';
    text.textContent = item;

    li.appendChild(badgeEl);
    li.appendChild(text);

    li.addEventListener('click', () => {
      li.classList.add('bg-green-100');
      li.classList.remove('hover:bg-gray-50');
      runSearch(item);
    });

    containerEl.appendChild(li);
  });
}
