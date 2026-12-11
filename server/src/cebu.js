// Cebu cities and municipalities (approximate town centers). Used to
//  1. decide whether a location is in Cebu (within 18 km of a listed town), and
//  2. name the nearest town, e.g. "Danao City, Cebu".
// Coordinates are never stored; only the resulting town name is saved with a sky photo.
export const CAMPUS = { lat: 10.5208, lon: 124.0272 }; // CTU Danao Campus, main site
const MAX_KM = 18;

// [name, latitude, longitude]
const PLACES = [
  ['Cebu City', 10.3157, 123.8854], ['Lapu-Lapu City', 10.3103, 123.9494], ['Mandaue City', 10.3236, 123.9223],
  ['Talisay City', 10.2447, 123.8494], ['Danao City', 10.5208, 124.0272], ['Toledo City', 10.3773, 123.6380],
  ['Naga City', 10.2092, 123.7586], ['Carcar City', 10.1060, 123.6400], ['Bogo City', 11.0517, 124.0055],
  ['Alcantara', 9.9686, 123.4016], ['Alcoy', 9.7050, 123.5060], ['Alegria', 9.7167, 123.3417],
  ['Aloguinsan', 10.2272, 123.5567], ['Argao', 9.8806, 123.6055], ['Asturias', 10.5667, 123.7167],
  ['Badian', 9.8697, 123.3928], ['Balamban', 10.5000, 123.7167], ['Bantayan', 11.1672, 123.7219],
  ['Barili', 10.1139, 123.5106], ['Boljoon', 9.6258, 123.4772], ['Borbon', 10.8333, 124.0333],
  ['Carmen', 10.5833, 124.0167], ['Catmon', 10.7167, 124.0167], ['Compostela', 10.4500, 124.0000],
  ['Consolacion', 10.3764, 123.9572], ['Cordova', 10.2519, 123.9486], ['Daanbantayan', 11.2500, 124.0167],
  ['Dalaguete', 9.7650, 123.5358], ['Dumanjug', 10.0500, 123.4500], ['Ginatilan', 9.5864, 123.3567],
  ['Liloan', 10.4000, 123.9969], ['Madridejos', 11.2667, 123.7333], ['Malabuyoc', 9.6561, 123.4258],
  ['Medellin', 11.1286, 123.9611], ['Minglanilla', 10.2453, 123.7961], ['Moalboal', 9.9417, 123.3986],
  ['Oslob', 9.5200, 123.4272], ['Pilar', 10.8000, 124.5667], ['Pinamungajan', 10.2736, 123.5806],
  ['Poro', 10.6167, 124.4167], ['Ronda', 10.0075, 123.4083], ['Samboan', 9.5181, 123.3167],
  ['San Fernando', 10.1647, 123.7011], ['San Francisco', 10.6500, 124.3833], ['San Remigio', 11.0667, 123.9500],
  ['Santa Fe', 11.1500, 123.8000], ['Santander', 9.4333, 123.3333], ['Sibonga', 10.0136, 123.5586],
  ['Sogod', 10.7500, 124.0167], ['Tabogon', 10.9333, 124.0167], ['Tabuelan', 10.8333, 123.8667],
  ['Tuburan', 10.7200, 123.8250], ['Tudela', 10.6333, 124.3500],
];

// Nearby towns OUTSIDE Cebu (Negros, Bohol, Siquijor). If one of these is closer than any Cebu
// town, the point is treated as outside Cebu. This keeps places across the sea from matching.
const OUTSIDE = [
  [9.3068, 123.3054], [9.3667, 123.2833], [9.0600, 123.0300], [9.5900, 123.1200], [9.5167, 123.1583], // Dumaguete, Sibulan, Siaton, Bais, Tanjay
  [10.1200, 123.2700], [10.2500, 123.3300], [10.4900, 123.4200], [10.6000, 123.5000], [10.8400, 123.5000], [10.9000, 123.4200], [10.9500, 123.3000], // Guihulngan to Cadiz
  [9.6500, 123.8500], [9.8000, 123.8000], [9.8833, 123.8833], [9.9500, 123.9667], [9.9667, 124.0167], [10.0000, 124.0667], // Tagbilaran to Inabanga
  [10.1500, 124.1500], [10.1500, 124.3300], [10.0500, 124.4700], [10.0667, 124.3333], [9.6500, 124.3700], // Getafe, Talibon, Ubay, Trinidad, Jagna
  [9.2147, 123.5153], // Siquijor
];

const rad = (d) => (d * Math.PI) / 180;
// Distance in km between two points (haversine).
export function km(aLat, aLon, bLat, bLon) {
  const dLat = rad(bLat - aLat), dLon = rad(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// The nearest Cebu town, or null when the point is not in Cebu.
export function placeFor(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let best = null;
  for (const [name, la, lo] of PLACES) {
    const d = km(lat, lon, la, lo);
    if (!best || d < best.km) best = { name, km: d };
  }
  if (best && OUTSIDE.some(([la, lo]) => km(lat, lon, la, lo) < best.km)) return null; // closer to a place outside Cebu
  return best && best.km <= MAX_KM ? { name: best.name, label: `${best.name}, Cebu`, km: best.km } : null;
}
