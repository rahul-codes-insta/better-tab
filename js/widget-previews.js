// The Widgets tab of the Add screen: a card for every widget, with a preview to look at before adding it.
//
// A preview is the real widget, drawn small. It gets sample content (`api.sample`, or sample settings in
// `data`), so it never loads anything, needs no sign-in and saves nothing. A new widget type that loads
// something should draw `api.sample` when it's there, and get an entry in SAMPLES. Without one it shows
// what it looks like when just added. Put it in a group too, or it lands in "More". A downloadable widget has
// its sample in its own widget.js, and its group in widgets/list.json.
import { WIDGET_TYPES, sizesOf, lookOf } from './widgets.js';
import { ownList, catalog, isHere, stateOf, previewOf } from './widget-store.js';
import { newTask, ymd, addDays } from './todo-core.js';

const GROUPS = [
  ['Plan your day', ['todo', 'goals', 'calendar', 'agenda', 'meeting', 'dayring', 'countdown', 'habits', 'journal', 'notes', 'scripts', 'capture']],
  ['Focus and breaks', ['pomodoro', 'candle', 'breathe']],
  ['Look after yourself', ['water', 'supps', 'sleep', 'reading']],
  ['At a glance', ['copy', 'forecast', 'worldclock', 'year', 'spending', 'folder', 'gaccounts']],
  ['Just for fun', ['pet']],
  ['Code and work', ['github', 'ghrepo', 'gitlab', 'jira']],
];
const SIZE_NAMES = { '2x2': 'Small', '4x2': 'Wide', '2x4': 'Tall', '4x4': 'Large' };
const SCALE = { '2x2': 0.92, '4x2': 0.68, '2x4': 0.48, '4x4': 0.48 }; // how small each size is drawn, to fit the card

/* ---------------- sample content ---------------- */

const MIN = 60000, DAY = 24 * 60 * MIN;
const iso = (t) => new Date(t).toISOString();
const at = (h, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };

// type -> () => ({ data?, sample? }): settings for the widget, and what it would have loaded.
export const SAMPLES = {
  todo: () => ({
    data: { listId: 'today' },
    sample: [
      { text: 'Book train tickets', star: true, pri: 3 }, { text: 'Reply to Maya' }, { text: 'Buy groceries', pri: 1 },
      { text: 'Water the plants' }, { text: 'Morning run', done: Date.now() },
    ].map((t, i) => newTask({ id: `sample${i}`, due: ymd(), ...t })),
  }),
  agenda: () => ({
    data: { url: 'sample' },
    sample: [
      { title: 'Team catch-up', who: 'Maya', start: at(10), end: at(10, 30) },
      { title: 'Lunch with Sam', who: 'Sam', start: at(13), end: at(14) },
      { title: 'Design review', who: 'Leo', start: at(16), end: at(17) },
    ],
  }),
  meeting: () => {
    const one = Date.now() + 12 * MIN, s = one - (one % (5 * MIN)), ev = (id, title, start, more) => ({ id, title, start, end: start + 30 * MIN, loc: '', call: { app: 'Meet', url: 'https://meet.google.com/' }, who: [], notes: '', ...more });
    return { sample: [ev('s1', 'Design review', s, { who: ['Maya', 'Leo', 'Sam', 'Zoya'], notes: 'Pick the final home screen. Bring the two options from Friday.' }), ev('s2', 'Weekly sync', s + 90 * MIN), ev('s3', 'Plan the launch', s + 26 * 60 * MIN)] };
  },
  copy: () => ({ data: { list: [['Email', 'you@example.com'], ['Phone', '98765 43210'], ['Address', '14 Park Street'], ['Link', 'example.com/me'], ['Sign-off', 'Thanks, talk soon!']].map(([name, v], i) => ({ id: `s${i}`, name, v })) } }),
  pet: () => ({ sample: true }),
  notes: () => ({
    sample: [
      { id: 's1', title: 'Trip ideas', body: 'Hill cabin, river walk, night market', star: true, at: Date.now() - 20 * MIN },
      { id: 's2', title: 'Books to read', body: 'The three Leo lent me', at: Date.now() - DAY },
      { id: 's3', title: 'Pasta recipe', body: 'Garlic, chilli, lemon, parsley', at: Date.now() - 3 * DAY },
      { id: 's4', title: 'Gift list', body: 'A mug for Sam, a plant for Maya', at: Date.now() - 6 * DAY },
    ],
  }),
  scripts: () => ({
    sample: [['5 shortcuts I use every day', 'draft', 118, '#7a7bb8'], ['Desk tour', 'draft', 240, '#d0f96c'], ['Why I quit to-do lists', 'ready', 145, '#ffb59f'], ['A week of planning', 'ready', 420, '#a5ecc8'], ['Mic check', 'ready', 96, '#ffe27a'], ['Morning routine', 'ready', 150, '#a9d4fb']]
      .map(([title, stage, n, c], i) => ({ id: `s${i}`, title, stage, c, use: '', at: 100 - i, v: [{ id: 'v1', n: 1, name: '', t: 'word '.repeat(n) }] })),
  }),
  capture: () => ({ data: { text: 'Call mum on Sunday 🌼' } }),
  pomodoro: () => ({ data: { round: 2, today: 3, day: ymd(), run: { phase: 'focus', left: 16 * 60 + 40, running: false }, task: 'Write the report' } }),
  forecast: ({ settings }) => {
    const f = settings?.()?.weatherUnit === 'fahrenheit';
    const t = (c) => (f ? c * 1.8 + 32 : c);
    const hour = new Date(); hour.setMinutes(0, 0, 0);
    const codes = [1, 0, 0, 2, 3, 61, 2];
    return { sample: {
      name: 'Lisbon', temp: t(24), feels: t(25), code: 1, isDay: true, humidity: 52, wind: f ? 8 : 13, windUnit: f ? 'mph' : 'km/h',
      hourly: [24, 25, 25, 24, 22, 20, 19].map((c, i) => ({ time: iso(+hour + i * 60 * MIN), temp: t(c), code: codes[i], isDay: true, rain: i === 5 ? 40 : 0 })),
      daily: [[26, 17], [27, 18], [24, 16], [22, 15], [23, 15], [25, 16]].map(([hi, lo], i) => ({ date: addDays(ymd(), i), code: codes[i], high: t(hi), low: t(lo), uv: 5, rain: i === 3 ? 40 : 0 })),
    } };
  },
  goals: () => ({ data: { list: ['Send the proposal', 'Finish the slides', 'Call the bank', 'Book the dentist', 'Read ten pages'].map((t, i) => ({ id: `s${i}`, t, ok: i === 4 })) } }),
  habits: () => ({ sample: [['Stretch', 9], ['Read ten pages', 4], ['Walk outside', 12], ['No phone in bed', 2], ['Practise guitar', 6]].map(([name, n], i) => ({ id: `s${i}`, name, days: [0, 1, 2, 3, 4, 5, 6], done: Object.fromEntries([...Array(n)].map((_, j) => [addDays(ymd(), -j - (i > 2 ? 1 : 0)), 1])) })) }),
  journal: () => ({ sample: { t: 'Long walk by the river after lunch. Finished the slides, finally.', m: 4 } }),
  countdown: () => ({ data: { list: [['Goa trip', 26], ['Exam day', 61], ['Mum’s birthday', 118], ['New Year', 200]].map(([name, n], i) => ({ id: `s${i}`, name, date: addDays(ymd(), n), rep: '' })) } }),
  dayring: () => ({
    data: { list: [['Morning', '07:00', '09:00'], ['Deep work', '09:30', '12:30'], ['Lunch', '12:30', '13:30'], ['Meetings', '14:00', '16:00'], ['Gym', '17:30', '18:30'], ['Family', '19:30', '22:00']].map(([name, from, to], i) => ({ id: `s${i}`, name, from, to })) },
    sample: true,
  }),
  year: () => ({ sample: { day: `${new Date().getFullYear()}-05-20` } }),
  spending: () => ({ data: { limit: 600 }, sample: [['Tea', 20], ['Bus', 85], ['Lunch', 180]].map(([n, v], i) => ({ id: `s${i}`, day: ymd(), n, v })) }),
  supps: () => {
    const list = [['Vitamin D', '#ff9f1c', 'softgel', '08:00', 24], ['Vitamin C', '#ffc727', 'gummy', '08:00', 31], ['Omega-3', '#19c2dc', 'drops', '13:00', 40], ['Zinc', '#ff4d5e', 'tablet', '13:00', 5], ['Protein', '#8ed12f', 'powder', '18:00', 18], ['Magnesium', '#7a5cff', 'capsule', '21:30', 9]].map(([name, color, shape, time, left], i) => ({ id: `s${i}`, name, color, shape, time, left }));
    const day = (i) => Object.fromEntries(list.filter((_, j) => (i === 0 ? j < 2 : i < 5 || (i + j) % 4)).map((s) => [s.id, i === 0 ? '08:04' : s.time]));
    return { data: { list, days: Object.fromEntries([...Array(9)].map((_, i) => [addDays(ymd(), -i), { t: day(i) }])) } };
  },
  water: () => ({ data: { days: { [ymd()]: { log: [250, 250, 500] } } } }),
  sleep: () => ({ data: { days: Object.fromEntries([6.5, 7.75, 5.25, 7, 8.25, 6, 7.5].map((h, i) => [addDays(ymd(), i - 6), { h }])) } }),
  reading: () => ({ data: { book: 'The Little Prince', pages: 96, at: 41, days: Object.fromEntries([12, 20, 8, 22, 0, 25, 9].map((p, i) => [addDays(ymd(), i - 6), { p }])) } }),
  candle: () => ({ data: { end: Date.now() + (16 * 60 + 40) * 1000, sound: false } }), // burning, so you see the light
  // Your own first apps, as it will look with them in it.
  folder: ({ apps }) => ({ data: { ids: apps.all().slice(0, 4).map((a) => a.id) } }),
  gaccounts: () => ({ sample: ['you', 'work', 'photos'].map((name, index) => ({ index, email: `${name}@gmail.com` })) }),
  github: () => {
    const days = [...Array(371)].map((_, i) => ({ date: addDays(ymd(), i - 370), level: i > 358 ? 1 + (i * 7) % 4 : Math.max(0, ((i * 37 + (i % 11) * 13) % 9) - 4) }));
    return { data: { user: 'you' }, sample: { total: 1284, days } };
  },
  ghrepo: () => {
    const row = (title, ref, time, extra) => ({ title, ref, time, url: '#', ...extra });
    return { data: { repo: 'you/your-app' }, sample: {
      name: 'you/your-app', url: '#', prTotal: 4, issueTotal: 12, stars: 860, forks: 41, prTitles: true, issueTitles: true,
      prs: [row('Add dark mode', '#128', '2h'), row('Faster start-up', '#126', '1d')],
      issues: [row('Button cut off on small screens', '#125', '3h'), row('Add a language picker', '#119', '2d')],
      waiting: [row('Add dark mode', '#128', '2h', { group: 'Review requests', badge: 'Review' })],
      release: { tag: 'v2.1.0', url: '#', note: '6 changes since' },
    } };
  },
  gitlab: () => ({
    sample: [['Add dark mode', 'app', 'Maya', 2, 3], ['Fix login on Safari', 'web', 'Leo', 5, 1], ['Update the docs', 'docs', 'Sam', 26, 0], ['Speed up search', 'api', 'Maya', 50, 2]]
      .map(([title, project, name, hours, notes], i) => ({ title, iid: 148 - i * 3, web_url: '#', references: { full: `team/${project}!1` }, author: { name }, user_notes_count: notes, updated_at: iso(Date.now() - hours * 60 * MIN) })),
  }),
  jira: () => ({
    sample: [['Checkout shows the wrong total', 'Bug', 'High', 'indeterminate', 'In progress', 0], ['New welcome page', 'Story', 'Medium', 'new', 'To do', 2], ['Tidy up the settings', 'Task', 'Low', 'new', 'To do', 9], ['Test the new search', 'Task', 'Medium', 'indeterminate', 'In review', 5]]
      .map(([summary, type, priority, key, status, due], i) => ({ key: `APP-${214 - i * 6}`, fields: { summary, issuetype: { name: type }, priority: { name: priority }, status: { name: status, statusCategory: { key } }, duedate: addDays(ymd(), due), updated: iso(Date.now() - (i + 1) * 90 * MIN) } })),
  }),
};

/* ---------------- one preview ---------------- */

function drawPreview(type, size, env) {
  const t = WIDGET_TYPES[type];
  const { data, sample } = (SAMPLES[type] || t.sample)?.(env) || {};
  const w = { id: `preview-${type}`, type, size, sz: 2, data: { ...t.create(), ...data } };
  const el = document.createElement('div');
  // The same classes and parts as a widget on the page (build in widgets.js).
  const look = lookOf(w); // the look a new one starts with (Glass, unless the type names its own)
  el.className = `widget type-${type} size-${size}` + (t.showName && !t.ownName ? '' : ' no-name') + (look === 'own' ? ' theme-own' : look !== 'glass' ? ' bg-' + look : '');
  el.innerHTML = `<header class="w-head"><span class="w-icon">${t.icon}</span><span class="w-name"></span><span class="w-count"></span></header><div class="w-body"></div>`;
  el.querySelector('.w-name').textContent = w.data.title || t.name;
  const count = el.querySelector('.w-count');
  try {
    t.mount(el.querySelector('.w-body'), w, { sample, save() {}, settings: env.settings, apps: env.apps, setCount: (text) => { count.textContent = text; } });
  } catch { // a preview that can't be drawn must not take the Add screen with it
    el.querySelector('.w-body').textContent = t.name;
  }
  const fit = document.createElement('span');
  fit.className = 'aw-fit';
  fit.style.setProperty('--s', SCALE[size]);
  fit.append(el);
  return fit;
}

/* ---------------- the gallery ---------------- */

function widgetCard(type, env) {
  const t = WIDGET_TYPES[type];
  const sizes = sizesOf(type).map(([id]) => id);
  let size = sizes.includes(t.size) ? t.size : sizes[0];
  const card = document.createElement('article');
  card.className = 'aw-card';
  card.dataset.type = type;
  card.dataset.find = `${t.name} ${t.description}`.toLowerCase();
  card.innerHTML = `
    <div class="aw-stage"><div class="aw-show" aria-hidden="true" inert></div></div>
    <div class="aw-text"><h4></h4><p></p></div>
    <div class="aw-foot"><div class="aw-sizes" role="group" aria-label="Size"></div><button type="button" class="btn sm primary aw-add">Add</button></div>`;
  card.querySelector('h4').textContent = t.name;
  card.querySelector('p').textContent = t.description;
  const stage = card.querySelector('.aw-stage'), show = card.querySelector('.aw-show'), row = card.querySelector('.aw-sizes'), add = card.querySelector('.aw-add');
  add.setAttribute('aria-label', `Add ${t.name}`);
  const draw = () => {
    show.replaceChildren(drawPreview(type, size, env));
    for (const b of row.children) b.setAttribute('aria-pressed', String(b.dataset.size === size));
  };
  // A folder grows to fit its apps, so it has no size to pick.
  if (sizes.length > 1 && !t.dynamicSize) {
    row.append(...sizes.map((id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.size = id;
      b.textContent = SIZE_NAMES[id];
      b.addEventListener('click', () => { if (size !== id) { size = id; draw(); } });
      return b;
    }));
  }
  const pick = () => env.onAdd(type, size, card);
  add.addEventListener('click', pick);
  stage.addEventListener('click', pick);
  draw();
  return card;
}

/* ---------------- the Downloadable side ---------------- */
const TRASH = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 11v5M13.5 11v5"/></svg>';

function downloadCard(id, m, env) {
  const here = isHere(id);
  const card = here ? widgetCard(id, env) : document.createElement('article');
  if (!here) {
    card.className = 'aw-card';
    card.dataset.type = id;
    card.dataset.find = `${m.name} ${m.description}`.toLowerCase();
    card.innerHTML = `
      <div class="aw-stage"><div class="aw-show" aria-hidden="true"><img class="aw-pic" alt=""></div></div>
      <div class="aw-text"><h4></h4><p></p></div>
      <div class="aw-foot"><button type="button" class="btn sm primary aw-add">Download</button></div>`;
    card.querySelector('h4').textContent = m.name;
    card.querySelector('p').textContent = m.description;
    card.querySelector('img').src = previewOf(id);
    const b = card.querySelector('.aw-add');
    b.setAttribute('aria-label', `Download ${m.name}`);
    b.addEventListener('click', () => env.onDownload(id, b));
    return card;
  }
  card.classList.add('here');
  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'aw-del';
  del.title = 'Delete';
  del.setAttribute('aria-label', `Delete ${m.name}`);
  del.innerHTML = TRASH;
  del.addEventListener('click', () => env.onDelete(id));
  card.querySelector('.aw-stage').after(del);
  stateOf(id, m).then(({ update }) => {
    if (!update) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sm aw-update';
    b.textContent = 'Update';
    b.setAttribute('aria-label', `Update ${m.name}`);
    b.addEventListener('click', () => env.onDownload(id, b, true));
    card.querySelector('.aw-add').before(b);
  });
  return card;
}
/** The widgets you can download, drawn now from this version's list and again if GitHub has more. */
export function downloadGallery(env) {
  const group = document.createElement('section');
  group.className = 'as-group';
  group.innerHTML = '<div class="aw-grid"></div>';
  if (env.wallpaper) group.style.setProperty('--aw-wall', `url(${JSON.stringify(env.wallpaper)})`);
  const draw = (all) => group.firstChild.replaceChildren(...Object.entries(all).map(([id, m]) => downloadCard(id, m, env)));
  const first = ownList();
  draw(first);
  catalog().then((all) => { if (group.isConnected && JSON.stringify(all) !== JSON.stringify(first)) { draw(all); env.onChange?.(); } });
  return group;
}

/** Every widget as a card, in groups. env: { onAdd(type, size, card), settings(), apps: { all, icon }, wallpaper } */
export function widgetGallery(env) {
  const on = Object.keys(WIDGET_TYPES).filter((type) => !WIDGET_TYPES[type].away);
  const groups = GROUPS.map(([name, types]) => [name, [...types]]);
  const placed = new Set(groups.flatMap(([, types]) => types));
  const inList = ownList(), more = [];
  for (const type of on) if (!placed.has(type)) (groups.find(([name]) => name === inList[type]?.group)?.[1] || more).push(type);
  return [...groups, ['More', more]].map(([name, types]) => {
    const group = document.createElement('section');
    group.className = 'as-group';
    group.innerHTML = '<h3 class="as-title"></h3><div class="aw-grid"></div>';
    group.querySelector('.as-title').textContent = name;
    group.querySelector('.aw-grid').append(...types.filter((type) => WIDGET_TYPES[type]).map((type) => widgetCard(type, env)));
    if (env.wallpaper) group.style.setProperty('--aw-wall', `url(${JSON.stringify(env.wallpaper)})`);
    return group;
  });
}
