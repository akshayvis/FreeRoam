const awardKey = 'map-modes-earned-stamps-v1';
const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeZone: 'UTC'});
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function stampProgress(stamp, visits) {
  const explored = Object.entries(stamp.cells)
    .filter(([id]) => visits[id]?.length)
    .map(([id, [area]]) => ({id, area, date: visits[id][0]}))
    .sort((a, b) => a.date.localeCompare(b.date));

  let area = 0;
  let earnedOn;
  for (const [index, cell] of explored.entries()) {
    area += cell.area;
    if (!earnedOn && area >= stamp.target && index + 1 >= stamp.minimum) earnedOn = cell.date;
  }
  const portion = Math.min(area / stamp.target, explored.length / stamp.minimum, 1);
  return {explored: explored.map(cell => cell.id), percent: Math.floor(portion * 100), earnedOn};
}

function readAwards() {
  try {
    const data = JSON.parse(localStorage.getItem(awardKey));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data).filter(([, date]) =>
      typeof date === 'string' && datePattern.test(date) && Number.isFinite(Date.parse(date))));
  } catch {
    return {};
  }
}

function drawStamp(canvas, stamp, progress) {
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  function draw(rings, color, stroke) {
    ctx.beginPath();
    for (const ring of rings) {
      if (ring.length < 6) continue;
      ctx.moveTo(ring[0], ring[1]);
      for (let i = 2; i < ring.length; i += 2) ctx.lineTo(ring[i], ring[i + 1]);
      ctx.closePath();
    }
    ctx.fillStyle = color;
    ctx.fill('evenodd');
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  draw(stamp.outline, '#dde9df', '#a4bbad');
  for (const id of progress.explored) draw(stamp.cells[id][1], '#3d8a6d');
}

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

export function mountAchievements({loadCatalog, viewOnMap}) {
  const dialog = document.getElementById('achievements');
  const open = document.getElementById('open-achievements');
  const tabs = document.getElementById('stamp-views');
  const cityTab = document.getElementById('city-stamps');
  const earnedTab = document.getElementById('earned-stamps');
  const list = document.getElementById('stamp-list');
  const feedback = document.getElementById('stamp-feedback');
  let region;
  let view = 'city';
  let catalog;
  let request;
  let failed = false;
  let visits = {};
  let earned = {};
  let results = new Map();

  function reconcile() {
    if (!catalog) return [];
    const saved = readAwards();
    earned = {...earned, ...saved};
    const newlyEarned = [];
    results = new Map();
    for (const [cityId, {stamps}] of Object.entries(catalog)) {
      for (const stamp of stamps) {
        const progress = stampProgress(stamp, visits);
        if (progress.earnedOn && !earned[stamp.id]) {
          earned[stamp.id] = progress.earnedOn;
          if (cityId === region) newlyEarned.push(stamp.name);
        }
        results.set(stamp.id, progress);
      }
    }
    if (Object.keys(earned).some(id => earned[id] !== saved[id])) {
      try {
        localStorage.setItem(awardKey, JSON.stringify(earned));
      } catch {
        // The stamp remains available in this tab.
      }
    }
    render();
    return newlyEarned;
  }

  function stampCard(stamp, cityId) {
    const progress = results.get(stamp.id);
    const earnedOn = earned[stamp.id];
    const card = element('article', 'stamp-card');
    card.dataset.earned = String(Boolean(earnedOn));
    const canvas = element('canvas', 'stamp-map');
    canvas.width = 288;
    canvas.height = 152;
    canvas.setAttribute('aria-hidden', 'true');
    drawStamp(canvas, stamp, progress);

    const info = element('div', 'stamp-info');
    const heading = element('h3', '', stamp.name);
    const kind = element('p', 'stamp-kind', view === 'earned' ? catalog[cityId].name : `${stamp.kind} stamp`);
    const label = element('p', 'stamp-state');
    if (earnedOn) {
      const time = element('time', '', dateFormat.format(new Date(`${earnedOn}T00:00:00Z`)));
      time.dateTime = earnedOn;
      label.append('Earned ', time);
    } else {
      label.textContent = progress.percent ? `${progress.percent}% toward this stamp` : 'Explore to begin';
    }
    info.append(heading, kind, label);
    if (!earnedOn) {
      const meter = element('progress');
      meter.setAttribute('aria-label', `${stamp.name} stamp progress`);
      meter.max = 100;
      meter.value = progress.percent;
      info.append(meter);
    }
    const find = element('button', 'stamp-locate', 'Find on map');
    find.type = 'button';
    find.setAttribute('aria-label', `Find ${stamp.name} on map`);
    find.addEventListener('click', async () => {
      for (const button of list.querySelectorAll('.stamp-locate')) button.disabled = true;
      feedback.textContent = '';
      try {
        await viewOnMap(cityId, stamp);
        dialog.close();
      } catch {
        feedback.textContent = 'This area couldn’t open. Try again.';
        for (const button of list.querySelectorAll('.stamp-locate')) button.disabled = false;
      }
    });
    card.append(canvas, info, find);
    return card;
  }

  function render() {
    if (!dialog.open) return;
    cityTab.setAttribute('aria-pressed', String(view === 'city'));
    earnedTab.setAttribute('aria-pressed', String(view === 'earned'));
    tabs.hidden = !catalog;
    list.replaceChildren();
    if (!catalog) {
      list.append(element('p', 'stamp-message', failed ? 'Stamps couldn’t load.' : 'Loading stamps…'));
      if (failed) {
        const retry = element('button', 'stamp-locate', 'Retry');
        retry.type = 'button';
        retry.addEventListener('click', load);
        list.append(retry);
      }
      return;
    }
    cityTab.textContent = catalog[region]?.name ?? 'This city';
    const all = Object.entries(catalog).flatMap(([id, {stamps}]) => stamps.map(stamp => ({id, stamp})));
    const collected = all.filter(({stamp}) => earned[stamp.id]);
    earnedTab.textContent = `All earned (${collected.length})`;
    const shown = view === 'earned'
      ? collected.sort((a, b) => earned[b.stamp.id].localeCompare(earned[a.stamp.id]))
      : all.filter(({id}) => id === region);
    if (!shown.length) {
      list.append(element('p', 'stamp-message', 'Your earned stamps will appear here.'));
      return;
    }
    list.append(...shown.map(({id, stamp}) => stampCard(stamp, id)));
  }

  function load() {
    if (request || catalog) return;
    failed = false;
    render();
    request = loadCatalog().then(data => {
      catalog = data;
      reconcile();
    }).catch(() => {
      failed = true;
      render();
    }).finally(() => { request = undefined; });
  }

  open.addEventListener('click', () => {
    view = 'city';
    feedback.textContent = '';
    dialog.showModal();
    render();
    load();
  });
  cityTab.addEventListener('click', () => { view = 'city'; render(); });
  earnedTab.addEventListener('click', () => { view = 'earned'; render(); });
  window.addEventListener('storage', event => {
    if (event.key === null) earned = {};
    if (event.key === awardKey) {
      earned = readAwards();
      reconcile();
    }
  });

  load();
  return {
    setRegion(id) {
      region = id;
      render();
    },
    updateVisits(next) {
      visits = next;
      return reconcile();
    },
  };
}
