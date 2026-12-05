import { FAKE_DATA } from '../data.js';
import { bus, store, AppState } from '../state.js';

export function initRightSidebar() {
  const container = document.getElementById('panel-rightSidebar');
  if (!container) return;

  // Render initial UI Structure
  renderSidebar(container);

  // Initialize charts after canvas elements are in DOM
  initCharts(container);
  
  // Setup interactive behaviors (collapse & expand chart)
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
      updatePlotVisibility(container);
      shiftRight(true);
    } else {
      container.classList.add('hidden');
      shiftRight(false);
    }
  });

  // Each run stamps the cloud-cover limit it used (auto or typed) into the cards it produced, so
  // a plot drawn before the user changed the value still reports the value it was processed with.
  bus.on('process:complete', () => {
    const cloud = store.cloudCover;
    if (cloud === undefined || cloud === null || cloud === '') return;
    Object.keys(store.selectedPlots).filter(id => store.selectedPlots[id]).forEach(id => {
      const stats = container.querySelector(`#plot-body-${id} > p`);
      if (stats) stats.textContent = stats.textContent.replace(/เมฆปกคลุม : [\d.]+%/, `เมฆปกคลุม : ${cloud}%`);
    });
  });

  // Cards follow store.processedPlots (results accumulate across runs, UX report 1a), not the
  // current checkbox selection, so ticking a new plot does not hide results already computed.

  // Drawn plots (map/overlays → state.js) get their own result card, built from generated fake data.
  bus.on('draw:complete', ({ plotId }) => {
    if (plotId === undefined || plotId === null) return;
    const drawn = store.drawnPlots[plotId] || {};
    drawnPlotData[plotId] = FAKE_DATA.makeDrawnPlot(plotId, {
      areaRai: drawn.areaRai,
      cloud: store.cloudCover || 38
    });
    const exportSection = container.querySelector('#rs-export-section');
    exportSection.insertAdjacentHTML('beforebegin', cardHtml(plotId));
    initChartsFor(plotId);
    if (store.currentState === AppState.PROCESSED) updatePlotVisibility(container);
  });

  bus.on('draw:removed', ({ plotId }) => {
    const card = container.querySelector(`#plot-card-${plotId}`);
    if (!card) return;
    if (window.Chart) {
      card.querySelectorAll('canvas').forEach(c => { const ch = Chart.getChart(c); if (ch) ch.destroy(); });
    }
    card.remove();
    delete drawnPlotData[plotId];
  });

  // Initial visibility check in case state is already PROCESSED
  if (store.currentState === AppState.PROCESSED) {
    container.classList.remove('hidden');
    updatePlotVisibility(container);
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

// Fake results for plots drawn on the map, keyed by plot id. There are no preset plots: every card
// is built on draw:complete from FAKE_DATA.makeDrawnPlot().
const drawnPlotData = {};
const plotData = (id) => drawnPlotData[id];

// Every plot that currently has a result card, in card order.
function cardPlotIds() {
  return Array.from(document.querySelectorAll('#panel-rightSidebar [data-plot-card]')).map(el => el.dataset.plotCard);
}

function updatePlotVisibility(container) {
  container.querySelectorAll('[data-plot-card]').forEach(card => {
    const id = card.dataset.plotCard;
    const has = id in store.processedPlots;
    card.classList.toggle('hidden', !has);
    const fn = card.querySelector('.rs-card-func');
    if (fn) fn.textContent = has && store.processedPlots[id] ? store.processedPlots[id] : '';
  });
}

// Tiny per-chart export buttons (PNG / SVG / CSV), shown left of the expand icon.
function exportButtons(type, id) {
  return ['png', 'svg', 'csv'].map(fmt =>
    `<button class="rs-export-btn" data-fmt="${fmt}" data-type="${type}" data-id="${id}" title="ดาวน์โหลด .${fmt.toUpperCase()}">${fmt.toUpperCase()}</button>`
  ).join('');
}

const EXPAND_ICON = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/></svg>`;

function cardHtml(id) {
  const plot = plotData(id);
  const drawn = store.drawnPlots && store.drawnPlots[id];
  const title = drawn ? `แปลง ${id} <span class="font-normal text-xs text-gray-500">(${drawn.auto ? 'วาดอัตโนมัติ' : 'วาดเอง'})</span>` : `แปลง ${id}`;
  let html = '';
    html += `
      <div id="plot-card-${id}" data-plot-card="${id}" class="hidden border-b border-gray-200">
        <!-- Card header: the collapse toggle lives here so it stays visible when the body is collapsed -->
        <div class="px-3 py-2 bg-white flex justify-between items-center">
          <div class="min-w-0">
            <span class="font-bold text-sm text-gray-800">${title}</span>
            <div class="rs-card-func text-xs text-[#2d7a3a] truncate"></div>
          </div>
          <button class="card-toggle text-xs border border-gray-300 px-2 py-0.5 rounded text-gray-500 hover:bg-gray-100 bg-white" data-id="${id}">ย่อ</button>
        </div>
        <!-- Card body -->
        <div id="plot-body-${id}" class="px-3 pb-2">
          <p class="text-xs text-gray-700 mb-2 leading-relaxed">${plot.stats}</p>
    `;

    if (plot.histogramData) {
      html += `
          <div class="mb-2 border border-gray-200 rounded overflow-hidden bg-white">
            <div class="flex justify-between items-center px-2 pt-1.5 pb-0">
              <span class="text-xs text-gray-500 leading-snug min-w-0">${cardTitle('histogram')}</span>
              <div class="flex items-center gap-0.5 shrink-0 ml-1">${exportButtons('histogram', id)}
                <button class="expand-chart-btn text-gray-400 hover:text-gray-700 p-0.5" data-type="histogram" data-id="${id}">${EXPAND_ICON}</button>
              </div>
            </div>
            <div class="h-24 px-1 pb-1"><canvas id="chart-hist-${id}"></canvas></div>
          </div>
      `;
    }

    if (plot.lineData) {
      html += `
          <div class="mb-2 border border-gray-200 rounded overflow-hidden bg-white">
            <div class="flex justify-between items-center px-2 pt-1.5 pb-0">
              <span class="text-xs text-gray-500 leading-snug min-w-0">${cardTitle('line')}</span>
              <div class="flex items-center gap-0.5 shrink-0 ml-1">${exportButtons('line', id)}
                <button class="expand-chart-btn text-gray-400 hover:text-gray-700 p-0.5" data-type="line" data-id="${id}">${EXPAND_ICON}</button>
              </div>
            </div>
            <div class="h-24 px-1 pb-1"><canvas id="chart-line-${id}"></canvas></div>
          </div>
      `;
    }

    if (plot.doughnutData) {
      html += `
          <div class="mb-2 border border-gray-200 rounded overflow-hidden bg-white">
            <div class="flex justify-between items-center px-2 pt-1.5 pb-0">
              <span class="text-xs text-gray-500 leading-snug min-w-0">${cardTitle('doughnut')}</span>
              <div class="flex items-center gap-0.5 shrink-0 ml-1">${exportButtons('doughnut', id)}
                <button class="expand-chart-btn text-gray-400 hover:text-gray-700 p-0.5" data-type="doughnut" data-id="${id}">${EXPAND_ICON}</button>
              </div>
            </div>
            <div class="h-24 px-1 pb-1"><canvas id="chart-doughnut-${id}"></canvas></div>
          </div>
      `;
    }

    html += `
        </div>
      </div>
    `;
    return html;
}

function renderSidebar(container) {
  container.style.width = '325px';
  container.style.height = 'calc(100vh - 70px)';

  let html = `<div class="flex flex-col h-full overflow-y-auto bg-white">`;

  // No cards at start: each drawn plot adds its own card (draw:complete), before this section.

  // Result export section (report appendix fig. 4: download options at the bottom of the results panel)
  html += `
    <div id="rs-export-section" class="px-3 py-2 bg-gray-100 border-b border-gray-200">
      <div class="text-xs font-bold text-gray-700 mb-1">ดาวน์โหลดผลลัพธ์</div>
      <p class="text-[10px] text-gray-500 mb-1.5 leading-snug">ดาวน์โหลดกราฟแต่ละรายการได้จากปุ่ม PNG / SVG / CSV ที่หัวกราฟ หรือดาวน์โหลดข้อมูลของทุกแปลงที่เลือกเป็นไฟล์ .CSV</p>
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

function initChartsFor(id) {
  if (!window.Chart) return;
  const plot = plotData(id);
  if (!plot) return;
  {
    if (plot.histogramData) {
      const ctx = document.getElementById(`chart-hist-${id}`);
      if (ctx) {
        new Chart(ctx, {
          type: 'bar',
          data: {
            labels: plot.histogramData.labels,
            datasets: [
              {
                label: histSeriesLabels()[0],
                data: plot.histogramData.dataset1,
                backgroundColor: 'rgba(34, 197, 94, 0.8)',
                borderRadius: 4
              },
              {
                label: histSeriesLabels()[1],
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
      const ctx = document.getElementById(`chart-line-${id}`);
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
      const ctx = document.getElementById(`chart-doughnut-${id}`);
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

function setupInteractions(container) {
  // Delegated on the panel because every card is added later (one per drawn plot).
  container.addEventListener('click', (e) => {
    const toggle = e.target.closest('.card-toggle');
    if (toggle) {
      const id = toggle.getAttribute('data-id');
      const content = document.getElementById(`plot-body-${id}`);
      if (!content) return;
      const willShow = content.classList.contains('hidden');
      content.classList.toggle('hidden', !willShow);
      toggle.textContent = willShow ? 'ย่อ' : 'ขยาย';
      return;
    }

    // Per-chart export buttons (PNG / SVG / CSV)
    const exportBtn = e.target.closest('.rs-export-btn');
    if (exportBtn) {
      e.stopPropagation();
      exportChart(exportBtn.getAttribute('data-fmt'), exportBtn.getAttribute('data-type'), exportBtn.getAttribute('data-id'));
      return;
    }

    // Section-level export: one CSV of every currently selected plot's data
    if (e.target.closest('#rs-export-all')) {
      exportAllCsv();
      return;
    }

    // Contract 3: Emit chart:expand when a chart's ⤢ icon is clicked
    const expandBtn = e.target.closest('.expand-chart-btn');
    if (expandBtn) {
      e.stopPropagation();
      const type = expandBtn.getAttribute('data-type');
      const id = expandBtn.getAttribute('data-id');
      bus.emit('chart:expand', {
        chartId: `${type}-${id}`,
        config: buildChartConfig(type, id),
        title: `แปลง ${id} : ${CHART_TITLES[type] || type}`
      });
    }
  });
}

// The two histogram series are the start and the end of the chosen date range (Designs/Processed.png
// labels them with the two image dates).
function histSeriesLabels() {
  const { start, end } = store.dateRange || {};
  return [start ? `ต้นช่วง ${start}` : 'ต้นช่วง', end ? `ปลายช่วง ${end}` : 'ปลายช่วง'];
}

// Builds a fresh chart config (used by the expand modal and by PNG/SVG export).
function buildChartConfig(type, id) {
  const plot = plotData(id);
  let config = {};
  
  // Build a fresh chart config for the expanded view
  if (type === 'histogram') {
    config = {
      type: 'bar',
      data: {
        labels: plot.histogramData.labels,
        datasets: [
          { label: histSeriesLabels()[0], data: plot.histogramData.dataset1, backgroundColor: 'rgba(34, 197, 94, 0.8)', borderRadius: 4 },
          { label: histSeriesLabels()[1], data: plot.histogramData.dataset2, backgroundColor: 'rgba(59, 130, 246, 0.8)', borderRadius: 4 }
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


// Returns { header: [...], rows: [[...], ...] } for one chart of one plot.
function chartTable(type, id) {
  const plot = plotData(id);
  if (type === 'histogram' && plot.histogramData) {
    const h = plot.histogramData;
    return {
      header: ['บาก้าอินเด็กซ์', ...histSeriesLabels()],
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
function renderChartPng(type, id) {
  if (!window.Chart) return null;
  const config = buildChartConfig(type, id);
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
  config.options.plugins.title = { display: true, text: `${CHART_TITLES[type]} : แปลง ${id}`, font: { size: 16, family: CHART_FONT } };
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

function exportChart(fmt, type, id) {
  const base = `baka_plot${id}_${type}`;

  if (fmt === 'csv') {
    const table = chartTable(type, id);
    if (!table) return toast('ไม่มีข้อมูลสำหรับดาวน์โหลด');
    const csv = toCsv([table.header, ...table.rows]);
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${base}.csv`);
    return toast(`ดาวน์โหลด ${base}.csv แล้ว`);
  }

  const png = renderChartPng(type, id);
  if (!png) return toast('ไม่สามารถสร้างภาพกราฟได้');

  if (fmt === 'png') {
    downloadBlob(dataUrlToBlob(png), `${base}.png`);
    return toast(`ดาวน์โหลด ${base}.png แล้ว`);
  }

  if (fmt === 'svg') {
    // Mockup-grade SVG: the rendered chart (which already carries its Thai title) embedded as an
    // <image>, with the same title in the SVG <title> element.
    const title = `${CHART_TITLES[type]} : แปลง ${id}`;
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

// One long-format CSV of every plot with results: plot, chart, label, series, value.
function exportAllCsv() {
  const ids = cardPlotIds().filter(id => id in store.processedPlots);
  if (!ids.length) return toast('ยังไม่มีผลลัพธ์');

  const rows = [['แปลง', 'กราฟ', 'ป้ายกำกับ', 'ชุดข้อมูล', 'ค่า']];
  ids.forEach(id => {
    ['histogram', 'line', 'doughnut'].forEach(type => {
      const table = chartTable(type, id);
      if (!table) return;
      table.rows.forEach(r => {
        for (let c = 1; c < table.header.length; c++) {
          if (r[c] === '' || r[c] === undefined) continue;
          rows.push([`แปลง ${id}`, CHART_TITLES[type], r[0], table.header[c], r[c]]);
        }
      });
    });
  });

  const filename = `baka_plots_${ids.join('-')}_all.csv`;
  downloadBlob(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }), filename);
  toast(`ดาวน์โหลดข้อมูล ${ids.length} แปลง (${filename}) แล้ว`);
}
