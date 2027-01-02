// Editing the top bar on the page itself (Settings → Top bar → Edit).
//
// The real buttons at the top right each get a − that takes them out, and a panel under them lists
// what can be added, by name. Pressing something moves it between the two, right where it will be.
// Dragging a button, or ← and → while it has the focus, moves it along the bar. Add and Settings
// can be moved too, but not removed. The rest of the page is dimmed and out of reach until Done,
// Esc or a click outside.
//
// As part of edit mode (open({ inline: true })) only the strip shows, with a + beside it when something
// was taken out; layout-edit.js looks after the rest of the page.
import { measure, play } from './motion.js';

/**
 * items: [{ id, button: '#id', name, hint? }], the buttons that can be taken out
 * fixed: the same, for buttons that can only be moved
 * isOn(item), set(item, on): read and change whether an item is in the top bar
 * onOrder(ids): the buttons up there were put in this order
 * onToggle(): called when editing starts and ends
 */
export function createTopbarEditor({ items, fixed = [], isOn, set, onOrder, onToggle }) {
  const bar = document.querySelector('.topbar'), actions = bar.querySelector('.top-actions');
  const rest = ['#widgetLayer', '.dock-wrap', '#profiles', '#plannerBtn', '#editBtn'].map((s) => document.querySelector(s));
  const all = [...items, ...fixed];
  const btnOf = (item) => document.querySelector(item.button);
  let ui = null; // { inline, rest, scrim, more, tray, list, rows, names }, while editing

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
    if (ui.inline) { ui.more.hidden = !off.length; if (!off.length) showTray(false); }
    ui.list.replaceChildren(...(off.length ? off.map((it) => ui.rows.get(it)) : [make('span', 'tb-tray-empty', 'Every button is in the top bar')]));
    for (const it of items) {
      const b = btnOf(it), on = isOn(it);
      if (on) { b.dataset.edit = ''; b.title = `Remove ${it.name}, or drag to move`; b.setAttribute('aria-label', `Remove ${it.name} from the top bar. Left and right arrows move it`); }
      else restoreName(it);
    }
    for (const it of fixed) {
      const b = btnOf(it);
      if (b.parentElement === actions) { b.title = `Drag to move ${it.name}`; b.setAttribute('aria-label', `${it.name}. Left and right arrows move it`); }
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
  function place() {
    ui.tray.style.top = `${actions.offsetTop + actions.offsetHeight + 12}px`;
    if (ui.inline) Object.assign(ui.more.style, { top: `${actions.offsetTop + 12}px`, left: `${actions.offsetLeft - 44}px` });
  }
  function showTray(on) { ui.tray.hidden = !on; ui.more.setAttribute('aria-expanded', String(on)); }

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
    (on ? btnOf(item) : ui.inline && ui.tray.hidden ? ui.more : ui.rows.get(item)).focus({ preventScroll: true });
  }

  const shown = () => [...actions.children].filter((el) => el.offsetParent);
  const idOf = (el) => all.find((it) => btnOf(it) === el)?.id;
  const saveOrder = () => onOrder?.([...actions.children].map(idOf).filter(Boolean));
  /** Put a button at place `to` among the ones showing; the others glide aside. */
  function shift(b, to) {
    const list = shown(), from = list.indexOf(b);
    if (to < 0 || to >= list.length || to === from) return false;
    const others = list.filter((el) => el !== b), before = measure(others);
    if (to > from) list[to].after(b); else list[to].before(b);
    play(before, others, { enter: false, duration: 320 });
    return true;
  }

  // Dragging. The button follows the pointer and takes the place its middle is nearest to.
  let drag = null; // { b, id, x, y, left, top, moved }
  let dragged = false; // the click that ends a drag isn't a press
  actions.addEventListener('pointerdown', (e) => {
    dragged = false;
    const b = e.target.closest('.round-btn');
    if (!ui || !b || e.button || drag) return;
    drag = { b, id: e.pointerId, x: e.clientX, y: e.clientY, left: b.offsetLeft, top: b.offsetTop, from: [...actions.children], moved: false };
  });
  actions.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { b } = drag, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      actions.setPointerCapture(e.pointerId); // on the strip: the button itself is taken out and put back as it moves
      b.classList.add('tb-drag');
    }
    const x = drag.left + dx, y = drag.top + dy; // where the button is now, in the strip
    const far = (el) => Math.hypot(el.offsetLeft - x, el.offsetTop - y);
    const list = shown();
    shift(b, list.indexOf(list.reduce((a, el) => (far(el) < far(a) ? el : a))));
    b.style.translate = `${x - b.offsetLeft}px ${y - b.offsetTop}px`;
  });
  function drop(keep) {
    if (!drag) return;
    const { b, moved, from } = drag;
    drag = null;
    if (!moved) return;
    dragged = true;
    const before = measure(shown());
    b.classList.remove('tb-drag');
    b.style.translate = '';
    if (keep) saveOrder(); else actions.append(...from);
    play(before, shown(), { enter: false, duration: 320 });
  }
  actions.addEventListener('pointerup', (e) => { if (e.pointerId === drag?.id) drop(true); });
  actions.addEventListener('pointercancel', (e) => { if (e.pointerId === drag?.id) drop(false); });
  actions.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], b = e.target.closest('.round-btn');
    if (!ui || !step || !b || drag) return;
    e.preventDefault();
    e.stopPropagation(); // or the page moves the focus to an app
    if (!shift(b, shown().indexOf(b) + step)) return;
    b.focus({ preventScroll: true }); // moving it in the page drops the focus
    saveOrder();
  });

  // While editing, a press on a real button takes it out instead of doing its job.
  actions.addEventListener('click', (e) => {
    if (!ui) return;
    e.preventDefault();
    e.stopPropagation();
    if (dragged) { dragged = false; return; }
    const item = items.find((it) => btnOf(it).contains(e.target));
    if (item) move(item, false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (!ui || e.key !== 'Escape') return;
    if (ui.inline) { // one thing at a time, then edit mode itself
      if (!drag?.moved && ui.tray.hidden) return;
      if (drag?.moved) drop(false); else { showTray(false); ui.more.focus({ preventScroll: true }); }
      e.stopImmediatePropagation();
      return;
    }
    e.stopPropagation();
    close();
  }, true);
  document.addEventListener('pointerdown', (e) => {
    if (ui?.inline && !ui.tray.hidden && !ui.tray.contains(e.target) && !ui.more.contains(e.target) && !actions.contains(e.target)) showTray(false);
  }, true);
  addEventListener('resize', () => { if (ui) place(); });

  function open({ inline = false } = {}) {
    if (ui) return;
    const scrim = make('div', 'tb-scrim'), tray = make('div', 'tb-tray'), head = make('div', 'tb-tray-head');
    const done = make('button', 'btn sm primary', 'Done'), list = make('div', 'tb-tray-list');
    head.append(make('div', 'tb-tray-title', inline ? 'Add buttons' : 'Edit buttons'));
    if (!inline) head.append(done);
    const more = make('button', 'tb-more');
    more.title = 'Add top buttons';
    more.setAttribute('aria-label', 'Add top buttons');
    more.addEventListener('click', () => showTray(ui.tray.hidden));
    tray.append(head, ...(inline ? [] : [make('div', 'tb-tray-hint', 'Drag a button to move it. Press one to remove it.')]), list);
    tray.setAttribute('role', 'dialog');
    tray.setAttribute('aria-label', 'Edit the top bar');
    ui = {
      inline, scrim, more, tray, list,
      rest: inline ? rest.filter((el) => el.closest('.topbar')) : rest,
      names: new Map(all.map((it) => [it, { title: btnOf(it).getAttribute('title'), 'aria-label': btnOf(it).getAttribute('aria-label') }])),
      rows: new Map(items.map((it) => [it, rowFor(it)])),
    };
    done.addEventListener('click', close);
    scrim.addEventListener('click', close);
    for (const el of ui.rest) el.inert = true;
    document.body.classList.add('tb-edit');
    if (inline) { bar.append(more); tray.hidden = true; } else document.body.append(scrim);
    bar.append(tray);
    onToggle?.();
    draw();
    if (!inline) done.focus({ preventScroll: true });
  }
  function close() {
    if (!ui) return;
    drop(false);
    for (const it of all) restoreName(it);
    ui.scrim.remove();
    ui.tray.remove();
    ui.more.remove();
    for (const el of ui.rest) el.inert = false;
    ui = null;
    document.body.classList.remove('tb-edit');
    onToggle?.();
  }
  return { open, close, refresh: () => { if (ui) draw(); } };
}
