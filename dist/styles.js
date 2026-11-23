export const styles = {
  quiet: {
    label: 'Quiet', caption: 'Just the essentials', water: '#c3dde4', land: '#f3f1e7', park: '#cbdcbd',
    parkLine: '#b3c9a8', minor: '#ffffff', major: '#fffdfa', casing: '#c4beab',
    highway: '#e8d9af', trail: '#7e9b78', ink: '#334b45', halo: '#f5f4eb',
    parkInk: '#3d634b', dot: '#466e60', dotInk: '#fffdfa', font: 'Noto Sans Regular',
    essentials: ['hospital', 'transit'], discovery: ['library', 'recreation', 'landmark'],
    named: [], minorZoom: 12, trailZoom: 14.2, placeZoom: 11.7, discoveryZoom: 14.7,
    roadLabelZoom: 13.7, neighborhoodZoom: 11.7, parkLabelZoom: 11.7,
  },
  night: {
    label: 'Night Drive', caption: 'Neon night', water: '#0d1935', land: '#192a3b', park: '#234449',
    parkLine: '#315957', minor: '#40536a', major: '#8c9deb', casing: '#4a4180',
    highway: '#f8a7df', trail: '#4d8c84', ink: '#e7e6ff', halo: '#18263a',
    parkInk: '#83c5a9', dot: '#23324c', dotInk: '#b5c3ff', font: 'Noto Sans Bold',
    essentials: ['transit', 'landmark', 'hospital'], discovery: ['cafe'],
    named: ['transit', 'landmark'], minorZoom: 12.1, trailZoom: 15.1,
    placeZoom: 12.1, discoveryZoom: 15.6, roadLabelZoom: 12.7,
    neighborhoodZoom: 11.6, parkLabelZoom: 13.2,
  },
  field: {
    label: 'Field Guide', caption: 'Red Dead Redemption II–inspired', water: '#a9b3a1', land: '#efdab0', park: '#c5bd81',
    parkLine: '#9e9b61', minor: '#d8be92', major: '#bb956d', casing: '#ac815c',
    highway: '#bc8f63', trail: '#855734', ink: '#624829', halo: '#efdab1',
    parkInk: '#524f26', dot: '#78482e', dotInk: '#fff0c9', font: 'Noto Sans Bold',
    essentials: ['viewpoint', 'recreation', 'landmark'], discovery: ['hospital', 'library'],
    named: ['viewpoint', 'landmark'], minorZoom: 13.2, trailZoom: 11.8,
    placeZoom: 12.8, discoveryZoom: 14.7, roadLabelZoom: 14.5,
    neighborhoodZoom: 12.1, parkLabelZoom: 11.6,
  },
  coastal: {
    label: 'Coastal', caption: 'GTA 6–inspired', water: '#64a8ba', land: '#78998b',
    urban: '#a0a8b0', park: '#507b68', parkLine: '#688f7b',
    minor: '#d0d7d7', major: '#edf0e9', casing: '#8d9d98', highway: '#f1e4b7',
    trail: '#d9d4be', ink: '#fffef6', halo: '#3a595c', parkInk: '#f1f2e5',
    dot: '#416876', dotInk: '#f9f5e6', font: 'Noto Sans Bold',
    essentials: ['transit', 'viewpoint'], discovery: ['landmark', 'recreation'],
    named: [], minorZoom: 11.65, trailZoom: 14.5, placeZoom: 13, discoveryZoom: 15,
    roadLabelZoom: 14.4, neighborhoodZoom: 12.25, parkLabelZoom: 12.9,
  },
  lofi: {
    label: 'Lo-fi', caption: 'Soft color and quiet streets', water: '#b1badb', land: '#e7dce8',
    park: '#b5c7bb', parkLine: '#a2b5ab', minor: '#f6edf1', major: '#f4e3df',
    casing: '#baa7c4', highway: '#dfabc1', trail: '#8b788f', ink: '#554360',
    halo: '#ece0ea', parkInk: '#445d55', dot: '#745f81', dotInk: '#fff0f7',
    font: 'Noto Sans Regular', essentials: ['cafe', 'library'], discovery: ['recreation', 'transit'],
    named: ['cafe'], minorZoom: 12.1, trailZoom: 13.3, placeZoom: 13.55,
    discoveryZoom: 15, roadLabelZoom: 14.7, neighborhoodZoom: 12.15, parkLabelZoom: 12.25,
  },
  paper: {
    label: 'Paper', caption: 'Ink on warm stock', water: '#d8e1e3', land: '#f1ead8',
    park: '#d5decd', parkLine: '#788c79', minor: '#b5a993', major: '#f9f4e6',
    casing: '#6a665d', highway: '#c79f63', trail: '#59504a', ink: '#302d29',
    halo: '#f3ead7', parkInk: '#3f5649', dot: '#3c3830', dotInk: '#fbf2dd',
    font: 'Noto Sans Regular', essentials: ['landmark', 'library'],
    discovery: ['hospital', 'transit'], named: ['landmark'], minorZoom: 12.3,
    trailZoom: 13.1, placeZoom: 13.25, discoveryZoom: 15.25, roadLabelZoom: 13.15,
    neighborhoodZoom: 11.8, parkLabelZoom: 12,
  },
};

export const categories = {
  hospital: 'Hospital', transit: 'Transit', library: 'Library', recreation: 'Playground',
  landmark: 'Landmark or museum', viewpoint: 'Viewpoint or beach', cafe: 'Café',
};
export const highways = ['motorway', 'trunk'];
export const arteries = ['primary', 'secondary', 'tertiary'];
export const minorStreets = ['residential', 'unclassified', 'living_street', 'pedestrian'];
export const trails = ['footway', 'path', 'cycleway', 'steps', 'track'];

const name = ['get', 'name'];
const kind = ['get', 'kind'];
const hasName = ['has', 'name'];
const inKinds = (kinds) => kinds.length ? ['in', kind, ['literal', kinds]] : ['==', kind, ''];
const width = (low, high) => ['interpolate', ['linear'], ['zoom'], 11, low, 17, high];

function line(id, classes, color, lineWidth, minzoom, dash) {
  return {id, type: 'line', source: 'roads', minzoom, filter: inKinds(classes),
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': color, 'line-width': lineWidth, ...(dash ? {'line-dasharray': dash} : {})}};
}

function area(id, color) {
  return {id, type: 'fill', source: id, paint: {'fill-color': color}};
}

function labels(id, source, style, options) {
  const {minzoom, size, filter = hasName, placement = 'point', color = style.ink,
    spacing = 0, transform = 'none', anchor = 'center', offset = [0, 0]} = options;
  return {
    id, source, type: 'symbol', minzoom, filter, layout: {
      'symbol-placement': placement, 'symbol-spacing': 310, 'text-field': name,
      'text-font': [style.font], 'text-size': size, 'text-letter-spacing': spacing,
      'text-transform': transform, 'text-anchor': anchor, 'text-offset': offset,
      'text-max-width': 11, 'text-padding': 4,
    },
    paint: {'text-color': color, 'text-halo-color': style.halo, 'text-halo-width': 1.2},
  };
}

function icons(id, mode, minzoom, group) {
  return {
    id, type: 'symbol', source: 'places', minzoom, filter: inKinds(group),
    layout: {
      'icon-image': ['concat', mode, '-', kind],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 12, .72, 16, 1.04],
      'icon-padding': mode === 'quiet' ? 13 : 8,
      'symbol-sort-key': ['-', 1, ['get', 'confidence']],
    },
  };
}

export function layers(mode) {
  const s = styles[mode];
  const detailedParks = mode === 'field' || mode === 'paper';
  return [
    {id: 'background', type: 'background', paint: {'background-color': s.water}},
    area('land', s.land),
    {...area('urban', s.urban ?? s.land),
      paint: {'fill-color': s.urban ?? s.land, 'fill-opacity': s.urban ? .8 : 0}},
    area('water', s.water),
    {id: 'depth', type: 'fill', source: 'depth', layout: {'fill-sort-key': ['get', 'depth']},
      paint: {'fill-color': ['interpolate', ['linear'], ['get', 'depth'],
        0, '#5ca4b6', 10, '#4d97ad', 20, '#428ba5', 50, '#367b96', 200, '#2c6b87'],
        'fill-opacity': mode === 'coastal' ? 1 : 0}},
    area('parks', s.park),
    {id: 'park-outline', type: 'line', source: 'parks',
      paint: {'line-color': s.parkLine, 'line-width': detailedParks ? .85 : .4}},
    line('minor', minorStreets, s.minor, width(mode === 'paper' ? .75 : .52, mode === 'paper' ? 2.8 : 5), s.minorZoom),
    line('artery-casing', arteries, s.casing, width(1.15, 8), 11),
    line('artery-inner', arteries, s.major, width(.68, 6.4), 11),
    line('highway-casing', highways, s.casing, width(2, 11), 10),
    line('highway-inner', highways, s.highway, width(1.1, 8.2), 10),
    line('trail', ['path', 'track', 'steps'], s.trail, width(.85, 2.5), s.trailZoom, [2.1, 1.6]),
    line('footway', ['footway', 'cycleway'], s.trail, width(.55, 2), Math.max(s.trailZoom, 14), [2.1, 1.6]),
    labels('city-names', 'neighborhoods', s,
      {minzoom: 10, size: 18, spacing: .09, transform: 'uppercase', filter: ['==', kind, 'locality']}),
    labels('neighborhood-names', 'neighborhoods', s,
      {minzoom: s.neighborhoodZoom, size: mode === 'night' || mode === 'coastal' ? 13 : 11,
        spacing: .09, transform: 'uppercase', filter: ['==', kind, 'neighborhood']}),
    labels('park-names', 'parks', s,
      {minzoom: s.parkLabelZoom, size: detailedParks ? 13 : 11, color: s.parkInk,
        filter: ['all', hasName, inKinds(['park', 'nature_reserve', 'recreation_ground', 'golf_course']),
          ['>=', ['get', 'area'], detailedParks ? .000002 : .000006]]}),
    labels('street-names', 'roads', s,
      {minzoom: s.roadLabelZoom, size: 10.5, placement: 'line',
        filter: ['all', hasName, inKinds(arteries)]}),
    icons('places-essential', mode, s.placeZoom, s.essentials),
    icons('places-discovery', mode, s.discoveryZoom, s.discovery),
    labels('place-names', 'places', s,
      {minzoom: ['night', 'lofi', 'paper'].includes(mode) ? 15 : 14.1, size: 10,
        filter: inKinds(s.named), anchor: 'top', offset: [0, 1.3]}),
  ];
}

export function makeIcon(mode, category) {
  const style = styles[mode];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 44;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  if (mode === 'field') {
    ctx.moveTo(22, 1); ctx.lineTo(43, 22); ctx.lineTo(22, 43); ctx.lineTo(1, 22); ctx.closePath();
  } else if (mode === 'paper') {
    ctx.roundRect(4, 4, 36, 36, 4);
  } else {
    ctx.arc(22, 22, 19, 0, 2 * Math.PI);
  }
  ctx.fillStyle = style.dot;
  ctx.fill();
  ctx.strokeStyle = style.halo;
  ctx.lineWidth = 2;
  ctx.stroke();

  const paths = {
    hospital: 'M22 13v18m-9-9h18',
    transit: 'M15 13h14v15H15zm3 16-3 4m11-4 3 4M15 22h14',
    library: 'M22 30V17m0 1q-6-4-11-2v12q6-2 11 2 5-4 11-2V16q-5-2-11 2',
    recreation: 'M12 28h20m-16-1 3-12h6l3 12m-10-7h8',
    landmark: 'M12 19l10-6 10 6zM15 29v-7m7 7v-7m7 7v-7m-17 9h20',
    viewpoint: 'M11 28l8-13 5 8 3-5 6 10z',
    cafe: 'M13 16h15v11q-7 6-15 0zm15 3h5q1 6-5 6m-16 7h19',
  };
  const path = new Path2D(paths[category]);
  ctx.strokeStyle = style.dotInk;
  ctx.lineWidth = category === 'hospital' ? 3.5 : 2.35;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.stroke(path);
  return ctx.getImageData(0, 0, 44, 44);
}
