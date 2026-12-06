import { FAKE_DATA } from '../data.js';
import { bus, store, AppState, plotName } from '../state.js';

// ---------------------------------------------------------------------------
// Helpers (pure, no DOM)
// ---------------------------------------------------------------------------
// Every plot the user has drawn on the map (store.drawnPlots, kept by state.js). There are no
// preset plots, so the list starts empty.
const allPlotIds = () => Object.keys(store.drawnPlots || {}).map(Number).sort((a, b) => a - b);
const MODE_TOOLS = ['วาด', 'วาดอัตโนมัติ', 'ขยับ', 'ลบ'];
const UNDO_TOOL = 'ย้อนจุด';

const pad2 = n => String(n).padStart(2, '0');

// Plot names are user text: escape before inserting into HTML.
const escapeHtml = str => String(str ?? '').replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch]));

// Local-time YYYY-MM-DD (avoids the UTC shift of toISOString()).
function formatDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseDate(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}

// Shift a YYYY-MM-DD string by whole years; 29 Feb falls back to 28 Feb in non-leap years.
function addYears(str, years) {
  const p = parseDate(str);
  if (!p) return '';
  const y = p.y + years;
  const lastDay = new Date(y, p.m, 0).getDate();
  return `${y}-${pad2(p.m)}-${pad2(Math.min(p.d, lastDay))}`;
}

function funcGroupOf(key) {
  const g = FAKE_DATA.presets.functionGroups.find(grp => grp.rows.some(row => row.includes(key)));
  return g ? g.label : 'ใช้บ่อย';
}

const SELECTED = ['ring-2', 'ring-green-500', 'bg-green-50'];

export function initLeftSidebar() {
  const container = document.getElementById('panel-leftSidebar');
  if (!container) return;

  const { functionGroups, frequentFunctions, toolHints } = FAKE_DATA.presets;

  const funcBtn = (fn, group, extra = '') => `
    <button class="func-btn flex-1 py-1 bg-white border ${extra} rounded text-xs hover:bg-green-50" data-func="${fn}" data-group="${group}">${fn}</button>`;

  container.innerHTML = `
    <div id="left-sidebar-content" class="bg-white shadow-xl flex flex-col z-50 relative transition-all duration-300" style="width: 325px; height: calc(100vh - 70px);">

      <!-- Title + Description + Collapse (always visible) -->
      <div id="left-sidebar-title" class="px-3 pt-3 pb-2 flex justify-between items-start shrink-0 border-b border-gray-200">
        <div class="flex-1 pr-2">
          <div class="text-blue-500 font-bold text-lg leading-tight cursor-pointer hover:underline">SugarCane@2025.12.30</div>
          <div class="text-xs text-gray-900 mt-1 leading-snug">ค่าดัชนีบ่งบอกการเจริญเติบโตอ้อยโรงงานรายแปลงเพาะปลูก ตามระยะเวลาที่กำหนด</div>
        </div>
        <button id="btn-collapse" class="text-xs border border-gray-300 px-2 py-0.5 rounded text-gray-600 hover:bg-gray-100 shrink-0 mt-1">ย่อ</button>
      </div>

      <!-- System tools: separate from the analysis functions, and outside the scroll body so
           ยกเลิก stays usable while the body is disabled during processing. -->
      <div id="left-sidebar-systools" class="px-3 py-1.5 flex items-center gap-1 shrink-0 bg-gray-50 border-b border-gray-200">
        <span class="text-[11px] text-gray-500 shrink-0 mr-1">เครื่องมือระบบ :</span>
        <button id="btn-zoom-plots" class="flex-1 py-0.5 bg-white border border-gray-300 rounded text-xs hover:bg-gray-100 text-gray-800">กลับไปที่แปลง</button>
        <button id="btn-cancel" class="flex-1 py-0.5 bg-white border border-gray-300 rounded text-xs hover:bg-red-50 text-red-600 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white" disabled>ยกเลิก</button>
      </div>

      <!-- Scrollable body -->
      <div class="flex-1 overflow-y-auto" id="left-sidebar-body">

        <!-- Date row (smart defaults) -->
        <div class="px-3 py-2 text-xs text-gray-700">
          <div class="grid grid-cols-2 gap-2">
            <label class="flex flex-col gap-0.5 min-w-0">
              <span>วันที่ :</span>
              <input type="date" id="input-start-date" class="ls-date border border-gray-300 rounded px-1 py-0.5 text-xs w-full min-w-0" />
            </label>
            <label class="flex flex-col gap-0.5 min-w-0">
              <span>ถึงวันที่ :</span>
              <input type="date" id="input-end-date" class="ls-date border border-gray-300 rounded px-1 py-0.5 text-xs w-full min-w-0" />
            </label>
          </div>
          <div id="date-hint" class="text-[10px] text-gray-400 mt-1 leading-snug">เลือกวันใดวันหนึ่ง ระบบจะเติมอีกช่องให้ห่างกัน 1 ปี</div>
        </div>

        <!-- Cloud cover row (auto from season, manual override) -->
        <div class="px-3 py-2 text-xs text-gray-700 border-t border-b border-gray-200">
          <div class="flex items-center gap-1.5">
            <span class="shrink-0">เมฆปกคลุม :</span>
            <input type="number" id="input-cloud" min="0" max="100" step="1" placeholder="-" class="ls-cloud border border-gray-300 rounded px-1 py-0.5 text-xs w-12 text-right" />
            <span>%</span>
            <span id="cloud-badge" class="ls-badge ls-badge-auto">อัตโนมัติ</span>
            <button id="btn-cloud-default" class="ml-auto border border-gray-300 rounded px-2 py-0.5 text-xs hover:bg-gray-50 shrink-0" title="คืนค่าอัตโนมัติตามฤดูกาล">ค่ามาตรฐาน</button>
          </div>
          <div id="cloud-hint" class="text-[10px] text-gray-400 mt-1 leading-snug">คำนวณอัตโนมัติจากฤดูกาลของวันที่ที่เลือก</div>
        </div>

        <!-- Section 1: วาดเส้นขอบเขต -->
        <div class="m-2 border border-gray-200 rounded overflow-hidden">
          <div class="px-2 py-1.5 bg-white flex justify-between items-center">
            <span class="text-xs font-bold text-gray-800">1.วาดเส้นขอบเขตพื้นที่แปลง</span>
            <button class="sec-toggle text-xs border border-gray-300 px-2 py-0.5 rounded text-gray-500 hover:bg-gray-200 bg-white" data-target="sec1-body">ย่อ</button>
          </div>
          <div id="sec1-body" class="bg-gray-100 px-2 pt-2 pb-1.5">
            <div class="grid grid-cols-6 gap-1 mb-1">
              <!-- Labels follow the UX report 3c (วาด, ขยับแปลง, ลบแปลง, ย้อนกลับ, อัตโนมัติ).
                   data-tool values are the bus ids from js/state.js and stay unchanged. -->
              <button class="tool-btn col-span-2 py-1 bg-white border border-gray-300 rounded text-xs hover:bg-gray-50" data-tool="วาด" title="วาดรูปแปลงทีละจุด">✍ วาด</button>
              <button class="tool-btn col-span-2 py-1 bg-white border border-gray-300 rounded text-xs hover:bg-gray-50" data-tool="ขยับ" title="ย้ายรูปแปลง">🖐 ขยับแปลง</button>
              <button class="tool-btn col-span-2 py-1 bg-white border border-gray-300 rounded text-xs hover:bg-gray-50" data-tool="ลบ" title="ลบรูปแปลง"><span class="text-red-600">✕</span> ลบแปลง</button>
              <button class="tool-btn col-span-3 py-1 bg-white border border-gray-300 rounded text-xs hover:bg-gray-50" data-tool="ย้อนจุด" title="ลบจุดล่าสุดของรูปที่กำลังวาด">↩ ย้อนกลับ</button>
              <button class="tool-btn col-span-3 py-1 bg-white border border-gray-300 rounded text-xs hover:bg-gray-50" data-tool="วาดอัตโนมัติ" title="คลิกครั้งเดียวให้ระบบตรวจจับขอบเขตแปลง">🪄 อัตโนมัติ</button>
            </div>
            <div id="tool-hint" class="text-[11px] text-gray-500 leading-snug">${toolHints['']}</div>
          </div>
        </div>

        <!-- Section 2: เลือกแปลง -->
        <div class="m-2 border border-gray-200 rounded overflow-hidden">
          <div class="px-2 py-1.5 bg-white flex justify-between items-center">
            <span class="text-xs font-bold text-gray-800">2.เลือกแปลง</span>
            <button class="sec-toggle text-xs border border-gray-300 px-2 py-0.5 rounded text-gray-500 hover:bg-gray-200 bg-white" data-target="sec2-body">ย่อ</button>
          </div>
          <div id="sec2-body" class="bg-gray-100 px-2 pt-2 pb-1">
            <label class="flex items-center gap-2 text-xs cursor-pointer mb-1">
              <input type="checkbox" id="check-all-plots" />
              <span>เลือกทั้งหมด</span>
            </label>
            <div id="plot-list"></div>
          </div>
        </div>

        <!-- Section 3: เลือกการวิเคราะห์ -->
        <div class="m-2 border border-gray-200 rounded overflow-hidden">
          <div class="px-2 py-1.5 bg-white flex justify-between items-center">
            <span class="text-xs font-bold text-gray-800">3.เลือกการวิเคราะห์</span>
            <button class="sec-toggle text-xs border border-gray-300 px-2 py-0.5 rounded text-gray-500 hover:bg-gray-200 bg-white" data-target="sec3-body">ย่อ</button>
          </div>
          <div id="sec3-body" class="bg-gray-100 px-2 pt-2 pb-2">
            <div class="font-bold text-xs text-gray-700 mb-1">ฟังก์ชันที่ใช้บ่อย</div>
            <div class="flex gap-1 mb-1">
              ${frequentFunctions.slice(0, 3).map(fn => funcBtn(fn, funcGroupOf(fn), 'border-gray-300')).join('')}
            </div>
            <div class="flex gap-1 mb-2">
              ${frequentFunctions.slice(3).map(fn => funcBtn(fn, funcGroupOf(fn), 'border-gray-300')).join('')}
            </div>

            ${functionGroups.map(cat => `
              <div class="text-[11px] font-bold text-gray-600 mb-0.5 mt-2">${cat.label}</div>
              ${cat.rows.map(row => `
                <div class="flex gap-1 mb-1">
                  ${row.map(fn => funcBtn(fn, cat.label, 'border-gray-200')).join('')}
                </div>
              `).join('')}
            `).join('')}

            <!-- Description of the selected function -->
            <div id="func-desc-box" class="hidden mt-3 bg-white border border-green-200 border-l-4 rounded px-2 py-1.5" style="border-left-color: #2d7a3a;">
              <div class="flex items-baseline gap-1">
                <span id="func-desc-name" class="text-xs font-bold" style="color: #2d7a3a;"></span>
                <span id="func-desc-group" class="text-[10px] text-gray-400"></span>
              </div>
              <div id="func-desc-text" class="text-[11px] text-gray-700 leading-snug mt-0.5"></div>
            </div>

            <!-- Explicit start -->
            <button id="btn-start-process" class="w-full mt-2 py-1.5 rounded text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50" style="background-color: #2d7a3a;" disabled>▶ เริ่มประมวลผล</button>
            <div id="start-hint" class="text-[10px] text-gray-500 mt-1 text-center leading-snug"></div>
          </div>
        </div>

        <!-- Footer -->
        <div class="px-3 pb-4 text-gray-400" style="margin-top: 30px;">
          <div class="text-blue-500 text-xs font-bold">© 2023 บริษัท บาก้า จำกัด สงวนลิขสิทธิ์.</div>
          <div style="font-size: 9px;">16/1 ซอยพหลโยธิน 30 แขวงจันทรเกษม เขตจตุจักร กรุงเทพมหานคร 10900</div>
          <div style="font-size: 9px;">โทรศัพท์ 02-790-3555 โทรสาร 02-790-3556</div>
        </div>

      </div>
    </div>
  `;

  // References
  const sidebarContent = document.getElementById('left-sidebar-content');
  const titleBlock = document.getElementById('left-sidebar-title');
  const sysTools = document.getElementById('left-sidebar-systools');
  const leftSidebarBody = document.getElementById('left-sidebar-body');
  const btnCollapse = document.getElementById('btn-collapse');
  const inputStart = document.getElementById('input-start-date');
  const inputEnd = document.getElementById('input-end-date');
  const dateHint = document.getElementById('date-hint');
  const inputCloud = document.getElementById('input-cloud');
  const cloudBadge = document.getElementById('cloud-badge');
  const cloudHint = document.getElementById('cloud-hint');
  const btnCloudDefault = document.getElementById('btn-cloud-default');
  const toolBtns = container.querySelectorAll('.tool-btn');
  const toolHint = document.getElementById('tool-hint');
  const checkAllPlots = document.getElementById('check-all-plots');
  const plotList = document.getElementById('plot-list');
  const plotChecks = () => Array.from(plotList.querySelectorAll('.plot-check'));
  const funcBtns = container.querySelectorAll('.func-btn');
  const descBox = document.getElementById('func-desc-box');
  const descName = document.getElementById('func-desc-name');
  const descGroup = document.getElementById('func-desc-group');
  const descText = document.getElementById('func-desc-text');
  const btnStart = document.getElementById('btn-start-process');
  const startHint = document.getElementById('start-hint');
  const btnZoom = document.getElementById('btn-zoom-plots');
  const btnCancel = document.getElementById('btn-cancel');

  // -------------------------------------------------------------------------
  // Collapse: hide body + system tools, keep title visible, make bg transparent
  // -------------------------------------------------------------------------
  // The body's `hidden` class is the single source of truth for collapsed state: the dev
  // toolbar (All Hide / Home) toggles only #left-sidebar-body, so a MutationObserver keeps the
  // system-tools row, styling and button label in step with it.
  let collapsed = false;
  const googleLogo = document.getElementById('google-logo');
  const legendPanel = document.getElementById('panel-legend');
  function applyCollapsed(next) {
    collapsed = next;
    leftSidebarBody.classList.toggle('hidden', collapsed);
    sysTools.classList.toggle('hidden', collapsed);
    if (collapsed) {
      sidebarContent.style.background = 'transparent';
      sidebarContent.style.boxShadow = 'none';
      titleBlock.style.background = 'rgba(255,255,255,1)';
      titleBlock.style.borderBottom = 'none';
      if (googleLogo) googleLogo.style.left = '8px';
      if (legendPanel) legendPanel.style.left = '8px';
      btnCollapse.textContent = 'ขยาย';
    } else {
      sidebarContent.style.background = '';
      sidebarContent.style.boxShadow = '';
      titleBlock.style.background = '';
      titleBlock.style.borderBottom = '';
      if (googleLogo) googleLogo.style.left = '333px';
      if (legendPanel) legendPanel.style.left = '333px';
      btnCollapse.textContent = 'ย่อ';
    }
  }
  btnCollapse.addEventListener('click', () => {
    applyCollapsed(!leftSidebarBody.classList.contains('hidden'));
  });
  new MutationObserver(() => {
    const bodyHidden = leftSidebarBody.classList.contains('hidden');
    if (bodyHidden !== collapsed || sysTools.classList.contains('hidden') !== bodyHidden) {
      applyCollapsed(bodyHidden);
    }
  }).observe(leftSidebarBody, { attributes: true, attributeFilter: ['class'] });

  // Section collapse toggles
  container.querySelectorAll('.sec-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.target);
      if (!target) return;
      const isCollapsed = target.classList.contains('hidden');
      target.classList.toggle('hidden', !isCollapsed);
      btn.textContent = isCollapsed ? 'ย่อ' : 'ขยาย';
    });
  });

  // -------------------------------------------------------------------------
  // 1. Smart Date Defaults
  //    The DOM inputs are the source of truth here. Programmatic `.value = x` never fires
  //    input/change events, and this panel does not listen to date:change itself, so there
  //    is no emit loop to guard against.
  // -------------------------------------------------------------------------
  const dateInputs = { start: inputStart, end: inputEnd };
  const userSet = { start: false, end: false };   // fields the user set by hand

  function setDate(which, value) {
    if (dateInputs[which].value === value) return false;
    dateInputs[which].value = value;
    bus.emit('date:change', { which, value });
    return true;
  }

  function validateRange() {
    const s = inputStart.value, e = inputEnd.value;
    const bad = s && e && s > e;
    [inputStart, inputEnd].forEach(el => el.classList.toggle('ls-invalid', !!bad));
    if (bad) {
      dateHint.textContent = 'วันที่เริ่มต้นอยู่หลังวันที่สิ้นสุด กรุณาตรวจสอบ';
      dateHint.className = 'text-[10px] text-red-500 mt-1 leading-snug';
    } else {
      dateHint.textContent = (userSet.start || userSet.end)
        ? 'ช่องที่กำหนดเองจะไม่ถูกเปลี่ยนอัตโนมัติ'
        : 'เลือกวันใดวันหนึ่ง ระบบจะเติมอีกช่องให้ห่างกัน 1 ปี';
      dateHint.className = 'text-[10px] text-gray-400 mt-1 leading-snug';
    }
  }

  function onUserDate(which) {
    const value = dateInputs[which].value;          // '' when cleared
    userSet[which] = !!value;
    bus.emit('date:change', { which, value });
    if (value) {
      const other = which === 'start' ? 'end' : 'start';
      if (!userSet[other]) setDate(other, addYears(value, which === 'start' ? 1 : -1));
    }
    validateRange();
    recomputeAutoCloud();
  }

  inputStart.addEventListener('change', () => onUserDate('start'));
  inputEnd.addEventListener('change', () => onUserDate('end'));

  bus.on('draw:complete', () => {
    let changed = false;
    if (!userSet.end) changed = setDate('end', formatDate(new Date())) || changed;
    if (!userSet.start && inputEnd.value) changed = setDate('start', addYears(inputEnd.value, -1)) || changed;
    if (!changed) return;
    validateRange();
    recomputeAutoCloud();
    bus.emit('toast', { message: 'เติมช่วงวันที่ให้อัตโนมัติ: ย้อนหลัง 1 ปีถึงวันนี้ (แก้ไขได้)', ms: 3500 });
  });

  // -------------------------------------------------------------------------
  // 2. Smart Cloud Cover with Manual Override
  // -------------------------------------------------------------------------
  let cloudManual = store.cloudSource === 'manual';

  // `provisional` shows the manual badge while typing without committing manual mode.
  function renderCloudBadge(provisional = false) {
    const manual = cloudManual || provisional;
    cloudBadge.textContent = manual ? 'กำหนดเอง' : 'อัตโนมัติ';
    cloudBadge.classList.toggle('ls-badge-auto', !manual);
    cloudBadge.classList.toggle('ls-badge-manual', manual);
  }

  function autoCloudFor() {
    const endRef = parseDate(inputEnd.value);
    const ref = endRef || parseDate(inputStart.value);
    if (!ref) return { value: String(FAKE_DATA.presets.defaultCloud), season: '', source: '' };
    const i = ref.m - 1;
    return {
      value: String(FAKE_DATA.presets.cloudByMonth[i]),
      season: FAKE_DATA.presets.seasonByMonth[i],
      source: endRef ? 'เดือนของวันที่สิ้นสุด' : 'เดือนของวันที่เริ่มต้น',
    };
  }

  // Emits cloud:auto from the current dates (store ignores it while manual). Only touches the
  // input when not in manual mode, so an auto value never overwrites the user's number.
  function recomputeAutoCloud({ force = false } = {}) {
    if (!force && !inputStart.value && !inputEnd.value) return;
    const { value, season, source } = autoCloudFor();
    bus.emit('cloud:auto', { value });
    if (cloudManual) return;
    inputCloud.value = value;
    cloudHint.textContent = season
      ? `อัตโนมัติจากฤดู${season} (${source})`
      : 'ค่ามาตรฐาน (ยังไม่ได้เลือกวันที่)';
  }

  // Typing only shows a provisional badge; manual mode is committed in the 'change' handler.
  // If the field is left without a change event (e.g. the same value retyped), blur restores
  // the badge from the committed state so the UI never claims manual while the store is auto.
  inputCloud.addEventListener('input', () => {
    renderCloudBadge(inputCloud.value !== '');
  });
  inputCloud.addEventListener('blur', () => {
    renderCloudBadge();
  });

  inputCloud.addEventListener('change', () => {
    if (inputCloud.value === '') { resetCloudToAuto(); return; }
    const v = Math.max(0, Math.min(100, Math.round(Number(inputCloud.value) || 0)));
    inputCloud.value = String(v);
    cloudManual = true;
    renderCloudBadge();
    cloudHint.textContent = 'กำหนดเอง: ค่าอัตโนมัติจะไม่ทับค่านี้ กด ค่ามาตรฐาน เพื่อคืนค่า';
    bus.emit('cloud:manual', { value: String(v) });
  });

  function resetCloudToAuto() {
    cloudManual = false;
    renderCloudBadge();
    bus.emit('cloud:manual', { value: '' });
    recomputeAutoCloud({ force: true });
  }

  btnCloudDefault.addEventListener('click', resetCloudToAuto);

  // Keep the UI in sync if another module changes the cloud source/value.
  bus.on('cloud:manual', ({ value }) => {
    const manual = !(value === '' || value === null || value === undefined);
    if (manual) inputCloud.value = String(value);
    if (manual !== cloudManual) { cloudManual = manual; renderCloudBadge(); }
  });

  renderCloudBadge();

  // -------------------------------------------------------------------------
  // 3. Drawing tools
  // -------------------------------------------------------------------------
  let activeMode = MODE_TOOLS.includes(store.activeTool) ? store.activeTool : null;

  function renderTools() {
    toolBtns.forEach(b => SELECTED.forEach(c => b.classList.toggle(c, b.dataset.tool === activeMode)));
    toolHint.textContent = toolHints[activeMode || ''] || toolHints[''];
  }

  toolBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tool = btn.dataset.tool;
      if (tool === UNDO_TOOL) {
        // One-shot action: fire it, then restore the mode so store.activeTool stays a mode.
        bus.emit('tool:select', { tool: UNDO_TOOL });
        bus.emit('tool:select', { tool: activeMode });
        return;
      }
      bus.emit('tool:select', { tool: activeMode === tool ? null : tool });
    });
  });

  // The highlight follows the bus, so a tool reset from elsewhere (e.g. the map) is reflected too.
  bus.on('tool:select', ({ tool }) => {
    if (tool === UNDO_TOOL) return;
    activeMode = MODE_TOOLS.includes(tool) ? tool : null;
    renderTools();
  });

  renderTools();

  // -------------------------------------------------------------------------
  // Plot checkboxes
  // -------------------------------------------------------------------------
  // The list is re-rendered whenever a plot is drawn or deleted on the map. Drawn plots are tagged
  // วาดเอง / วาดอัตโนมัติ / BAKA ID (drawn from a BAKA ID search) and are selected by default (state.js selects them on draw:complete).
  // Each row shows the plot's display name (plot:rename) with a ✎ button to rename it in place;
  // double-clicking the name also starts editing.
  function renderPlotList() {
    // An open rename would be thrown away by the rebuild (a removed input gets no blur): save it
    // first, unless its plot was just deleted.
    const openInput = plotList.querySelector('.plot-rename-input');
    if (openInput && openInput._finish) openInput._finish(allPlotIds().includes(openInput._plotId));
    const ids = allPlotIds();
    if (!ids.length) {
      plotList.innerHTML = `<div id="plot-list-empty" class="text-[11px] text-gray-500 leading-snug px-1 py-1">ยังไม่มีแปลง วาดแปลงบนแผนที่ก่อน</div>`;
      syncCheckAll();
      return;
    }
    plotList.innerHTML = ids.map(id => {
      const drawn = store.drawnPlots && store.drawnPlots[id];
      const tag = !drawn ? ''
        : drawn.bakaId
          ? `<span class="shrink-0 text-[10px] px-1.5 rounded bg-green-100 text-green-800 border border-green-300" title="${escapeHtml(drawn.bakaId)}">BAKA ID</span>`
          : `<span class="shrink-0 text-[10px] px-1.5 rounded ${drawn.auto ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'bg-green-50 text-green-700 border border-green-200'}">${drawn.auto ? 'วาดอัตโนมัติ' : 'วาดเอง'}</span>`;
      const name = escapeHtml(plotName(id));
      return `
        <div class="plot-row flex items-center gap-1.5 text-xs bg-white border border-gray-200 rounded px-2 py-1 mb-1" data-plot-row="${id}">
          <div class="plot-row-label flex items-center gap-2 min-w-0 flex-1">
            <input type="checkbox" class="plot-check shrink-0 cursor-pointer" value="${id}" ${store.selectedPlots[id] ? 'checked' : ''} aria-label="${name}" />
            <span class="plot-name truncate cursor-pointer select-none" data-id="${id}" title="${name}">${name}</span>
          </div>${tag}
          <button type="button" class="plot-rename-btn shrink-0 text-gray-400 hover:text-gray-700 leading-none px-0.5" data-id="${id}" title="เปลี่ยนชื่อแปลง" aria-label="เปลี่ยนชื่อแปลง">✎</button>
        </div>`;
    }).join('');
    syncCheckAll();
  }

  function syncCheckAll() {
    const checks = plotChecks();
    checkAllPlots.checked = checks.length > 0 && checks.every(c => c.checked);
    // With no plots there is nothing to select: disable เลือกทั้งหมด so it cannot sit ticked.
    checkAllPlots.disabled = checks.length === 0;
    checkAllPlots.parentElement.classList.toggle('opacity-50', checks.length === 0);
    checkAllPlots.parentElement.classList.toggle('cursor-not-allowed', checks.length === 0);
    checkAllPlots.parentElement.classList.toggle('cursor-pointer', checks.length > 0);
  }

  checkAllPlots.addEventListener('change', (e) => {
    const on = e.target.checked;
    plotChecks().forEach(chk => {
      if (chk.checked !== on) {
        chk.checked = on;
        bus.emit('plot:toggle', { id: parseInt(chk.value, 10), on });
      }
    });
  });
  // Delegated so checkboxes added later (drawn plots) work too.
  plotList.addEventListener('change', (e) => {
    const chk = e.target.closest('.plot-check');
    if (!chk) return;
    bus.emit('plot:toggle', { id: parseInt(chk.value, 10), on: chk.checked });
  });

  // Rename in place: an input replaces the name. Enter or blur saves, Esc cancels; an empty name
  // resets to "แปลง N" (state.js). Events from the input stop here so they do not toggle the plot
  // checkbox, reach other row actions or trigger global key shortcuts (map draft Enter/Esc, dialog Esc).
  function startRename(id) {
    const row = plotList.querySelector(`[data-plot-row="${id}"]`);
    if (!row || row.querySelector('.plot-rename-input')) return;
    const label = row.querySelector('.plot-row-label');
    const nameEl = row.querySelector('.plot-name');
    const editBtn = row.querySelector('.plot-rename-btn');
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 40;
    input.value = plotName(id);
    // Height matches the name line (16px) plus its 1px borders, so the row keeps its height.
    input.className = 'plot-rename-input flex-1 min-w-0 h-[18px] text-xs leading-4 border border-[#2d7a3a] rounded px-1 py-0 focus:outline-none focus:ring-1 focus:ring-green-500';
    input.setAttribute('aria-label', 'ชื่อแปลง');
    nameEl.classList.add('hidden');
    label.classList.remove('flex-1');
    if (editBtn) editBtn.classList.add('hidden');
    label.after(input);

    // Ending the edit restores this row in place (no list rebuild): a rebuild between mousedown and
    // mouseup would swallow the click that blurred the input (on a checkbox or another ✎).
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      input.remove();
      nameEl.classList.remove('hidden');
      label.classList.add('flex-1');
      if (editBtn) editBtn.classList.remove('hidden');
      if (save) {
        const v = input.value.trim();
        bus.emit('plot:rename', { id, name: v === `แปลง ${id}` ? '' : v });
      }
    };
    input._finish = finish;
    input._plotId = id;
    ['click', 'mousedown', 'pointerdown', 'mouseup', 'pointerup', 'dblclick', 'keyup', 'keypress', 'input', 'change'].forEach(type =>
      input.addEventListener(type, e => e.stopPropagation()));
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
    input.focus();
    input.select();
  }

  plotList.addEventListener('click', (e) => {
    const btn = e.target.closest('.plot-rename-btn');
    if (!btn) return;
    e.preventDefault();
    startRename(Number(btn.dataset.id));
  });
  // A single click on the name toggles the checkbox, after a short wait so that a double-click
  // (rename) does not toggle it at all.
  // A slow double-click can arrive after that toggle: it is then undone, so a double-click never
  // changes the selection.
  let nameClickTimer = null;
  let nameToggled = null;   // { id, at } of the last delayed toggle
  plotList.addEventListener('click', (e) => {
    const nameEl = e.target.closest('.plot-name');
    if (!nameEl) return;
    clearTimeout(nameClickTimer);
    nameClickTimer = null;
    if (e.detail > 1) return;
    const id = nameEl.dataset.id;
    nameClickTimer = setTimeout(() => {
      nameClickTimer = null;
      const chk = plotChecks().find(c => c.value === id);
      if (chk && !chk.disabled) { chk.click(); nameToggled = { id, at: performance.now() }; }
    }, 250);
  });
  plotList.addEventListener('dblclick', (e) => {
    const nameEl = e.target.closest('.plot-name');
    if (!nameEl) return;
    e.preventDefault();
    clearTimeout(nameClickTimer);
    nameClickTimer = null;
    const id = nameEl.dataset.id;
    if (nameToggled && nameToggled.id === id && performance.now() - nameToggled.at < 1000) {
      const chk = plotChecks().find(c => c.value === id);
      if (chk && !chk.disabled) chk.click();
    }
    nameToggled = null;
    startRename(Number(id));
  });

  // Update only the renamed row's name (the edit itself has already restored the row).
  bus.on('plot:rename', ({ id }) => {
    const nameEl = plotList.querySelector(`.plot-name[data-id="${Number(id)}"]`);
    if (!nameEl) return;
    const name = plotName(id);
    nameEl.textContent = name;
    nameEl.title = name;
    const chk = plotChecks().find(c => Number(c.value) === Number(id));
    if (chk) chk.setAttribute('aria-label', name);
  });

  // Sync checkboxes + start button with plot:toggle from any source.
  bus.on('plot:toggle', ({ id, on }) => {
    const chk = plotChecks().find(c => parseInt(c.value, 10) === Number(id));
    if (chk && chk.checked !== !!on) chk.checked = !!on;
    syncCheckAll();
    updateStartButton();
  });

  bus.on('draw:complete', ({ plotId }) => {
    renderPlotList();
    updateStartButton();
    if (plotId !== undefined) {
      bus.emit('toast', { message: `เพิ่ม${plotName(plotId)} ในรายการเลือกแปลงแล้ว`, ms: 2500 });
    }
  });
  bus.on('draw:removed', () => {
    renderPlotList();
    updateStartButton();
  });

  renderPlotList();

  // -------------------------------------------------------------------------
  // 4. Function selection + description + explicit start
  // -------------------------------------------------------------------------
  function updateStartButton() {
    const hasFunc = !!(store.activeFunction && store.activeFunction.key);
    const hasPlot = allPlotIds().some(id => store.selectedPlots[id]);
    const noPlots = allPlotIds().length === 0;
    btnStart.disabled = !(hasFunc && hasPlot);
    if (noPlots && !hasFunc) startHint.textContent = 'วาดแปลงบนแผนที่และเลือกฟังก์ชันก่อนเริ่ม';
    else if (noPlots) startHint.textContent = 'วาดแปลงบนแผนที่อย่างน้อย 1 แปลงก่อนเริ่ม';
    else if (!hasFunc && !hasPlot) startHint.textContent = 'เลือกฟังก์ชันและแปลงอย่างน้อย 1 แปลงก่อนเริ่ม';
    else if (!hasFunc) startHint.textContent = 'เลือกฟังก์ชันการวิเคราะห์ก่อนเริ่ม';
    else if (!hasPlot) startHint.textContent = 'เลือกแปลงอย่างน้อย 1 แปลงในข้อ 2 ก่อนเริ่ม';
    else startHint.textContent = `พร้อมประมวลผล "${store.activeFunction.key}"`;
  }

  funcBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.func;
      const desc = FAKE_DATA.functionDescriptions?.[key] || '';
      bus.emit('func:select', { key, group: btn.dataset.group || funcGroupOf(key), desc });
    });
  });

  bus.on('func:select', ({ key, group, desc }) => {
    funcBtns.forEach(b => SELECTED.forEach(c => b.classList.toggle(c, b.dataset.func === key)));
    if (key) {
      descName.textContent = `คำอธิบาย${key}`;
      descGroup.textContent = group ? `หมวด${group}` : '';
      descText.textContent = desc || FAKE_DATA.functionDescriptions?.[key] || '';
      descBox.classList.remove('hidden');
    } else {
      descBox.classList.add('hidden');
    }
    updateStartButton();
  });

  btnStart.addEventListener('click', () => {
    if (btnStart.disabled) return;
    bus.emit('process:start', {});
  });

  updateStartButton();

  // -------------------------------------------------------------------------
  // 5. System tools
  // -------------------------------------------------------------------------
  btnZoom.addEventListener('click', () => {
    const ids = allPlotIds().filter(id => store.selectedPlots[id]);
    if (ids.length) bus.emit('map:focusPlots', { ids });
    bus.emit('toast', {
      message: ids.length ? `ซูมไปที่แปลงที่เลือก (${ids.length} แปลง)` : 'ยังไม่ได้เลือกแปลง',
      ms: 2000
    });
  });

  btnCancel.addEventListener('click', () => bus.emit('process:cancel', {}));

  // Disable the body during processing; ยกเลิก only while processing/processed.
  bus.on('state:change', ({ state }) => {
    const processing = state === AppState.PROCESSING;
    leftSidebarBody.classList.toggle('opacity-50', processing);
    leftSidebarBody.classList.toggle('pointer-events-none', processing);
    btnCancel.disabled = !(processing || state === AppState.PROCESSED);
    btnZoom.disabled = processing;
    btnZoom.classList.toggle('opacity-40', processing);
  });
}
