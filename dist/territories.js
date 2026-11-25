const sourceId = 'territories';
const visitsKey = 'map-modes-territory-visits-v1';
const visibilityKey = 'map-modes-territories-visible';
const goal = 3;
const earthRadius = 6378137;
const radians = Math.PI / 180;
const hexRadius = 175;
const root3 = Math.sqrt(3);
const neighbors = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const idPattern = /^-?\d+:-?\d+$/;

function toLngLat(x, y) {
  return [x / (earthRadius * radians), (2 * Math.atan(Math.exp(y / earthRadius)) - Math.PI / 2) / radians];
}

export function territoryAt(lng, lat) {
  const x = earthRadius * lng * radians;
  const y = earthRadius * Math.log(Math.tan(Math.PI / 4 + lat * radians / 2));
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

function centerOf(q, r) {
  return [hexRadius * root3 * (q + r / 2), hexRadius * 1.5 * r];
}

export function territoryPolygon(q, r) {
  const [x, y] = centerOf(q, r);
  const ring = Array.from({length: 6}, (_, index) => {
    const angle = (30 + index * 60) * radians;
    return toLngLat(x + hexRadius * Math.cos(angle), y + hexRadius * Math.sin(angle));
  });
  ring.push(ring[0]);
  return {type: 'Polygon', coordinates: [ring]};
}

export function recordVisit(days, date) {
  return days.includes(date) ? days : [...days, date].sort();
}

export function territoryStatus(days) {
  if (days.length >= goal) return 'claimed';
  return days.length ? 'visited' : 'unvisited';
}

function today() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-');
}

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function readVisits() {
  const entries = readStorage(visitsKey, {});
  if (typeof entries !== 'object' || Array.isArray(entries)) return {};
  return Object.fromEntries(Object.entries(entries)
    .filter(([id, dates]) => idPattern.test(id) && Array.isArray(dates))
    .map(([id, dates]) => [id, [...new Set(dates.filter(date => typeof date === 'string' && datePattern.test(date)))].sort()]));
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function mountTerritories(map, getBounds, color) {
  const toggle = document.getElementById('show-territories');
  const open = document.getElementById('open-territories');
  const panel = document.getElementById('territory-panel');
  const close = document.getElementById('close-territories');
  const log = document.getElementById('log-territory-visit');
  const summary = document.getElementById('territory-progress-summary');
  const feedback = document.getElementById('territory-feedback');
  let visible = readStorage(visibilityKey, false) === true;
  let visits = readVisits();
  let selection;
  let sessionOnly = false;

  map.addSource(sourceId, {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
  map.addLayer({id: 'territory-fill', type: 'fill', source: sourceId,
    paint: {'fill-color': color, 'fill-opacity': ['match', ['get', 'state'], 'claimed', .28, 'visited', .13, 0]}}, 'city-names');

  const outlines = [
    ['unvisited', .34, 1.1, null],
    ['visited', .92, 1.8, [2.5, 2]],
    ['claimed', 1, 2.1, null],
  ];
  for (const [state, opacity, width, dash] of outlines) {
    map.addLayer({id: `territory-${state}`, type: 'line', source: sourceId,
      filter: ['==', ['get', 'state'], state],
      paint: {'line-color': color, 'line-opacity': opacity, 'line-width': width,
        ...(dash ? {'line-dasharray': dash} : {})}}, 'city-names');
  }
  map.addLayer({id: 'territory-selected', type: 'line', source: sourceId,
    filter: ['all', ['==', ['get', 'selected'], true], ['==', ['get', 'state'], 'unvisited']],
    paint: {'line-color': color, 'line-width': 2.8, 'line-opacity': .9}}, 'city-names');

  function withinRegion(lng, lat) {
    const [west, south, east, north] = getBounds();
    return lng >= west && lng <= east && lat >= south && lat <= north;
  }

  function render() {
    toggle.checked = visible;
    const features = [];
    if (visible) {
      const ids = new Set(Object.keys(visits));
      const selectedId = selection?.join(':');
      if (selection) {
        const [q, r] = selection;
        ids.add(selectedId);
        for (const [dq, dr] of neighbors) ids.add(`${q + dq}:${r + dr}`);
      }
      for (const id of ids) {
        const [q, r] = id.split(':').map(Number);
        if (!withinRegion(...toLngLat(...centerOf(q, r))) && id !== selectedId) continue;
        features.push({type: 'Feature', geometry: territoryPolygon(q, r),
          properties: {state: territoryStatus(visits[id] ?? []), selected: id === selectedId}});
      }
    }
    map.getSource(sourceId).setData({type: 'FeatureCollection', features});
    if (panel.hidden || !selection) return;
    const days = visits[selection.join(':')] ?? [];
    const counted = days.includes(today());
    summary.textContent = territoryStatus(days) === 'claimed' ? 'Territory claimed' : `${days.length} of ${goal} visit days`;
    log.textContent = counted ? 'Visited today' : 'Log today’s outing';
    log.disabled = counted;
  }

  function choosePoint({lng, lat}) {
    if (panel.hidden || !withinRegion(lng, lat)) return false;
    selection = territoryAt(lng, lat);
    feedback.textContent = '';
    render();
    return true;
  }

  function closePanel() {
    panel.hidden = true;
    selection = undefined;
    open.setAttribute('aria-expanded', 'false');
    render();
  }

  function setVisibility(next) {
    visible = next;
    save(visibilityKey, next);
    if (visible) render();
    else closePanel();
  }

  toggle.addEventListener('change', () => setVisibility(toggle.checked));
  open.addEventListener('click', () => {
    if (!panel.hidden) {
      closePanel();
      return;
    }
    panel.hidden = false;
    open.setAttribute('aria-expanded', 'true');
    visible = true;
    save(visibilityKey, true);
    choosePoint(map.getCenter());
    if (map.getZoom() < 14) map.easeTo({zoom: 14});
  });
  close.addEventListener('click', () => {
    closePanel();
    open.focus();
  });
  log.addEventListener('click', () => {
    if (!selection) return;
    if (!sessionOnly) visits = readVisits();
    const id = selection.join(':');
    const previous = visits[id] ?? [];
    const next = recordVisit(previous, today());
    if (next === previous) {
      render();
      return;
    }
    visits[id] = next;
    sessionOnly = !save(visitsKey, visits);
    render();
    feedback.textContent = sessionOnly ? 'Visit logged for this tab. Browser storage is unavailable.'
      : next.length === goal ? 'Claimed after three visit days.' : 'Today’s outing logged.';
  });
  map.on('moveend', () => choosePoint(map.getCenter()));
  window.addEventListener('storage', (event) => {
    if (event.key === visitsKey && !sessionOnly) visits = readVisits();
    if (event.key === visibilityKey) {
      visible = readStorage(visibilityKey, false) === true;
      if (!visible) closePanel();
    }
    if (event.key === visitsKey || event.key === visibilityKey) render();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !panel.hidden) render();
  });

  open.disabled = false;
  toggle.disabled = false;
  render();
  return {
    pick: choosePoint,
    refresh: render,
    selecting() { return !panel.hidden; },
    setLoading(loading) {
      open.disabled = loading;
      toggle.disabled = loading;
      if (loading) closePanel();
    },
    setColor(next) {
      map.setPaintProperty('territory-fill', 'fill-color', next);
      for (const [state] of outlines) map.setPaintProperty(`territory-${state}`, 'line-color', next);
      map.setPaintProperty('territory-selected', 'line-color', next);
    },
  };
}
