import {geography, placeIconKeys} from './icons.js';

export const styles = {
  quiet: {
    label: 'Quiet', caption: 'Just the essentials', water: '#c3dde4', land: '#f3f1e7', park: '#cbdcbd',
    parkLine: '#b3c9a8', minor: '#ffffff', major: '#fffdfa', casing: '#c4beab',
    highway: '#e8d9af', trail: '#7e9b78', ink: '#334b45', halo: '#f5f4eb',
    parkInk: '#3d634b', dot: '#466e60', dotInk: '#fffdfa', font: 'Noto Sans Regular',
    essentials: ['hospital', 'transit'], discovery: ['library', 'recreation', 'landmark'],
    minorZoom: 12, trailZoom: 14.2, placeZoom: 11.7, discoveryZoom: 14.7,
    roadLabelZoom: 13.7, neighborhoodZoom: 11.7, parkLabelZoom: 11.7,
  },
  night: {
    label: 'Night Drive', caption: 'Neon night', water: '#0d1935', land: '#192a3b', park: '#234449',
    parkLine: '#315957', minor: '#40536a', major: '#8c9deb', casing: '#4a4180',
    highway: '#f8a7df', trail: '#4d8c84', ink: '#e7e6ff', halo: '#18263a',
    parkInk: '#83c5a9', dot: '#23324c', dotInk: '#b5c3ff', font: 'Noto Sans Bold',
    essentials: ['transit', 'landmark', 'hospital'], discovery: ['cafe'],
    minorZoom: 12.1, trailZoom: 15.1,
    placeZoom: 12.1, discoveryZoom: 15.6, roadLabelZoom: 12.7,
    neighborhoodZoom: 11.6, parkLabelZoom: 13.2,
  },
  field: {
    label: 'Field Guide', caption: 'Red Dead Redemption II–inspired', water: '#a9b3a1', land: '#efdab0', park: '#c5bd81',
    parkLine: '#9e9b61', minor: '#d8be92', major: '#bb956d', casing: '#ac815c',
    highway: '#bc8f63', trail: '#855734', ink: '#624829', halo: '#efdab1',
    parkInk: '#524f26', dot: '#78482e', dotInk: '#fff0c9', font: 'Noto Sans Bold',
    essentials: ['viewpoint', 'recreation', 'landmark'], discovery: ['hospital', 'library'],
    minorZoom: 13.2, trailZoom: 11.8,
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
    minorZoom: 11.65, trailZoom: 14.5, placeZoom: 13, discoveryZoom: 15,
    roadLabelZoom: 14.4, neighborhoodZoom: 12.25, parkLabelZoom: 12.9,
  },
  lofi: {
    label: 'Lo-fi', caption: 'Soft color and quiet streets', water: '#b1badb', land: '#e7dce8',
    park: '#b5c7bb', parkLine: '#a2b5ab', minor: '#f6edf1', major: '#f4e3df',
    casing: '#baa7c4', highway: '#dfabc1', trail: '#8b788f', ink: '#554360',
    halo: '#ece0ea', parkInk: '#445d55', dot: '#745f81', dotInk: '#fff0f7',
    font: 'Noto Sans Regular', essentials: ['cafe', 'library'], discovery: ['recreation', 'transit'],
    minorZoom: 12.1, trailZoom: 13.3, placeZoom: 13.55,
    discoveryZoom: 15, roadLabelZoom: 14.7, neighborhoodZoom: 12.15, parkLabelZoom: 12.25,
  },
  paper: {
    label: 'Paper', caption: 'Ink on warm stock', water: '#d8e1e3', land: '#f1ead8',
    park: '#d5decd', parkLine: '#788c79', minor: '#b5a993', major: '#f9f4e6',
    casing: '#6a665d', highway: '#c79f63', trail: '#59504a', ink: '#302d29',
    halo: '#f3ead7', parkInk: '#3f5649', dot: '#3c3830', dotInk: '#fbf2dd',
    font: 'Noto Sans Regular', essentials: ['landmark', 'library'],
    discovery: ['hospital', 'transit'], minorZoom: 12.3,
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

const category = ['get', 'category'];
const categoryKey = ['case', ['in', category, ['literal', placeIconKeys]], category, kind];
const placeKinds = Object.keys(categories);

function icons(id, mode, minzoom, group, detailed, nameZoom) {
  const s = styles[mode];
  return {
    id, type: 'symbol', source: 'places', minzoom, filter: inKinds(group),
    layout: {
      'icon-image': ['concat', mode, '-places-', categoryKey],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 11, .76, 16, 1.06],
      'icon-padding': detailed ? 6 : 13,
      'symbol-sort-key': ['+', ['match', kind, 'hospital', 0, 'transit', 1, 'landmark', 2,
        'library', 3, 'viewpoint', 4, 'recreation', 5, 6], ['-', 1, ['get', 'confidence']]],
      'text-field': detailed ? ['step', ['zoom'], '', nameZoom, name] : '',
      'text-font': [s.font],
      'text-size': 10.5,
      'text-anchor': 'top',
      'text-offset': [0, 1.15],
      'text-max-width': 12,
      'text-padding': 3,
      'text-optional': true,
    },
    paint: {'text-color': s.ink, 'text-halo-color': s.halo, 'text-halo-width': 1.3},
  };
}

export function layers(mode, density) {
  const s = styles[mode];
  const detailed = density === 'detailed';
  const detailedParks = detailed || mode === 'field' || mode === 'paper';
  const parkLabels = labels('park-names', 'parks', s, {
    minzoom: detailed ? Math.min(s.parkLabelZoom, 11.8) : s.parkLabelZoom,
    size: detailedParks ? 12 : 11, color: s.parkInk,
    filter: ['all', hasName, inKinds(Object.keys(geography.parks)),
      ['>=', ['get', 'area'], detailedParks ? .000002 : .000006]],
  });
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
    line('minor', minorStreets, s.minor, width(mode === 'paper' ? .75 : .52, mode === 'paper' ? 2.8 : 5), detailed ? Math.min(s.minorZoom, 11.65) : s.minorZoom),
    line('artery-casing', arteries, s.casing, width(1.15, 8), 11),
    line('artery-inner', arteries, s.major, width(.68, 6.4), 11),
    line('highway-casing', highways, s.casing, width(2, 11), 10),
    line('highway-inner', highways, s.highway, width(1.1, 8.2), 10),
    line('trail', ['path', 'track', 'steps'], s.trail, width(.85, 2.5), detailed ? Math.min(s.trailZoom, 12.5) : s.trailZoom, [2.1, 1.6]),
    line('footway', ['footway', 'cycleway'], s.trail, width(.55, 2), detailed ? 13.75 : Math.max(s.trailZoom, 14), [2.1, 1.6]),
    labels('city-names', 'neighborhoods', s,
      {minzoom: 10, size: 18, spacing: .09, transform: 'uppercase', filter: ['==', kind, 'locality']}),
    labels('neighborhood-names', 'neighborhoods', s,
      {minzoom: detailed ? Math.min(s.neighborhoodZoom, 11.6) : s.neighborhoodZoom, size: mode === 'night' || mode === 'coastal' ? 13 : 11,
        spacing: .09, transform: 'uppercase', filter: ['==', kind, 'neighborhood']}),
    {
      ...parkLabels,
      layout: {
        ...parkLabels.layout,
        'icon-image': detailed
          ? ['step', ['zoom'], '', 13, ['concat', mode, '-parks-', kind]] : '',
        'icon-size': .76, 'icon-optional': true, 'text-optional': true,
        'text-anchor': detailed ? 'top' : 'center', 'text-offset': detailed ? [0, .92] : [0, 0],
      },
    },
    labels('street-names', 'roads', s,
      {minzoom: detailed ? Math.min(s.roadLabelZoom, 12.45) : s.roadLabelZoom, size: 10.5, placement: 'line',
        filter: ['all', hasName, inKinds(arteries)]}),
    labels('local-street-names', 'roads', s,
      {minzoom: detailed ? 15.15 : 24, size: 10, placement: 'line',
        filter: ['all', hasName, inKinds(minorStreets)]}),
    icons('places-essential', mode, detailed ? 11.6 : s.placeZoom,
      detailed ? placeKinds.filter((key) => key !== 'cafe') : s.essentials, detailed, 13.6),
    icons('places-discovery', mode, detailed ? 13.1 : s.discoveryZoom,
      detailed ? ['cafe'] : s.discovery, detailed, 14.6),
  ];
}
