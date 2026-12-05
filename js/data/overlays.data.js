// Fake data owned by the Map Overlays. Polygon coordinates are in plot units = natural photo px / 5
// (assets/satellite.png is 2575x988 px, so the photo spans 0..515 x 0..197.6 units; see js/map/overlays.js).
// There are no preset plots: every plot is drawn by the user, so this starts empty. It stays exported
// because js/data.js re-exports it and js/map/overlays.js reads it (empty = plot numbering starts at 1).
// Edit this file freely if you own map/overlays.

export const polygons = {};

// Legacy: the old "วาดอัตโนมัติ" tool stamped this fixed shape at the click point. The tool now
// generates an irregular "detected" boundary procedurally in js/map/overlays.js, so this is unused.
// It is still exported only because js/data.js (a shared file) re-exports it in FAKE_DATA.
export const autoPolygonShape = '40,40 50,35 55,45 45,50';

// Background photo shown under the map (index.html #map-photo). map/autoBound.js reads its pixels for
// the "วาดอัตโนมัติ" tool, so keep this in step with index.html if the photo changes.
export const backgroundImage = 'assets/satellite.png';
