// SHARED fake data: per-plot stats and chart datasets.
// Consumed by BOTH rightSidebar (charts/stats) and map/overlays (it reads selected plot ids).
// Because this is shared, coordinate before changing the shape of a plot entry. Adding/adjusting
// values inside an existing plot is low-risk; renaming keys affects rightSidebar.

export const plots = {
  1: {
    stats: 'พื้นที่ : 3.92 ไร่ (อ้อย : 3.89 ไร่) \nภาพถ่ายดาวเทียม : 28 (เมฆปกคลุม : 38%)',
    histogramData: {
      labels: ['0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9'],
      dataset1: [0, 1, 0, 2, 4, 3, 1, 0, 0],
      dataset2: [0, 0, 1, 3, 2, 4, 2, 0, 0]
    },
    lineData: {
      labels: ['Apr 2025', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec 2025'],
      values: [0.2, 0.3, 0.45, 0.5, 0.48, 0.55, 0.6, 0.58, 0.5],
      threshold: 0.35
    }
  },
  2: {
    stats: 'พื้นที่ : 5.12 ไร่ (อ้อย : 5.00 ไร่) \nภาพถ่ายดาวเทียม : 28 (เมฆปกคลุม : 38%)',
    doughnutData: {
      labels: ['อ้อยสด', 'อื่นๆ'],
      values: [73.4, 26.6]
    },
    histogramData: {
      labels: ['0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9'],
      dataset1: [1, 2, 1, 3, 2, 1, 0, 0, 0],
      dataset2: [0, 1, 2, 4, 3, 2, 1, 0, 0]
    }
  },
  3: {
    stats: 'พื้นที่ : 2.50 ไร่ (อ้อย : 2.40 ไร่) \nภาพถ่ายดาวเทียม : 28 (เมฆปกคลุม : 38%)',
    histogramData: {
      labels: ['0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9'],
      dataset1: [0, 0, 2, 3, 1, 1, 0, 0, 0],
      dataset2: [0, 0, 1, 2, 4, 3, 0, 0, 0]
    },
    lineData: {
      labels: ['Apr 2025', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec 2025'],
      values: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.65, 0.6],
      threshold: 0.35
    }
  }
};

// Fake results for a plot the user drew on the map (plot ids 4, 5, ...). Deterministic per plot id so
// the same plot always shows the same numbers. Same shape as the preset entries above.
export function makeDrawnPlot(id, { areaRai = 3, cloud = 38 } = {}) {
  let seed = (Number(id) * 9301 + 49297) % 233280;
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
      labels: ['Apr 2025', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec 2025'],
      values: growth,
      threshold: 0.35
    },
    doughnutData: {
      labels: ['อ้อยสด', 'อื่นๆ'],
      values: [caneShare, Number((100 - caneShare).toFixed(1))]
    }
  };
}
