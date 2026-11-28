const visitPrefix = 'freeroam-stamp-visit-v1/';
const oldAwardKey = 'map-modes-earned-stamps-v1';
const tiers = ['Explorer', 'Silver', 'Gold'];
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

export function areaProgress(stamp, checkIns, legacyVisits = {}, oldAwards = {}) {
  const visited = stamp.spots.filter(spot => validDate(checkIns[spotKey(stamp, spot)]));
  const placeDates = datesInOrder(visited.map(spot => checkIns[spotKey(stamp, spot)]));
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
    item.append(el('strong', '', tier));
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

export function mountAchievements({loadCatalog, viewOnMap}) {
  const dialog = document.getElementById('achievements');
  const open = document.getElementById('open-achievements');
  const outing = document.getElementById('open-outing');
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
  let legacy = {};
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
    if (checkIns[entry]) return 'Already logged';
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
    render();
    feedback.textContent = saved ? message : `${message} · Saved for this tab`;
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
    const reached = progress.visited.length;
    const card = el('article', 'stamp-card');
    const heading = el('h3', '', stamp.name);
    const kind = el('p', 'stamp-kind', view === 'earned' ? catalog[cityId].name : `${stamp.kind} stamp`);
    const total = stamp.spots.length;
    const checkpoint = reached >= progress.silverTarget ? 'All spots for Gold' : `${progress.silverTarget} for Silver`;
    const label = el('p', 'stamp-state', reached === total
      ? `${total} of ${total} spots visited`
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
    if (!progress.dates.Explorer) {
      const log = button('Log area outing', () => {
        expanded.add(stamp.id);
        logVisit(stamp);
        document.getElementById(details.firstChild.id)?.focus();
      });
      log.setAttribute('aria-label', `Log area outing in ${stamp.name}`);
      actions.append(log);
    }
    details.append(spots);
    card.append(heading, kind, label, meter, tierDates(progress.dates), actions, details);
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
    failed = false;
    render();
    request = loadCatalog().then(data => {
      catalog = data;
      render();
    }).catch(() => {
      failed = true;
      render();
    }).finally(() => { request = undefined; });
  }

  function show() {
    view = 'city';
    feedback.textContent = '';
    dialog.showModal();
    render();
    load();
  }

  open.addEventListener('click', show);
  outing.addEventListener('click', show);
  cityTab.addEventListener('click', () => { view = 'city'; render(); });
  earnedTab.addEventListener('click', () => { view = 'earned'; render(); });
  window.addEventListener('storage', event => {
    if (event.key?.startsWith(visitPrefix)) checkIns = {...checkIns, ...readCheckIns()};
    else if (event.key === null) {
      checkIns = readCheckIns();
      oldAwards = readOldAwards();
    } else return;
    render();
  });

  load();
  return {
    setRegion(id) {
      region = id;
      render();
    },
    updateVisits(next) {
      legacy = next;
      render();
    },
    logVisit,
    visited(stamp, spot) {
      return Boolean(checkIns[spotKey(stamp, spot)]);
    },
  };
}
