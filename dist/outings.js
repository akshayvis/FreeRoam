import {stampMap, tierColors} from './achievements.js?v=stamp-medals';

const briefings = {
  'sf/golden-gate-park': {
    description: 'Find a Dutch windmill, a lakeside boathouse, and an open-air music plaza. Pick what sounds good today.',
    stops: {
      'conservatory-of-flowers-exterior': 'Look for the white Victorian greenhouse.',
      'music-concourse': 'Explore the plaza between the museums.',
      'blue-heron-lake-by-the-boathouse': 'Take in the lake from the shore by the boathouse.',
      'dutch-windmill': 'Spot the windmill near the park’s western edge.',
    },
  },
  'nyc/central-park': {
    description: 'Start at a lakeside terrace, find a castle, or follow a path into the North Woods.',
    stops: {
      'bethesda-terrace': 'Take in the lake from the terrace.',
      'belvedere-castle-exterior': 'Find the stone castle above Turtle Pond.',
      'glen-span-arch-north-woods': 'Look for the stone arch at the entrance to the Ravine.',
    },
  },
  'chennai/zone-13-adyar': {
    description: 'Choose a shady park, a library visit, or time by the sea at Elliot’s Beach.',
    stops: {
      'kotturpuram-tree-park': 'Take a break among the trees.',
      'indira-nagar-park': 'Visit a neighborhood green space.',
      'elliot-s-beach-besant-nagar': 'Head to the waterfront in Besant Nagar.',
      'anna-centenary-library': 'Explore a landmark library in Kotturpuram.',
    },
  },
};
const commercialKinds = new Set(['Café', 'Restaurant', 'Shop', 'Shopping center']);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function action(className, text, handler) {
  const button = element('button', className, text);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function progressLabel(stamp, progress) {
  return `${progress.visited.length} of ${stamp.spots.length} stops visited`;
}

export function mountOutings({achievements, viewOnMap}) {
  const byId = id => document.getElementById(id);
  const feature = byId('featured-outing');
  const panel = byId('active-outing');
  const title = byId('outing-title');
  const progressText = byId('outing-progress');
  const goals = byId('outing-goals');
  const details = byId('outing-stops');
  const stopSummary = byId('outing-stop-summary');
  const stopList = byId('outing-stop-list');
  const logArea = byId('log-area-outing');
  const fitOuting = byId('fit-outing');
  const feedback = byId('outing-feedback');
  const browse = byId('browse-outings');
  const dialog = byId('outings-browser');
  const list = byId('outings-list');
  let available = false;
  let active;

  function open(stamp) {
    if (!available) return;
    if (dialog.open) dialog.close();
    viewOnMap(stamp);
    title.focus({preventScroll: true});
  }

  function renderFeatured(stamps, failed) {
    const stamp = stamps.find(item => briefings[item.id]) ?? stamps[0];
    if (!stamp) {
      feature.replaceChildren(element('p', 'outing-note', failed ? 'Outings couldn’t load.' : 'Loading outings…'));
      if (failed) feature.append(action('outing-secondary', 'Retry', achievements.retry));
      return;
    }
    const progress = achievements.progressFor(stamp);
    const card = element('article', 'featured-card');
    card.append(stampMap(stamp, progress), element('p', 'outing-kicker', 'Featured outing'), element('h2', '', stamp.name));
    if (briefings[stamp.id]) card.append(element('p', 'outing-description', briefings[stamp.id].description));
    const state = progress.dates.Explorer ? progressLabel(stamp, progress) : 'One outing earns Explorer';
    const show = action('outing-primary', 'Show stops on map', () => open(stamp));
    show.disabled = !available;
    card.append(element('p', 'outing-note', state), show);
    feature.replaceChildren(card);
  }

  function renderActive() {
    const {stamp, spot} = active;
    const progress = achievements.progressFor(stamp);
    title.textContent = stamp.name;
    const tier = Object.keys(tierColors).findLast(name => progress.dates[name]);
    progressText.textContent = tier ? `${tier} earned · ${progressLabel(stamp, progress)}` : progressLabel(stamp, progress);
    goals.textContent = `Log an outing for Explorer. Visit ${progress.silverTarget} for Silver and all ${stamp.spots.length} for Gold.`;
    if (stamp.spots.some(item => commercialKinds.has(item.kind))) goals.textContent += ' Exterior visits count at shops and restaurants.';
    logArea.hidden = Boolean(progress.dates.Explorer);
    logArea.disabled = !available;
    fitOuting.disabled = !available;
    stopSummary.textContent = `Stops · ${progressLabel(stamp, progress)}`;
    stopList.replaceChildren(...stamp.spots.map(item => {
      const row = element('li', 'outing-stop');
      const visited = progress.visited.includes(item);
      const locate = action('outing-stop-pin', '', () => {
        const popupTitle = viewOnMap(stamp, item);
        popupTitle?.focus({preventScroll: true});
      });
      locate.dataset.spot = item.id;
      locate.disabled = !available;
      locate.setAttribute('aria-pressed', String(item.id === spot?.id));
      locate.append(element('strong', '', item.name),
        element('small', '', briefings[stamp.id]?.stops[item.id] ?? item.kind));
      const log = action('outing-secondary outing-log', visited ? 'Visited' : 'Log visit', () => {
        achievements.logVisit(stamp, item);
        feedback.focus({preventScroll: true});
      });
      log.disabled = visited || !available;
      log.setAttribute('aria-label', visited ? `${item.name} visited` : `Log visit to ${item.name}`);
      row.append(locate, log);
      return row;
    }));
  }

  function renderBrowse(stamps) {
    list.replaceChildren(...stamps.map(stamp => {
      const progress = achievements.progressFor(stamp);
      const tier = Object.keys(tierColors).findLast(name => progress.dates[name]);
      const card = action('outings-result', '', () => open(stamp));
      card.append(element('strong', '', stamp.name),
        element('span', '', [tier, progressLabel(stamp, progress)].filter(Boolean).join(' · ')));
      return card;
    }));
  }

  function refresh(update) {
    const {stamps, failed} = achievements.catalogState();
    browse.disabled = !available || !stamps.length;
    if (active) {
      renderActive();
      if (update?.stamp === active.stamp) {
        feedback.textContent = `${update.message} · ${progressLabel(active.stamp, achievements.progressFor(active.stamp))}`;
      }
    } else {
      renderFeatured(stamps, failed);
    }
    if (dialog.open) renderBrowse(stamps);
  }

  browse.addEventListener('click', () => {
    renderBrowse(achievements.catalogState().stamps);
    dialog.showModal();
  });
  logArea.addEventListener('click', () => {
    achievements.logVisit(active.stamp);
    feedback.focus({preventScroll: true});
  });
  fitOuting.addEventListener('click', () => viewOnMap(active.stamp));

  return {
    refresh,
    setAvailable(value) {
      available = value;
      refresh();
    },
    setActive(stamp, spot) {
      const changed = active?.stamp !== stamp;
      active = stamp ? {stamp, spot} : undefined;
      panel.hidden = !active;
      feature.hidden = Boolean(active);
      if (changed) {
        details.open = !matchMedia('(max-width: 740px)').matches;
        feedback.textContent = '';
      }
      refresh();
    },
    selectSpot(spot) {
      if (!active) return;
      active.spot = spot;
      for (const button of stopList.querySelectorAll('[data-spot]')) {
        button.setAttribute('aria-pressed', String(button.dataset.spot === spot?.id));
      }
    },
  };
}
