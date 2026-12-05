// Fake data owned by the Map Overlays (SVG polygon coordinates in photo space: viewBox 0 0 191.5 100 = assets/satellite.png, cover-scaled).
// Edit this file freely if you own map/overlays.

export const polygons = {
  1: '60.64,67.56 73.81,63.17 78.19,80.72 65.03,85.11',
  2: '104.53,41.22 117.69,50.00 108.92,76.33 95.75,67.56',
  3: '122.08,14.89 135.25,23.67 126.47,45.61 113.31,36.83'
};

// Legacy: the old "วาดอัตโนมัติ" tool stamped this fixed shape at the click point. The tool now
// generates an irregular "detected" boundary procedurally in js/map/overlays.js, so this is unused.
// It is still exported only because js/data.js (a shared file) re-exports it in FAKE_DATA.
export const autoPolygonShape = '40,40 50,35 55,45 45,50';

// Background photo shown under the map (index.html .bg-cover). map/autoBound.js reads its pixels for
// the "วาดอัตโนมัติ" tool, so keep this in step with index.html if the photo changes.
export const backgroundImage = 'assets/satellite.png';
