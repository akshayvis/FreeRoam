import {readLegacyTerritoryVisits} from './territories.js?v=explored-areas';

const visitPrefix = 'freeroam-stamp-visit-v1/';
const oldAwardKey = 'map-modes-earned-stamps-v1';
export const tierColors = {Explorer: '#238260', Silver: '#7d8183', Gold: '#c78a20'};
const tiers = Object.keys(tierColors);
const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeZone: 'UTC'});
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value) {
  return typeof value === 'string' && datePattern.test(value) && Number.isFinite(Date.parse(value));
}

function datesInOrder(dates) {
  return dates.filter(validDate).sort();
}

function spotKey(stamp, spot) {
  return `${stamp.id}/spot/${spot.id}`;
}

function spotVisitDate(stamp, spot, checkIns) {
  return datesInOrder([checkIns[spotKey(stamp, spot)],
    ...(spot.mergedFrom ?? []).map(id => checkIns[spotKey(stamp, {id})])])[0];
}

export function areaProgress(stamp, checkIns, legacyVisits = {}, oldAwards = {}) {
  const visits = stamp.spots.map(spot => ({spot, date: spotVisitDate(stamp, spot, checkIns)}))
    .filter(({date}) => date);
  const visited = visits.map(({spot}) => spot);
  const placeDates = datesInOrder(visits.map(({date}) => date));
  const previous = stamp.legacyCells.map(id => legacyVisits[id]?.[0]);
  const silverTarget = Math.ceil(stamp.spots.length / 2);
  const dates = {
    Explorer: datesInOrder([checkIns[stamp.id], oldAwards[stamp.id], ...previous, ...placeDates])[0],
    Silver: placeDates[silverTarget - 1],
    Gold: placeDates[stamp.spots.length - 1],
  };
  return {dates, visited, silverTarget};
}

export function cityProgress(areas) {
  const explorer = datesInOrder(areas.map(area => area.dates.Explorer));
  const silver = datesInOrder(areas.map(area => area.dates.Silver));
  const gold = datesInOrder(areas.map(area => area.dates.Gold));
  return {
    dates: {
      Explorer: explorer[0],
      Silver: silver.length === areas.length ? silver.at(-1) : undefined,
      Gold: gold.length === areas.length ? gold.at(-1) : undefined,
    },
    silver: silver.length,
    gold: gold.length,
  };
}

function currentDate() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-');
}

function readCheckIns() {
  const checkIns = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(visitPrefix)) checkIns[key.slice(visitPrefix.length)] = localStorage.getItem(key);
    }
  } catch {
    // Check-ins still work in this tab.
  }
  return checkIns;
}

function readOldAwards() {
  try {
    return JSON.parse(localStorage.getItem(oldAwardKey)) ?? {};
  } catch {
    return {};
  }
}

function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function button(text, action) {
  const node = el('button', 'stamp-locate', text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function tierDates(dates) {
  const list = el('ul', 'tier-dates');
  for (const tier of tiers) {
    const item = el('li', 'tier-date');
    const date = dates[tier];
    item.dataset.tier = tier.toLowerCase();
    item.dataset.earned = String(Boolean(date));
    const label = el('strong', 'tier-label');
    if (tier !== 'Explorer') {
      const medal = el('span', 'tier-medal');
      medal.setAttribute('aria-hidden', 'true');
      label.append(medal);
    }
    label.append(tier);
    item.append(label);
    if (date) {
      const time = el('time', '', dateFormat.format(new Date(`${date}T00:00:00Z`)));
      time.dateTime = date;
      item.append(time);
    } else {
      item.append(el('span', '', 'Locked'));
    }
    list.append(item);
  }
  return list;
}

export function stampMap(stamp, progress) {
  const canvas = el('canvas', 'stamp-map');
  canvas.width = 288;
  canvas.height = 152;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(2, 2);
  ctx.beginPath();
  for (const [x, y, ...ring] of stamp.preview.outline) {
    ctx.moveTo(x, y);
    for (let i = 0; i < ring.length; i += 2) ctx.lineTo(ring[i], ring[i + 1]);
    ctx.closePath();
  }
  ctx.fillStyle = '#dce9e0';
  ctx.strokeStyle = '#698979';
  ctx.lineWidth = 1;
  ctx.fill('evenodd');
  ctx.stroke();

  const points = stamp.preview.pins.map(([x, y], i) => ({
    x, y, visited: progress.visited.includes(stamp.spots[i]),
  })).sort((a, b) => a.visited - b.visited);
  for (const {x, y, visited} of points) {
    ctx.beginPath();
    ctx.arc(x, y, visited ? 3.2 : 2.6, 0, 2 * Math.PI);
    ctx.fillStyle = visited ? tierColors.Explorer : '#fcfcf8';
    ctx.strokeStyle = visited ? '#fcfcf8' : '#617c70';
    ctx.fill();
    ctx.stroke();
  }
  return canvas;
}

export function mountAchievements({loadCatalog, viewOnMap, onProgressChange}) {
  const dialog = document.getElementById('achievements');
  const open = document.getElementById('open-achievements');
  const tabs = document.getElementById('stamp-views');
  const cityTab = document.getElementById('city-stamps');
  const earnedTab = document.getElementById('earned-stamps');
  const list = document.getElementById('stamp-list');
  const feedback = document.getElementById('stamp-feedback');
  const expanded = new Set();
  let region;
  let view = 'city';
  let catalog;
  let request;
  let failed = false;
  let legacy = readLegacyTerritoryVisits();
  let oldAwards = readOldAwards();
  let checkIns = readCheckIns();

  const progressFor = (stamp) => areaProgress(stamp, checkIns, legacy, oldAwards);

  async function locate(control, cityId, stamp, spot) {
    control.disabled = true;
    feedback.textContent = '';
    try {
      const focusTarget = await viewOnMap(cityId, stamp, spot);
      dialog.close();
      focusTarget?.focus();
    } catch {
      feedback.textContent = `${spot ? 'This spot' : 'This area'} couldn’t open. Try again.`;
      control.disabled = false;
    }
  }

  function logVisit(stamp, spot) {
    const entry = spot ? spotKey(stamp, spot) : stamp.id;
    checkIns = {...checkIns, ...readCheckIns()};
    if (spot ? spotVisitDate(stamp, spot, checkIns) : checkIns[entry]) return 'Already logged';
    const before = progressFor(stamp).dates;
    const date = currentDate();
    checkIns[entry] = date;
    let saved = true;
    try {
      localStorage.setItem(visitPrefix + entry, date);
    } catch {
      saved = false;
    }
    const after = progressFor(stamp).dates;
    const upgrades = tiers.filter(tier => !before[tier] && after[tier]);
    const message = upgrades.length
      ? `${stamp.name} · ${upgrades.join(' and ')} earned`
      : `${spot?.name ?? stamp.name} visit logged`;
    feedback.textContent = saved ? message : `${message} · Saved for this tab`;
    render();
    onProgressChange({stamp, message: feedback.textContent});
    return feedback.textContent;
  }

  function cityCard(city, progress) {
    const card = el('article', 'stamp-card city-tier-card');
    const total = city.stamps.length;
    card.append(el('p', 'stamp-kind', 'City badge'), el('h3', '', city.name),
      tierDates(progress.dates),
      el('p', 'stamp-state', `${progress.silver} of ${total} areas at Silver or Gold · ${progress.gold} of ${total} at Gold`));
    if (!progress.dates.Explorer) card.append(el('p', 'stamp-kind', 'Explore any area to earn City Explorer.'));
    return card;
  }

  function stampCard(stamp, cityId) {
    const progress = progressFor(stamp);
    const locked = !progress.dates.Explorer;
    const reached = progress.visited.length;
    const card = el('article', 'stamp-card');
    card.dataset.locked = String(locked);
    const heading = el('h3', '', stamp.name);
    const stampKind = `${stamp.kind} stamp${locked ? ' · Locked' : ''}`;
    const kind = el('p', 'stamp-kind', view === 'earned' ? catalog[cityId].name : stampKind);
    const total = stamp.spots.length;
    const checkpoint = reached >= progress.silverTarget ? 'All spots for Gold' : `${progress.silverTarget} for Silver`;
    const label = el('p', 'stamp-state', reached === total
      ? `${total} of ${total} spots visited`
      : total === 1 ? 'Visit the featured spot for Silver and Gold'
      : `${reached} of ${total} spots visited · ${checkpoint}`);
    const meter = el('progress', 'spot-meter');
    meter.setAttribute('aria-label', `${stamp.name} spots visited`);
    meter.max = total;
    meter.value = reached;
    const details = el('details', 'spot-details');
    details.open = expanded.has(stamp.id);
    details.addEventListener('toggle', () => {
      if (details.open) expanded.add(stamp.id);
      else expanded.delete(stamp.id);
    });
    details.append(el('summary', '', 'Spot checklist'));
    const spots = el('ul', 'spot-list');
    for (const spot of stamp.spots) {
      const row = el('li', 'spot-row');
      const label = el('div', 'spot-info');
      const name = el('button', 'spot-name', spot.name);
      name.type = 'button';
      name.title = 'Show on map';
      name.addEventListener('click', () => locate(name, cityId, stamp, spot));
      label.append(name, el('span', '', spot.kind));
      const checked = progress.visited.includes(spot);
      const action = button(checked ? 'Visited' : 'Log visit', () => {
        logVisit(stamp, spot);
        document.getElementById(`spots-${stamp.id.replace('/', '-')}`)?.focus();
      });
      action.disabled = checked;
      action.setAttribute('aria-label', checked ? `${spot.name} visited` : `Log visit to ${spot.name}`);
      row.append(label, action);
      spots.append(row);
    }
    details.firstChild.id = `spots-${stamp.id.replace('/', '-')}`;
    const actions = el('div', 'stamp-actions');
    const find = button('Find on map', () => locate(find, cityId, stamp));
    find.setAttribute('aria-label', `Find ${stamp.name} on map`);
    actions.append(find);
    if (locked) {
      const log = button('Log area outing', () => {
        expanded.add(stamp.id);
        logVisit(stamp);
        document.getElementById(details.firstChild.id)?.focus();
      });
      log.setAttribute('aria-label', `Log area outing in ${stamp.name}`);
      actions.append(log);
    }
    details.append(spots);
    card.append(stampMap(stamp, progress), heading, kind, label, meter, tierDates(progress.dates), actions, details);
    return card;
  }

  function render() {
    if (!dialog.open) return;
    cityTab.setAttribute('aria-pressed', String(view === 'city'));
    earnedTab.setAttribute('aria-pressed', String(view === 'earned'));
    tabs.hidden = !catalog;
    list.replaceChildren();
    if (!catalog) {
      list.append(el('p', 'stamp-message', failed ? 'Stamps couldn’t load.' : 'Loading stamps…'));
      if (failed) list.append(button('Retry', load));
      return;
    }
    cityTab.textContent = catalog[region].name;
    const groups = Object.entries(catalog).map(([id, city]) => ({
      id, city, progress: cityProgress(city.stamps.map(progressFor)),
    }));
    const earned = groups.flatMap(({id, city}) =>
      city.stamps.filter(stamp => progressFor(stamp).dates.Explorer).map(stamp => ({id, stamp})));
    const earnedCities = groups.filter(({progress}) => progress.dates.Explorer);
    earnedTab.textContent = `All earned (${earned.length + earnedCities.length})`;
    if (view === 'earned') {
      list.append(...earnedCities.map(({city, progress}) => cityCard(city, progress)),
        ...earned.map(({id, stamp}) => stampCard(stamp, id)));
      if (!list.childElementCount) list.append(el('p', 'stamp-message', 'Your earned stamps and city badges will appear here.'));
      return;
    }
    const {city, progress} = groups.find(group => group.id === region);
    list.append(cityCard(city, progress), ...city.stamps.map(stamp => stampCard(stamp, region)));
  }

  function load() {
    if (request || catalog) return;
    request = loadCatalog().then(data => {
      catalog = data;
    }).catch(() => {
      failed = true;
    }).finally(() => {
      request = undefined;
      render();
      onProgressChange();
    });
    failed = false;
    render();
    onProgressChange();
  }

  function show() {
    view = 'city';
    feedback.textContent = '';
    dialog.showModal();
    render();
    load();
  }

  open.addEventListener('click', show);
  cityTab.addEventListener('click', () => { view = 'city'; render(); });
  earnedTab.addEventListener('click', () => { view = 'earned'; render(); });
  window.addEventListener('storage', event => {
    if (event.key?.startsWith(visitPrefix)) checkIns = {...checkIns, ...readCheckIns()};
    else if (event.key === null) {
      checkIns = readCheckIns();
      oldAwards = readOldAwards();
      legacy = readLegacyTerritoryVisits();
    } else if (event.key === oldAwardKey) oldAwards = readOldAwards();
    else if (event.key?.startsWith('map-modes-territory-visits-')) legacy = readLegacyTerritoryVisits();
    else return;
    render();
    onProgressChange();
  });

  load();
  return {
    setRegion(id) {
      region = id;
      render();
      onProgressChange();
    },
    exploredAreas() {
      return (catalog?.[region]?.stamps ?? []).flatMap(stamp => {
        const {dates} = progressFor(stamp);
        const tier = tiers.findLast(name => dates[name]);
        return tier ? [{stamp, tier}] : [];
      });
    },
    progressFor,
    catalogState() {
      return {stamps: catalog?.[region]?.stamps ?? [], failed};
    },
    retry: load,
    logVisit,
    visited(stamp, spot) {
      return Boolean(spotVisitDate(stamp, spot, checkIns));
    },
  };
}
