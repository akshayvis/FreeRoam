import {arteries, categories, highways, layers, makeIcon, minorStreets, styles, trails} from './styles.js';

const byId = (id) => document.getElementById(id);
const search = byId('search');
const results = byId('search-results');
const status = byId('map-status');
const mapArea = document.querySelector('.map-area');
const city = byId('city');
const startZoom = (region) => region.zoom[mapArea.clientWidth < 590 ? 0 : 1];
const picker = document.querySelector('.style-picker');
const pointLayers = ['places-essential', 'places-discovery'];
const sourceNames = ['land', 'water', 'urban', 'roads', 'parks', 'neighborhoods', 'places', 'depth'];

let map;
let popup;
let places = [];
let mode = 'quiet';
let searchMatches = [];
let ready = false;
let regions;
let activeRegion;
let pendingRegion;
let loadingRegion = false;

async function loadData(region, layer, signal) {
  const folder = region === 'sf' ? '' : `${region}/`;
  const response = await fetch(new URL(`data/${folder}${layer}.geojson.gz`, document.baseURI), {signal});
  if (!response.ok) throw new Error(`Map layer ${layer} returned ${response.status}`);
  const bytes = await response.arrayBuffer();
  const signature = new Uint8Array(bytes, 0, 2);
  if (signature[0] !== 31 || signature[1] !== 139) {
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

async function loadRegion(region, signal) {
  const data = {};
  for (let i = 0; i < sourceNames.length; i += 4) {
    const batch = sourceNames.slice(i, i + 4);
    await Promise.all(batch.map(async (id) => { data[id] = await loadData(region, id, signal); }));
  }
  return data;
}

function updatePlaceIndex(data) {
  places = data.places.features.map((feature) => ({
    ...feature,
    searchName: normalize(feature.properties.name),
    searchCategory: normalize(categories[feature.properties.kind]),
  }));
}

function describeRegion(region) {
  const {name} = regions[region];
  city.value = region;
  document.title = `Map Modes · ${name}`;
  mapArea.setAttribute('aria-label', `Interactive map of ${name}`);
}

async function switchRegion(next) {
  pendingRegion?.abort();
  if (next === activeRegion) {
    pendingRegion = undefined;
    loadingRegion = false;
    status.hidden = true;
    search.disabled = false;
    return;
  }

  const request = new AbortController();
  pendingRegion = request;
  loadingRegion = true;
  search.disabled = true;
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
    for (const id of sourceNames) map.getSource(id).setData(data[id]);
    map.setMaxBounds(null);
    map.jumpTo({center: region.center, zoom: startZoom(region)});
    map.setMaxBounds(region.bounds);
    activeRegion = next;
    describeRegion(next);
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

function setMode(next) {
  mode = next;
  const s = styles[mode];
  mapArea.dataset.style = mode;
  byId('mode-label').textContent = `${s.label} map`;
  const entries = ['field', 'paper'].includes(mode)
    ? [['Parks and open space', s.park, true], ['Paths', s.trail]]
    : [['Main roads', ['night', 'coastal', 'lofi'].includes(mode) ? s.highway : s.casing], ['Parks', s.park, true]];

  byId('map-legend').replaceChildren(...entries.map(([name, color, area]) => {
    const item = document.createElement('span');
    const mark = document.createElement('i');
    mark.style.setProperty('--swatch', color);
    if (area) mark.className = 'area';
    item.append(mark, name);
    return item;
  }));
  if (!ready) return;

  for (const layer of layers(mode)) {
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

function showPlace(feature) {
  popup?.remove();
  const content = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = feature.properties.name;
  const details = document.createElement('p');
  details.textContent = categories[feature.properties.kind];
  content.append(title, details);
  popup = new maplibregl.Popup({offset: 10, focusAfterOpen: false})
    .setLngLat(feature.geometry.coordinates)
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
    category.textContent = categories[place.properties.kind];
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
  const areas = Object.fromEntries(['land', 'urban', 'water', 'parks'].map((id) => [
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
    const s = styles[theme];
    const ctx = canvas.getContext('2d');
    const project = ([x, y]) => [(x - west) / (east - west) * canvas.width,
      (north - y) / (north - south) * canvas.height];
    const trace = (line) => {
      ctx.moveTo(...project(line[0]));
      for (const point of line.slice(1)) ctx.lineTo(...project(point));
    };

    ctx.fillStyle = s.water;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const [id, fill] of [['land', s.land], ['urban', s.urban], ['water', s.water], ['parks', s.park]]) {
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
    if (['field', 'paper'].includes(theme)) roadGroups.push([trails, s.trail, .52]);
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
  picker.addEventListener('change', (event) => setMode(event.target.value));

  const response = await fetch('data/regions.json');
  if (!response.ok) throw new Error('City index is unavailable');
  regions = await response.json();
  for (const [id, {name}] of Object.entries(regions)) city.add(new Option(name, id));
  const requested = new URLSearchParams(location.search).get('city');
  activeRegion = Object.hasOwn(regions, requested) ? requested : 'sf';
  const region = regions[activeRegion];
  describeRegion(activeRegion);
  status.textContent = `Loading ${region.name}…`;
  const data = await loadRegion(activeRegion);
  updatePlaceIndex(data);

  map = new maplibregl.Map({
    container: 'map', center: region.center, zoom: startZoom(region), minZoom: 11.3, maxZoom: 18,
    maxBounds: region.bounds, renderWorldCopies: false, attributionControl: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false,
    style: {
      version: 8, glyphs: new URL('fonts/{fontstack}/{range}.pbf', document.baseURI).href
        .replaceAll('%7B', '{').replaceAll('%7D', '}'),
      sources: Object.fromEntries(sourceNames.map((id) => [id, {
        type: 'geojson', data: data[id], maxzoom: 16, tolerance: id === 'roads' ? .6 : .35,
      }])),
      layers: [{id: 'background', type: 'background', paint: {'background-color': styles[mode].water}}],
    },
  });
  map.touchZoomRotate.disableRotation();

  map.once('load', () => {
    for (const key of Object.keys(styles)) {
      for (const category of Object.keys(categories)) {
        map.addImage(`${key}-${category}`, makeIcon(key, category), {pixelRatio: 2});
      }
    }
    map.removeLayer('background');
    for (const layer of layers(mode)) map.addLayer(layer);

    map.on('click', (event) => {
      if (loadingRegion) return;
      const hits = map.queryRenderedFeatures(event.point, {layers: pointLayers});
      if (hits[0]) showPlace(hits[0]);
    });
    map.on('mousemove', (event) => {
      const hits = map.queryRenderedFeatures(event.point, {layers: pointLayers});
      map.getCanvas().style.cursor = hits.length ? 'pointer' : '';
    });
    ready = true;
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
    map.easeTo({center: region.center, zoom: startZoom(region)});
  });
}

start().catch((error) => {
  status.textContent = 'The map could not load. Try refreshing or opening it in a modern browser.';
  console.error(error);
});
