// To-do: a built-in to-do app that opens as an overlay over the new tab, like Notes.
// Its data and rules are in todo-core.js; todo-store.js saves them and shares them with the widget.
import { uiConfirm, uiAlert } from './ui-dialog.js';
import { reducedMotion } from './motion.js';
import { glide, arrive, resize } from './todo-motion.js';
import { fmtTime } from './timefmt.js';
import { CHEVRON, openMenu, openCalendar, openTimes, closePop, popJustClosed } from './todo-pop.js';
import { note } from './quiet-errors.js';
import { loadTodos, todos, changeTodos, watchTodos } from './todo-store.js';
import {
  INBOX, COLORS, REPEATS, PRIORITIES, SORTS, VIEWS, MAX_TEXT, uid, ymd, addDays, dateOf, isOverdue, dayName,
  newTask, addTask, patchTask, toggleTask, removeTasks, restoreTasks, moveTask, addList, patchList, removeList,
  taskOf, listOf, inView, countOf, groupsOf, parseTask,
} from './todo-core.js';

// The app's own icon: a paper checkbox with a golden tick (assets/todo-icon.svg).
export const TODO_ICON = new URL('../assets/todo-icon.svg', import.meta.url).href;

const svg = (body, size = 17) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const I = {
  today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M5.6 5.6L7 7M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4L7 17M17 7l1.4-1.4"/>'),
  upcoming: svg('<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>'),
  starred: svg('<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"/>'),
  all: svg('<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>'),
  done: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.6 2.6 4.8-5.3"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 18),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 13),
  edit: svg('<path d="M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5z"/>', 13),
  bin: svg('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5"/>', 15),
  repeat: svg('<path d="M4 11.5V10a3.5 3.5 0 0 1 3.5-3.5H20M17 3.5l3 3-3 3M20 12.5V14a3.5 3.5 0 0 1-3.5 3.5H4M7 20.5l-3-3 3-3"/>', 12),
  note: svg('<path d="M5 7h14M5 12h14M5 17h8"/>', 12),
  bell: svg('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4"/>', 15),
  find: svg('<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20"/>', 15),
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const FLAGS = ['', '#58b0ff', '#ffb340', '#ff6f66']; // priority colours, as on the checkboxes

let panel, $, view = 'today', q = '', picked = null, editing = null, keep = new Set(), undo = null, undoTimer;
const isOpen = () => panel && !panel.hidden && panel.classList.contains('in');
const viewName = () => VIEWS.find(([id]) => id === view)?.[1] || listOf(todos(), view)?.name || 'Tasks';
const dueText = (t) => [dayName(t.due), t.time && fmtTime(dateOf(t.due, t.time))].filter(Boolean).join(', ');

function build() {
  panel = document.createElement('div');
  panel.className = 'notes-overlay td-overlay'; // shares the Notes overlay's frame and motion
  panel.hidden = true;
  panel.innerHTML = `
    <div class="nt-scrim"></div>
    <section class="nt-panel td-panel" role="dialog" aria-modal="true" aria-label="To-do">
      <aside class="nt-side td-side">
        <div class="nt-side-head"><h2>To-do</h2><button type="button" class="nt-new" aria-label="New task" title="New task (N)">${I.plus}</button></div>
        <label class="td-find">${I.find}<input type="search" placeholder="Search" aria-label="Search tasks"></label>
        <div class="td-nav">
          <ul class="td-views" aria-label="Views"></ul>
          <div class="nt-group td-lists-head"><span>Lists</span><button type="button" class="td-list-new" aria-label="New list" title="New list">${I.plus}</button></div>
          <ul class="td-lists" aria-label="Your lists"></ul>
        </div>
        <button type="button" class="td-remind" aria-pressed="false">${I.bell}<span>Reminders</span><i></i></button>
      </aside>
      <div class="nt-main td-main">
        <button type="button" class="nt-close sp-close" aria-label="Close to-do">${I.x}</button>
        <div class="td-head">
          <div class="td-titles"><h3></h3><p aria-live="polite"></p></div>
          <button type="button" class="td-pick td-sort" aria-haspopup="true" aria-expanded="false">${svg('<path d="M4 7h16M7 12h10M10 17h4"/>', 15)}<span></span>${CHEVRON}</button>
        </div>
        <form class="td-add" autocomplete="off">
          <span class="td-add-ring" aria-hidden="true"></span>
          <input type="text" maxlength="${MAX_TEXT}" aria-label="New task" placeholder="Add a task, like “Pay rent tomorrow 5pm !high”">
          <button type="submit" hidden>Add</button>
          <div class="td-chips" hidden></div>
        </form>
        <div class="td-scroll"></div>
        <div class="td-toast" role="status"><span></span><button type="button">Undo</button></div>
      </div>
      <aside class="td-more" aria-label="Task details" hidden>
        <div class="td-more-head">
          <button type="button" class="td-check" data-k="done" role="checkbox"></button><span></span>
          <button type="button" class="td-icon td-star" data-k="star">${I.starred}</button>
          <button type="button" class="td-icon" data-k="close" aria-label="Close details" title="Close details">${I.x}</button>
        </div>
        <div class="td-more-body">
          <textarea class="td-text" rows="1" maxlength="${MAX_TEXT}" aria-label="Task"></textarea>
          <ul class="td-steps" aria-label="Steps"></ul>
          <form class="td-step-add">${I.plus}<input type="text" maxlength="${MAX_TEXT}" placeholder="Add a step" aria-label="Add a step"></form>
          <div class="td-quick" role="group" aria-label="Due"><button type="button" data-day="0">Today</button><button type="button" data-day="1">Tomorrow</button><button type="button" data-day="7">In a week</button><button type="button" data-day="">No date</button></div>
          <div class="td-row"><span>Date</span><button type="button" class="td-pick" data-f="due" aria-haspopup="true" aria-expanded="false"><span></span>${CHEVRON}</button></div>
          <div class="td-row"><span>Time</span><button type="button" class="td-pick" data-f="time" aria-haspopup="true" aria-expanded="false"><span></span>${CHEVRON}</button></div>
          <div class="td-row"><span>Repeat</span><button type="button" class="td-pick" data-f="repeat" aria-haspopup="true" aria-expanded="false"><span></span>${CHEVRON}</button></div>
          <div class="td-row"><span>Priority</span><button type="button" class="td-pick" data-f="pri" aria-haspopup="true" aria-expanded="false"><span></span>${CHEVRON}</button></div>
          <div class="td-row"><span>List</span><button type="button" class="td-pick" data-f="list" aria-haspopup="true" aria-expanded="false"><span></span>${CHEVRON}</button></div>
          <textarea class="td-note" maxlength="20000" placeholder="Notes" aria-label="Notes"></textarea>
        </div>
        <div class="td-more-foot"><span></span><button type="button" class="td-icon" data-k="delete" aria-label="Delete task" title="Delete task">${I.bin}</button></div>
      </aside>
    </section>`;
  document.body.append(panel);
  $ = (s) => panel.querySelector(s);
  $('.nt-scrim').addEventListener('click', () => { if (!popJustClosed()) close(); });
  $('.nt-close').addEventListener('click', close);
  $('.nt-new').addEventListener('click', startTask);
  $('.td-list-new').addEventListener('click', () => { editing = 'new'; drawSide(); });
  $('.td-remind').addEventListener('click', switchReminders);
  $('.td-find input').addEventListener('input', (e) => { q = e.target.value.trim(); drawMain(); });
  $('.td-sort').addEventListener('click', (e) => openMenu(e.currentTarget, 'Sort by', SORTS.map(([value, label]) => ({ value, label })), todos().ui.sort, (sort) => changeTodos((d) => { d.ui.sort = sort; })));
  $('.td-toast button').addEventListener('click', () => { const back = undo; hideToast(); if (back) changeTodos((d) => restoreTasks(d, back.saved, back.made)); });
  // On the document: a button that has just gone (Undo, a deleted task) leaves the focus on the page.
  document.addEventListener('keydown', (e) => {
    if (isOpen() && !document.querySelector('dialog.ui-pop[open]') && (panel.contains(e.target) || e.target === document.body)) keys(e);
  });
  buildAdd();
  buildMore();
  watchTodos((problem) => {
    if (panel.hidden) return;
    if (problem) toast(problem);
    moveTo(draw);
  });
}

function keys(e) {
  const typing = e.target.matches('input, textarea');
  if (e.key === 'Escape') {
    e.stopPropagation();
    if (editing) { editing = null; drawSide(); } else if (q) { clearFind(); drawMain(); } else if (picked) pick(null); else close();
  } else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (e.key.toLowerCase() === 'n') { e.preventDefault(); startTask(); }
    if (e.key === '/') { e.preventDefault(); $('.td-find input').focus(); }
  }
}
const clearFind = () => { q = ''; $('.td-find input').value = ''; };
function startTask() {
  if (view === 'done' || q) { clearFind(); if (view === 'done') show('today'); else drawMain(); }
  $('.td-add input').focus();
}
function show(id) {
  view = id;
  clearFind();
  if (picked && !inView(taskOf(todos(), picked), view)) picked = null;
  $('.td-scroll').scrollTop = 0;
  changeTodos((d) => { d.ui.view = id; });
}

/* ---------- the sidebar ---------- */

function navRow(id, name, icon) {
  const li = document.createElement('li');
  const n = countOf(todos(), id), late = id === 'today' && todos().tasks.some((t) => isOverdue(t));
  li.className = 'td-nav-item' + (id === view && !q ? ' on' : '');
  li.dataset.id = id;
  li.innerHTML = `<button type="button" class="td-go">${icon}<span></span><b class="${late ? 'late' : ''}">${n || ''}</b></button>`;
  li.querySelector('span').textContent = name;
  const go = li.querySelector('.td-go');
  if (id === view) go.setAttribute('aria-current', 'true');
  go.addEventListener('click', () => show(id));
  // Drop a task on a list to move it there, on Today to do it today, on Starred to star it.
  const patch = { today: { due: ymd() }, starred: { star: true } }[id] || (listOf(todos(), id) && { list: id });
  if (patch) {
    li.addEventListener('dragover', (e) => { if (dragId) { e.preventDefault(); li.classList.add('drop'); } });
    li.addEventListener('dragleave', () => li.classList.remove('drop'));
    li.addEventListener('drop', (e) => { if (!dragId) return; e.preventDefault(); const t = dragId; changeTodos((d) => patchTask(d, t, patch)); });
  }
  return li;
}
function drawSide() {
  if (editing && $('.td-list-edit')?.dataset.id === editing) { $('.td-views').replaceChildren(...views()); return; } // mid-rename: leave the field alone
  const d = todos();
  $('.td-views').replaceChildren(...views());
  $('.td-lists').replaceChildren(...d.lists.map((l) => {
    if (editing === l.id) return listEditor(l);
    const li = navRow(l.id, l.name, `<i class="td-dot" style="--c:${l.color}"></i>`);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'td-list-more'; b.title = 'Edit list';
    b.setAttribute('aria-label', `Edit ${l.name}`);
    b.innerHTML = I.edit;
    b.addEventListener('click', () => { editing = l.id; drawSide(); });
    li.append(b);
    return li;
  }), ...(editing === 'new' ? [listEditor({ id: 'new', name: '', color: COLORS[d.lists.length % COLORS.length] })] : []));
  const r = $('.td-remind');
  r.hidden = !globalThis.chrome?.alarms;
  r.setAttribute('aria-pressed', String(d.remind));
  r.title = d.remind ? 'You get a notification when a task’s time comes' : 'Get a notification when a task’s time comes';
}
const views = () => VIEWS.map(([id, name]) => navRow(id, name, I[id]));

function listEditor(l) {
  const li = document.createElement('li');
  li.className = 'td-list-edit';
  li.dataset.id = l.id;
  let color = l.color;
  li.innerHTML = `<form><input type="text" maxlength="32" placeholder="List name" aria-label="List name">
    <div class="td-colors" role="group" aria-label="Colour">${COLORS.map((c, i) => `<button type="button" data-c="${c}" style="--c:${c}" aria-label="Colour ${i + 1}" aria-pressed="${c === color}"></button>`).join('')}</div>
    <div class="td-list-acts">${l.id === 'new' || l.id === INBOX ? '' : '<button type="button" class="del">Delete</button>'}<span></span><button type="button" class="no">Cancel</button><button type="submit" class="ok">${l.id === 'new' ? 'Add' : 'Save'}</button></div></form>`;
  const input = li.querySelector('input');
  input.value = l.name;
  const end = () => { editing = null; };
  li.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => {
    color = b.dataset.c;
    li.querySelectorAll('[data-c]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  li.querySelector('.no').addEventListener('click', () => { end(); drawSide(); });
  li.querySelector('.del')?.addEventListener('click', async () => {
    const n = todos().tasks.filter((t) => t.list === l.id).length;
    if (!(await uiConfirm({ title: `Delete “${l.name}”?`, message: n ? `Its ${n === 1 ? 'task is' : `${n} tasks are`} deleted too. This can’t be undone.` : 'The list is empty.', confirmLabel: 'Delete', danger: true }))) return;
    end();
    if (view === l.id) view = 'today';
    if (taskOf(todos(), picked)?.list === l.id) picked = null;
    changeTodos((d) => removeList(d, l.id));
  });
  li.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    end();
    if (l.id !== 'new') { changeTodos((d) => patchList(d, l.id, { name, color })); return; }
    const list = { id: uid(), name, color };
    changeTodos((d) => addList(d, list));
    show(list.id);
    $('.td-add input').focus();
  });
  requestAnimationFrame(() => input.focus());
  return li;
}

/** Notifications are asked for only when Reminders is switched on. */
async function switchReminders() {
  const on = !todos().remind;
  if (on) {
    const ok = await chrome.permissions.request({ permissions: ['notifications'] }).catch((e) => { note('no notifications', e); return false; });
    if (!ok) { uiAlert({ title: 'Reminders are off', message: 'To send reminders, BetterTab needs your browser’s permission to show notifications.' }); return; }
  }
  await changeTodos((d) => { d.remind = on; }).catch(() => {});
  if (on) toast('Tasks with a time will remind you while the browser is open');
}

/* ---------- adding ---------- */

const parsed = () => parseTask($('.td-add input').value, todos().lists, { keep });
const FOUND = {
  due: (p) => dayName(p.due), time: (p) => fmtTime(dateOf(p.due, p.time)), repeat: (p) => REPEATS.find(([id]) => id === p.repeat)[1],
  pri: (p) => `${PRIORITIES[p.pri][1]} priority`, list: (p) => listOf(todos(), p.list)?.name,
};
function buildAdd() {
  const form = $('.td-add'), input = form.querySelector('input'), chips = form.querySelector('.td-chips');
  // What was understood shows as chips; clicking one keeps those words as plain text.
  const drawChips = () => resize(form, () => {
    const p = parsed();
    chips.replaceChildren(...p.found.map(({ kind, raw }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = FOUND[kind](p);
      b.insertAdjacentHTML('beforeend', I.x);
      b.title = `Keep “${raw}” as text`;
      b.addEventListener('click', () => { keep.add(raw.toLowerCase()); drawChips(); input.focus(); });
      return b;
    }));
    chips.hidden = !p.found.length;
    form.querySelector('[type=submit]').hidden = !input.value.trim();
  });
  const add = (p) => {
    const here = { today: { due: ymd() }, upcoming: { due: addDays(ymd(), 1) }, starred: { star: true } }[q ? '' : view] || (listOf(todos(), view) ? { list: view } : {});
    const { found, ...fields } = p;
    return newTask({ ...here, ...fields });
  };
  const save = (tasks) => {
    clearFind();
    changeTodos((d) => { for (const t of [...tasks].reverse()) addTask(d, t); });
    $('.td-scroll').scrollTop = 0;
    // Dated for another day, or for another list: say where it went.
    const t = tasks[0];
    if (tasks.length === 1 && (view === 'done' || !inView(t, view))) toast(`Added to ${listOf(todos(), t.list)?.name || 'Tasks'}${t.due ? ` for ${dayName(t.due)}` : ''}`);
  };
  input.addEventListener('input', () => { if (!input.value) keep.clear(); drawChips(); });
  input.addEventListener('paste', (e) => {
    const lines = e.clipboardData.getData('text').split(/\r?\n/).map((s) => s.replace(/^\s*(?:[-*•]\s+)?(?:\[[ x]?\]\s*)?/i, '').trim()).filter(Boolean).slice(0, 200);
    if (lines.length < 2) return;
    e.preventDefault(); // a pasted list becomes one task per line
    save(lines.map((s) => add({ text: s.slice(0, MAX_TEXT) })));
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const p = parsed();
    if (!p.text) return;
    input.value = '';
    keep.clear();
    drawChips();
    save([add(p)]);
    input.focus();
  });
}

/* ---------- the tasks ---------- */

let dragId = null;

function row(t) {
  const d = todos(), li = document.createElement('li');
  const steps = t.steps.length ? `${t.steps.filter((s) => s.done).length}/${t.steps.length}` : '';
  const list = listOf(d, t.list);
  li.className = `td-item p${t.pri}` + (t.done || ticking.has(t.id) ? ' done' : '') + (t.id === picked ? ' on' : '');
  li.dataset.id = t.id;
  li.tabIndex = 0;
  li.draggable = true;
  li.innerHTML = `<button type="button" class="td-check" role="checkbox" aria-checked="${!!t.done}"></button>
    <div class="td-item-main"><div class="td-item-text"><span class="td-strike"></span></div><div class="td-item-sub">
      ${t.due && !(view === 'today' && !q && t.due === ymd() && !t.time && !t.repeat) ? `<span class="due${isOverdue(t) ? ' late' : t.due === ymd() ? ' today' : ''}">${esc(dueText(t))}${t.repeat ? I.repeat : ''}</span>` : ''}
      ${steps ? `<span>${steps} steps</span>` : ''}${t.note.trim() ? `<span title="Has notes">${I.note}</span>` : ''}
      ${view !== t.list && (view !== 'all' || q || t.done) ? `<span class="in"><i class="td-dot" style="--c:${list.color}"></i>${esc(list.name)}</span>` : ''}
    </div></div>
    <button type="button" class="td-icon td-star" aria-pressed="${t.star}" aria-label="${t.star ? 'Unstar task' : 'Star task'}">${I.starred}</button>
    <button type="button" class="td-icon td-del" aria-label="Delete task">${I.x}</button>`;
  li.querySelector('.td-strike').textContent = t.text;
  const check = li.querySelector('.td-check');
  check.setAttribute('aria-label', `${t.done ? 'Not done' : 'Done'}: ${t.text}`);
  if (t.pri) check.title = `${PRIORITIES[t.pri][1]} priority`;
  check.addEventListener('click', () => tick(t.id));
  const star = !t.star;
  li.querySelector('.td-star').addEventListener('click', () => changeTodos((x) => patchTask(x, t.id, { star })));
  li.querySelector('.td-del').addEventListener('click', () => drop([t.id]));
  li.addEventListener('click', (e) => { if (!e.target.closest('button')) pick(t.id); });
  li.addEventListener('keydown', (e) => {
    if (e.target !== li) return;
    const near = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (near) { e.preventDefault(); const all = [...panel.querySelectorAll('.td-item[data-id]')]; all[all.indexOf(li) + near]?.focus(); }
    if (e.key === ' ') { e.preventDefault(); tick(t.id); }
    if (e.key === 'Enter') { e.preventDefault(); pick(t.id); $('.td-text').focus(); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop([t.id]); }
  });
  li.addEventListener('dragstart', (e) => { dragId = t.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.text); li.classList.add('dragging'); });
  li.addEventListener('dragend', () => { dragId = null; panel.querySelectorAll('.dragging, .drop-above, .drop-below, .drop').forEach((x) => x.classList.remove('dragging', 'drop-above', 'drop-below', 'drop')); });
  // Reorder by dragging, where the order is yours to choose.
  const mine = () => dragId && dragId !== t.id && !t.done && !q && d.ui.sort === 'manual' && !['today', 'upcoming', 'done'].includes(view) && (view !== 'all' || taskOf(todos(), dragId)?.list === t.list);
  li.addEventListener('dragover', (e) => {
    if (!mine()) return;
    e.preventDefault();
    const r = li.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
    panel.querySelectorAll('.drop-above, .drop-below').forEach((x) => x.classList.remove('drop-above', 'drop-below'));
    li.classList.add(after ? 'drop-below' : 'drop-above');
  });
  li.addEventListener('drop', (e) => {
    if (!mine()) return;
    e.preventDefault();
    const id = dragId, after = li.classList.contains('drop-below');
    changeTodos((x) => moveTask(x, id, t.id, after));
  });
  return li;
}

const EMPTY = {
  today: ['Nothing due today', 'Add a task above, or enjoy the day.'], upcoming: ['Nothing coming up', 'Tasks with a later date show here.'],
  starred: ['No starred tasks', 'Star a task to keep it on top and find it here.'], done: ['Nothing finished yet', 'Tasks you tick off are kept here.'],
};
function drawMain() {
  const d = todos();
  const groups = groupsOf(d, { view, sort: d.ui.sort, q });
  const open = groups.filter((g) => g.key !== 'done' && view !== 'done').flatMap((g) => g.tasks);
  const late = open.filter((t) => isOverdue(t)).length, doneN = groups.find((g) => g.key === 'done')?.tasks.length || 0;
  $('.td-titles h3').textContent = q ? 'Search' : viewName();
  $('.td-titles p').textContent = view === 'done' && !q ? `${countOf(d, 'done')} finished`
    : [open.length ? `${open.length} to do` : doneN ? 'All done' : '', late && `${late} overdue`, view === 'today' && !q && new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })].filter(Boolean).join(' · ');
  $('.td-sort').hidden = view === 'done' && !q;
  const sortName = SORTS.find(([id]) => id === d.ui.sort)[1];
  $('.td-sort span').textContent = sortName;
  $('.td-sort').setAttribute('aria-label', `Sort by: ${sortName}`);
  $('.td-add').hidden = view === 'done' && !q;
  const box = $('.td-scroll'), top = box.scrollTop, focused = document.activeElement?.closest?.('.td-item')?.dataset.id;
  const parts = [];
  for (const g of groups) {
    const folds = g.key === 'done', shut = folds && !d.ui.showDone;
    if (g.title) {
      const h = document.createElement('div');
      h.className = 'td-group' + (g.key === 'late' ? ' late' : '');
      h.dataset.key = `group-${g.key}`;
      h.innerHTML = folds ? `<button type="button" class="td-fold" aria-expanded="${!shut}">${svg('<path d="M9 6l6 6-6 6"/>', 12)}<span></span> <b>${g.tasks.length}</b></button><button type="button" class="td-clear">Clear</button>` : '<span></span>';
      h.querySelector('span').textContent = g.title;
      h.querySelector('.td-fold')?.addEventListener('click', () => changeTodos((x) => { x.ui.showDone = shut; }));
      h.querySelector('.td-clear')?.addEventListener('click', () => drop(g.tasks.map((t) => t.id)));
      parts.push(h);
    }
    if (shut) continue;
    const ul = document.createElement('ul');
    ul.className = 'td-tasks';
    ul.append(...g.tasks.map(row));
    parts.push(ul);
  }
  if (!open.length && (view !== 'done' || !doneN) && !(view === 'done' && groups.length)) {
    const [title, text] = q ? ['No matches', 'Search looks in tasks, steps and notes.'] : doneN ? ['All done', 'Everything here is finished.'] : EMPTY[view] || ['No tasks yet', 'Type one above and press Enter.'];
    const e = document.createElement('div');
    e.className = 'td-empty' + (parts.length ? ' small' : '');
    e.dataset.key = 'empty';
    e.innerHTML = `<img src="${TODO_ICON}" alt=""><p>${title}</p><span>${text}</span>`;
    parts.unshift(e);
  }
  box.replaceChildren(...parts);
  box.scrollTop = top;
  if (focused) panel.querySelector(`.td-item[data-id="${focused}"]`)?.focus({ preventScroll: true });
}

const keepForUndo = (ids) => todos().tasks.map((task, index) => ({ task: structuredClone(task), index })).filter((x) => ids.includes(x.task.id));

// The tick shows first, then the task moves away.
const ticking = new Set();
function tick(id) {
  const t = taskOf(todos(), id);
  if (!t || ticking.has(id)) return;
  const undone = !!t.done, copy = uid(), saved = keepForUndo([id]);
  if (undone) { changeTodos((d) => toggleTask(d, id, copy)); return; }
  ticking.add(id);
  panel.querySelectorAll(`.td-item[data-id="${id}"], .td-more[data-id="${id}"]`).forEach((el) => el.classList.add('done', 'ticked'));
  setTimeout(() => {
    ticking.delete(id);
    changeTodos((d) => toggleTask(d, id, copy));
    const now = taskOf(todos(), id);
    toast(t.repeat && now && !now.done ? `Done. Next: ${dayName(now.due)}` : 'Task done', { saved, made: [copy] });
  }, reducedMotion() ? 0 : 380);
}
function drop(ids) {
  const saved = keepForUndo(ids);
  if (ids.includes(picked)) picked = null;
  changeTodos((d) => removeTasks(d, ids));
  toast(ids.length === 1 ? 'Task deleted' : `${ids.length} tasks deleted`, { saved, made: [] });
}

function toast(text, back = null) {
  undo = back;
  const el = $('.td-toast');
  el.firstElementChild.textContent = text;
  el.querySelector('button').hidden = !back;
  el.classList.add('in');
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hideToast, back ? 7000 : 3500);
}
function hideToast() { undo = null; $('.td-toast').classList.remove('in'); }

/* ---------- one task's details ---------- */

function pick(id) {
  closePop();
  flush();
  picked = id === picked ? null : id;
  draw();
}
// Typing is saved a moment after it stops, and straight away on leaving the field.
let typed = null, typeTimer;
function later(id, patch) {
  if (typed && typed.id !== id) flush();
  typed = { id, patch: { ...typed?.patch, ...patch } };
  clearTimeout(typeTimer);
  typeTimer = setTimeout(flush, 350);
}
function flush() {
  clearTimeout(typeTimer);
  if (!typed) return;
  const { id, patch } = typed;
  typed = null;
  changeTodos((d) => patchTask(d, id, patch));
}
const grow = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };

function buildMore() {
  const text = $('.td-text'), memo = $('.td-note'), stepIn = $('.td-step-add input');
  text.addEventListener('input', () => { grow(text); if (text.value.trim()) later(picked, { text: text.value.replace(/\n/g, ' ') }); });
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); text.blur(); } });
  text.addEventListener('blur', () => { flush(); if (picked) drawMore(); }); // an emptied name comes back
  memo.addEventListener('input', () => { grow(memo); later(picked, { note: memo.value }); });
  memo.addEventListener('blur', flush);
  addEventListener('pagehide', flush);
  const set = (patch) => { const id = picked; changeTodos((d) => patchTask(d, id, patch)); };
  panel.querySelectorAll('.td-more [data-f]').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.f, now = taskOf(todos(), picked)[f], pick = (v) => set({ [f]: v });
    if (f === 'due') openCalendar(b, now, pick);
    else if (f === 'time') openTimes(b, now, pick);
    else if (f === 'repeat') openMenu(b, 'Repeat', REPEATS.map(([value, label]) => ({ value, label })), now, pick);
    else if (f === 'pri') openMenu(b, 'Priority', PRIORITIES.map(([value, label]) => ({ value, label, color: FLAGS[value] || 'rgba(255,255,255,.25)' })), now, pick);
    else openMenu(b, 'List', todos().lists.map((l) => ({ value: l.id, label: l.name, color: l.color })), now, pick);
  }));
  $('.td-quick').addEventListener('click', (e) => { const day = e.target.dataset.day; if (day !== undefined) set({ due: day === '' ? '' : addDays(ymd(), +day) }); });
  $('.td-step-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const s = { id: uid(), text: stepIn.value.trim(), done: false }, id = picked;
    if (!s.text) return;
    stepIn.value = '';
    changeTodos((d) => { taskOf(d, id)?.steps.push({ ...s }); });
  });
  const act = { done: () => tick(picked), star: () => set({ star: !taskOf(todos(), picked).star }), close: () => pick(null), delete: () => drop([picked]) };
  panel.querySelectorAll('.td-more [data-k]').forEach((b) => b.addEventListener('click', act[b.dataset.k]));
}

// The details slide in and out beside the tasks (todo.css), which make room as they do.
let moreGone;
function slideMore(open) {
  const box = $('.td-more'), frame = $('.td-panel');
  if (open === frame.classList.contains('has-more')) return;
  clearTimeout(moreGone);
  box.inert = !open;
  if (open) { box.hidden = false; box.getBoundingClientRect(); } // placed first, so there's somewhere to slide from
  else if (reducedMotion() || panel.hidden) box.hidden = true;
  else moreGone = setTimeout(() => { box.hidden = true; }, 340);
  frame.classList.toggle('has-more', open);
}

let tickedStep = null; // the step just ticked: its tick is drawn, the others' are simply there
function drawMore() {
  const d = todos(), t = taskOf(d, picked), box = $('.td-more');
  if (!t) picked = null;
  const fresh = box.dataset.id !== (picked || ''), wasOpen = $('.td-panel').classList.contains('has-more');
  box.dataset.id = picked || '';
  slideMore(!!t);
  if (!t) return;
  if (fresh && wasOpen) arrive($('.td-more-body'));
  box.className = `td-more p${t.pri}` + (t.done ? ' done' : '');
  $('.td-more .td-check').setAttribute('aria-checked', String(!!t.done));
  $('.td-more .td-check').setAttribute('aria-label', t.done ? 'Not done' : 'Done');
  const star = $('.td-more .td-star');
  star.setAttribute('aria-pressed', String(t.star));
  star.setAttribute('aria-label', t.star ? 'Unstar task' : 'Star task');
  const list = listOf(d, t.list), shown = {
    due: [t.due && dayName(t.due)], time: [t.time && fmtTime(dateOf(t.due, t.time))], repeat: [t.repeat && REPEATS.find(([id]) => id === t.repeat)[1]],
    pri: [t.pri && PRIORITIES[t.pri][1], FLAGS[t.pri]], list: [list.name, list.color],
  };
  for (const [f, [text, color]] of Object.entries(shown)) {
    const b = $(`[data-f="${f}"]`), name = b.previousElementSibling.textContent;
    b.classList.toggle('unset', !text);
    b.setAttribute('aria-label', `${name}: ${text || 'None'}`);
    b.firstElementChild.innerHTML = color ? `<i class="td-dot" style="--c:${color}"></i>` : '';
    b.firstElementChild.append(text || 'None');
  }
  // Fields being typed in are left alone, unless this is another task.
  const fill = (el, v) => { if (fresh || document.activeElement !== el) el.value = v; };
  fill($('.td-text'), t.text);
  fill($('.td-note'), t.note);
  grow($('.td-text')); grow($('.td-note'));
  if (fresh) $('.td-step-add input').value = '';
  panel.querySelectorAll('.td-quick button').forEach((b) => b.setAttribute('aria-pressed', String(t.due === (b.dataset.day === '' ? '' : addDays(ymd(), +b.dataset.day)))));
  $('.td-more-foot span').textContent = `Added ${dayName(ymd(new Date(t.at)))}`;
  const steps = $('.td-steps');
  if (!fresh && steps.contains(document.activeElement) && document.activeElement.matches('input')) return;
  const redraw = () => steps.replaceChildren(...t.steps.map((s) => {
    const li = document.createElement('li');
    li.dataset.id = s.id;
    li.className = s.done ? (s.id === tickedStep ? 'done ticked' : 'done') : '';
    li.innerHTML = `<button type="button" class="td-check" role="checkbox" aria-checked="${s.done}" aria-label="Step done"></button><input type="text" maxlength="${MAX_TEXT}" aria-label="Step"><button type="button" class="td-icon td-del" aria-label="Delete step">${I.x}</button>`;
    const [check, del] = li.querySelectorAll('button'), input = li.querySelector('input'), done = !s.done, id = s.id;
    const change = (fn) => changeTodos((x) => { const task = taskOf(x, t.id), i = task ? task.steps.findIndex((y) => y.id === id) : -1; if (i >= 0) fn(task.steps, i); });
    input.value = s.text;
    check.addEventListener('click', () => { tickedStep = done ? id : null; change((all, i) => { all[i].done = done; }); });
    del.addEventListener('click', () => change((all, i) => { all.splice(i, 1); }));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('.td-step-add input').focus(); } });
    input.addEventListener('change', () => { const v = input.value.trim(); change((all, i) => { if (v) all[i].text = v; else all.splice(i, 1); }); });
    return li;
  }));
  if (fresh) redraw();
  else glide($('.td-more-body'), '.td-steps li, .td-step-add, .td-quick, .td-row, .td-note', redraw);
  tickedStep = null;
}

/* ---------- drawing, opening and closing ---------- */

function draw() {
  if (!VIEWS.some(([id]) => id === view) && !listOf(todos(), view)) view = 'today'; // its list was deleted
  drawMore(); // first: it settles which task is open
  drawSide();
  drawMain();
}
// Redraw with the tasks and headings moving to their new places. Another view comes in as a whole.
let shown = null;
function moveTo(redraw) {
  const box = $('.td-scroll'), fold = () => box.querySelector('.td-fold')?.getAttribute('aria-expanded'), was = fold();
  if (shown !== view) {
    redraw();
    arrive(box, $('.td-titles'));
  } else {
    glide(box, '.td-group, .td-item, .td-empty', redraw);
    if (was && fold() && was !== fold() && !reducedMotion()) box.querySelector('.td-fold svg').animate([{ transform: `rotate(${was === 'true' ? 90 : 0}deg)` }, {}], { duration: 260, easing: 'cubic-bezier(.4, 0, .1, 1)' });
  }
  shown = view;
}

/** Open To-do. { view } opens a view or list, { task } a task, { create: true } starts a new one. */
export async function openTodo({ view: to, task, create = false } = {}) {
  await loadTodos();
  if (!panel) build();
  const wasOpen = isOpen();
  if (!wasOpen) { view = todos().ui.view; picked = editing = null; clearFind(); }
  if (to) view = to;
  if (task && taskOf(todos(), task)) { picked = task; if (!to) view = taskOf(todos(), task).list; }
  draw();
  shown = view;
  if (!wasOpen) {
    panel.hidden = false;
    draw(); // again now it has a size: text boxes fit their text
    requestAnimationFrame(() => panel.classList.add('in'));
    if (!reducedMotion()) panel.querySelectorAll('.td-nav-item, .td-item').forEach((el, i) => el.animate(
      [{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }],
      { duration: 380, delay: 100 + Math.min(i, 16) * 25, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  }
  if (create) startTask();
  else setTimeout(() => (picked ? panel.querySelector('.td-item.on') : $('.td-add input'))?.focus({ preventScroll: true }), 80);
}

export function close() {
  if (!isOpen()) return;
  closePop();
  flush();
  hideToast();
  document.activeElement?.blur?.();
  panel.classList.remove('in');
  setTimeout(() => { if (!panel.classList.contains('in')) panel.hidden = true; }, 260);
}
