import {arteries, categories, highways, layers, makeIcon, minorStreets, styles, trails} from './styles.js';

const region = [[-122.555, 37.684], [-122.320, 37.861]];
const center = [-122.447, 37.783];
const byId = (id) => document.getElementById(id);
const search = byId('search');
const results = byId('search-results');
const status = byId('map-status');
const mapArea = document.querySelector('.map-area');
const startZoom = () => mapArea.clientWidth < 590 ? 11.75 : 12.35;
const picker = document.querySelector('.style-picker');
const pointLayers = ['places-essential', 'places-discovery'];
const sourceNames = ['land', 'water', 'parks', 'roads', 'neighborhoods', 'places'];

let map;
let popup;
let places = [];
let mode = 'quiet';
let searchMatches = [];
let ready = false;

async function loadData(layer) {
  const response = await fetch(new URL(`data/${layer}.geojson.gz`, document.baseURI));
  if (!response.ok) throw new Error(`Map layer ${layer} returned ${response.status}`);
  const bytes = await response.arrayBuffer();
  const signature = new Uint8Array(bytes, 0, 2);
  if (signature[0] !== 31 || signature[1] !== 139) {
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function setMode(next) {
  mode = next;
  const s = styles[mode];
  mapArea.dataset.style = mode;
  byId('mode-label').textContent = `${s.label} map`;
  const entries = mode === 'field'
    ? [['Parks and open space', s.park, true], ['Paths', s.trail]]
    : [['Main roads', mode === 'night' ? s.highway : s.casing], ['Parks', s.park, true]];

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

function drawPreviews(data) {
  const bounds = [-122.515, 37.766, -122.393, 37.815];
  const [west, south, east, north] = bounds;
  const visible = (path) => path.some(([lon, lat]) => lon >= west && lon <= east
    && lat >= south && lat <= north);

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
    for (const [id, fill] of [['land', s.land], ['water', s.water], ['parks', s.park]]) {
      ctx.fillStyle = fill;
      for (const {geometry} of data[id].features) {
        const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
        for (const polygon of polygons) {
          ctx.beginPath();
          for (const ring of polygon) {
            trace(ring);
            ctx.closePath();
          }
          ctx.fill('evenodd');
        }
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
      for (const {geometry, properties} of data.roads.features) {
        if (!kinds.includes(properties.kind)) continue;
        const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
        for (const line of lines) {
          if (visible(line)) trace(line);
        }
      }
      ctx.stroke();
    }
  }
}

async function start() {
  setMode(mode);
  picker.addEventListener('change', (event) => setMode(event.target.value));

  const loaded = await Promise.all(sourceNames.map(async (id) => [id, await loadData(id)]));
  const data = Object.fromEntries(loaded);
  places = data.places.features.map((feature) => ({
    ...feature,
    searchName: normalize(feature.properties.name),
    searchCategory: normalize(categories[feature.properties.kind]),
  }));

  map = new maplibregl.Map({
    container: 'map', center, zoom: startZoom(), minZoom: 11.3, maxZoom: 18,
    maxBounds: region, renderWorldCopies: false, attributionControl: false,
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
      const hits = map.queryRenderedFeatures(event.point, {layers: pointLayers});
      if (hits[0]) showPlace(hits[0]);
    });
    map.on('mousemove', (event) => {
      const hits = map.queryRenderedFeatures(event.point, {layers: pointLayers});
      map.getCanvas().style.cursor = hits.length ? 'pointer' : '';
    });
    ready = true;
    search.disabled = false;
    status.hidden = true;
    requestAnimationFrame(() => drawPreviews(data));
  });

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
  byId('reset').addEventListener('click', () => map.easeTo({center, zoom: startZoom()}));
}

start().catch((error) => {
  status.textContent = 'The map could not load. Try refreshing or opening it in a modern browser.';
  console.error(error);
});
