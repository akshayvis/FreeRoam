import {arteries, categories, highways, layers, minorStreets, styleFor, styles, trails} from './styles.js?v=outings';
import {drawAreaTitle, drawIcon, featureName, geography, placeIconKeys} from './icons.js?v=sf-pilot';
import {mountAchievements, tierColors} from './achievements.js?v=stamp-medals';
import {mountOutings} from './outings.js?v=stamp-medals';

const byId = (id) => document.getElementById(id);
const search = byId('search');
const results = byId('search-results');
const status = byId('map-status');
const mapArea = document.querySelector('.map-area');
const city = byId('city');
const startZoom = (region) => region.zoom[mapArea.clientWidth < 590 ? 0 : 1];

function overviewOptions(region) {
  return {padding: {top: 72, bottom: 54, left: 26, right: 26}, maxZoom: startZoom(region)};
}

function cityCamera(region) {
  const overview = region.overview && map.cameraForBounds(region.overview, overviewOptions(region));
  return overview || {center: region.center, zoom: startZoom(region)};
}
const picker = document.querySelector('.style-picker');
const styleDialog = byId('map-styles');
const localShortcut = byId('style-local');
const gtaShortcut = byId('style-coastal');
const outingsPanel = byId('outings-panel');
const outingsToggle = byId('toggle-outings');
const modeStorageKey = 'freeroam-map-style';
const pointLayers = ['places-essential', 'places-discovery'];
const sourceNames = ['land', 'water', 'urban', 'roads', 'parks', 'neighborhoods', 'places', 'depth', 'districts'];

let map;
let popup;
let places = [];
let mode = readMode();
let searchMatches = [];
let ready = false;
let regions;
let activeRegion;
let pendingRegion;
let loadingRegion = false;
let achievements;
let outings;
let activeDistricts;
let activeStamp;
let activeSpot;
let refreshSpotPopup;
const exploredVisibilityKey = 'map-modes-territories-visible';
const exploredToggle = byId('toggle-explored');
const exploredCheckbox = byId('show-explored');
let exploredVisible = readExploredVisibility();
let localIconRegion;
const localPalette = () => regions?.[activeRegion]?.local;
const settings = document.querySelector('.map-settings');
const densityControls = byId('density');
const densityStorageKey = 'map-modes-detail-settings';
const densityPrefs = readDensityPreferences();

function readMode() {
  try {
    const stored = localStorage.getItem(modeStorageKey);
    if (Object.hasOwn(styles, stored)) return stored;
  } catch {
    // The map still works without browser storage.
  }
  return 'local';
}

function chooseMode(key) {
  try {
    localStorage.setItem(modeStorageKey, key);
  } catch {
    // The active style is still applied.
  }
  setMode(key);
}

function readDensityPreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(densityStorageKey) || '{}');
    return Object.fromEntries(Object.keys(styles)
      .filter((key) => ['minimal', 'detailed'].includes(stored?.[key]))
      .map((key) => [key, stored[key]]));
  } catch {
    return {};
  }
}

function mapDensity() {
  return densityPrefs[mode] ?? (mode === 'quiet' ? 'minimal' : 'detailed');
}

function saveDensity(value) {
  densityPrefs[mode] = value;
  try {
    localStorage.setItem(densityStorageKey, JSON.stringify(densityPrefs));
  } catch {
    // The active view still works when storage is disabled.
  }
  setMode(mode);
}

function showMapKey() {
  const dialog = byId('map-key');
  const keyGroups = byId('key-groups');
  const style = styleFor(mode, localPalette());
  byId('key-style').textContent = mode === 'local' ? `Local · ${style.caption}` : style.label;
  const groups = [
    ['Places', [['places', placeIconKeys]]],
    ['Parks and open space', [['parks', Object.keys(geography.parks)]]],
    ['Roads and paths', [['roads', Object.keys(geography.roads)]]],
    ['Developed land', [['urban', Object.keys(geography.urban)]]],
    ['Neighborhoods and cities', [['neighborhoods', Object.keys(geography.neighborhoods)]]],
    ['Area boundaries', [['districts', Object.keys(geography.districts)]]],
    ['Land and water', ['land', 'water', 'depth'].map((key) => [key, [key]])],
  ];
  keyGroups.replaceChildren(...groups.map(([title, sections], index) => {
    const section = document.createElement('details');
    section.className = 'key-group';
    section.open = index === 0;
    const heading = document.createElement('summary');
    heading.textContent = title;
    const list = document.createElement('ul');
    for (const [group, keys] of sections) {
      for (const key of [...keys].sort((a, b) => featureName(a).localeCompare(featureName(b)))) {
        const item = document.createElement('li');
        const icon = drawIcon(mode, key, style, group);
        icon.setAttribute('aria-hidden', 'true');
        item.append(icon, key === 'depth' ? 'Water depth' : featureName(key));
        list.append(item);
      }
    }
    section.append(heading, list);
    return section;
  }));
  dialog.showModal();
  dialog.scrollTop = 0;
}

async function loadCompressedJson(path, signal) {
  const response = await fetch(new URL(path, document.baseURI), {signal});
  if (!response.ok) throw new Error(`Map data request returned ${response.status}`);
  const bytes = await response.arrayBuffer();
  const signature = new Uint8Array(bytes, 0, 2);
  if (signature[0] !== 31 || signature[1] !== 139) {
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function loadData(region, layer, signal) {
  const folder = region === 'sf' ? '' : `${region}/`;
  return loadCompressedJson(`data/${folder}${layer}.geojson.gz${layer === 'places' ? '?v=sf-pilot' : ''}`, signal);
}

async function loadRegion(region, signal) {
  const data = {};
  for (let i = 0; i < sourceNames.length; i += 4) {
    const batch = sourceNames.slice(i, i + 4);
    await Promise.all(batch.map(async (id) => { data[id] = await loadData(region, id, signal); }));
  }
  data['area-titles'] = areaTitles(data.neighborhoods, region);
  return data;
}

function areaTitles(neighborhoods, regionId) {
  const region = regions[regionId];
  const localities = new Map(neighborhoods.features
    .filter((feature) => feature.properties.kind === 'locality')
    .map((feature) => [feature.properties.name, feature.geometry.coordinates]));
  const features = [];
  const names = region.areaNames ?? [];
  names.forEach((name, order) => {
    const center = (order === 0 ? region.areaTitleCenter : undefined) ?? localities.get(name);
    if (center) {
      features.push({
        type: 'Feature',
        geometry: {type: 'Point', coordinates: center},
        properties: {name, order, sprite: `area-title-${regionId}-${order}`},
      });
    }
  });
  return {type: 'FeatureCollection', features};
}

function registerAreaTitles(collection) {
  for (const {properties: {name, sprite}} of collection.features) {
    if (map.hasImage(sprite)) continue;
    const canvas = drawAreaTitle(name);
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    map.addImage(sprite, pixels, {pixelRatio: 2});
  }
}

function updatePlaceIndex(data) {
  places = data.places.features.map((feature) => ({
    ...feature,
    searchName: normalize(feature.properties.name),
    searchCategory: normalize(`${categories[feature.properties.kind]} ${featureName(feature.properties.category ?? feature.properties.kind)}`),
  }));
}

function describeRegion(region) {
  const {name} = regions[region];
  city.value = region;
  document.title = `FreeRoam · ${name}`;
  achievements.setRegion(region);
  mapArea.setAttribute('aria-label', `Interactive map of ${name}`);
  const localOption = picker.querySelector('[data-preview="local"]').closest('.style-option');
  localOption.querySelector('small').textContent = styleFor('local', regions[region].local).caption;
  localShortcut.style.setProperty('--local-swatch', regions[region].local.accent);
}

function readExploredVisibility() {
  try {
    return localStorage.getItem(exploredVisibilityKey) === 'true';
  } catch {
    return false;
  }
}

function refreshExploredAreas() {
  if (!ready) return;
  const features = exploredVisible ? achievements.exploredAreas().flatMap(({stamp, tier}) =>
    stampOutlineFeatures(stamp).map(feature => ({...feature, properties: {tier}}))) : [];
  map.getSource('explored-areas').setData({type: 'FeatureCollection', features});
  exploredToggle.textContent = exploredVisible ? 'Hide explored areas' : 'Show explored areas';
  exploredCheckbox.checked = exploredVisible;
  byId('explored-key').hidden = !exploredVisible;
  byId('explored-empty').hidden = features.length > 0;
}

function stampOutlineFeatures(stamp) {
  if (stamp.geometry) return [{type: 'Feature', geometry: stamp.geometry, properties: {name: stamp.boundary}}];
  return activeDistricts.features.filter(feature => feature.properties.name === stamp.boundary);
}

function setExploredVisibility(visible) {
  exploredVisible = visible;
  try {
    localStorage.setItem(exploredVisibilityKey, String(visible));
  } catch {
    // The toggle stays available in this tab.
  }
  refreshExploredAreas();
}

function clearStampOutline() {
  activeStamp = undefined;
  activeSpot = undefined;
  popup?.remove();
  map.getSource('stamp-outline').setData({type: 'FeatureCollection', features: []});
  map.getSource('stamp-spots').setData({type: 'FeatureCollection', features: []});
  byId('clear-stamp').hidden = true;
  outings.setActive();
}

async function viewStampOnMap(regionId, stamp, spot) {
  if (activeRegion !== regionId) await switchRegion(regionId);
  if (activeRegion !== regionId || loadingRegion) throw new Error('Stamp city unavailable');
  return showOutingOnMap(stamp, spot);
}

function showOutingOnMap(stamp, spot) {
  popup?.remove();
  activeStamp = stamp;
  activeSpot = spot;
  const features = stampOutlineFeatures(stamp);
  map.getSource('stamp-outline').setData({type: 'FeatureCollection', features});
  outings.setActive(stamp, spot);
  renderStampSpots();
  byId('clear-stamp').hidden = false;
  map.resize();
  if (spot) {
    map.easeTo({center: spot.point, zoom: 16, duration: 450});
    return showStampSpot(spot);
  }
  const [west, south, east, north] = stamp.bounds;
  map.fitBounds([[west, south], [east, north]], {
    padding: {top: 64, right: 42, bottom: 64, left: 42}, maxZoom: 15, duration: 450,
  });
}

function renderStampSpots() {
  const features = activeStamp.spots.map(spot => ({
    type: 'Feature',
    geometry: {type: 'Point', coordinates: spot.point},
    properties: {id: spot.id, visited: achievements.visited(activeStamp, spot), selected: activeSpot?.id === spot.id},
  }));
  map.getSource('stamp-spots').setData({type: 'FeatureCollection', features});
}

function showStampSpot(spot) {
  const stamp = activeStamp;
  popup?.remove();
  activeSpot = spot;
  outings.selectSpot(spot);
  renderStampSpots();
  const content = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = spot.name;
  title.tabIndex = -1;
  const detail = document.createElement('p');
  detail.textContent = `${stamp.name} · ${spot.kind}`;
  const visit = document.createElement('button');
  visit.type = 'button';
  visit.className = 'stamp-locate';
  refreshSpotPopup = () => {
    visit.disabled = achievements.visited(stamp, spot);
    visit.textContent = visit.disabled ? 'Visited' : 'Log visit';
  };
  refreshSpotPopup();
  visit.addEventListener('click', () => {
    detail.textContent = achievements.logVisit(stamp, spot);
  });
  content.append(title, detail, visit);
  popup = new maplibregl.Popup({offset: 12}).setLngLat(spot.point).setDOMContent(content).addTo(map);
  popup.on('close', () => {
    refreshSpotPopup = undefined;
    if (stamp !== activeStamp || activeSpot !== spot) return;
    activeSpot = undefined;
    outings.selectSpot();
    renderStampSpots();
  });
  return title;
}

async function switchRegion(next) {
  pendingRegion?.abort();
  if (next === activeRegion) {
    pendingRegion = undefined;
    loadingRegion = false;
    status.hidden = true;
    search.disabled = false;
    outings.setAvailable(true);
    return;
  }

  const request = new AbortController();
  pendingRegion = request;
  loadingRegion = true;
  search.disabled = true;
  outings.setAvailable(false);
  status.textContent = `Loading ${regions[next].name}…`;
  status.hidden = false;
  results.hidden = true;

  try {
    const data = await loadRegion(next, request.signal);
    if (request.signal.aborted) return;
    const region = regions[next];
    popup?.remove();
    search.value = '';
    updatePlaceIndex(data);
    registerAreaTitles(data['area-titles']);
    for (const [id, features] of Object.entries(data)) map.getSource(id).setData(features);
    activeDistricts = data.districts;
    clearStampOutline();
    map.setMaxBounds(null);
    map.setMinZoom(region.minZoom ?? 11.3);
    map.jumpTo(cityCamera(region));
    map.setMaxBounds(region.bounds);
    activeRegion = next;
    describeRegion(next);
    if (mode === 'local') setMode(mode);
    const url = new URL(location.href);
    if (next === 'sf') url.searchParams.delete('city');
    else url.searchParams.set('city', next);
    history.replaceState(null, '', url);
    status.hidden = true;
    requestAnimationFrame(() => {
      if (activeRegion === next) drawPreviews(data, region.preview);
    });
  } catch (error) {
    if (request.signal.aborted) return;
    city.value = activeRegion;
    status.textContent = 'This city couldn’t load. Select it again to retry.';
    console.error(error);
  } finally {
    if (!request.signal.aborted) {
      pendingRegion = undefined;
      loadingRegion = false;
      search.disabled = false;
      outings.setAvailable(true);
    }
  }
}

function buildStylePicker() {
  for (const [key, style] of Object.entries(styles)) {
    const option = document.createElement('label');
    option.className = 'style-option';
    const control = document.createElement('input');
    control.type = 'radio';
    control.name = 'style';
    control.value = key;
    control.checked = key === mode;
    const preview = document.createElement('canvas');
    preview.width = 180;
    preview.height = 110;
    preview.dataset.preview = key;
    preview.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span');
    copy.className = 'style-copy';
    const name = document.createElement('strong');
    name.textContent = style.label;
    const caption = document.createElement('small');
    caption.textContent = style.caption;
    copy.append(name, caption);
    const check = document.createElement('span');
    check.className = 'check';
    check.setAttribute('aria-hidden', 'true');
    option.append(control, preview, copy, check);
    picker.append(option);
  }
}

function addPaperGrain() {
  const texture = document.createElement('canvas');
  texture.width = texture.height = 112;
  const ctx = texture.getContext('2d');
  const grain = ctx.createImageData(texture.width, texture.height);
  for (let i = 0; i < grain.data.length; i += 4) {
    const tone = Math.floor(Math.random() * 256);
    grain.data.set([tone, tone, tone, tone < 115 ? 120 : 25], i);
  }
  ctx.putImageData(grain, 0, 0);
  mapArea.style.setProperty('--map-grain', `url(${texture.toDataURL()})`);
}

function registerIconSet(key, style) {
  for (const [group, keys] of [['places', placeIconKeys], ['parks', Object.keys(geography.parks)]]) {
    for (const symbol of keys) {
      const id = `${key}-${group}-${symbol}`;
      const canvas = drawIcon(key, symbol, style, group);
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      if (map.hasImage(id)) map.updateImage(id, pixels);
      else map.addImage(id, pixels, {pixelRatio: 2});
    }
  }
}

function refreshLocalIcons(style) {
  if (localIconRegion === activeRegion) return;
  registerIconSet('local', style);
  localIconRegion = activeRegion;
}

function setMode(next) {
  mode = next;
  const s = styleFor(mode, localPalette());
  mapArea.dataset.style = mode;
  mapArea.style.backgroundColor = s.water;
  byId('mode-label').textContent = mode === 'local' ? `Local · ${s.caption}` : `${s.label} map`;
  localShortcut.setAttribute('aria-pressed', String(mode === 'local'));
  gtaShortcut.setAttribute('aria-pressed', String(mode === 'coastal'));
  gtaShortcut.querySelector('span').textContent = mode === 'coastal' ? 'GTA 6' : 'Try GTA 6';
  picker.querySelector(`input[value="${mode}"]`).checked = true;
  byId('density-style').textContent = s.label;
  const detail = mapDensity();
  for (const choice of densityControls.querySelectorAll('input')) {
    choice.checked = choice.value === detail;
  }
  const entries = mode === 'field'
    ? [['Parks and open space', s.park, true], ['Paths', s.trail]]
    : [['Main roads', ['local', 'night', 'coastal', 'lofi', 'sanandreas', 'spider'].includes(mode) ? s.highway : s.casing],
      mode === 'spider' ? ['Districts', '#8d6db1', true] : ['Parks', s.park, true]];

  byId('map-legend').replaceChildren(...entries.map(([name, color, area]) => {
    const item = document.createElement('span');
    const mark = document.createElement('i');
    mark.style.setProperty('--swatch', color);
    if (area) mark.className = 'area';
    item.append(mark, name);
    return item;
  }));
  if (!ready) return;

  if (mode === 'local') refreshLocalIcons(s);
  const accent = s.outing ?? s.dot;
  const edge = s.outing ? s.ink : '#fffaf0';
  map.setPaintProperty('stamp-halo', 'line-color', edge);
  map.setPaintProperty('stamp-outline', 'line-color', accent);
  map.setPaintProperty('stamp-spots', 'circle-stroke-color', edge);
  map.setPaintProperty('stamp-spots', 'circle-color', ['case', ['get', 'visited'], '#238260', accent]);
  for (const layer of layers(mode, detail, localPalette())) {
    const {id, minzoom, filter, paint, layout} = layer;
    if (minzoom !== undefined) map.setLayerZoomRange(id, minzoom, 24);
    if (filter) map.setFilter(id, filter);
    for (const [property, value] of Object.entries(paint ?? {})) {
      map.setPaintProperty(id, property, value);
    }
    for (const [property, value] of Object.entries(layout ?? {})) {
      map.setLayoutProperty(id, property, value);
    }
  }
}

function showPlace(feature, position = feature.geometry.coordinates) {
  popup?.remove();
  const content = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = feature.properties.name;
  const details = document.createElement('p');
  details.textContent = featureName(feature.properties.category ?? feature.properties.kind);
  content.append(title, details);
  popup = new maplibregl.Popup({offset: 10, focusAfterOpen: false})
    .setLngLat(position)
    .setDOMContent(content)
    .addTo(map);
}

function selectSearchResult(feature) {
  search.value = feature.properties.name;
  results.hidden = true;
  map.easeTo({center: feature.geometry.coordinates, zoom: Math.max(14.7, map.getZoom())});
  showPlace(feature);
}

function normalize(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();
}

function updateSearch() {
  const query = normalize(search.value);
  searchMatches = [];
  if (query.length < 2) {
    results.hidden = true;
    return;
  }
  searchMatches = places
    .map((place) => ({place, index: place.searchName.indexOf(query)}))
    .filter(({place, index}) => index >= 0 || place.searchCategory.includes(query))
    .sort((a, b) => (a.index < 0 ? Infinity : a.index) - (b.index < 0 ? Infinity : b.index)
      || b.place.properties.confidence - a.place.properties.confidence
      || a.place.properties.name.localeCompare(b.place.properties.name))
    .slice(0, 7)
    .map(({place}) => place);
  const items = searchMatches.map((place) => {
    const button = document.createElement('button');
    button.type = 'button';
    const label = document.createElement('span');
    label.textContent = place.properties.name;
    const category = document.createElement('small');
    category.textContent = featureName(place.properties.category ?? place.properties.kind);
    button.append(label, category);
    button.addEventListener('click', () => selectSearchResult(place));
    return button;
  });
  if (!items.length) {
    const empty = document.createElement('p');
    empty.textContent = 'No mapped places found.';
    items.push(empty);
  }
  results.replaceChildren(...items);
  results.hidden = false;
}

function drawPreviews(data, bounds) {
  const [west, south, east, north] = bounds;
  const visible = (path) => path.some(([lon, lat]) => lon >= west && lon <= east
    && lat >= south && lat <= north);
  const intersects = (ring) => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of ring) {
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    return minX <= east && maxX >= west && minY <= north && maxY >= south;
  };
  const areas = Object.fromEntries(['land', 'urban', 'districts', 'water', 'parks'].map((id) => [
    id, data[id].features.flatMap(({geometry}) => geometry.type === 'Polygon'
      ? [geometry.coordinates] : geometry.coordinates).filter(([outer]) => intersects(outer)),
  ]));
  const roads = {};
  for (const {geometry, properties} of data.roads.features) {
    const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
    for (const line of lines) {
      if (visible(line)) (roads[properties.kind] ??= []).push(line);
    }
  }

  for (const canvas of document.querySelectorAll('[data-preview]')) {
    const theme = canvas.dataset.preview;
    const s = styleFor(theme, localPalette());
    const ctx = canvas.getContext('2d');
    const project = ([x, y]) => [(x - west) / (east - west) * canvas.width,
      (north - y) / (north - south) * canvas.height];
    const trace = (line) => {
      ctx.moveTo(...project(line[0]));
      for (const point of line.slice(1)) ctx.lineTo(...project(point));
    };

    ctx.fillStyle = s.water;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const [id, fill] of [['land', s.land], ['urban', s.urban], ['districts', theme === 'spider' ? '#604786' : null],
      ['water', s.water], ['parks', s.park]]) {
      if (!fill) continue;
      ctx.fillStyle = fill;
      for (const polygon of areas[id]) {
        ctx.beginPath();
        for (const ring of polygon) {
          trace(ring);
          ctx.closePath();
        }
        ctx.fill('evenodd');
      }
    }
    const roadGroups = [
      [minorStreets, s.minor, .55], [arteries, theme === 'quiet' ? s.casing : s.major, .9],
      [highways, s.highway, 1.4],
    ];
    if (theme === 'field') roadGroups.push([trails, s.trail, .52]);
    for (const [kinds, color, weight] of roadGroups) {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.beginPath();
      for (const kind of kinds) {
        for (const line of roads[kind] ?? []) trace(line);
      }
      ctx.stroke();
    }
  }
}

async function start() {
  buildStylePicker();
  addPaperGrain();
  setMode(mode);
  picker.addEventListener('change', (event) => chooseMode(event.target.value));
  localShortcut.addEventListener('click', () => chooseMode('local'));
  gtaShortcut.addEventListener('click', () => chooseMode('coastal'));
  outingsToggle.addEventListener('click', () => {
    outingsPanel.hidden = !outingsPanel.hidden;
    outingsToggle.setAttribute('aria-expanded', String(!outingsPanel.hidden));
  });
  byId('open-styles').addEventListener('click', () => {
    styleDialog.showModal();
    picker.querySelector('input:checked')?.focus();
  });
  densityControls.addEventListener('change', (event) => saveDensity(event.target.value));
  byId('show-map-key').addEventListener('click', showMapKey);
  byId('map-key-button').addEventListener('click', showMapKey);
  document.addEventListener('pointerdown', (event) => {
    if (settings.open && !settings.contains(event.target) && !event.target.closest('#map-key')) {
      settings.open = false;
    }
  });
  settings.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && settings.open) {
      settings.open = false;
      settings.querySelector('summary').focus();
    }
  });

  const response = await fetch('data/regions.json?v=nyc-knicks');
  if (!response.ok) throw new Error('City index is unavailable');
  regions = await response.json();
  for (const [id, {name, optionLabel}] of Object.entries(regions)) {
    city.append(new Option(optionLabel ?? name, id));
  }
  const requested = new URLSearchParams(location.search).get('city');
  activeRegion = Object.hasOwn(regions, requested) ? requested : 'sf';
  achievements = mountAchievements({
    loadCatalog: () => loadCompressedJson('data/stamps.json.gz?v=nyc-park-stamps'),
    viewOnMap: viewStampOnMap,
    onProgressChange(update) {
      refreshExploredAreas();
      if (activeStamp) renderStampSpots();
      refreshSpotPopup?.();
      outings?.refresh(update);
    },
  });
  outings = mountOutings({achievements, viewOnMap: showOutingOnMap});
  const region = regions[activeRegion];
  describeRegion(activeRegion);
  status.textContent = `Loading ${region.name}…`;
  const data = await loadRegion(activeRegion);
  activeDistricts = data.districts;
  updatePlaceIndex(data);

  map = new maplibregl.Map({
    container: 'map', center: region.center, zoom: startZoom(region),
    ...(region.overview ? {bounds: region.overview, fitBoundsOptions: overviewOptions(region)} : {}),
    minZoom: region.minZoom ?? 11.3, maxZoom: 18,
    maxBounds: region.bounds, renderWorldCopies: false, attributionControl: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false,
    style: {
      version: 8, glyphs: new URL('fonts/{fontstack}/{range}.pbf', document.baseURI).href
        .replaceAll('%7B', '{').replaceAll('%7D', '}'),
      sources: Object.fromEntries(Object.keys(data).map((id) => [id, {
        type: 'geojson', data: data[id], maxzoom: 16, tolerance: id === 'roads' ? .6 : .35,
      }])),
      layers: [{id: 'background', type: 'background', paint: {'background-color': styleFor(mode, localPalette()).water}}],
    },
  });
  map.touchZoomRotate.disableRotation();

  map.once('load', () => {
    for (const [key, style] of Object.entries(styles)) {
      if (key !== 'local') registerIconSet(key, style);
    }
    if (mode === 'local') refreshLocalIcons(styleFor(mode, localPalette()));
    registerAreaTitles(data['area-titles']);
    map.removeLayer('background');
    for (const layer of layers(mode, mapDensity(), localPalette())) map.addLayer(layer);

    map.addSource('explored-areas', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    const tierColor = ['match', ['get', 'tier'], ...Object.entries(tierColors).flat(), '#238260'];
    map.addLayer({id: 'explored-fill', type: 'fill', source: 'explored-areas',
      paint: {'fill-color': tierColor, 'fill-opacity': .29}}, 'city-names');
    map.addLayer({id: 'explored-outline', type: 'line', source: 'explored-areas',
      paint: {'line-color': tierColor, 'line-width': 2, 'line-opacity': .95}}, 'city-names');
    map.addSource('stamp-outline', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addLayer({id: 'stamp-halo', type: 'line', source: 'stamp-outline',
      paint: {'line-color': '#fffaf0', 'line-width': 5}}, 'city-names');
    map.addLayer({id: 'stamp-outline', type: 'line', source: 'stamp-outline',
      paint: {'line-color': '#164a3b', 'line-width': 2.5}}, 'city-names');
    map.addSource('stamp-spots', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addLayer({id: 'stamp-spots', type: 'circle', source: 'stamp-spots',
      paint: {'circle-radius': ['case', ['get', 'selected'], 11, 8], 'circle-stroke-width': 2.5, 'circle-stroke-color': '#fffaf0',
        'circle-color': ['case', ['get', 'visited'], '#3c8267', '#703d92']}});
    byId('clear-stamp').addEventListener('click', () => {
      clearStampOutline();
      (outingsPanel.hidden ? outingsToggle : byId('browse-outings')).focus();
    });
    for (const item of document.querySelectorAll('[data-area-tier]')) {
      item.style.setProperty('--tier-color', tierColors[item.dataset.areaTier]);
    }
    exploredToggle.addEventListener('click', () => setExploredVisibility(!exploredVisible));
    exploredCheckbox.addEventListener('change', () => setExploredVisibility(exploredCheckbox.checked));
    window.addEventListener('storage', event => {
      if (event.key !== exploredVisibilityKey && event.key !== null) return;
      exploredVisible = readExploredVisibility();
      refreshExploredAreas();
    });
    exploredToggle.disabled = exploredCheckbox.disabled = false;
    byId('open-achievements').disabled = false;
    map.on('click', (event) => {
      if (loadingRegion) return;
      const stampSpot = activeStamp && map.queryRenderedFeatures(event.point, {layers: ['stamp-spots']})[0];
      const spot = stampSpot && activeStamp.spots.find(spot => spot.id === stampSpot.properties.id);
      if (spot) {
        showStampSpot(spot);
        return;
      }
      const hits = map.queryRenderedFeatures(event.point, {layers: pointLayers});
      if (hits[0]) {
        showPlace(hits[0]);
        return;
      }
      const park = mapDensity() === 'detailed' && map.queryRenderedFeatures(event.point, {layers: ['park-names']})[0];
      if (park) showPlace(park, event.lngLat);
    });
    map.on('mousemove', (event) => {
      const interactive = mapDensity() === 'detailed' ? [...pointLayers, 'park-names'] : [...pointLayers];
      if (activeStamp) interactive.push('stamp-spots');
      const hits = map.queryRenderedFeatures(event.point, {layers: interactive});
      map.getCanvas().style.cursor = !loadingRegion && hits.length ? 'pointer' : '';
    });
    ready = true;
    setMode(mode);
    outings.setAvailable(true);
    new ResizeObserver(() => map.resize()).observe(mapArea);
    refreshExploredAreas();
    search.disabled = false;
    city.disabled = false;
    status.hidden = true;
    requestAnimationFrame(() => {
      if (activeRegion === city.value) drawPreviews(data, region.preview);
    });
  });

  city.addEventListener('change', () => switchRegion(city.value));
  search.addEventListener('input', updateSearch);
  search.addEventListener('focus', updateSearch);
  document.querySelector('.search').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!results.hidden && searchMatches[0]) selectSearchResult(searchMatches[0]);
  });
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.search')) results.hidden = true;
  });
  document.querySelector('.search').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      results.hidden = true;
      search.focus();
    } else if (event.key === 'ArrowDown' && !results.hidden) {
      const buttons = [...results.querySelectorAll('button')];
      const index = buttons.indexOf(document.activeElement);
      buttons[(index + 1) % buttons.length]?.focus();
      event.preventDefault();
    } else if (event.key === 'ArrowUp' && !results.hidden) {
      const buttons = [...results.querySelectorAll('button')];
      const index = buttons.indexOf(document.activeElement);
      (index > 0 ? buttons[index - 1] : search)?.focus();
      event.preventDefault();
    }
  });

  byId('zoom-in').addEventListener('click', () => map.zoomIn());
  byId('zoom-out').addEventListener('click', () => map.zoomOut());
  byId('reset').addEventListener('click', () => {
    const region = regions[activeRegion];
    map.easeTo(cityCamera(region));
  });
}

start().catch((error) => {
  status.textContent = 'The map could not load. Try refreshing or opening it in a modern browser.';
  console.error(error);
});
