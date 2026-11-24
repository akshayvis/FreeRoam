// Original pictograms drawn in a shared 24-unit coordinate space.
const glyphs = {
  cafe: 'M6 9h10v5q-5 4-10 0zM16 10h3v3h-3M5 18h13',
  coffee_shop: 'M7 7h10l-2 12H9zM6 7h12M8 5h8M8 12h8',
  hospital: 'M12 5v14M5 12h14',
  childrens_hospital: 'M9 12v8m-4-4h8M16 6a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM13 18v-3q3-3 6 0v3',
  psychiatric_hospital: 'M8 18v-4q-4-4-1-7a6 6 0 0 1 10 4l2 3h-3v4h-4v2M10 10q2-3 4 0',
  veterans_hospital: 'M8 5h8l2 3v7q-1 3-6 5-5-2-6-5V8zM12 8v7m-3.5-3.5h7',
  landmark: 'M5 9l7-4 7 4zM7 11v6m5-6v6m5-6v6M5 19h14',
  museum: 'M5 8h14v11H5zM8 8V5h8v3M10 19v-6h4v6',
  art_museum: 'M17 15q-3-1-2 2-1 3-6 1-5-2-4-7 1-5 7-5 5 0 7 4 1 4-2 5zM8 11h.1M11 8.5h.1M15 9.5h.1',
  asian_art_museum: 'M6 19h12M9 19V9m6 10V9M5 9q4-1 7-5 3 4 7 5zM7 13h10',
  aviation_museum: 'M12 5v14m-6-4 6-5 6 5m-9 4 3-2 3 2',
  cartooning_museum: 'M5 6h14v10h-7l-4 3v-3H5zM8 11h.1m3.9 0h.1m3.9 0h.1',
  childrens_museum: 'M12 5l2.2 4.3 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8L5 10l4.8-.7z',
  civilization_museum: 'M8 5h8m-6 0v4l-3 4q-2 5 3 6h4q5-1 3-6l-3-4V5M8 13h8',
  community_museum: 'M7 7h.1m5-1h.1m5 1h.1M4.5 16v-3q2.5-4 5-1m5 0q2.5-3 5 1v3M9 18v-4q3-4 6 0v4z',
  computer_museum: 'M5 6h14v10H5zM12 16v3m-4 0h8M8 10l2 1.5L8 13m4 0h3',
  contemporary_art_museum: 'M5 18l3-11 6 6 4-7 1 12zM10 17l3-6',
  costume_museum: 'M10 8a2 2 0 1 1 2 2v2l7 4q1 2-1 2H6q-2 0-1-2l7-4',
  design_museum: 'M5 18V6h13zM8 11v4h4zM5 9h2m-2 4h2',
  history_museum: 'M6 5h12M6 19h12M8 5v4l4 3-4 3v4m8-14v4l-4 3 4 3v4',
  modern_art_museum: 'M6 7h8v8H6zM10 10h8v8h-8z',
  national_museum: 'M7 19V5m0 1h11l-2 3 2 3H7',
  photography_museum: 'M5 8h4l1-2h4l1 2h4v10H5zM12 10a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  science_museum: 'M9 5h6m-5 0v5l-4 7q-.5 2 1.5 2h9q2 0 1.5-2l-4-7V5M8 15h8',
  sports_museum: 'M8 6h8v5q0 4-4 4t-4-4zM8 8H5v2q0 3 4 3m7-5h3v2q0 3-4 3m-3 2v4m-3 0h6',
  textile_museum: 'M8 5h8v2H8zm1 2v10m6-10v10m-7 0h8v2H8zm2-8 4 2m-4 1 4 2',
  state_museum: 'M5 18h14M7 16h10v-4H7zM8 11q0-4 4-5 4 1 4 5M12 6V4',
  library: 'M12 8q-3-2-7-1v10q4-1 7 1 3-2 7-1V7q-4-1-7 1v10',
  recreation: 'M5 18h14M7 17l2-9h6l2 9M9 13h6',
  playground: 'M5 17l3-9h6l3 9M8 8h6M11 8v6m-2 0h4',
  playground_equipment_supplier: 'M6 7l6-2 6 2v10l-6 2-6-2zm0 0 6 3 6-3m-6 3v9',
  transit: 'M7 6h10v10H7zM7 12h10M9 17l-2 2m8-2 2 2',
  train_station: 'M6 7l6-3 6 3M7 9h10v7H7zM7 13h10m-8 4-2 2m8-2 2 2',
  viewpoint: 'M5 17l5-8 3 4 2-3 4 7zM16 6h.1',
  beach: 'M5 12q7-9 14 0zm7 0v5m-7 1q2-2 4 0t4 0 4 0',
};

export const placeIconKeys = Object.freeze(Object.keys(glyphs));

export const geography = {
  parks: {
    park: 'M12 6l-5 7h3l-3 3h10l-3-3h3zM12 16v3',
    garden: 'M12 12m0-4a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm-2 2a2 2 0 1 0-4 0 2 2 0 0 0 4 0zm8 0a2 2 0 1 0-4 0 2 2 0 0 0 4 0zM12 11v8m0-3-4-2m4 2 4-2',
    forest: 'M8 6l-4 8h8zm8 2-4 8h8zm-8 6v4m8-2v3',
    golf_course: 'M9 6v12m0-11 7 2-7 2m-4 7q7 3 14 0',
    nature_reserve: 'M7 16q-1-7 10-10 0 9-6 11m-5 2 8-8',
    recreation_ground: 'M6 7h12v10H6zM12 7v10m-2-5h4',
    protected_area: 'M7 6l5-2 5 2v8q-1 3-5 5-4-2-5-5zm2 6 2 2 4-5',
  },
  roads: {
    motorway: 'M9 5l-3 14m9-14 3 14m-6-12v2m0 3v2m0 3v2',
    trunk: 'M6 6l12 12M9 5l10 10M5 9l10 10',
    primary: 'M5 16l6-6 8-2M6 19l6-6 7-2',
    secondary: 'M5 17l5-8 9 5M8 18l4-6 7 4',
    tertiary: 'M5 17l5-4 4 1 5-7',
    residential: 'M5 17h14M7 14V9l3-3 3 3v5m2-2h3',
    unclassified: 'M5 16q6-11 14-5',
    living_street: 'M5 18h14m-4-8h.1m-3 6 3-4 4 3m-12 1V9l3-3',
    pedestrian: 'M12 6h.1m-6 6 6-3 5 3m-6-1-1 4-4 4m4-4 4 4',
    footway: 'M5 18l3-3m3-2 2-2m3-2 3-3',
    path: 'M5 17l3-3m2-2 3 1m2 1 3-4',
    cycleway: 'M7 12a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm10 0a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM7 16l4-7h4l2 7m-6-7-1-3',
    steps: 'M5 18h4v-4h4v-4h4V6h2',
    track: 'M6 18l3-5 1-8m5 13-1-7 3-6m-6 10 3-1m-3-4 3-1',
  },
  urban: {
    residential: 'M5 12l7-6 7 6m-12-1v8h10v-8m-6 8v-4h3v4',
    commercial: 'M6 6h8v13H6zm8 6h4v7h-4M8 9h3m-3 3h3m-3 3h3',
    industrial: 'M5 18v-7l4-3v4l5-4v4h3l1-6h2v12z',
    retail: 'M5 10h14l-2-4H7zm1 1v8h12v-8m-8 8v-4h4v4',
    railway: 'M8 5v14m8-14v14M6 7h12m-12 5h12m-12 5h12',
  },
  neighborhoods: {
    locality: 'M5 18v-6h4V7h5v4h5v7zm6-8h1m-1 3h1m-1 3h1',
    neighborhood: 'M5 8h6v8H5zm8 2h6v8h-6z',
  },
  districts: {
    locality: 'M5 18v-6h4V7h5v4h5v7zm6-8h1m-1 3h1m-1 3h1',
    county: 'M6 7l4-2 3 2 4-1 1 5 2 3-5 5-3-1-4 1-2-4z',
    macrohood: 'M5 5h14v14H5zm2 7h10m-5-5v10',
    neighborhood: 'M5 8h6v8H5zm8 2h6v8h-6z',
  },
  land: {land: 'M5 17l5-9 3 4 2-3 4 8z'},
  water: {water: 'M5 9q2-2 4 0t4 0 4 0l2 .5M5 14q2-2 4 0t4 0 4 0l2 .5'},
  depth: {depth: 'M5 8q2-2 4 0t4 0 4 0l2 .5M5 12h14m-11 3h8m-6 3h4'},
};

const treatments = {
  quiet: {shape: 'circle', width: 1.25, border: .8},
  local: {shape: 'badge', width: 1.45, border: .95},
  night: {shape: 'ticket', width: 1.35, border: .9},
  field: {shape: 'diamond', width: 1.25, border: .9},
  coastal: {shape: 'shield', width: 1.55, border: 1.15},
  lofi: {shape: 'soft', width: 1.45, border: .75},
  paper: {shape: 'stamp', width: 1.05, border: .7},
  sanandreas: {shape: 'pixel', width: 1.55, border: 1.15},
  spider: {shape: 'hex', width: 1.35, border: 1.05},
};

const frames = {
  badge: 'M8 2h8q6 0 6 6v5q0 6-10 9-10-3-10-9V8q0-6 6-6z',
  ticket: 'M7 2h10l5 5v10l-5 5H7l-5-5V7z',
  diamond: 'M12 1.6l10.4 10.4L12 22.4 1.6 12z',
  shield: 'M4 3h16l1.5 4v7q-1 5-9.5 8-8.5-3-9.5-8V7z',
  soft: 'M13 2c6 0 10 3 9 9 0 7-4 11-11 11S1 18 2 12C2 6 7 2 13 2z',
  stamp: 'M3 3h18v18H3z',
  pixel: 'M6 2h12v2h3v3h2v10h-2v3h-3v2H6v-2H3v-3H1V7h2V4h3z',
  hex: 'M12 1.5l9 4.8v11.4L12 22.5l-9-4.8V6.3z',
};

export function drawIcon(mode, key, style, group = 'places') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 52;
  const ctx = canvas.getContext('2d');
  ctx.scale(52 / 24, 52 / 24);
  ctx.lineJoin = ctx.lineCap = 'round';
  const treatment = treatments[mode];
  const path = group === 'places' ? glyphs[key] : geography[group][key];
  ctx.fillStyle = style.dot;
  ctx.strokeStyle = style.halo;
  ctx.lineWidth = treatment.border;
  if (mode === 'night' || mode === 'spider') {
    ctx.strokeStyle = style.dotInk;
    ctx.shadowColor = style.dotInk;
    ctx.shadowBlur = 4;
  }
  if (treatment.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(12, 12, 10, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  } else {
    const frame = new Path2D(frames[treatment.shape]);
    ctx.fill(frame);
    ctx.stroke(frame);
  }
  ctx.shadowBlur = 0;
  if (mode === 'paper') {
    ctx.lineWidth = .45;
    ctx.strokeRect(4.4, 4.4, 15.2, 15.2);
  }
  ctx.strokeStyle = style.dotInk;
  ctx.lineWidth = treatment.width;
  if (mode === 'field') {
    ctx.translate(12, 12);
    ctx.scale(.82, .82);
    ctx.translate(-12, -12);
  }
  ctx.stroke(new Path2D(path));
  return canvas;
}

export function drawAreaTitle(value) {
  const characters = [...value.toLocaleUpperCase('en-US')];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = 'bold 23px Georgia, serif';
  const spacing = 8;
  ctx.font = font;
  const widths = characters.map((c) => ctx.measureText(c).width);
  const length = widths.reduce((sum, size) => sum + size, 0) + spacing * (widths.length - 1);
  const padding = 9;
  canvas.width = Math.ceil((length + 2 * padding) * 2);
  canvas.height = 94;
  ctx.scale(2, 2);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#423830';
  ctx.strokeStyle = '#e0c6a0';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5;
  let left = padding;
  characters.forEach((character, index) => {
    const center = left + widths[index] / 2;
    const t = (center - padding - length / 2) / (length / 2);
    ctx.save();
    ctx.translate(center, 21 + 7 * t * t);
    ctx.rotate(t * .13);
    ctx.strokeText(character, 0, 0);
    ctx.fillText(character, 0, 0);
    ctx.restore();
    left += widths[index] + spacing;
  });
  return canvas;
}

export function featureName(value) {
  if (value === 'cafe') return 'Café';
  if (value === 'childrens_hospital') return 'Children’s hospital';
  if (value === 'childrens_museum') return 'Children’s museum';
  return value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
}
