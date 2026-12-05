// SHARED fake data: per-plot stats and chart datasets.
// Consumed by BOTH rightSidebar (charts/stats) and map/overlays (it reads selected plot ids).
// Because this is shared, coordinate before changing the shape of a plot entry. Adding/adjusting
// values inside an existing plot is low-risk; renaming keys affects rightSidebar.

// There are no preset plots: every plot is drawn by the user and gets its results from
// makeDrawnPlot() below. `plots` stays exported (empty) because js/data.js re-exports it.
export const plots = {};

// Fake results for a plot the user drew on the map (plot ids 1, 2, ...). Deterministic per plot id so
// the same plot always shows the same numbers. Shape: { stats, histogramData, lineData, doughnutData }.
// `variant` (optional, default 0) varies the numbers for another analysis function on the same plot, so
// two result cards of one plot do not look identical. Variant 0 keeps the original numbers.
export function makeDrawnPlot(id, { areaRai = 3, cloud = 38, variant = 0 } = {}) {
  let seed = (Number(id) * 9301 + 49297 + Number(variant) * 7919) % 233280;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const peak = 3 + Math.floor(rnd() * 3); // histogram peak bin 3..5 (0.4..0.6)
  const bins = (shift) => Array.from({ length: 9 }, (_, i) =>
    Math.max(0, Math.round(4 - Math.abs(i - peak - shift) * 1.3 + rnd() * 1.5)));
  const growth = Array.from({ length: 9 }, (_, i) =>
    Number(Math.min(0.85, 0.15 + i * 0.06 + rnd() * 0.08).toFixed(2)));
  const caneShare = Number((60 + rnd() * 30).toFixed(1));
  const area = Math.max(0.1, areaRai);
  return {
    stats: `พื้นที่ : ${area.toFixed(2)} ไร่ (อ้อย : ${(area * caneShare / 100).toFixed(2)} ไร่) 
ภาพถ่ายดาวเทียม : 28 (เมฆปกคลุม : ${cloud}%)`,
    histogramData: {
      labels: ['0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9'],
      dataset1: bins(0),
      dataset2: bins(1)
    },
    lineData: {
      // Thai short months, Apr to Dec 2569 (2026), inside the default date range.
      labels: ['เม.ย. 69', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค. 69'],
      values: growth,
      threshold: 0.35
    },
    doughnutData: {
      labels: ['อ้อยสด', 'อื่นๆ'],
      values: [caneShare, Number((100 - caneShare).toFixed(1))]
    }
  };
}
