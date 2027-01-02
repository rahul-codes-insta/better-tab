// Planner mode: the new tab as a planner. Its pages are made of your widgets and of the same saved data they use
// (To-do's tasks, the connected calendar, each widget's own), plus what only a planner needs: its own events,
// habits, goals for the year and a journal (js/plan-store.js). Look: planner.css.
// The bar at the left: planner-bar.js. Calendar page: planner-calendar.js. Popup: planner-item.js.
import { esc, clock, clamp, ymd, addDays, dateOf, uid, minsOf, hhmm, nowMins, morph, plural, calm, I, ico } from './widget-kit.js';
import { toggleTask, dayName, addTask, newTask, sortTasks, taskOf, restoreTasks, patchTask } from './todo-core.js';
import { loadTodos, todos, changeTodos, watchTodos } from './todo-store.js';
import { openMenu } from './todo-pop.js';
import { linkOf, readCalendar, onLink, openCalendar as connectCalendar } from './calendar-link.js';
import { callIn } from './calendar-feed.js';
import { parseIcs } from '../widgets/agenda/widget.js';
import { WIDGET_TYPES, lookOf } from './widgets.js';
import { createCards, typeOf } from './planner-cards.js';
import { createToday } from './planner-today.js';
import { plan, journal, boards, content, money } from './plan-store.js';
import { createMoney } from './planner-money.js';
import { createSettings } from './planner-settings.js';
import { openWeek, openKeys, focusOf } from './planner-week.js';
import { createBoard } from './planner-board.js';
import { createJournal } from './planner-journal.js';
import { createContent } from './planner-content.js';
import { openScripts } from './scripts.js';
import { loadScripts, scriptPics, scripts, nameIt } from './scripts-store.js';
import { briefText } from './scripts-core.js';
import { createFocus } from './planner-focus.js';
import { createHabits } from './planner-habits.js';
import { createHealth } from './planner-health.js';
import { createGoals } from './planner-goals.js';
import { tidyPics } from './pics.js';
import { hasScene, showScene } from './scenes.js';
import { CARDS, MOODS, eventsOn, isDue, streak, weekOf, weekStart, placeCards, areaOf, readPlan, journalWords, catOf, tintOf, TINTS } from './planner-core.js';
import { calendarPage, LEFT, RIGHT } from './planner-calendar.js';
import { createBar, SETTINGS } from './planner-bar.js';
import { openItem, openLinked, closeItem, removeItem, putEvent, BIN } from './planner-item.js';
import { writeDay } from './journal-kit.js';
import { askName } from './planner-name.js';
import { startGuide, stopGuide } from './planner-guide.js';
import { welcome } from './planner-welcome.js';
import { note } from './quiet-errors.js';
import { createTools } from './planner-tools.js';
import { createEdit } from './planner-edit.js';
import { openFind } from './planner-find.js';
import { openNotes } from './notes.js';
import { openTodo } from './todo.js';
import { openMenuAt, closeMenuAt, M } from './planner-menu.js';

const PAGES = [
  ['today', 'Today', ico('<circle cx="12" cy="12" r="3.8"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M6 18l1.4-1.4M16.6 7.4L18 6"/>')],
  ['calendar', 'Calendar', ico('<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>')],
  ['board', 'Vision board', ico('<rect x="4" y="4.5" width="9" height="8" rx="2"/><path d="M16.5 6.5H20v8M13.5 12.5L18 13.5M7 16.5v3h8.5v-5"/>')],
  ['focus', 'Focus', ico('<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10M9.5 3h5"/>')],
  ['habits', 'Habits', ico('<circle cx="12" cy="12" r="8.5"/><path d="M8.2 12.3l2.6 2.6 5-5.4"/>')],
  ['health', 'Health', ico('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>')],
  ['content', 'Content', ico('<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M10.3 9.3v5.4l4.5-2.7z"/>')],
  ['journal', 'Journal', ico('<path d="M6 3.5h10.5a2 2 0 0 1 2 2v15H7.5A2.5 2.5 0 0 1 5 18V4.5a1 1 0 0 1 1-1z"/><path d="M5 18a2.5 2.5 0 0 1 2.5-2.5h11M9 8h6"/>')],
  ['money', 'Money', ico('<path d="M4.5 8.5v8.3a2.2 2.2 0 0 0 2.2 2.2H18a1.5 1.5 0 0 0 1.5-1.5V10A1.5 1.5 0 0 0 18 8.5H6.2a1.7 1.7 0 0 1 0-3.4H17"/><circle cx="15.8" cy="13.7" r=".6" fill="currentColor"/>')],
  ['goals', 'Goals', ico('<path d="M6 21V4M6 5h11l-2 3.5L17 12H6"/>')],
  ['ai', 'AI Integration', ico('<path d="M10.5 5.5c.7 4 2 5.3 6 6-4 .7-5.3 2-6 6-.7-4-2-5.3-6-6 4-.7 5.3-2 6-6zM18 3.5v4M16 5.5h4M18 16v4M16 18h4"/>')],
  ['settings', 'Settings', SETTINGS],
];
const CAM = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="6" width="12.5" height="12" rx="3"/><path d="M17 10.5l3.3-2.4a.45.45 0 0 1 .7.4v7a.45.45 0 0 1-.7.4L17 13.5z"/></svg>';
// Pages with widgets: how many cells they take across, a small widget being two. The planner's own card beside them gets
// the rest of the width. Pages without widgets are divided in 10 (or 12) and fill the window.
const STRIP = 14; // days in the bar at the bottom of Today

/**
 * env: st() → state.planner, save(), widget(type) → the widget whose data to use, copies(type) → all of them with their
 * mode's name, openFor(view, el, redraw) → its Settings, closeMenu(), settings(), apps, grid() → the page's widget cell and gap in px,
 * tiles(), appMenu(event): the apps in the bar at the left; place(width): that bar's width, the mode switch's or near it.
 */
export function createPlanner(root, env) {
  let page = 'today', sel = ymd(), today = ymd(), shown = false, ready = false, q = '', jday = ymd(), dragging = null, cols = 10, few = false, bc = 4, rows = 2, tall = 2, dayW = 2, strip = ymd(), ask = [], turned = [], undo = null, toastT = 0;
  let cal = { state: 'off', text: '', from: '', to: '', days: new Map() };
  const st = env.st, night = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => st().theme === 'dark' || (st().theme === 'auto' && night.matches);
  night.addEventListener('change', () => draw());
  /** The pages in your order: Today first, Settings last. */
  const moved = () => { const l = PAGES.slice(1, -1), at = (k) => { const i = st().order.indexOf(k); return i < 0 ? 99 : i; }; return st().order.length ? l.map((p, i) => [p, i]).sort(([a, i], [b, j]) => at(a[0]) - at(b[0]) || i - j).map(([p]) => p) : l; };
  const pageList = () => [PAGES[0], ...moved(), PAGES.at(-1)].filter(([k]) => !st().hide.includes(k));
  const first = () => weekStart(st().first);

  /* ---------------- everything that's on, by day ---------------- */
  function linked(from, to) {
    if (!cal.text) return cal.days;
    if (cal.from && from >= cal.from && to <= cal.to) return cal.days;
    const a = addDays(from, -31), b = addDays(to, 62), days = new Map();
    parseIcs(cal.text, Date.now(), +dateOf(a), +dateOf(addDays(b, 1))).forEach((ev, i) => {
      const end = ev.end && ev.end > ev.start ? ev.end : null, last = ymd(new Date((end || new Date(+ev.start + 1)) - 1));
      for (let day = ymd(ev.start), n = 0; day <= last && n < 120; day = addDays(day, 1), n++) {
        if (day < a || day > b) continue;
        const it = { kind: 'linked', key: `c${i}`, title: ev.title, ev, time: ev.allDay ? '' : n ? '00:00' : hhmm(ev.start.getHours() * 60 + ev.start.getMinutes()), to: ev.allDay || !end ? '' : ymd(end) === day ? hhmm(end.getHours() * 60 + end.getMinutes()) : '23:59' };
        days.set(day, [...(days.get(day) || []), it]);
      }
    });
    Object.assign(cal, { from: a, to: b, days });
    return days;
  }
  const taskItem = (t) => ({ kind: 'task', key: `t${t.id}`, id: t.id, title: t.text, day: t.due, time: t.time, to: '', done: !!t.done, repeat: t.repeat, pri: t.pri, move: !t.done && !t.repeat });
  const countdowns = () => (env.widget('countdown').data.list || []).filter((e) => e?.date);
  const isTodo = (it) => it.kind === 'task' || it.kind === 'post' || it.kind === 'bill'; // ticked off, rather than over at some hour
  function onDay(day, link, due) {
    const now = nowMins(), isNow = (it) => day === ymd() && it.time && minsOf(it.time) <= now && now < (it.to ? minsOf(it.to) : minsOf(it.time) + 60);
    const list = [
      ...eventsOn(plan.get(), day).map((e) => ({ kind: 'event', key: `e${e.id}`, id: e.id, title: e.title, day: e.day, end: e.end, time: e.time, to: e.to, repeat: e.repeat, place: e.place, cat: e.cat, c: e.c, move: !e.repeat })),
      ...(link.get(day) || []), ...(st().hide.includes('content') || st().off.includes('posts') ? [] : posts.onDay(day)), ...(due.get(day) || []),
      ...(st().off.includes('counts') ? [] : countdowns()).filter((e) => (e.rep === 'y' ? day.slice(4) === e.date.slice(4) : day === e.date)).map((e) => ({ kind: 'count', key: `d${e.id}`, title: e.name, time: '', to: '' })),
      ...todos().tasks.filter((t) => t.due === day).map(taskItem),
    ];
    for (const it of list) if (!isTodo(it)) it.live = isNow(it);
    const rank = (it) => (isTodo(it) && !it.time ? `3${it.done ? 1 : 0}` : it.time ? `2${it.time}` : '1');
    return list.sort((a, b) => rank(a).localeCompare(rank(b)));
  }
  const index = (from, to) => { const link = linked(from, to), due = st().hide.includes('money') || st().off.includes('bills') ? new Map() : cash.between(from, to), map = new Map(); for (let d = from; d <= to; d = addDays(d, 1)) map.set(d, onDay(d, link, due)); return map; };
  const find = (key, day) => (key[0] === 't' ? (taskOf(todos(), key.slice(1)) ? taskItem(taskOf(todos(), key.slice(1))) : null) : index(day, day).get(day).find((it) => it.key === key));
  const marked = (day) => env.copies('calendar').some(({ w }) => w.data?.marks?.[day]);

  async function readCal() {
    const url = linkOf(null);
    if (!url) { cal = { state: 'off', text: '', from: '', to: '', days: new Map() }; return draw(); }
    try {
      const got = await readCalendar(url);
      if (got.text !== cal.text || cal.state !== 'on') { cal = { state: 'on', text: got.text, from: '', to: '', days: new Map() }; draw(); }
    } catch { if (cal.state !== 'on') { cal.state = 'bad'; draw(); } }
  }

  /* ---------------- pieces ---------------- */
  // Everything on a page sits on the widgets' own grid: c cells across, r down.
  const at = (c, r) => `style="grid-column:span ${few ? cols : Math.min(c, cols)};grid-row:span ${r}"`;
  const box = (c, r, cls, html, attrs = '') => `<section class="widget theme-own no-name pl-w ${cls}" ${at(c, r)} ${attrs}><div class="w-body"><div class="dw">${html}</div></div></section>`;
  /** The top of a card: a big line, and a few words below it. */
  const WIDER = ico('<path d="M14.500 5H19v14h-4.500M5 5v14M8.500 12H15M12.500 9.500L15 12l-2.500 2.500"/>'), SLIMMER = ico('<path d="M9.500 5H5v14h4.500M19 5v14M15.500 12H9M11.500 9.500L9 12l2.500 2.500"/>');
  const head = (big, small, end = '') => `<div class="pl-head"><b class="pl-big">${big}</b><div class="pl-foot"><p>${small}</p>${end}</div></div>`;
  const tick = (it) => `<button type="button" class="pl-tick" role="checkbox" aria-checked="${it.done}" aria-label="Done: ${esc(it.title)}" data-a="${{ post: 'ctick', bill: 'btick' }[it.kind] || 'tick'}" data-id="${it.id}" data-day="${it.day}">${I.check}</button>`;
  const lineOf = (it) => (it.kind === 'count' ? '#d5d8e0' : tintOf(plan.get(), it));
  const ends = (it) => (it.live ? `Now, until ${clock(it.to || hhmm(minsOf(it.time) + 60))}` : it.time ? `${clock(it.time)}${it.to && !isTodo(it) ? ` - ${clock(it.to)}` : ''}` : isTodo(it) ? it.sum || '' : 'All day');
  const rowOf = (it, day, when = ends(it), cls = '') => `<div class="pl-row ${it.kind}${it.done ? ' done' : ''}${it.live ? ' live' : ''}${cls}" data-k="${esc(it.key)}" ${isTodo(it) && !it.c ? '' : `style="--c:${it.tag ? it.c : lineOf(it)}"`} ${it.move ? 'draggable="true"' : ''} data-item="${esc(it.key)}" data-day="${day}">${isTodo(it) ? tick(it) : '<i class="pl-line"></i>'}<button type="button" class="pl-row-t" data-a="open" data-item="${esc(it.key)}" data-day="${day}"><b>${esc(it.title)}</b>${it.tag ? `<u class="pl-tag">${it.idea ? 'Idea' : it.done ? 'Posted' : day === ymd() ? 'Post today' : 'Post'}</u>` : ''}${when ? `<span>${esc(when)}</span>` : ''}</button></div>`;
  const taskRow = (t) => rowOf(taskItem(t), t.due || today, t.due && t.due < today ? dayName(t.due, today, 'short') : undefined);
  const callOf = (it) => (it.kind === 'linked' ? callIn(`${it.ev.loc} ${it.ev.url}`) : it.kind === 'event' ? callIn(it.place || '') : null);
  const add = (a, name, more = '') => `<button type="button" class="pl-add" data-a="${a}" ${more} aria-label="${name}" title="${name}">${I.plus}</button>`;
  const P = { st, index, first, marked, tick, taskRow, lineOf, at, box, set: (v) => { Object.assign(st(), v); env.save(); }, toast, draw: () => draw(), go: (k) => go(k), calState: () => cal.state, dark: () => isDark(), timer: () => focus.hear(), setPost: (...a) => posts.setDay(...a), callOf, find, main: () => main, taskMenu: (id) => itemMenu(taskItem(taskOf(todos(), id))), setUp: (t) => setUp(t, root) };
  // Posts have a calendar of their own on Content, so they stay out of this one.
  const events = (from, to) => new Map([...index(from, to)].map(([d, l]) => [d, l.filter((it) => it.kind !== 'post')]));
  const calendar = calendarPage({ ...P, index: events }), board = createBoard({ toast, draw: () => draw() }), posts = createContent(P), cash = createMoney(P, env), focus = createFocus(P, env), habits = createHabits(P), health = createHealth(P, env), aims = createGoals(P, env), diary = createJournal({ ...P, top: (...a) => top(...a), steps: (...a) => steps(...a), short: (d) => short(d), weekday: (d) => weekday(d) });
  const prefs = createSettings(P, env, { pages: moved, calendar: () => cal.state, keys: openKeys, guide: () => guide() });
  const lookBack = () => openWeek({ first, widget: env.widget, hidden: () => st().hide });

  /* ---------------- your widgets, on a page ---------------- */
  // One without a card of the planner's own: it's drawn as itself, and today.css takes its background away.
  function mount(el) {
    const { type, size } = el.dataset, t = WIDGET_TYPES[type], src = env.widget(type), look = type === 'pet' ? lookOf(src) : isDark() ? 'glass' : 'white'; // on a coloured card; the pet brings its own place
    const w = { id: `plan-${type}`, type, size, sz: 2, get data() { return src.data; }, set data(v) { src.data = v; } };
    const redraw = () => { if (el.isConnected) mount(el); };
    const card = document.createElement('section');
    card.className = `widget no-name type-${type} size-${size}${look === 'own' ? ' theme-own' : look !== 'glass' ? ` bg-${look}` : ''}`;
    card.innerHTML = '<div class="w-body"></div>';
    el.replaceChildren(card);
    try {
      t.mount(card.firstChild, w, { save: env.save, settings: env.settings, apps: env.apps, setCount() {}, openSettings: () => env.openFor(w, el, redraw), connect: () => env.openFor(w, el, redraw), refresh: redraw });
    } catch (e) { console.warn(`${type} could not be drawn in the planner`, e); card.firstChild.textContent = t.name; }
    el.openSettings = () => env.openFor(w, el, redraw);
  }
  const setUp = (type, btn) => { const src = env.widget(type), w = { id: `plan-set-${type}`, type, size: '4x4', sz: 2, get data() { return src.data; }, set data(v) { src.data = v; } }; env.openFor(w, btn, () => draw()); };

  /* ---------------- pages ---------------- */
  const hello = () => { const h = new Date().getHours(); return `${st().say ? st().say : h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Good night'}${st().name ? `, ${st().name}` : ''}`; };
  const short = (d) => dateOf(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), weekday = (d, w = 'long') => dateOf(d).toLocaleDateString(undefined, { weekday: w });
  const longDay = (d) => dateOf(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const top = (title, sub = '', end = '') => `<header class="pl-top"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${end}</header>`;
  const steps = (a, b, c, n = '') => `<span class="pl-steps"><button type="button" class="pl-ic" data-a="${a}" data-n="-1" aria-label="${b}">${LEFT}</button><button type="button" class="pl-ic" data-a="${a}" data-n="1" aria-label="${c}" ${n}>${RIGHT}</button></span>`;
  const grid = (html) => `<div class="pl-grid fill">${html}</div>`;
  const pages = {
    today() {
      const days = Array.from({ length: STRIP }, (_, i) => addDays(strip, i)), map = index(strip, days[STRIP - 1]), list = map.get(sel) || index(sel, sel).get(sel);
      const late = sel === today && !st().off.includes('late') ? sortTasks(todos().tasks.filter((t) => t.due && t.due < today && !t.done), 'due') : [];
      const now = nowMins(), over = (it) => sel === today && !isTodo(it) && it.time && !it.live && minsOf(it.time) < now;
      const rows = [...list.filter((it) => !over(it)), ...list.filter(over)]; // what's over goes last
      const left = late.length + list.filter((it) => !it.done && !over(it)).length;
      const next = sel === today && list.find((it) => it.time && callOf(it) && minsOf(it.time) - now <= 10 && (it.live || minsOf(it.time) >= now));
      const join = next ? `<a class="pl-join" href="${esc(callOf(next).url)}" target="_blank" rel="noopener noreferrer" aria-label="Join ${esc(next.title)}">${CAM}Join now</a>` : '';
      const lineUp = (l) => l.map((it) => rowOf(it, sel, undefined, over(it) ? ' over-now' : '')).join(''), loose = (it) => isTodo(it) && !it.time;
      const timed = lineUp(rows.filter((it) => !loose(it))), open = late.map((t) => taskRow(t)).join('') + lineUp(rows.filter(loose));
      const part = (name, html) => (html ? `<div class="pl-part" data-k="${name}"><small>${name}</small>${html}</div>` : '');
      const on = cardsNow(), aim = !on.includes('week') && focusOf(today, first()), at0 = dateOf(days[0]);
      // Kept in one order in the page and put in yours by CSS, so that moving one doesn't draw it again.
      const spots = lay(on);
      const board = `${on.map((c, i) => [c, i]).sort(([a], [b]) => a.localeCompare(b)).map(([c, i]) => cards.card(c, i, spots[i], edit.over(c))).join('')}${edit.more(areaOf(spots.at(-1)))}`;
      return `<div class="hq"><div class="hq-top" data-k="top"><div class="scene" data-k="scene" data-keep="scene" hidden></div><header class="pl-hello"><p>${esc(longDay(today))}<span>${esc(clock(hhmm(now)))}</span></p><h1>${esc(hello())}</h1><p class="pl-aim" ${aim ? '' : 'hidden'}>${esc(aim || '')}</p>
          <div class="hq-bar"><form class="pl-ask pl-glass" data-f="ask"><input name="t" maxlength="400" autocomplete="off" placeholder="Add to your day, like gym at 8" aria-label="Add to your day"><button aria-label="Add" title="Add">${I.plus}</button><div class="pl-hint" data-keep="hint" data-k="hint" aria-live="polite"></div></form>${edit.button()}</div></header></div>
        <div class="hq-grid" data-k="grid">${box(4, 4, 'pl-day', `${head(esc(short(sel)), `<b>${esc(sel === today ? 'Today' : sel === addDays(today, 1) ? 'Tomorrow' : weekday(sel))}</b><span>${left ? `${left} to go` : rows.length ? 'All done' : 'Nothing planned'}</span>${late.length ? `<button type="button" class="pl-late" data-a="catch" title="Move late tasks to today">Move ${late.length} late to today</button>` : ''}`, join)}
            <div class="pl-list pl-scroll${timed && open ? ' both' : ''}" data-drop="${sel}">${part('Schedule', timed)}${part('To do', open)}${timed || open ? '' : '<p class="pl-dim">A free day. Add something, or enjoy it.</p>'}</div>${add('new', 'Add', `data-day="${sel}"`)}${few ? '' : `<button type="button" class="pl-ic pl-wider" data-a="wider" aria-pressed="${st().wide}" aria-label="${st().wide ? 'Smaller' : 'Bigger'}" title="${st().wide ? 'Smaller' : 'Bigger'}">${st().wide ? SLIMMER : WIDER}</button>`}`)}${board}</div></div>${edit.done()}
        <nav class="pl-days pl-glass" aria-label="Days"><button type="button" class="pl-mon" data-a="strip0" title="Back to today"><b>${esc(at0.toLocaleDateString(undefined, { month: 'short' }))}</b><small>${at0.getFullYear()}</small></button>
          <div class="pl-strip" style="--i:${days.indexOf(sel)}">${days.map((d) => { const l = map.get(d).filter((it) => !it.done), wd = dateOf(d).getDay(), one = d.endsWith('-01'); return `<button type="button" data-a="sel" data-day="${d}" class="${d === today ? 'now' : ''}${d === sel ? ' sel' : ''}${d < today ? ' gone' : ''}${wd % 6 ? '' : ' rest'}${wd === first() && d !== days[0] ? ' new' : ''}${one ? ' one' : ''}" aria-pressed="${d === sel}" aria-label="${esc(longDay(d))}, ${l.length || 'nothing'} planned"><small>${one ? dateOf(d).toLocaleDateString(undefined, { month: 'short' }) : weekday(d, 'short')}</small><b>${+d.slice(8)}</b><em>${l.slice(0, 4).map((it) => `<i style="--c:${isTodo(it) && !it.c ? '#dcdce8' : it.c || lineOf(it)}"></i>`).join('')}</em></button>`; }).join('')}</div>
          <span class="pl-steps"><button type="button" class="pl-ic" data-a="strip" data-n="-1" aria-label="Week before" title="Week before">${LEFT}</button><button type="button" class="pl-ic" data-a="strip" data-n="1" aria-label="Week after" title="Week after">${RIGHT}</button></span></nav>`;
    },
    calendar: () => calendar.view(),
    board: () => board.view(),
    content: () => posts.view(),
    money: () => cash.view(),
    goals: () => aims.view(),
    habits: () => habits.view(),
    health: () => health.view(),
    focus: () => focus.view(),
    journal: () => diary.view(jday, today, q),
    ai: () => '<div class="pg"><section class="pg-board"><header class="pg-top"><h1>AI Integration</h1></header><section class="pg-card"><p class="pg-soon">AI integrations coming soon</p></section></section></div>',
    settings: () => prefs.view(),
  };
  let editing = null;

  /** Where each of Today's cards goes, and the place for one more. */
  /** Each layout (how many across, how wide the day is, with or without moving pictures) remembers where its widgets were put. hand: the one being dragged, and the place it's over. */
  const layout = () => `${bc}:${dayW}${root.classList.contains('still') ? ':s' : ''}`;
  const lay = (l, hand) => {
    const most = few ? bc : Math.max(2, bc - dayW), at = st().spots[layout()] || {};
    return placeCards(l.map((t) => { const [w, h] = cards.sizeOf(t).split('x').map(Number); return { w: Math.min(w, most), h, at: t === hand?.t ? hand.at : at[t] }; }), { cols: bc, day: dayW, tall, first: hand ? l.indexOf(hand.t) : -1 });
  };
  const keepSpots = (l, at) => { st().spots = { ...st().spots, [layout()]: { ...st().spots[layout()], ...Object.fromEntries(l.map((t, i) => [t, [at[i].r, at[i].c]])) } }; };
  const cardsNow = () => st().cards.filter((c) => typeOf(c));
  const mind = createToday(P, { saveAsk: (l) => saveAsk(l), sel: () => sel, hidden: () => st().hide, idea: (t) => posts.idea(t) });
  const cards = createCards(P, env, { week: mind.week, brain: mind.brain });
  const edit = createEdit(P, { cards: cardsNow, all: () => CARDS.filter((c) => typeOf(c)), sizes: cards.sizes, sizeOf: cards.sizeOf, info: cards.info, lay, keepSpots, across: () => bc, main: () => main });

  /* ---------------- drawing ---------------- */
  root.innerHTML = '<aside class="pl-side"></aside><div class="pl-main"></div><div class="pl-corner"></div><div class="pl-toast" role="status" hidden><span></span><button type="button">Undo</button></div>';
  const main = root.querySelector('.pl-main'), toastEl = root.querySelector('.pl-toast');
  const bar = createBar(root.querySelector('.pl-side'), { tiles: env.tiles, appMenu: env.appMenu, pages: pageList, go: (to) => go(to) });
  /** Is there a moving picture behind the greeting? */
  const moving = () => st().pics && hasScene(st().tint);
  /** Today scrolls: the top with the greeting (--top), then the day and the widgets, bc beside each other. Other pages are divided in ten. */
  function fit() {
    const small = innerWidth < 760, { cell, gap } = env.grid(), wide = env.place(innerWidth), g = 14;
    const side = (small ? 10 : 26) + wide + (small ? 14 : 26), room = innerWidth - side - (small ? 10 : 26), vars = [['--bar', `${wide}px`], ['--side', `${side}px`]];
    let u = clamp((innerHeight - 104 - 70) / (4 + 3 * (gap / cell)), clamp(cell, 50, 62), Math.max(cell, 62));
    cols = 10; few = room < 640; if (few) u = Math.min(cell, 74);
    if (page === 'today') {
      few = room < 860;
      // The first screen ends with a whole row, whatever its height; the rows below only come in by scrolling. Too low for two rows: the top fills it.
      const high = innerHeight - 22 - (small ? 14 : 26) - (st().bar ? (small ? 118 : 74) + g : 0), pic = moving(), still = !st().pics && !few;
      bc = few ? clamp(Math.round((room + g) / (196 + g)), 2, 4) : clamp(Math.round((room + g) / (194 + g)), 4, 10);
      rows = 2; // the day is as high as both
      const across = (room - (bc - 1) * g) / bc, ideal = clamp(high * 0.44, pic ? 290 : 250, 470);
      let down = clamp((high - ideal - rows * g) / rows, 150, 330), top = high - rows * (down + g);
      const least = pic ? 226 : 200; // the greeting clear of the buttons over it
      if (top < least) { down = (high - least - rows * g) / rows; top = least; }
      if (down < 138) { rows = 0; top = high; down = 170; }
      if (still) { // pictures off: the greeting is above the day at the left, and the widgets start beside it, under the buttons at the top right
        const free = high - 56;
        rows = Math.max(2, Math.round((free + g) / (196 + g))); down = (free - (rows - 1) * g) / rows;
        if (down < 138) { rows = 0; down = 170; }
      }
      tall = rows || 2;
      root.classList.toggle('still', still);
      dayW = few ? bc : st().wide ? Math.max(3, Math.round(bc * 0.45)) : 2;
      vars.push(['--dw', dayW], ['--dr', tall], ['--top', `${top}px`], ['--bc', bc], ['--rh', `${down}px`]);
      u = (Math.min(across, down) - g) / 2;
    }
    for (const [name, v] of [['--wu', `${u}px`], ['--wg', `${page === 'today' ? g : u * (gap / cell)}px`], ['--wgy', `${u * (gap / cell)}px`], ['--n', cols], ...vars]) root.style.setProperty(name, v);
    root.classList.toggle('few', few);
  }
  /* Another theme, light or dark, or the moving pictures on or off: the page turns into its new look instead of jumping.
     The browser fades between the two, and what's named here glides from its old place to its new one. */
  let worn = '', turning = false, lastTurn = null;
  const look = () => `${st().tint} ${isDark()} ${st().pics}`;
  /** Gives the pieces their names, or takes them away. */
  function name(on) {
    const put = (el, n) => { if (!el) return; el.style.viewTransitionName = on ? n : ''; el.style.viewTransitionClass = on && /^pv-(t-|ask|edit|btn)/.test(n) ? 'round' : ''; }, one = (q, n) => put(document.querySelector(q), n);
    one('#profiles', 'pv-btn');
    for (const el of root.querySelectorAll('.pl-tools > .pl-tool')) put(el, `pv-t-${el.dataset.t || (el.matches('.pl-timer') ? 'timer' : 'next')}`);
    if (page !== 'today' && on) return;
    const hq = main.querySelector('.hq'), box = hq?.getBoundingClientRect();
    one('.pl-main .scene:not([hidden])', 'pv-scene'); one('.pl-hello > p', 'pv-date'); one('.pl-hello h1', 'pv-hello'); one('.hq-bar > .pl-ask', 'pv-ask'); one('.hq-bar > .pl-edit-b', 'pv-edit'); one('.pl-main > .pl-page > .pl-days', 'pv-days');
    // only what's fully in sight: the rest would slide over the bar of days
    for (const el of main.querySelectorAll('.hq-grid > *')) { const b = el.getBoundingClientRect(); if (!on || (b.top >= box.top - 1 && b.bottom <= box.bottom + 1)) put(el, el.classList.contains('pl-day') ? 'pv-day' : `pv-c-${el.dataset.type || 'more'}`); }
  }
  function draw() {
    if (turning) return; // it's about to be drawn
    if (!shown || !ready || dragging || prefs.busy() || calendar.busy()) return;
    const now = look(), html = document.documentElement;
    if (!worn || worn === now || !root.classList.contains('in') || calm() || document.hidden || !document.startViewTransition) { worn = now; paint(); return; }
    if (lastTurn) { for (const a of document.getAnimations()) if (a.effect?.pseudoElement?.startsWith('::view-transition')) a.playbackRate = 4; return; } // pressed again: this one hurries up, then the next begins
    worn = now; turning = true; name(true); html.classList.add('pv');
    const t = lastTurn = document.startViewTransition(() => { name(false); turning = false; paint(); name(true); });
    t.ready.catch(() => {}); // the next one came before this was done
    t.finished.finally(() => { lastTurn = null; name(false); html.classList.remove('pv'); if (look() !== worn) draw(); });
  }
  function paint() {
    if (today !== ymd()) { if (sel === today || sel < ymd()) sel = ymd(); if (strip === today) strip = ymd(); if (jday === today) jday = ymd(); today = ymd(); }
    if (st().hide.includes(page)) page = 'today';
    const light = !isDark(); root.classList.toggle('light', light); document.body.classList.toggle('pl-light', light); document.body.dataset.tint = st().tint;
    document.body.classList.toggle('pl-today', page === 'today'); document.body.classList.toggle('pl-pic', page === 'today' && moving());
    for (const [c, on] of [['nodays', !st().bar], ['noapps', !st().apps]]) root.classList.toggle(c, on);
    fit();
    bar.draw(page);
    const t = document.createElement('template');
    t.innerHTML = `<div class="pl-main"><div class="pl-page pl-p-${page}" data-k="${page}">${pages[page]()}</div></div>`;
    morph(main, t.content.firstElementChild);
    for (const el of main.querySelectorAll('.pl-slot:empty')) mount(el);
    if (page === 'today') { if (root.classList.contains('still')) root.style.setProperty('--hello', `${main.querySelector('.pl-hello').offsetHeight + 16}px`); cards.after(); const pic = main.querySelector('.scene'); pic.hidden = !moving(); showScene(pic.hidden ? null : pic, st().tint, light); } else showScene(null);
    root.classList.toggle('editing', edit.going());
    if (page === 'journal') diary.after(main, jday, today);
    if (page === 'calendar') calendar.after(main);
    if (page === 'board') board.after(main);
    if (page === 'content') posts.after(main);
    if (page === 'focus') focus.after(main);
    tools.draw();
  }
  const on2 = (day) => (index(day, day).get(day) || []).map((it) => ({ ...it, on: day }));
  const tools = createTools(root.querySelector('.pl-corner'), {
    day: () => today, today: () => on2(today), tomorrow: () => on2(addDays(today, 1)), color: (it) => (it.kind === 'task' ? 'currentColor' : lineOf(it)), call: callOf,
    late: () => todos().tasks.filter((t) => t.due && t.due < today && (!t.done || ymd(new Date(t.done)) === today)).map(taskItem), // also the ones caught up on today
    habits: () => plan.get().habits.filter((h) => isDue(h, today)).map((h) => ({ id: h.id, name: h.name, done: h.done[today] })),
    timer: () => env.widget('pomodoro').data, save: env.save, timerChanged: () => { focus.hear(); draw(); }, timerOver: (was) => focus.over(was), act: (...a) => act(...a), begin: (box) => focus.begin(page, box), find: () => openSearch(), hidden: () => st().tools, toast, dark: isDark, theme: () => { P.set({ theme: isDark() ? 'light' : 'dark' }); draw(); }, tint: () => st().tint, pics: { has: () => page === 'today' && hasScene(st().tint), on: () => st().pics, turn: () => { P.set({ pics: !st().pics }); draw(); } }, setTint: (tint) => { P.set({ tint }); draw(); },
  });
  /** Everything with these words in it, soonest first. */
  function search(text) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean), has = (...t) => { const all = t.join(' ').toLowerCase(); return words.every((w) => all.includes(w)); };
    const out = pageList().filter(([, n]) => has(n)).map(([k, n]) => ({ kind: 'Page', title: n, go: () => go(k) }));
    if (has('Your week, look back, review')) out.push({ kind: 'Page', title: 'Your week', go: lookBack });
    if (!words.length) return out;
    const seen = new Set(), days = index(addDays(today, -60), addDays(today, 180)), order = [...days.keys()].sort((a, b) => (a < today) - (b < today) || (a < today ? b.localeCompare(a) : a.localeCompare(b)));
    for (const d of order) for (const it of days.get(d)) if (!isTodo(it) && !seen.has(it.title) && has(it.title, it.place || '')) { seen.add(it.title); /* a repeating one shows once */ out.push({ kind: it.kind === 'count' ? 'Countdown' : 'Event', title: it.title, sub: `${dayName(d, today)}${it.time ? `, ${clock(it.time)}` : ''}`, go: () => { sel = d; if (d < strip || d > addDays(strip, STRIP - 1)) strip = d < today ? d : addDays(d, -3); go('today'); draw(); } }); }
    for (const t of todos().tasks) if (has(t.text, t.note || '')) out.push({ kind: t.done ? 'Done' : 'Task', title: t.text, sub: t.due ? dayName(t.due, today) : 'Later', go: () => openItem({ kind: 'task', id: t.id }, { toast }) });
    for (const h of plan.get().habits) if (has(h.name)) out.push({ kind: 'Habit', title: h.name, go: () => { go('habits'); habits.open(h.id); } });
    for (const g of plan.get().year) if (has(g.t)) out.push({ kind: 'Goal', title: g.t, sub: String(g.y), go: () => { aims.to(g.y); go('goals'); draw(); aims.open(g.id); } });
    for (const [k, e] of Object.entries(journal.get().days).sort().reverse()) if (has(journalWords(e))) out.push({ kind: 'Journal', title: journalWords(e).replace(/\s+/g, ' ').slice(0, 90), sub: dayName(k, today), go: () => { jday = k; go('journal'); draw(); } });
    for (const x of posts.find(has)) out.push({ ...x, go: () => posts.open(x.id) });
    for (const s of scripts.get().list) if (has(nameIt(s), briefText(s.brief), ...s.v.map((v) => v.t))) out.push({ kind: 'Script', title: nameIt(s), sub: { ready: 'Writing', done: 'Done' }[s.stage] || 'Idea', go: () => openScripts(s.id) });
    for (const x of cash.find(has)) out.push({ ...x, go: () => { x.to(); go('money'); draw(); } });
    for (const x of board.find(has)) out.push({ ...x, go: () => { go('board'); board.goTo(x.board, x.id); } });
    return out.slice(0, 40);
  }
  /** Search, with what's quick to do before anything is typed. */
  function openSearch() {
    const theme = () => { P.set({ tint: TINTS[(TINTS.findIndex(([k]) => k === st().tint) + 1) % TINTS.length][0] }); draw(); }, day = page === 'today' ? sel : today, shows = (k) => !st().hide.includes(k), run = env.widget('pomodoro').data.run?.running, same = !env.settings().appsNewTab;
    const kind = (b) => ({ notes: () => openNotes(), todo: () => openTodo(), scripts: () => openScripts() })[b];
    openFind({
      search, pages: () => pageList().map((p) => [...p, () => go(p[0])]), engine: () => env.settings().searchEngine || 'google', openNote: (id) => openNotes(id),
      quick: () => [
        { icon: M.day, c: 'sky', title: 'Add an event', go: () => openItem({ kind: 'event', day }, { toast }) }, { icon: M.check, c: 'mint', title: 'Add a task', go: () => openItem({ kind: 'task', day }, { toast }) },
        { icon: M.edit, c: 'yellow', title: 'Write a note', go: () => openNotes(null, { create: true }) }, { icon: run ? M.pause : M.play, c: 'peach', title: run ? 'Pause focus' : 'Start focus', go: () => tools.focus() },
        shows('content') && { icon: PAGES.find(([k]) => k === 'content')[2], c: 'coral', title: 'New post', go: () => { go('content'); act('newpost', { dataset: {} }); } }, { icon: M.undo, c: 'lilac', title: 'Look back at your week', go: lookBack }, { icon: M.hue, c: 'rose', title: 'Next theme', go: theme }, { icon: isDark() ? M.sun : M.moon, c: 'grey', title: isDark() ? 'Light' : 'Dark', go: () => { P.set({ theme: isDark() ? 'light' : 'dark' }); draw(); } },
      ].filter(Boolean),
      apps: () => env.apps.all().map((a) => ({ name: a.name, url: a.url, icon: env.apps.icon(a), go: kind(a.builtin) || (() => { if (same) location.href = a.url; else window.open(a.url, '_blank', 'noopener'); }) })),
      read(text) {
        const l = readPlan(text, { lists: todos().lists }).map((p) => ({ ...p, day: p.day || today }));
        if (!l.length) return null;
        const [p] = l;
        return { title: l.length > 1 ? `Add ${l.length} things` : `Add “${p.title}”`, sub: `${p.kind === 'task' ? 'Task' : 'Event'}, ${dayName(p.day, today).toLowerCase()}${p.time ? ` at ${clock(p.time)}` : ''}`, go: () => { saveAsk(l); toast(l.length === 1 ? `Added to ${dayName(p.day, today)}` : `${l.length} added`); draw(); } };
      },
    });
  }
  const go = (to) => { if (page === to) return; if (page === 'today') mind.leave(); if (page === 'board') board.leave(); if (page === 'journal') diary.leave(); if (page === 'calendar') calendar.leave(); if (page === 'focus') focus.leave(); if (page === 'money') cash.leave(); page = to; editing = null; edit.stop(); env.closeMenu(); closeMenuAt(); closeItem(); draw(); main.scrollTop = 0; if (st().start === 'last' && page !== 'settings') P.set({ last: page }); };
  /** A look around: what lives where. */
  const guide = () => { if (shown) startGuide({ root, page: () => page, go, has: (k) => pageList().some(([x]) => x === k) }, () => P.set({ toured: true })); };
  const guideSoon = (ms) => { if (!st().toured) setTimeout(() => { if (shown && !st().toured && !document.querySelector('.pl-scrim')) guide(); }, ms); };
  function toast(text, back = null) {
    toastEl.firstChild.textContent = text; undo = back;
    toastEl.lastChild.hidden = !back; toastEl.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; undo = null; }, back ? 7000 : 2500);
  }
  toastEl.lastChild.addEventListener('click', () => { const back = undo; toastEl.hidden = true; undo = null; back?.(); });

  /* ---------------- the line on Today ---------------- */
  /** Saves what was read from a line, as events and tasks. */
  function saveAsk(l) {
    const list = l.map((p) => ({ ...p, id: uid() })), evs = list.filter((p) => p.kind === 'event'), ts = list.filter((p) => p.kind === 'task').map((p) => newTask({ id: p.id, text: p.title, due: p.day, time: p.time, repeat: p.repeat, pri: p.pri, ...(p.list ? { list: p.list } : {}) }));
    if (evs.length) plan.change((d) => { for (const e of evs) if (!d.events.some((x) => x.id === e.id)) d.events.push({ id: e.id, title: e.title, day: e.day, end: '', time: e.time, to: e.to, repeat: e.repeat, skip: [], place: '', note: '' }); });
    if (ts.length) changeTodos((d) => { for (const t of ts) addTask(d, t); });
    return list;
  }
  const askBox = () => main.querySelector('.pl-ask input');
  function readAsk() {
    ask = readPlan(askBox().value, { lists: todos().lists }).map((p, i) => ({ ...p, kind: turned[i] && (turned[i] === 'task' || p.day || p.time) ? turned[i] : p.kind }));
    // A plain line goes to the day that's open; "tomorrow" and the like win.
    for (const p of ask) { if (!p.day) p.day = sel; }
    main.querySelector('.pl-hint').innerHTML = ask.map((p, i) => `<div><b>${esc(p.title)}</b><button type="button" data-a="turn" data-n="${i}" title="Change to ${p.kind === 'task' ? 'an event' : 'a task'}">${p.kind === 'task' ? 'Task' : 'Event'}</button><span>${esc(dayName(p.day, today))}${p.time ? `, ${esc(clock(p.time))}${p.to ? ` to ${esc(clock(p.to))}` : ''}` : ''}${p.repeat ? ', repeats' : ''}</span></div>`).join('');
  }
  /** What was just added flies from the line to its place in the day, or to its date below. */
  function fly(p, from, i) {
    const row = main.querySelector(`.pl-day [data-k="${p.kind === 'task' ? 't' : 'e'}${p.id}"]`), to = row || main.querySelector(`.pl-strip [data-day="${p.day}"]`);
    if (!to || calm()) return;
    to.scrollIntoView({ block: 'nearest' });
    if (row) for (const a of row.getAnimations()) a.finish(); // at rest, so its place is right
    const ghost = document.createElement('div'), end = to.getBoundingClientRect(), delay = i * 90, duration = 640;
    ghost.className = 'pl-fly'; ghost.innerHTML = '<span></span>'; ghost.firstChild.textContent = p.title;
    root.append(ghost);
    const w = ghost.offsetWidth, h = ghost.offsetHeight, x = from.left - 14, y = from.top + (from.height - h) / 2, land = delay + duration, ease = 'cubic-bezier(.5, 0, .15, 1)';
    Object.assign(ghost.style, { left: `${x}px`, top: `${y}px` });
    if (row) {
      // It turns into the row: a lime pill the size of the row, which then fades and leaves the row itself.
      const b = row.querySelector('b').getBoundingClientRect(), box = { width: `${end.width}px`, height: `${end.height}px` }, at = `translate(${end.left - x}px, ${end.top - y}px)`, all = land + 620, o = (ms) => ms / all;
      ghost.animate([
        { opacity: 0, transform: 'translate(0, 6px)', width: `${w}px`, height: `${h}px`, easing: 'ease-out' },
        { opacity: 0, transform: 'translate(0, 6px)', width: `${w}px`, height: `${h}px`, offset: o(delay), easing: 'cubic-bezier(.2, .7, .3, 1)' },
        { opacity: 1, transform: 'translate(0, -10px)', width: `${w}px`, height: `${h}px`, offset: o(delay + 150), easing: ease },
        { opacity: 1, transform: at, ...box, background: 'var(--p-lime)', offset: o(land), easing: 'ease' },
        { opacity: 0.75, transform: at, ...box, background: 'var(--p-lime)', boxShadow: '0 0 0 rgba(0,0,0,0)', offset: o(land + 160), easing: 'ease' },
        { opacity: 0, transform: at, ...box, background: 'var(--p-lime)', boxShadow: '0 0 0 rgba(0,0,0,0)' },
      ], { duration: all, fill: 'both' }).finished.then(() => ghost.remove(), () => ghost.remove());
      ghost.firstChild.animate([{ transform: 'none', opacity: 1, easing: ease }, { transform: `translateX(${b.left - end.left - 16}px)`, opacity: 1, offset: 0.86 }, { transform: `translateX(${b.left - end.left - 16}px)`, opacity: 0 }], { duration: duration - 30, delay: delay + 150, fill: 'both' });
      row.animate([{ opacity: 0 }, { opacity: 0, offset: (land - 60) / (land + 160) }, { opacity: 1 }], { duration: land + 160 });
      row.querySelector('.pl-tick, .pl-line')?.animate([{ scale: '0' }, { scale: '0', offset: (land - 40) / (land + 320), easing: 'cubic-bezier(.3, 1.7, .5, 1)' }, { scale: '1' }], { duration: land + 320 });
      return;
    }
    const dx = end.left + end.width / 2 - w / 2 - x, dy = end.top + (end.height - h) / 2 - y;
    ghost.animate([
      { opacity: 0, transform: 'none' },
      { opacity: 1, transform: 'translate(0, -10px)', offset: 0.22, easing: ease },
      { opacity: 1, transform: `translate(${dx}px, ${dy}px)`, background: 'var(--p-lime)', offset: 0.86 },
      { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(.4)`, background: 'var(--p-lime)' },
    ], { duration, delay, fill: 'both' }).finished.then(() => ghost.remove(), () => ghost.remove());
    to.animate([{ translate: '0 0' }, { translate: '0 -7px' }, { translate: '0 0' }], { duration: 380, delay: delay + duration * 0.86, easing: 'ease-out' });
  }
  main.addEventListener('input', (e) => {
    if (e.target.closest('.pl-ask')) { if (!e.target.value) turned = []; readAsk(); }
    if (e.target.matches('[data-find]')) { q = e.target.value.trim(); draw(); }
  });

  /* ---------------- what the buttons do ---------------- */
  const on = {
    ...calendar.on, ...edit.on, ...cards.on, ...mind.on, ...board.on, ...diary.on, ...posts.on, ...cash.on, ...prefs.on, ...focus.on, ...habits.on, ...health.on, ...aims.on, week: () => { lookBack(); return false; },
    catch: () => {
      const was = todos().tasks.filter((t) => t.due && t.due < today && !t.done).map((t) => [t.id, t.due]);
      changeTodos((d) => { for (const [id] of was) patchTask(d, id, { due: today }); });
      toast(was.length === 1 ? 'Moved to today' : `${was.length} moved to today`, () => changeTodos((d) => { for (const [id, due] of was) patchTask(d, id, { due }); }));
      return false;
    }, btick: (b) => cash.on.mpay(b), post: (b, f) => (f ? posts.add(b, f) : posts.on.post(b)),
    tick: (b) => {
      const t = taskOf(todos(), b.dataset.id), copy = uid();
      if (!t) return false;
      const before = structuredClone(t), at = todos().tasks.indexOf(t), wasDone = !!t.done;
      changeTodos((d) => { const x = taskOf(d, t.id); if (x && !!x.done === wasDone && (wasDone || x.due === before.due)) toggleTask(d, t.id, copy); });
      if (!wasDone && before.repeat) toast(`Next: ${dayName(taskOf(todos(), t.id).due)}`, () => changeTodos((d) => { restoreTasks(d, [{ task: before, index: at }], [copy]); }));
      return false;
    },
    open: (b) => {
      const { item, day } = b.dataset, it = find(item, day);
      if (!it) return false;
      const near = page === 'calendar' ? b.closest('.pl-ev')?.getBoundingClientRect() : null;
      if (it.kind === 'linked') openLinked(it.ev, { near, cat: catOf(plan.get(), it).id, setCat: (id) => calendar.setCat(it, id) }); else if (it.kind === 'post') posts.open(it.id); else if (it.kind === 'bill') cash.open(it.id); else if (it.kind === 'count') setUp('countdown', b); else openItem(it, { on: day, toast, near });
      return false;
    },
    strip: (b) => { strip = addDays(strip, 7 * b.dataset.n); },
    wider: () => { edit.widen(() => { P.set({ wide: !st().wide }); draw(); }); return false; },
    strip0: () => { strip = sel = today; },
    sel: (b) => { sel = b.dataset.day; if (askBox().value) setTimeout(readAsk, 0); },
    turn: (b) => { const n = +b.dataset.n; turned[n] = ask[n].kind === 'task' ? 'event' : 'task'; readAsk(); return false; },
    ask: () => {
      const list = saveAsk(ask);
      if (calm()) toast(list.length === 1 ? `Added to ${dayName(list[0].day)}` : `${list.length} added`);
      const only = new Set(list.map((p) => p.day));
      if (only.size === 1 && list[0].day >= today) [sel] = only;
      const from = askBox().getBoundingClientRect();
      setTimeout(() => list.forEach((p, i) => fly(p, from, i)), 0);
      ask = []; turned = []; main.querySelector('.pl-hint').textContent = '';
    },
    workon: (b) => { const d = env.widget('pomodoro').data, t = taskOf(todos(), b.dataset.id).text.slice(0, 60); d.task = d.task === t ? '' : t; env.save(); },
    mood: (b) => { const e = journal.get().days[jday], m = +b.dataset.m; writeDay(jday, { m: e?.m === m ? 0 : m }); return false; },
    jstep: (b) => { jday = addDays(jday, +b.dataset.n); },
    jday: (b) => { jday = b.dataset.day; },
    name: (t) => { P.set({ name: t }); },
    theme: (b) => { P.set({ theme: b.dataset.v }); },
    none: () => false,
    first: (b) => { P.set({ first: b.dataset.v === 'auto' ? null : +b.dataset.v }); },
    hide: (b) => { const l = st().hide, v = b.dataset.v; P.set({ hide: l.includes(v) ? l.filter((x) => x !== v) : [...l, v] }); },
    setup: (b) => { setUp(b.dataset.v, b); return false; },
    use: (b) => { const type = b.dataset.v; openMenu(b, 'Use the one from', env.copies(type).map(({ w, label }) => ({ value: w.id, label })), env.widget(type).id, (id) => { st().use[type] = id; env.save(); draw(); }); return false; },
    connect: () => { connectCalendar(); return false; },
  };
  // Going to another day, week or year, what changes comes in from that side.
  const MOVES = { dkweek: '.dk-days', mstep: '.mn-chart, .mn-list, .mn-main h1', pstep: '.ct-days, .pl-title h1', step: '.cl-page > *, .cl-bar h1', hstep: '.ha-main, .ha-when', year: '.go-in, .go-months, .go-board h1', jstep: '.jn-sheet > *', jday: '.jn-sheet > *', sel: '.pl-day :is(.pl-big, .pl-foot p)', strip: '.pl-strip' };
  on.wedit = () => { go('today'); edit.on.wstart(); };
  const act = (name, ...args) => {
    const was = { sel, jday }[name];
    if (on[name]?.(...args) === false) return;
    draw();
    const to = args[0]?.dataset, way = was ? Math.sign(dateOf(to.day) - dateOf(was)) : +to?.n;
    if (MOVES[name] && way && !calm()) for (const el of main.querySelectorAll(MOVES[name])) el.animate([{ opacity: 0, translate: `${way * 26}px 0` }, {}], { duration: 380, easing: 'cubic-bezier(.32, .72, 0, 1)' });
  };
  // Widgets on a page handle their own presses, also when what was pressed is gone once the widget is drawn again.
  const mine = (e) => !e.composedPath().some((x) => x.classList?.contains('pl-slot')) || !!e.target.closest('.pc-over');
  main.addEventListener('click', (e) => {
    if (!mine(e)) return;
    const b = e.target.closest('[data-a]');
    if (b) act(b.dataset.a, b); else if (page === 'calendar') calendar.click(e); else if (page === 'today') mind.click(e);
  });
  main.addEventListener('submit', (e) => {
    if (!mine(e)) return;
    e.preventDefault();
    const f = e.target, text = f.elements.t.value.trim();
    if (!text && !('blank' in f.dataset)) return;
    act(f.dataset.f, text, f);
    if (!('blank' in f.dataset)) f.reset();
  });
  main.addEventListener('change', (e) => { if (mine(e) && e.target.matches('[data-commit]')) e.target.form.requestSubmit(); });
  main.addEventListener('keydown', (e) => { if (e.key === 'Enter' && mine(e) && e.target.matches('[data-commit]')) { e.preventDefault(); e.target.blur(); } });
/* ---------------- right click ---------------- */
  /** An event, a task, a post or a bill, wherever it's shown. */
  function itemMenu(it, on = it.day, row = null) {
    const open = { icon: M.edit, label: 'Change', run: () => (row ? (row.matches('[data-a="open"]') ? row : row.querySelector('[data-a="open"]')).click() : openItem({ kind: it.kind, id: it.id }, { on, toast })) };
    if (it.kind === 'post') return posts.menuOf(it.id);
    if (it.kind === 'bill') return cash.billMenu(it.id, on);
    if (it.kind === 'task') {
      const t = taskOf(todos(), it.id), to = t.due === today ? addDays(today, 1) : today, was = t.due, tick = () => act('tick', { dataset: { id: it.id } });
      return { items: [{ icon: t.done ? M.undo : M.check, label: t.done ? 'Not done yet' : 'Done', run: tick }, open, !t.done && { icon: M.next, label: to === today ? 'Move to today' : 'Move to tomorrow', run: () => { changeTodos((d) => patchTask(d, it.id, { due: to })); toast(to === today ? 'Moved to today' : 'Moved to tomorrow', () => changeTodos((d) => patchTask(d, it.id, { due: was }))); } }, null, { icon: M.bin, label: 'Remove', run: () => removeItem(it, toast) }] };
    }
    if (it.kind !== 'event') return { items: [{ ...open, label: 'Open' }] };
    const e = plan.get().events.find((x) => x.id === it.id), by = (n) => putEvent({ ...e, day: addDays(e.day, n), end: e.end ? addDays(e.end, n) : '' });
    return { colors: { now: tintOf(plan.get(), e), pick: (c) => putEvent({ ...e, c }) }, items: [open, !e.repeat && { icon: M.next, label: 'Move a day on', run: () => { by(1); toast(`Moved to ${dayName(addDays(e.day, 1), today)}`, () => putEvent(e)); } }, { icon: M.copy, label: 'Duplicate', run: () => putEvent({ ...structuredClone(e), id: uid() }) }, null, { icon: M.bin, label: e.repeat ? 'Remove all of them' : 'Remove', run: () => removeItem(it, toast) }] };
  }
  function menuAt(e) {
    const t = e.target, row = t.closest('[data-item]') || t.closest('.pl-ev')?.querySelector('[data-item]'), slot = t.closest('.pc'), pg = t.closest('[data-page]')?.dataset.page, tool = t.closest('[data-t]')?.dataset.t, at = t.closest('.pl-days [data-day]')?.dataset.day;
    const th = t.closest('[data-thought]')?.dataset.thought;
    if (th) return mind.menu(th, e);
    const it = row && find(row.dataset.item, row.dataset.day);
    if (it) return itemMenu(it, row.dataset.day, row);
    if (slot) {
      const { type } = slot.dataset, w = WIDGET_TYPES[type], now = cards.sizeOf(type), real = slot.querySelector('.pl-slot'), i = cardsNow().indexOf(type);
      return { items: [w?.settings && { icon: M.set, label: 'Settings', run: () => (real ? real.openSettings() : setUp(type, slot)) }, w?.settings && null, ...cards.sizes(type).map((z, _, l) => l.length > 1 && { icon: M.wide, label: edit.NAMES[z], on: z === now, run: () => edit.resize(type, z) }), null, { icon: M.edit, label: 'Edit widgets', run: () => on.wedit() }, { icon: M.plus, label: 'Add widget', run: () => edit.on.wmore() }, i >= 0 && { icon: M.bin, label: 'Remove', run: () => edit.remove(type) }] };
    }
    if (pg) {
      const l = moved().map(([k]) => k), i = l.indexOf(pg), to = (n) => { l.splice(i, 1); l.splice(i + n, 0, pg); P.set({ order: l }); draw(); };
      return { items: [{ icon: M.next, label: 'Open', run: () => go(pg) }, i > 0 && { icon: M.up, label: 'Move up', run: () => to(-1) }, i >= 0 && i < l.length - 1 && { icon: M.down, label: 'Move down', run: () => to(1) }, null, i >= 0 && { icon: M.hide, label: 'Hide', run: () => { on.hide({ dataset: { v: pg } }); draw(); toast('Hidden. Bring it back in Settings', () => { on.hide({ dataset: { v: pg } }); draw(); }); } }] };
    }
    if (tool === 'tint') return { items: TINTS.map(([k, label]) => ({ label, swatch: `var(--hue-${k})`, on: k === st().tint, run: () => { P.set({ tint: k }); draw(); } })) };
    if (tool === 'timer') return focus.timerMenu();
    if (at) return { items: [{ icon: M.day, label: 'Open', run: () => act('sel', { dataset: { day: at } }) }, { icon: M.plus, label: 'Add an event', run: () => openItem({ kind: 'event', day: at }, { toast }) }, { icon: M.check, label: 'Add a task', run: () => openItem({ kind: 'task', day: at }, { toast }) }] };
    const own = { goals: aims, habits, health, money: cash, content: posts, focus, board, journal: diary }[page]?.menuAt?.(t, e);
    if (own) return own;
    const day = page === 'today' ? sel : today;
    return { items: [{ icon: M.plus, label: 'Add an event', run: () => openItem({ kind: 'event', day }, { toast }) }, { icon: M.check, label: 'Add a task', run: () => openItem({ kind: 'task', day }, { toast }) }, page === 'today' && { icon: M.edit, label: 'Edit widgets', run: () => on.wedit() }, page === 'today' && { icon: M.plus, label: 'Add widget', run: () => edit.on.wmore() }, { icon: M.find, label: 'Search', run: () => openSearch() }, null,
      { icon: isDark() ? M.sun : M.moon, label: isDark() ? 'Light' : 'Dark', run: () => { P.set({ theme: isDark() ? 'light' : 'dark' }); draw(); } }, { icon: M.hue, label: 'Next theme', run: () => { P.set({ tint: TINTS[(TINTS.findIndex(([k]) => k === st().tint) + 1) % TINTS.length][0] }); draw(); } }, page !== 'settings' && { icon: M.set, label: 'Settings', run: () => go('settings') }] };
  }
  // Text you can change and links keep the browser's own menu.
  root.addEventListener('contextmenu', (e) => { if (e.defaultPrevented || !ready || e.target.closest('input, textarea, a[href], [contenteditable]:not([contenteditable="false"])')) return; e.preventDefault(); const m = menuAt(e); if (m) openMenuAt(e, m); });
  diary.bind(main);
  posts.bind(main); prefs.bind(main); calendar.bind(main); board.bind(main); focus.bind(main); health.bind(main); cash.bind(main); cards.bind(main); mind.bind(main);

  /* ---------------- dragging something to another day ---------------- */
  main.addEventListener('dragstart', (e) => {
    const idea = e.target.closest?.('[data-thought]');
    if (idea) { const { thought } = idea.dataset; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', idea.textContent.trim()); dragging = { it: { kind: 'task', key: '', thought }, from: '' }; setTimeout(() => root.classList.add('moving'), 0); return; }
    const el = e.target.closest?.('[data-item][draggable]');
    const it = el && !calendar.busy() && find(el.dataset.item, el.dataset.day);
    if (!it) { if (calendar.busy()) e.preventDefault(); return; }
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.title);
    dragging = { it, from: el.dataset.day, grab: el.closest('[data-hours]') ? e.clientY - el.getBoundingClientRect().top : 0 };
    setTimeout(() => root.classList.add('moving'), 0);
  });
  const over = (e) => { const el = dragging && e.target.closest?.('[data-drop], .pl-days [data-day]'); for (const x of main.querySelectorAll('.over')) if (x !== el) x.classList.remove('over'); return el; };
  main.addEventListener('dragover', (e) => { const el = over(e); if (el && !(el.dataset.drop === '' && dragging.it.kind !== 'task')) { e.preventDefault(); el.classList.add('over'); } if (dragging && page === 'calendar') calendar.over(el, e.clientY, dragging); });
  const stop = () => { dragging = null; root.classList.remove('moving'); for (const x of main.querySelectorAll('.over')) x.classList.remove('over'); draw(); };
  main.addEventListener('drop', (e) => {
    const el = over(e), d = dragging;
    if (!el) return;
    e.preventDefault(); stop();
    if (d.it.thought) { mind.put(d.it.thought, el.dataset.drop ?? el.dataset.day); return; }
    calendar.drop(d.it, d.from, 'drop' in el.dataset ? el : { dataset: { drop: el.dataset.day } }, e.clientY, d.grab);
  });
  main.addEventListener('dragend', stop);

  /* ---------------- on and off ---------------- */
  watchTodos((bad) => { if (bad && shown) toast(bad); draw(); });
  plan.watch((bad) => { if (bad && shown) toast(bad); draw(); });
  money.watch((bad) => { if (bad && shown) toast(bad); draw(); });
  content.watch((bad) => { if (bad && shown) toast(bad); draw(); });
  journal.watch((bad) => { if (bad && shown) toast(bad); draw(); });
  onLink(() => { if (shown) readCal(); });
  /** A new theme every day, if that's on. */
  const turnTheme = () => { if (st().turn && st().turned !== ymd()) P.set({ turned: ymd(), tint: TINTS[(TINTS.findIndex(([k]) => k === st().tint) + 1) % TINTS.length][0] }); };
  let minute = '';
  setInterval(() => { if (!shown) return; if (ready) { tools.tick(); if (page === 'focus') focus.tick(); if (page === 'today') cards.tick(); } if (document.hidden) return; const m = hhmm(nowMins()); if (m !== minute) { minute = m; turnTheme(); draw(); if (m.endsWith('0') || m.endsWith('5')) readCal(); } }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && shown) { draw(); readCal(); } });
  addEventListener('resize', () => draw());

  addEventListener('keydown', (e) => { if (shown && ready && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !document.querySelector('.pl-scrim')) { e.preventDefault(); tools.shut(); openSearch(); } });

  // One key, one thing. Not while something is being typed or a popup is open.
  addEventListener('keydown', (e) => {
    if (!shown || !ready || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || e.repeat || e.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])') || document.querySelector('.pl-scrim, dialog[open], .ct-prompt, .td-pop, .notes-overlay:not([hidden])')) return;
    const k = e.key.toLowerCase(), to = /^[1-9]$/.test(k) && pageList()[k - 1];
    const run = to ? () => go(to[0]) : { t: () => { sel = strip = ymd(); go('today'); draw(); }, n: () => openItem({ kind: 'event', day: page === 'today' ? sel : ymd() }, { toast }), w: lookBack, '/': () => { tools.shut(); openSearch(); }, '?': openKeys }[k];
    const inCal = page === 'calendar' && calendar.key(e.key);
    if (inCal) { e.preventDefault(); inCal(); draw(); } else if (run) { e.preventDefault(); run(); }
  });

  let loading = null;
  const load = () => (loading ??= Promise.all([loadTodos(), plan.load(), journal.load(), boards.load(), content.load(), money.load(), loadScripts()]).then(() => { ready = true; cash.adopt(); setTimeout(() => tidyPics(new Set([...board.pics(), ...posts.pics(), ...scriptPics(), ...diary.pics()])).catch(() => {}), 8000); }));
  return {
    load, go,
    async show() {
      shown = true; { const to = st().start === 'last' ? st().last : st().start; page = pageList().some(([k]) => k === to) ? to : 'today'; } turnTheme(); sel = jday = today = strip = ymd();
      root.hidden = false;
      fit(); bar.draw(page); bar.drawApps();
      main.replaceChildren(); // widgets here are drawn from what's saved now
      await load();
      if (!shown) return;
      if (!st().asked) welcome().catch((e) => note('welcome not added', e)); // their first time here
      draw(); // all of it, unseen: nothing is worked out while it comes in
      root.classList.add('in');
      // It comes in as one piece (come), so what would come in by itself on a new page is there already.
      for (const a of root.getAnimations({ subtree: true })) if (a instanceof CSSAnimation && a.timeline === document.timeline && a.effect.getTiming().iterations < 9) a.finish();
    },
    /** Fades in what show() has drawn. */
    come() {
      if (!shown) return;
      root.classList.add('here');
      readCal();
      if (st().asked) guideSoon(700);
      else askName((name) => {
        P.set({ asked: true, ...(name ? { name } : {}) });
        if (!shown) return;
        draw();
        if (!calm()) main.querySelector('.pl-hello h1')?.animate([{ opacity: 0, translate: '0 18px', filter: 'blur(8px)' }, {}], { duration: 700, easing: 'cubic-bezier(.32, .72, 0, 1)' });
        guideSoon(1100);
      });
    },
    async hide() {
      if (!shown) return;
      shown = false; stopGuide(); edit.stop(); board.leave(); diary.leave(); focus.quiet(); closeItem(); env.closeMenu(); closeMenuAt(); tools.shut(); toastEl.hidden = true;
      if (main.contains(document.activeElement)) document.activeElement.blur(); // saves what's being written
      root.classList.remove('here');
      if (!calm()) await Promise.race([Promise.all(root.getAnimations().map((a) => a.finished)).catch(() => {}), new Promise((r) => { setTimeout(r, 700); })]); // until it has faded (.pl in planner.css); it goes down meanwhile (sinkPlanner in app.js)
      if (!shown) { root.hidden = true; root.classList.remove('in'); showScene(null); main.replaceChildren(); }
    },
    /** The saved state changed in another tab. */
    sync() { if (!shown || !ready) return; bar.drawApps(); if (!document.activeElement?.closest?.('.pl-slot')) for (const el of main.querySelectorAll('.pl-slot')) mount(el); draw(); },
    /** Apps were added, moved or removed. */
    apps() { if (shown) bar.drawApps(); },
  };
}
