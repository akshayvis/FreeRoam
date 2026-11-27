const sourceId = 'territories';
const legacyVisitsKey = 'map-modes-territory-visits-v1';
const visitsKey = 'map-modes-territory-visits-v2';
const visibilityKey = 'map-modes-territories-visible';
const goal = 3;
const earthRadius = 6378137;
const radians = Math.PI / 180;
const legacyRadius = 175;
const hexRadius = 400;
const root3 = Math.sqrt(3);
const neighbors = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const idPattern = /^-?\d+:-?\d+$/;
const heatStops = [[0, 0], [1, .17], [2, .26], [3, .36], [6, .50], [12, .68]];

function toLngLat(x, y) {
  return [x / (earthRadius * radians), (2 * Math.atan(Math.exp(y / earthRadius)) - Math.PI / 2) / radians];
}

export function territoryAt(lng, lat) {
  const x = earthRadius * lng * radians;
  const y = earthRadius * Math.log(Math.tan(Math.PI / 4 + lat * radians / 2));
  return territoryAtProjected(x, y);
}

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

function readVisits() {
  return mergeLegacyVisits(readVisitEntries(visitsKey), readVisitEntries(legacyVisitsKey));
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function mountTerritories(map, getBounds, color, onVisitsChange) {
  const checkbox = document.getElementById('show-territories');
  const toggle = document.getElementById('toggle-territories');
  const open = document.getElementById('open-territories');
  const panel = document.getElementById('territory-panel');
  const close = document.getElementById('close-territories');
  const log = document.getElementById('log-territory-visit');
  const summary = document.getElementById('territory-progress-summary');
  const key = document.getElementById('territory-key');
  const ramp = document.getElementById('territory-ramp');
  const status = document.getElementById('territory-status');
  const empty = document.getElementById('territory-empty');
  let visible = readStorage(visibilityKey, false) === true;
  let visits = readVisits();
  let selection;
  let sessionOnly = false;
  let inspectedId;

  map.addSource(sourceId, {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
  map.addLayer({id: 'territory-fill', type: 'fill', source: sourceId,
    paint: {'fill-color': color, 'fill-opacity': ['interpolate', ['linear'], ['get', 'days'], ...heatStops.flat()]}}, 'city-names');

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
    filter: ['==', ['get', 'selected'], true],
    paint: {'line-color': color, 'line-width': 2.8, 'line-opacity': .9}}, 'city-names');

  function withinRegion(lng, lat) {
    const [west, south, east, north] = getBounds();
    return lng >= west && lng <= east && lat >= south && lat <= north;
  }

  function render() {
    const displayed = visible || !panel.hidden;
    checkbox.checked = displayed;
    toggle.textContent = displayed ? 'Hide territories' : 'Show territories';
    key.hidden = !visible || !panel.hidden;
    const features = [];
    if (displayed) {
      const [west, south, east, north] = getBounds();
      const ids = new Set(Object.keys(visits));
      const selectedId = selection?.join(':');
      if (selection) {
        const [q, r] = selection;
        ids.add(selectedId);
        for (const [dq, dr] of neighbors) ids.add(`${q + dq}:${r + dr}`);
      }
      for (const id of ids) {
        const [q, r] = id.split(':').map(Number);
        const geometry = territoryPolygon(q, r);
        const longitudes = geometry.coordinates[0].map(([lng]) => lng);
        const latitudes = geometry.coordinates[0].map(([, lat]) => lat);
        if (Math.max(...longitudes) < west || Math.min(...longitudes) > east ||
            Math.max(...latitudes) < south || Math.min(...latitudes) > north) continue;
        const days = visits[id] ?? [];
        features.push({type: 'Feature', geometry,
          properties: {id, days: days.length, state: territoryStatus(days), selected: id === selectedId}});
      }
    }
    map.getSource(sourceId).setData({type: 'FeatureCollection', features});
    empty.hidden = features.some(feature => feature.properties.days > 0);
    if (panel.hidden) return;
    if (!selection) {
      summary.textContent = 'Choose a territory on the map';
      log.textContent = 'Log today’s outing';
      log.disabled = true;
      return;
    }
    const days = visits[selection.join(':')] ?? [];
    const counted = days.includes(today());
    summary.textContent = territoryStatus(days) === 'claimed' ? visitSummary(days) : `${days.length} of ${goal} visit days to claim`;
    log.textContent = counted ? 'Visited today' : 'Log today’s outing';
    log.disabled = counted;
  }

  function choosePoint({lng, lat}) {
    if (panel.hidden || !withinRegion(lng, lat)) return false;
    selection = territoryAt(lng, lat);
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

  function visitSummary(days) {
    const count = days.length;
    return `${count} visit ${count === 1 ? 'day' : 'days'}${count >= goal ? ' · Claimed' : ''}`;
  }

  function clearInspection() {
    inspectedId = undefined;
    status.textContent = '';
  }

  function setHeatColor(next) {
    for (const [index, swatch] of Array.from(ramp.children).entries()) {
      swatch.style.background = next;
      swatch.style.opacity = heatStops[index + 1][1];
    }
  }

  checkbox.addEventListener('change', () => setVisibility(checkbox.checked));
  toggle.addEventListener('click', () => setVisibility(!visible && panel.hidden));
  open.addEventListener('click', () => {
    if (!panel.hidden) {
      closePanel();
      return;
    }
    panel.hidden = false;
    open.setAttribute('aria-expanded', 'true');
    clearInspection();
    if (!choosePoint(map.getCenter())) render();
    if (map.getZoom() < 13) map.easeTo({zoom: 13});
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
    visible = true;
    save(visibilityKey, true);
    closePanel();
    inspectedId = id;
    const earned = onVisitsChange(visits);
    const announcement = earned.length ? ` · Stamp earned: ${earned.join(', ')}` : '';
    status.textContent = `${visitSummary(next)} · ${sessionOnly ? 'Saved for this tab' : 'Today’s outing logged'}${announcement}`;
    toggle.focus();
  });
  map.on('moveend', () => choosePoint(map.getCenter()));
  window.addEventListener('storage', (event) => {
    if ([visitsKey, legacyVisitsKey, null].includes(event.key) && !sessionOnly) {
      visits = readVisits();
      onVisitsChange(visits);
      if (inspectedId) status.textContent = visits[inspectedId] ? visitSummary(visits[inspectedId]) : '';
      render();
    }
    if (event.key === visibilityKey) {
      visible = readStorage(visibilityKey, false) === true;
      if (visible) render();
      else closePanel();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !panel.hidden) render();
  });

  open.disabled = false;
  toggle.disabled = false;
  checkbox.disabled = false;
  setHeatColor(color);
  render();
  onVisitsChange(visits);
  return {
    pick: choosePoint,
    inspect(point) {
      if (!visible || !panel.hidden) return;
      const feature = map.queryRenderedFeatures(point, {layers: ['territory-fill']})[0];
      const id = feature?.properties.id;
      if (!visits[id]) {
        clearInspection();
        return;
      }
      inspectedId = id;
      status.textContent = visitSummary(visits[id]);
    },
    refresh() {
      clearInspection();
      render();
    },
    selecting() { return !panel.hidden; },
    setLoading(loading) {
      open.disabled = loading;
      toggle.disabled = loading;
      checkbox.disabled = loading;
      if (loading) closePanel();
    },
    setColor(next) {
      setHeatColor(next);
      map.setPaintProperty('territory-fill', 'fill-color', next);
      for (const [state] of outlines) map.setPaintProperty(`territory-${state}`, 'line-color', next);
      map.setPaintProperty('territory-selected', 'line-color', next);
    },
  };
}
