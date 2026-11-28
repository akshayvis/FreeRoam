const legacyVisitsKey = 'map-modes-territory-visits-v1';
const visitsKey = 'map-modes-territory-visits-v2';
const legacyRadius = 175;
const hexRadius = 400;
const root3 = Math.sqrt(3);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const idPattern = /^-?\d+:-?\d+$/;

function territoryAtProjected(x, y) {
  const q = (root3 * x / 3 - y / 3) / hexRadius;
  const r = 2 * y / (3 * hexRadius);
  const s = -q - r;
  let qi = Math.round(q);
  let ri = Math.round(r);
  const si = Math.round(s);
  const dq = Math.abs(qi - q), dr = Math.abs(ri - r), ds = Math.abs(si - s);
  if (dq > dr && dq > ds) qi = -ri - si;
  else if (dr > ds) ri = -qi - si;
  return [qi, ri];
}

function centerOf(q, r, radius = hexRadius) {
  return [radius * root3 * (q + r / 2), radius * 1.5 * r];
}

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function readVisitEntries(key) {
  const entries = readStorage(key, {});
  if (typeof entries !== 'object' || Array.isArray(entries)) return {};
  return Object.fromEntries(Object.entries(entries)
    .filter(([id, dates]) => idPattern.test(id) && Array.isArray(dates))
    .map(([id, dates]) => [id, [...new Set(dates.filter(date => typeof date === 'string' && datePattern.test(date)))].sort()])
    .filter(([, dates]) => dates.length));
}

export function mergeLegacyVisits(current, legacy) {
  const visits = {...current};
  for (const [oldId, dates] of Object.entries(legacy)) {
    const [q, r] = oldId.split(':').map(Number);
    const id = territoryAtProjected(...centerOf(q, r, legacyRadius)).join(':');
    visits[id] = [...new Set([...(visits[id] ?? []), ...dates])].sort();
  }
  return visits;
}

export function readLegacyTerritoryVisits() {
  return mergeLegacyVisits(readVisitEntries(visitsKey), readVisitEntries(legacyVisitsKey));
}
