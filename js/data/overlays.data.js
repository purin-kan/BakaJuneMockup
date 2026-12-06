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

// Saved plots behind BAKA IDs: searching a BAKA ID (typed or from the history) draws its saved field
// as a plot, like a stored shortcut. `fields` are field outlines on the photo, in plot units, traced
// from real parcels. `ids` binds the demo IDs to fixed fields; any other valid ID gets a free field
// picked from its text (the same ID always prefers the same field).
export const savedPlots = {
  fields: [
    [[187.4, 138.4], [167.9, 140.5], [166.7, 129.8], [186.2, 127.6]],
    [[227.8, 133.8], [228.5, 152.0], [214.8, 152.5], [214.1, 134.3]],
    [[209.8, 178.0], [208.4, 158.8], [225.7, 157.5], [227.1, 176.7]],
    [[76.1, 153.2], [59.5, 153.4], [59.3, 139.3], [75.9, 139.1]],
    [[80.0, 124.5], [95.3, 122.4], [97.4, 138.1], [82.2, 140.2]],
    [[272.0, 155.2], [269.9, 140.1], [281.3, 138.5], [283.4, 153.6]],
    [[366.2, 140.7], [366.6, 124.4], [378.1, 124.7], [377.7, 140.9]],
    [[352.3, 181.2], [335.3, 180.5], [336.0, 165.0], [353.0, 165.7]],
    [[481.9, 124.6], [464.4, 127.7], [462.7, 117.8], [480.2, 114.7]]
  ],
  ids: {
    '@DSMN06SOLFSGREFL': 0,
    '@DSMN06SOLFSGRAB1': 1
  }
};

// Background photo shown under the map (index.html #map-photo). map/autoBound.js reads its pixels for
// the "วาดอัตโนมัติ" tool, so keep this in step with index.html if the photo changes.
export const backgroundImage = 'assets/satellite.png';
