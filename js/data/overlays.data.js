// Fake data owned by the Map Overlays (SVG polygon coordinates, 0–100 viewBox space).
// Edit this file freely if you own map/overlays.

export const polygons = {
  1: '10,70 25,65 30,85 15,90',
  2: '60,40 75,50 65,80 50,70',
  3: '80,10 95,20 85,45 70,35'
};

// Legacy: the old "วาดอัตโนมัติ" tool stamped this fixed shape at the click point. The tool now
// generates an irregular "detected" boundary procedurally in js/map/overlays.js, so this is unused.
// It is still exported only because js/data.js (a shared file) re-exports it in FAKE_DATA.
export const autoPolygonShape = '40,40 50,35 55,45 45,50';

// Background photo shown under the map (index.html .bg-cover). map/autoBound.js reads its pixels for
// the "วาดอัตโนมัติ" tool, so keep this in step with index.html if the photo changes.
export const backgroundImage = 'assets/satellite.png';
