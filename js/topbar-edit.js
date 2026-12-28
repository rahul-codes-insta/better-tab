// Editing the top bar on the page itself (Settings → Top bar → Edit).
//
// The real buttons at the top right each get a − that takes them out, and a panel under them lists
// what can be added, by name. Pressing something moves it between the two, right where it will be.
// Anything else up there (Add, Settings) can't be removed, so it's only dimmed. The rest of the page
// is dimmed and out of reach until Done, Esc or a click outside.
import { measure, play } from './motion.js';

/**
 * items: [{ button: '#id', name, hint? }], in the order they sit in the top bar
 * isOn(item), set(item, on): read and change whether an item is in the top bar
 * onToggle(): called when editing starts and ends
 */
export function createTopbarEditor({ items, isOn, set, onToggle }) {
  const bar = document.querySelector('.topbar'), actions = bar.querySelector('.top-actions');
  const rest = ['#widgetLayer', '.dock-wrap', '#profiles'].map((s) => document.querySelector(s));
  const btnOf = (item) => document.querySelector(item.button);
  let ui = null; // { scrim, tray, list, rows, names }, while editing

  function make(tag, cls, text = '') {
    const el = document.createElement(tag);
    el.className = cls;
    if (tag === 'button') el.type = 'button';
    el.textContent = text;
    return el;
  }

  function rowFor(item) {
    const row = make('button', 'tb-add');
    const icon = make('span', 'tb-add-icon'), words = make('span', 'tb-add-text');
    icon.append(btnOf(item).querySelector('svg').cloneNode(true));
    words.append(make('b', '', item.name), make('span', '', item.hint || ''));
    row.append(icon, words, make('span', 'tb-add-mark'));
    row.setAttribute('aria-label', `Add ${item.name} to the top bar`);
    row.addEventListener('click', () => move(item, true));
    return row;
  }

  function draw() {
    const off = items.filter((it) => !isOn(it));
    ui.list.replaceChildren(...(off.length ? off.map((it) => ui.rows.get(it)) : [make('span', 'tb-tray-empty', 'Every button is in the top bar')]));
    for (const it of items) {
      const b = btnOf(it), on = isOn(it);
      if (on) { b.dataset.edit = ''; b.title = `Remove ${it.name}`; b.setAttribute('aria-label', `Remove ${it.name} from the top bar`); }
      else restoreName(it);
    }
    place();
  }
  // Buttons have their own names again once they're out of the bar, or when editing ends.
  function restoreName(it) {
    const b = btnOf(it), was = ui.names.get(it);
    delete b.dataset.edit;
    for (const k of ['title', 'aria-label']) was[k] == null ? b.removeAttribute(k) : b.setAttribute(k, was[k]);
  }
  // Under the last row of buttons.
  function place() { ui.tray.style.top = `${actions.offsetTop + actions.offsetHeight + 12}px`; }

  function move(item, on) {
    const spots = () => items.map((it) => (isOn(it) ? btnOf(it) : ui.rows.get(it).firstChild));
    const byItem = new Map();
    const key = (el) => byItem.get(el);
    const note = () => spots().forEach((el, i) => byItem.set(el, i));
    note();
    const before = measure(spots(), key);
    set(item, on);
    draw();
    note();
    play(before, spots(), { key, duration: 480 });
    (on ? btnOf(item) : ui.rows.get(item)).focus({ preventScroll: true });
  }

  // While editing, a press on a real button takes it out instead of doing its job.
  actions.addEventListener('click', (e) => {
    if (!ui) return;
    e.preventDefault();
    e.stopPropagation();
    const item = items.find((it) => btnOf(it).contains(e.target));
    if (item) move(item, false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (ui && e.key === 'Escape') { e.stopPropagation(); close(); }
  }, true);
  addEventListener('resize', () => { if (ui) place(); });

  function open() {
    if (ui) return;
    const scrim = make('div', 'tb-scrim'), tray = make('div', 'tb-tray'), head = make('div', 'tb-tray-head');
    const done = make('button', 'btn sm primary', 'Done'), list = make('div', 'tb-tray-list');
    head.append(make('div', 'tb-tray-title', 'Add buttons'), done);
    tray.append(head, list);
    tray.setAttribute('role', 'dialog');
    tray.setAttribute('aria-label', 'Edit the top bar');
    ui = {
      scrim, tray, list,
      names: new Map(items.map((it) => [it, { title: btnOf(it).getAttribute('title'), 'aria-label': btnOf(it).getAttribute('aria-label') }])),
      rows: new Map(items.map((it) => [it, rowFor(it)])),
    };
    done.addEventListener('click', close);
    scrim.addEventListener('click', close);
    for (const el of rest) el.inert = true;
    document.body.classList.add('tb-edit');
    document.body.append(scrim);
    bar.append(tray);
    onToggle?.();
    draw();
    done.focus({ preventScroll: true });
  }
  function close() {
    if (!ui) return;
    for (const it of items) restoreName(it);
    ui.scrim.remove();
    ui.tray.remove();
    ui = null;
    for (const el of rest) el.inert = false;
    document.body.classList.remove('tb-edit');
    onToggle?.();
  }
  return { open, close };
}
