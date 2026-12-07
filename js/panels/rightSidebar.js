import { FAKE_DATA } from '../data.js';
import { bus, store, AppState, plotName } from '../state.js';

export function initRightSidebar() {
  const container = document.getElementById('panel-rightSidebar');
  if (!container) return;

  // Render initial UI Structure
  renderSidebar(container);

  // Initialize charts after canvas elements are in DOM
  initCharts(container);
  
  // Setup interactive behaviors (collapse, close, export & expand chart)
  setupInteractions(container);

  const mapMode = document.getElementById('panel-mapMode');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const userManual = document.getElementById('panel-userManual');
  const zoomButtons = document.getElementById('zoom-buttons');
  const SIDEBAR_W = 325;

  function shiftRight(toProcessed) {
    const r = toProcessed ? `${SIDEBAR_W + 16}px` : '16px';
    if (mapMode) mapMode.style.right = r;
    if (btnFullscreen) btnFullscreen.style.right = r;
    if (userManual) userManual.style.right = r;
    if (zoomButtons) zoomButtons.style.right = r;
  }

  // Contract 1: Listen to state:change to show/hide the whole panel
  bus.on('state:change', ({ state }) => {
    if (state === AppState.PROCESSED) {
      container.classList.remove('hidden');
      syncCards(container);
      shiftRight(true);
    } else {
      container.classList.add('hidden');
      shiftRight(false);
    }
  });

  // Results bank: one card per entry of store.results (newest first). state.js has already added or
  // refreshed this run's entries (and switched to processed) before this listener runs. The run's
  // cards are at the top, so scroll the panel back to the top to show them.
  bus.on('process:complete', () => {
    syncCards(container);
    const scroller = container.querySelector('#rs-scroll');
    if (scroller) scroller.scrollTop = 0;
  });

  bus.on('result:remove', () => syncCards(container));
  bus.on('draw:removed', () => syncCards(container));
  bus.on('process:cancel', () => syncCards(container));

  // Renaming a plot (leftSidebar) updates the titles of its cards live, except cards the user has
  // given their own name (result:rename), and the plot's row in combined tables.
  bus.on('plot:rename', ({ id }) => {
    container.querySelectorAll(`[data-result-card][data-plot-id="${Number(id)}"]`).forEach(card => {
      const entry = entryOf(card.dataset.resultCard);
      if (entry) setCardTitle(card, entry);
    });
    container.querySelectorAll(`.rs-pname[data-pid="${Number(id)}"]`).forEach(el => {
      el.textContent = plotName(id);
      el.title = plotName(id);
    });
  });

  // Renaming a result card (✎ or double-click on its title) updates that card's title only.
  bus.on('result:rename', ({ rid }) => {
    const card = container.querySelector(`#result-card-${Number(rid)}`);
    const entry = entryOf(rid);
    if (card && entry) setCardTitle(card, entry);
  });

  // Initial visibility check in case state is already PROCESSED
  if (store.currentState === AppState.PROCESSED) {
    container.classList.remove('hidden');
    syncCards(container);
  } else {
    container.classList.add('hidden');
  }
}

// Chart titles, shown on the cards, in the full-screen dialog and in exported PNG/SVG images.
// Thai at the user's request (Designs/ and TEXT_GLOSSARY.md show the older English titles).
const CHART_TITLES = {
  histogram: 'เปรียบเทียบฮิสโตแกรมบาก้าอินเด็กซ์',
  line: 'บาก้าอินเด็กซ์: การเจริญเติบโตของอ้อย',
  doughnut: 'เปรียบเทียบสัดส่วนตามบาก้าอินเด็กซ์',
};

// Card header markup: the browser's Thai dictionary does not know the brand word, so it would
// break inside it ('...อินเด็ก' / 'ซ์'). Keep it on one line; the plain strings stay for exports.
const cardTitle = (type) => CHART_TITLES[type].replace('บาก้าอินเด็กซ์', '<span class="whitespace-nowrap">บาก้าอินเด็กซ์</span>');

// Font stack for chart canvases (cards, full-screen dialog, PNG/SVG export). Inter has no Thai glyphs, so a Thai-capable
// system font must follow it, or canvas text can render as boxes.
const CHART_FONT = "'Inter', 'Leelawadee UI', 'Tahoma', sans-serif";

// User text (plot names) and other strings inserted into HTML are escaped.
function escapeHtml(str) {
  return String(str ?? '').replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// Fake results per bank entry, keyed by rid, built from FAKE_DATA.makeDrawnPlot() when the card is
// created (and rebuilt when a rerun refreshes the entry). Another function on the same plot gets a
// different variant so its charts differ.
const resultData = {};
const entryOf = (rid) => store.results.find(r => r.rid === Number(rid));
const dataOf = (rid) => resultData[rid];

function fnVariant(fn) {
  if (!fn || fn === 'บาก้าอินเด็กซ์') return 0;
  let h = 0;
  for (const ch of String(fn)) h = (h * 31 + ch.codePointAt(0)) % 1000;
  return h + 1;
}

// "แปลง 1" or the user's name, plus the function: used in the dialog, exports and toasts.
function resultLabel(entry) {
  return entry.fn ? `${entryName(entry)} (${entry.fn})` : entryName(entry);
}

// Card title: the name the user gave the result (result:rename, entry.name), else the default.
function entryName(entry) {
  return entry.name || defaultEntryName(entry);
}

// Default card title: the plot's name, or "ผลรวม N แปลง" for a combined entry (store.results, plotIds).
function defaultEntryName(entry) {
  return entry.plotIds ? `ผลรวม ${entry.plotIds.length} แปลง` : plotName(entry.plotId);
}

function setCardTitle(card, entry) {
  const el = card.querySelector('.rs-card-name');
  if (!el) return;
  el.textContent = entryName(entry);
  el.title = entryName(entry);
}

// Title row of a card: the name (double-click to rename), the plot's draw tag and a ✎ button.
function titleRow(rid, name, tag) {
  return `<div class="rs-card-title flex items-center gap-1 min-w-0">
              <div class="rs-card-title-text font-bold text-sm text-gray-800 truncate min-w-0"><span class="rs-card-name cursor-text" title="${name}">${name}</span>${tag}</div>
              <button type="button" class="rs-card-rename shrink-0 text-gray-400 hover:text-gray-700 leading-none px-0.5 text-sm" data-rid="${rid}" title="เปลี่ยนชื่อผลลัพธ์" aria-label="เปลี่ยนชื่อผลลัพธ์">✎</button>
            </div>`;
}

const cloudOf = (entry) =>
  entry.cloud === '' || entry.cloud === undefined || entry.cloud === null ? 38 : entry.cloud;

// Fake data of one plot for an entry's function and cloud cover (the numbers its own card shows).
function plotData(plotId, entry) {
  const drawn = (store.drawnPlots && store.drawnPlots[plotId]) || {};
  return FAKE_DATA.makeDrawnPlot(plotId, { areaRai: drawn.areaRai, cloud: cloudOf(entry), variant: fnVariant(entry.fn) });
}

// Combined result of a run's plots, from the same per-plot numbers the plot cards show: areas add up
// (rounded as on the cards, so the totals match them), histogram pixel counts add up, the growth curve
// is the area-weighted mean and the cane share is total cane / total area. `rows` feeds the per-plot table.
function combinedData(entry) {
  const parts = entry.plotIds.map(id => {
    const d = plotData(id, entry);
    // Same sums as makeDrawnPlot's stats line, then rounded as the plot card shows them.
    const raw = Math.max(0.1, ((store.drawnPlots && store.drawnPlots[id]) || {}).areaRai ?? 3);
    const area = Number(raw.toFixed(2));
    const cane = Number((raw * d.doughnutData.values[0] / 100).toFixed(2));
    return { id, d, area, cane };
  });
  const area = parts.reduce((a, p) => a + p.area, 0);
  const cane = parts.reduce((a, p) => a + p.cane, 0);
  const first = parts[0].d;
  const sumBins = key => first.histogramData.labels.map((_, i) => parts.reduce((a, p) => a + (p.d.histogramData[key][i] || 0), 0));
  const share = area ? Number((cane / area * 100).toFixed(1)) : 0;
  return {
    combined: true,
    stats: `พื้นที่รวม : ${area.toFixed(2)} ไร่ (อ้อย : ${cane.toFixed(2)} ไร่) \nภาพถ่ายดาวเทียม : 28 (เมฆปกคลุม : ${cloudOf(entry)}%)`,
    rows: parts.map(p => ({ id: p.id, area: p.area, cane: p.cane, last: p.d.lineData.values[p.d.lineData.values.length - 1] })),
    histogramData: { labels: first.histogramData.labels, dataset1: sumBins('dataset1'), dataset2: sumBins('dataset2') },
    lineData: {
      labels: first.lineData.labels,
      values: first.lineData.labels.map((_, i) => Number((parts.reduce((a, p) => a + p.d.lineData.values[i] * p.area, 0) / (area || 1)).toFixed(2))),
      threshold: first.lineData.threshold
    },
    doughnutData: { labels: first.doughnutData.labels, values: [share, Number((100 - share).toFixed(1))] }
  };
}

// Reconciles the cards with store.results: adds missing cards, removes closed ones (destroying their
// charts) and puts the rest in bank order (newest first), above the export section.
function syncCards(container) {
  const exportSection = container.querySelector('#rs-export-section');
  const want = new Set(store.results.map(r => String(r.rid)));
  container.querySelectorAll('[data-result-card]').forEach(card => {
    if (!want.has(card.dataset.resultCard)) removeCard(card);
  });
  const added = [];
  store.results.forEach(entry => {
    let card = container.querySelector(`#result-card-${entry.rid}`);
    // A rerun that refreshed this entry (state.js stamps a new run) rebuilds its card, so the
    // fake data follows the plot's current area and cloud cover.
    if (card && card.dataset.run !== String(entry.run)) {
      removeCard(card);
      card = null;
    }
    if (!card) {
      resultData[entry.rid] = entry.plotIds ? combinedData(entry) : plotData(entry.plotId, entry);
      exportSection.insertAdjacentHTML('beforebegin', cardHtml(entry));
      card = container.querySelector(`#result-card-${entry.rid}`);
      added.push(entry.rid);
    }
    container.querySelector('#rs-scroll').insertBefore(card, exportSection);
  });
  added.forEach(rid => initChartsFor(rid));
}

function removeCard(card) {
  if (window.Chart) {
    card.querySelectorAll('canvas').forEach(c => { const ch = Chart.getChart(c); if (ch) ch.destroy(); });
  }
  delete resultData[card.dataset.resultCard];
  card.remove();
}

// Tiny per-chart export buttons (PNG / SVG / CSV), shown left of the expand icon.
function exportButtons(type, rid) {
  return ['png', 'svg', 'csv'].map(fmt =>
    `<button class="rs-export-btn" data-fmt="${fmt}" data-type="${type}" data-rid="${rid}" title="ดาวน์โหลด .${fmt.toUpperCase()}">${fmt.toUpperCase()}</button>`
  ).join('');
}

const EXPAND_ICON = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/></svg>`;

const CANVAS_PREFIX = { histogram: 'chart-hist', line: 'chart-line', doughnut: 'chart-doughnut' };
const canvasId = (type, rid) => `${CANVAS_PREFIX[type]}-r${rid}`;

function chartBox(type, rid) {
  return `
          <div class="mb-2 border border-gray-200 rounded overflow-hidden bg-white">
            <div class="flex justify-between items-center px-2 pt-1.5 pb-0">
              <span class="text-xs text-gray-500 leading-snug min-w-0">${cardTitle(type)}</span>
              <div class="flex items-center gap-0.5 shrink-0 ml-1">${exportButtons(type, rid)}
                <button class="expand-chart-btn text-gray-400 hover:text-gray-700 p-0.5" data-type="${type}" data-rid="${rid}">${EXPAND_ICON}</button>
              </div>
            </div>
            <div class="h-24 px-1 pb-1"><canvas id="${canvasId(type, rid)}"></canvas></div>
          </div>`;
}

// Per-plot table on a combined card: each plot's area, cane area and its latest BAKA Index value.
function combinedTable(plot) {
  const rows = plot.rows.map(r => `
              <tr class="border-t border-gray-100">
                <td class="py-0.5 pr-1 truncate max-w-[110px]"><span class="rs-pname" data-pid="${r.id}" title="${escapeHtml(plotName(r.id))}">${escapeHtml(plotName(r.id))}</span></td>
                <td class="py-0.5 px-1 text-right">${r.area.toFixed(2)}</td>
                <td class="py-0.5 px-1 text-right">${r.cane.toFixed(2)}</td>
                <td class="py-0.5 pl-1 text-right">${r.last.toFixed(2)}</td>
              </tr>`).join('');
  return `
          <table class="rs-combined-table w-full text-[11px] text-gray-700 mb-2 table-fixed">
            <thead><tr class="text-gray-500">
              <th class="font-normal text-left pb-0.5 w-[40%]">แปลง</th>
              <th class="font-normal text-right pb-0.5">พื้นที่ (ไร่)</th>
              <th class="font-normal text-right pb-0.5">อ้อย (ไร่)</th>
              <th class="font-normal text-right pb-0.5" title="บาก้าอินเด็กซ์ล่าสุด">ค่าล่าสุด</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>`;
}

function cardHtml(entry) {
  if (entry.plotIds) return combinedCardHtml(entry);
  const { rid, plotId, fn, dateRange } = entry;
  const plot = dataOf(rid);
  const drawn = store.drawnPlots && store.drawnPlots[plotId];
  const tag = drawn ? ` <span class="font-normal text-xs text-gray-500 whitespace-nowrap">(${drawn.bakaId ? escapeHtml(drawn.bakaId) : drawn.auto ? 'วาดอัตโนมัติ' : 'วาดเอง'})</span>` : '';
  const name = escapeHtml(entryName(entry));
  const dates = dateRange && (dateRange.start || dateRange.end)
    ? `<br>ช่วงวันที่ : ${escapeHtml(dateRange.start || '-')} ถึง ${escapeHtml(dateRange.end || '-')}` : '';
  let html = `
      <div id="result-card-${rid}" data-result-card="${rid}" data-plot-id="${plotId}" data-run="${entry.run}" class="border-b border-gray-200">
        <!-- Card header: collapse and close live here so they stay visible when the body is collapsed -->
        <div class="px-3 py-2 bg-white flex justify-between items-center gap-2">
          <div class="min-w-0">
            ${titleRow(rid, name, tag)}
            <div class="rs-card-func text-xs text-[#2d7a3a] truncate">${escapeHtml(fn)}</div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button class="card-toggle text-xs border border-gray-300 px-2 py-0.5 rounded text-gray-500 hover:bg-gray-100 bg-white" data-rid="${rid}">ย่อ</button>
            <button class="rs-card-close text-xs border border-gray-300 w-6 h-6 leading-none rounded text-gray-500 hover:bg-red-50 hover:text-red-600 hover:border-red-300 bg-white" data-rid="${rid}" title="ปิดผลลัพธ์" aria-label="ปิดผลลัพธ์">✕</button>
          </div>
        </div>
        <!-- Card body -->
        <div id="result-body-${rid}" class="px-3 pb-2">
          <p class="rs-card-stats text-xs text-gray-700 mb-2 leading-relaxed">${escapeHtml(plot.stats)}${dates}</p>`;
  if (plot.histogramData) html += chartBox('histogram', rid);
  if (plot.lineData) html += chartBox('line', rid);
  if (plot.doughnutData) html += chartBox('doughnut', rid);
  html += `
        </div>
      </div>`;
  return html;
}

// The ผลรวม card of a run of 2+ plots: same layout and buttons as a plot card, with a tinted header,
// the plots it covers, totals, the per-plot table and the combined charts.
function combinedCardHtml(entry) {
  const { rid, fn, dateRange, plotIds } = entry;
  const plot = dataOf(rid);
  const name = escapeHtml(entryName(entry));
  const dates = dateRange && (dateRange.start || dateRange.end)
    ? `<br>ช่วงวันที่ : ${escapeHtml(dateRange.start || '-')} ถึง ${escapeHtml(dateRange.end || '-')}` : '';
  let html = `
      <div id="result-card-${rid}" data-result-card="${rid}" data-plot-ids="${plotIds.join(',')}" data-run="${entry.run}" class="rs-combined-card border-b border-gray-200 border-l-4 border-l-[#2d7a3a]">
        <div class="px-3 py-2 bg-green-50 flex justify-between items-center gap-2">
          <div class="min-w-0">
            ${titleRow(rid, name, '')}
            <div class="rs-card-func text-xs text-[#2d7a3a] truncate">${escapeHtml(fn)}</div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button class="card-toggle text-xs border border-gray-300 px-2 py-0.5 rounded text-gray-500 hover:bg-gray-100 bg-white" data-rid="${rid}">ย่อ</button>
            <button class="rs-card-close text-xs border border-gray-300 w-6 h-6 leading-none rounded text-gray-500 hover:bg-red-50 hover:text-red-600 hover:border-red-300 bg-white" data-rid="${rid}" title="ปิดผลลัพธ์" aria-label="ปิดผลลัพธ์">✕</button>
          </div>
        </div>
        <div id="result-body-${rid}" class="px-3 pb-2 pt-1.5">
          <p class="rs-card-stats text-xs text-gray-700 mb-1.5 leading-relaxed">${escapeHtml(plot.stats)}${dates}</p>
          ${combinedTable(plot)}`;
  html += chartBox('histogram', rid) + chartBox('line', rid) + chartBox('doughnut', rid);
  html += `
        </div>
      </div>`;
  return html;
}

function renderSidebar(container) {
  container.style.width = '325px';
  container.style.height = 'calc(100vh - 70px)';

  let html = `<div id="rs-scroll" class="flex flex-col h-full overflow-y-auto bg-white">`;

  // No cards at start: each bank entry (store.results) adds its own card, before this section.

  // Result export section (report appendix fig. 4: download options at the bottom of the results panel)
  html += `
    <div id="rs-export-section" class="px-3 py-2 bg-gray-100 border-b border-gray-200">
      <div class="text-xs font-bold text-gray-700 mb-1">ดาวน์โหลดผลลัพธ์</div>
      <p class="text-[10px] text-gray-500 mb-1.5 leading-snug">ดาวน์โหลดกราฟแต่ละรายการได้จากปุ่ม PNG / SVG / CSV ที่หัวกราฟ หรือดาวน์โหลดข้อมูลของทุกผลลัพธ์ในรายการเป็นไฟล์ .CSV</p>
      <button id="rs-export-all" class="w-full text-xs border border-gray-300 px-2 py-1 rounded bg-white text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-green-500">ดาวน์โหลดทั้งหมด (.CSV)</button>
    </div>
  `;

  html += `</div>`;
  container.innerHTML = html;
}

function initCharts(container) {
  // Ensure Chart.js is loaded
  if (!window.Chart) {
    console.warn('Chart.js is not loaded globally. Canvas will be empty.');
    return;
  }
  
  // Set default global styling for charts
  Chart.defaults.font.family = CHART_FONT;
  Chart.defaults.color = '#64748b'; // text-slate-500
}

function initChartsFor(rid) {
  if (!window.Chart) return;
  const plot = dataOf(rid);
  const entry = entryOf(rid);
  if (!plot || !entry) return;
  {
    if (plot.histogramData) {
      const ctx = document.getElementById(canvasId('histogram', rid));
      if (ctx) {
        new Chart(ctx, {
          type: 'bar',
          data: {
            labels: plot.histogramData.labels,
            datasets: [
              {
                label: histSeriesLabels(entry)[0],
                data: plot.histogramData.dataset1,
                backgroundColor: 'rgba(34, 197, 94, 0.8)',
                borderRadius: 4
              },
              {
                label: histSeriesLabels(entry)[1],
                data: plot.histogramData.dataset2,
                backgroundColor: 'rgba(59, 130, 246, 0.8)',
                borderRadius: 4
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.9)',
                padding: 10,
                cornerRadius: 8
              }
            },
            scales: {
              y: { 
                beginAtZero: true, 
                ticks: { stepSize: 1 },
                grid: { borderDash: [4, 4], color: '#f1f5f9' },
                border: { display: false }
              },
              x: {
                grid: { display: false },
                border: { display: false }
              }
            }
          }
        });
      }
    }

    if (plot.lineData) {
      const ctx = document.getElementById(canvasId('line', rid));
      if (ctx) {
        new Chart(ctx, {
          type: 'line',
          data: {
            labels: plot.lineData.labels,
            datasets: [
              {
                label: 'บาก้าอินเด็กซ์',
                data: plot.lineData.values,
                borderColor: '#eab308', // yellow-500
                backgroundColor: 'rgba(234, 179, 8, 0.1)',
                fill: true,
                tension: 0.4,
                borderWidth: 2,
                pointBackgroundColor: '#ffffff',
                pointBorderColor: '#eab308',
                pointBorderWidth: 2,
                pointRadius: 3,
                pointHoverRadius: 5
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.9)',
                padding: 10,
                cornerRadius: 8
              }
            },
            scales: {
              y: {
                grid: { borderDash: [4, 4], color: '#f1f5f9' },
                border: { display: false }
              },
              x: {
                grid: { display: false },
                border: { display: false },
                ticks: { maxTicksLimit: 5 } // prevent clutter
              }
            }
          }
        });
      }
    }

    if (plot.doughnutData) {
      const ctx = document.getElementById(canvasId('doughnut', rid));
      if (ctx) {
        new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: plot.doughnutData.labels,
            datasets: [{
              data: plot.doughnutData.values,
              backgroundColor: [
                '#22c55e', // green-500
                '#cbd5e1'  // slate-300
              ],
              borderWidth: 0,
              hoverOffset: 4
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '75%',
            plugins: {
              legend: { 
                position: 'right', 
                labels: { 
                  usePointStyle: true,
                  boxWidth: 8,
                  padding: 15,
                  font: { size: 11 }
                } 
              },
              tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.9)',
                padding: 10,
                cornerRadius: 8
              }
            }
          }
        });
      }
    }
  }
}

// Rename a result card in place: an input replaces the title row. Enter or blur saves, Esc cancels;
// an empty name (or the default title) goes back to the default. Events from the input stop here so
// they do not reach card buttons or global key shortcuts (map draft Enter/Esc, dialog Esc).
function startResultRename(card) {
  const rid = Number(card.dataset.resultCard);
  const entry = entryOf(rid);
  const row = card.querySelector('.rs-card-title');
  if (!entry || !row || card.querySelector('.rs-card-rename-input')) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 40;
  input.value = entryName(entry);
  input.className = 'rs-card-rename-input w-full min-w-0 h-5 text-sm font-bold text-gray-800 border border-[#2d7a3a] rounded px-1 py-0 focus:outline-none focus:ring-1 focus:ring-green-500';
  input.setAttribute('aria-label', 'ชื่อผลลัพธ์');
  row.classList.add('hidden');
  row.after(input);
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    input.remove();
    row.classList.remove('hidden');
    if (save) {
      const v = input.value.trim();
      const e2 = entryOf(rid);
      if (e2) bus.emit('result:rename', { rid, name: v === defaultEntryName(e2) ? '' : v });
    }
  };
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

function setupInteractions(container) {
  container.addEventListener('dblclick', (e) => {
    const nameEl = e.target.closest('.rs-card-name');
    if (!nameEl) return;
    e.preventDefault();
    const card = nameEl.closest('[data-result-card]');
    if (card) startResultRename(card);
  });

  // Delegated on the panel because every card is added later (one per bank entry).
  container.addEventListener('click', (e) => {
    const renameBtn = e.target.closest('.rs-card-rename');
    if (renameBtn) {
      e.stopPropagation();
      const card = renameBtn.closest('[data-result-card]');
      if (card) startResultRename(card);
      return;
    }

    const toggle = e.target.closest('.card-toggle');
    if (toggle) {
      const rid = toggle.getAttribute('data-rid');
      const content = document.getElementById(`result-body-${rid}`);
      if (!content) return;
      const willShow = content.classList.contains('hidden');
      content.classList.toggle('hidden', !willShow);
      toggle.textContent = willShow ? 'ย่อ' : 'ขยาย';
      return;
    }

    // ✕ closes one result card; state.js drops the entry and the card follows (syncCards).
    const closeBtn = e.target.closest('.rs-card-close');
    if (closeBtn) {
      e.stopPropagation();
      const rid = Number(closeBtn.getAttribute('data-rid'));
      const entry = entryOf(rid);
      const label = entry ? resultLabel(entry) : '';
      bus.emit('result:remove', { rid });
      if (label) toast(`ปิดผลลัพธ์ ${label} แล้ว`);
      return;
    }

    // Per-chart export buttons (PNG / SVG / CSV)
    const exportBtn = e.target.closest('.rs-export-btn');
    if (exportBtn) {
      e.stopPropagation();
      exportChart(exportBtn.getAttribute('data-fmt'), exportBtn.getAttribute('data-type'), Number(exportBtn.getAttribute('data-rid')));
      return;
    }

    // Section-level export: one CSV of every result in the bank
    if (e.target.closest('#rs-export-all')) {
      exportAllCsv();
      return;
    }

    // Contract 3: Emit chart:expand when a chart's ⤢ icon is clicked
    const expandBtn = e.target.closest('.expand-chart-btn');
    if (expandBtn) {
      e.stopPropagation();
      const type = expandBtn.getAttribute('data-type');
      const rid = Number(expandBtn.getAttribute('data-rid'));
      const entry = entryOf(rid);
      if (!entry) return;
      bus.emit('chart:expand', {
        chartId: `${type}-r${rid}`,
        config: buildChartConfig(type, rid),
        title: `${entryName(entry)} : ${CHART_TITLES[type] || type}${entry.fn ? ` (${entry.fn})` : ''}`
      });
    }
  });
}

// The two histogram series are the start and the end of the date range the result was run with
// (Designs/Processed.png labels them with the two image dates).
function histSeriesLabels(entry) {
  const { start, end } = (entry && entry.dateRange) || store.dateRange || {};
  return [start ? `ต้นช่วง ${start}` : 'ต้นช่วง', end ? `ปลายช่วง ${end}` : 'ปลายช่วง'];
}

// Builds a fresh chart config (used by the expand modal and by PNG/SVG export).
function buildChartConfig(type, rid) {
  const plot = dataOf(rid);
  const entry = entryOf(rid);
  let config = {};
  
  // Build a fresh chart config for the expanded view
  if (type === 'histogram') {
    config = {
      type: 'bar',
      data: {
        labels: plot.histogramData.labels,
        datasets: [
          { label: histSeriesLabels(entry)[0], data: plot.histogramData.dataset1, backgroundColor: 'rgba(34, 197, 94, 0.8)', borderRadius: 4 },
          { label: histSeriesLabels(entry)[1], data: plot.histogramData.dataset2, backgroundColor: 'rgba(59, 130, 246, 0.8)', borderRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top' } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
      }
    };
  } else if (type === 'line') {
    config = {
      type: 'line',
      data: {
        labels: plot.lineData.labels,
        datasets: [{ 
          label: 'บาก้าอินเด็กซ์', 
          data: plot.lineData.values, 
          borderColor: '#eab308', 
          backgroundColor: 'rgba(234, 179, 8, 0.1)', 
          fill: true, 
          tension: 0.4,
          borderWidth: 2,
          pointBackgroundColor: '#ffffff',
          pointBorderColor: '#eab308'
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    };
  } else if (type === 'doughnut') {
    config = {
      type: 'doughnut',
      data: {
        labels: plot.doughnutData.labels,
        datasets: [{ data: plot.doughnutData.values, backgroundColor: ['#22c55e', '#cbd5e1'], borderWidth: 0 }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '70%', plugins: { legend: { position: 'right' } } }
    };
  }
  
  return config;
}

// ---------------------------------------------------------------------------
// Result export (UX report: download analysis results as .PNG, .SVG and .CSV)
// ---------------------------------------------------------------------------


// Returns { header: [...], rows: [[...], ...] } for one chart of one result entry.
function chartTable(type, rid) {
  const plot = dataOf(rid);
  if (!plot) return null;
  if (type === 'histogram' && plot.histogramData) {
    const h = plot.histogramData;
    return {
      header: ['บาก้าอินเด็กซ์', ...histSeriesLabels(entryOf(rid))],
      rows: h.labels.map((l, i) => [l, h.dataset1[i] ?? '', h.dataset2[i] ?? '']),
    };
  }
  if (type === 'line' && plot.lineData) {
    const d = plot.lineData;
    return {
      header: ['ช่วงเวลา', 'บาก้าอินเด็กซ์', 'เกณฑ์'],
      rows: d.labels.map((l, i) => [l, d.values[i] ?? '', d.threshold ?? '']),
    };
  }
  if (type === 'doughnut' && plot.doughnutData) {
    const d = plot.doughnutData;
    return { header: ['ประเภท', 'สัดส่วน (%)'], rows: d.labels.map((l, i) => [l, d.values[i] ?? '']) };
  }
  return null;
}

function csvCell(v) {
  const str = String(v ?? '');
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function toCsv(rows) {
  // UTF-8 BOM so Excel opens Thai text correctly
  return '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dataUrlToBlob(dataUrl) {
  const [meta, b64] = dataUrl.split(',');
  const mime = (meta.match(/:(.*?);/) || [])[1] || 'image/png';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

const EXPORT_W = 800;
const EXPORT_H = 450;

// Renders the chart on an offscreen canvas (white background, title, no animation) and returns a PNG
// data URL. Rendering offscreen means export also works when the card body is collapsed.
function renderChartPng(type, rid) {
  if (!window.Chart || !dataOf(rid)) return null;
  const config = buildChartConfig(type, rid);
  if (!config.type) return null;

  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_W;
  canvas.height = EXPORT_H;
  // Chart.js needs the canvas in the DOM to size itself reliably; keep it off-screen.
  const holder = document.createElement('div');
  holder.style.cssText = `position:fixed;left:-10000px;top:0;width:${EXPORT_W}px;height:${EXPORT_H}px;`;
  holder.appendChild(canvas);
  document.body.appendChild(holder);

  const whiteBg = {
    id: 'rsWhiteBg',
    beforeDraw(chart) {
      const c = chart.ctx;
      c.save();
      c.globalCompositeOperation = 'destination-over';
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, chart.width, chart.height);
      c.restore();
    },
  };

  config.options = config.options || {};
  config.options.responsive = false;
  config.options.maintainAspectRatio = false;
  config.options.animation = false;
  config.options.devicePixelRatio = 1;
  config.options.plugins = config.options.plugins || {};
  config.options.plugins.title = { display: true, text: `${CHART_TITLES[type]} : ${resultLabel(entryOf(rid))}`, font: { size: 16, family: CHART_FONT } };
  config.plugins = [whiteBg];

  let dataUrl = null;
  let chart = null;
  try {
    chart = new Chart(canvas, config);
    // Flatten onto white (in case the plugin did not cover every pixel)
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0);
    dataUrl = out.toDataURL('image/png');
  } catch (err) {
    console.warn('Chart export failed', err);
  } finally {
    if (chart) chart.destroy();
    holder.remove();
  }
  return dataUrl;
}

function escapeXml(str) {
  return String(str).replace(/[<>&"']/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[ch]));
}

function toast(message) {
  bus.emit('toast', { message, ms: 2500 });
}

// File names stay ASCII: baka_plot{id}_{type}.{ext}, or baka_plot{id}_r{rid}_{type}.{ext} when the
// plot has more than one result in the bank.
function exportBase(type, entry) {
  if (entry.plotIds) return `baka_combined_${entry.plotIds.join('-')}_${type}`;
  const many = store.results.filter(r => r.plotId === entry.plotId).length > 1;
  return many ? `baka_plot${entry.plotId}_r${entry.rid}_${type}` : `baka_plot${entry.plotId}_${type}`;
}

function exportChart(fmt, type, rid) {
  const entry = entryOf(rid);
  if (!entry) return toast('ไม่มีข้อมูลสำหรับดาวน์โหลด');
  const base = exportBase(type, entry);

  if (fmt === 'csv') {
    const table = chartTable(type, rid);
    if (!table) return toast('ไม่มีข้อมูลสำหรับดาวน์โหลด');
    const csv = toCsv([table.header, ...table.rows]);
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${base}.csv`);
    return toast(`ดาวน์โหลด ${base}.csv แล้ว`);
  }

  const png = renderChartPng(type, rid);
  if (!png) return toast('ไม่สามารถสร้างภาพกราฟได้');

  if (fmt === 'png') {
    downloadBlob(dataUrlToBlob(png), `${base}.png`);
    return toast(`ดาวน์โหลด ${base}.png แล้ว`);
  }

  if (fmt === 'svg') {
    // Mockup-grade SVG: the rendered chart (which already carries its Thai title) embedded as an
    // <image>, with the same title in the SVG <title> element.
    const title = `${CHART_TITLES[type]} : ${resultLabel(entry)}`;
    const svg =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
      `width="${EXPORT_W}" height="${EXPORT_H}" viewBox="0 0 ${EXPORT_W} ${EXPORT_H}">\n` +
      `  <title>${escapeXml(title)}</title>\n` +
      `  <rect width="100%" height="100%" fill="#ffffff"/>\n` +
      `  <image x="0" y="0" width="${EXPORT_W}" height="${EXPORT_H}" href="${png}" xlink:href="${png}"/>\n` +
      `</svg>\n`;
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${base}.svg`);
    return toast(`ดาวน์โหลด ${base}.svg แล้ว`);
  }
}

// One long-format CSV of every result in the bank (newest first): plot name, function, chart, label,
// series, value.
function exportAllCsv() {
  const entries = store.results.filter(r => dataOf(r.rid));
  if (!entries.length) return toast('ยังไม่มีผลลัพธ์');

  const rows = [['แปลง', 'ฟังก์ชัน', 'กราฟ', 'ป้ายกำกับ', 'ชุดข้อมูล', 'ค่า']];
  entries.forEach(entry => {
    ['histogram', 'line', 'doughnut'].forEach(type => {
      const table = chartTable(type, entry.rid);
      if (!table) return;
      table.rows.forEach(r => {
        for (let c = 1; c < table.header.length; c++) {
          if (r[c] === '' || r[c] === undefined) continue;
          rows.push([entryName(entry), entry.fn, CHART_TITLES[type], r[0], table.header[c], r[c]]);
        }
      });
    });
  });

  const ids = [...new Set(entries.flatMap(r => r.plotIds || [r.plotId]))].sort((a, b) => a - b);
  const filename = `baka_plots_${ids.join('-')}_all.csv`;
  downloadBlob(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }), filename);
  toast(`ดาวน์โหลดข้อมูล ${entries.length} ผลลัพธ์ (${filename}) แล้ว`);
}
