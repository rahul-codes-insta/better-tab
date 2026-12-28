// The To-do widget: one list (or Today, or everything) from the To-do app, on the new tab.
import { uiConfirm } from './ui-dialog.js';
import { fmtTime } from './timefmt.js';
import { openTodo, TODO_ICON } from './todo.js';
import { glide, arrive } from './todo-motion.js';
import { loadTodos, todos, changeTodos, watchTodos, adoptTodoWidgets } from './todo-store.js';
import {
  INBOX, COLORS, MAX_TEXT, uid, ymd, dateOf, isOverdue, dayName, newTask, addTask, patchTask, toggleTask, removeTasks, moveTask,
  addList, patchList, needsList, listOf, inView, sortTasks,
} from './todo-core.js';

const icon = (path, size, width = 2.4) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${path}"/></svg>`;
const STAR = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"/></svg>';
const X = icon('M6 6l12 12M18 6L6 18', 12);
const PLUS = icon('M12 5v14M5 12h14', 16);
const TICK = icon('M5.5 12.5l4.2 4.2 8.8-9.2', 16, 2.6);
const OPEN = icon('M9 5h10v10M19 5L6 18', 13, 2.2);

const VIEW_NAMES = { today: 'Today', all: 'All tasks' };
// A list deleted in the app: the widget goes back to the first list.
const shownId = (w) => (VIEW_NAMES[w.data.listId] || listOf(todos(), w.data.listId) ? w.data.listId : INBOX);
const nameOf = (w) => VIEW_NAMES[shownId(w)] || listOf(todos(), shownId(w)).name;
const tasksOf = (w) => todos().tasks.filter((t) => (shownId(w) === 'today' && t.done ? ymd(new Date(t.done)) === ymd() && inView(t, 'today') : inView(t, shownId(w))));

export const todoWidget = {
  todo: {
    showName: true, // the one widget with a title
    name: 'To-do',
    description: 'A list from the To-do app. Add it again to show another list, or Today.',
    icon: `<img src="${TODO_ICON}" alt="">`,
    size: '2x2', // new ones start small
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    theme: {}, // its own look ("Default"): white
    create: () => ({ listId: INBOX }),
    mount(body, w, api) {
      const d = w.data;
      if (d.hideDone) { d.completed = 'hide'; delete d.hideDone; } // older setting
      if (d.completed === 'hide') d.completed = 'remove';
      if (d.completed === 'stay') d.completed = 'bottom';
      const widget = body.closest('.widget');
      widget.classList.add('todo-widget');
      const name = widget.querySelector('.w-name');
      name.spellcheck = false;
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } });
      name.addEventListener('blur', () => {
        const v = name.textContent.replace(/\s+/g, ' ').trim().slice(0, 32), id = shownId(w);
        if (v && v !== nameOf(w) && !VIEW_NAMES[id]) changeTodos((x) => patchList(x, id, { name: v }));
        else name.textContent = nameOf(w);
      });
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'todo-open';
      open.title = 'Open To-do';
      open.setAttribute('aria-label', 'Open To-do');
      open.innerHTML = OPEN;
      open.addEventListener('click', () => openTodo({ view: shownId(w) }));
      widget.querySelector('.w-head').append(open);
      // Shows on hover, and always while the list is empty. While adding, it's the tick that saves.
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'todo-fab';
      widget.append(plus);
      body.innerHTML = `
        <div class="todo-progress" hidden><span></span></div>
        <div class="todo-scroll">
          <ul class="todo-list"></ul>
          <form class="todo-add" hidden><input type="text" placeholder="New task" maxlength="${MAX_TEXT}" aria-label="New task"></form>
        </div>`;
      const scroller = body.querySelector('.todo-scroll');
      const list = body.querySelector('.todo-list');
      const form = body.querySelector('.todo-add');
      const input = form.querySelector('input');
      const progress = body.querySelector('.todo-progress');
      let dragId = null;
      const settling = new Set(); // ticked, and about to sink

      // Starred first, then the list's own order (by date in Today); finished tasks sink to the bottom.
      function visible() {
        const all = tasksOf(w);
        const left = sortTasks(all.filter((t) => !t.done), shownId(w) === 'today' ? 'due' : 'manual', d.starFirst !== false);
        return d.completed === 'remove' ? left : [...left, ...all.filter((t) => t.done)];
      }
      // A finished task is crossed off first, then sinks or goes away.
      function toggle(li, t) {
        if (settling.has(t.id)) return;
        const copy = uid(), go = () => { settling.delete(t.id); changeTodos((x) => toggleTask(x, t.id, copy)); };
        if (t.done) { go(); return; }
        settling.add(t.id);
        li.classList.add('done', 'ticked');
        li.settle = setTimeout(go, 380); // a moment to see the tick, then it sinks
      }

      function draw() {
        if (document.activeElement !== name) name.textContent = nameOf(w);
        name.contentEditable = String(!VIEW_NAMES[shownId(w)]);
        name.title = VIEW_NAMES[shownId(w)] ? '' : 'Click to rename';
        if (d.listId) d.title = nameOf(w); // for the settings menu's heading
        const shown = visible();
        list.replaceChildren(...shown.map((t) => {
          const li = document.createElement('li');
          li.className = 'todo-item' + (t.done || settling.has(t.id) ? ' done' : '') + (t.star ? ' starred' : '');
          li.dataset.id = t.id;
          li.draggable = true;
          li.innerHTML = `<span class="todo-check p${t.pri}" aria-hidden="true"></span><span class="todo-text"><span class="td-strike"></span></span>${t.due && !t.done ? `<span class="todo-due${isOverdue(t) ? ' late' : ''}"></span>` : ''}<button type="button" class="todo-star" aria-pressed="${t.star}" aria-label="${t.star ? 'Unstar task' : 'Star task'}">${STAR}</button><button type="button" class="todo-del" aria-label="Delete task">${X}</button>`;
          li.setAttribute('role', 'checkbox');
          li.setAttribute('aria-checked', String(!!t.done));
          li.tabIndex = 0;
          const text = li.querySelector('.todo-text'), due = li.querySelector('.todo-due');
          text.firstElementChild.textContent = t.text;
          text.title = t.text + ' · Double-click to edit';
          if (due) due.textContent = t.due === ymd() ? (t.time ? fmtTime(dateOf(t.due, t.time), { minutes: 'auto' }) : shownId(w) === 'today' ? '' : 'Today') : dayName(t.due, ymd(), 'short');
          // One click ticks it. A double-click on the text edits it instead (its first click's tick is taken back).
          li.addEventListener('click', (e) => { if (!e.target.closest('button, input') && e.detail < 2) toggle(li, t); });
          li.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && e.target === li) { e.preventDefault(); toggle(li, t); } });
          const star = !t.star;
          li.querySelector('.todo-star').addEventListener('click', () => changeTodos((x) => patchTask(x, t.id, { star })));
          li.querySelector('.todo-del').addEventListener('click', () => changeTodos((x) => removeTasks(x, [t.id])));
          text.addEventListener('dblclick', () => {
            if (!settling.delete(t.id)) return; // it was finished: the click has just brought it back
            clearTimeout(li.settle);
            li.classList.remove('done', 'ticked');
            edit(li, t);
          });
          // drag to reorder
          li.addEventListener('dragstart', (e) => { dragId = t.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.text); li.classList.add('dragging'); });
          li.addEventListener('dragend', () => { dragId = null; list.querySelectorAll('.dragging, .drop-above, .drop-below').forEach((x) => x.classList.remove('dragging', 'drop-above', 'drop-below')); });
          li.addEventListener('dragover', (e) => {
            if (!dragId || dragId === t.id) return;
            e.preventDefault();
            const r = li.getBoundingClientRect();
            list.querySelectorAll('.drop-above,.drop-below').forEach((x) => x.classList.remove('drop-above', 'drop-below'));
            li.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-above' : 'drop-below');
          });
          li.addEventListener('drop', (e) => {
            if (!dragId) return;
            e.preventDefault();
            const id = dragId, after = li.classList.contains('drop-below');
            changeTodos((x) => moveTask(x, id, t.id, after));
          });
          return li;
        }));
        const all = tasksOf(w), total = all.length, done = all.filter((t) => t.done).length;
        api.setCount(!d.count || !total ? '' : done === total ? 'All done' : `${total - done} left`);
        list.hidden = !shown.length;
        widget.classList.toggle('todo-empty', !shown.length);
        progress.hidden = !d.progress || !total;
        progress.firstElementChild.style.width = total ? `${(done / total) * 100}%` : '0';
        fit();
      }

      // When the tasks don't fit, the list scrolls and stops halfway through a row, so it's
      // clear there's more. The space after the last row keeps it clear of the corner button.
      function fit() {
        const top = scroller.scrollTop;
        scroller.classList.remove('scrolls');
        scroller.style.height = '';
        const content = list.offsetHeight + (form.hidden ? 0 : form.offsetHeight + 4);
        const avail = scroller.clientHeight;
        const row = list.firstElementChild?.offsetHeight;
        if (content > avail + 1 && row) {
          scroller.classList.add('scrolls');
          scroller.style.height = (Math.max(1, Math.floor((avail - row / 2) / row)) + 0.5) * row + 'px';
        }
        scroller.scrollTop = top;
      }
      new ResizeObserver(() => fit()).observe(body);

      function setAdding(on) {
        form.hidden = !on;
        widget.classList.toggle('adding', on);
        plus.innerHTML = on ? TICK : PLUS;
        plus.title = on ? 'Save task' : 'Add a task';
        plus.setAttribute('aria-label', plus.title);
        fit();
        if (on) arrive(form);
      }
      setAdding(false);

      function edit(li, t) {
        const field = document.createElement('input');
        field.className = 'todo-edit';
        field.value = t.text;
        field.maxLength = MAX_TEXT;
        field.setAttribute('aria-label', 'Edit task');
        li.draggable = false;
        li.querySelector('.todo-text').replaceWith(field);
        field.focus();
        field.select();
        let over = false;
        const finish = (keep) => {
          if (over) return;
          over = true;
          field.blur(); // or the redraw would wait for the typing to end
          const v = field.value.trim();
          if (!keep || v === t.text) draw();
          else changeTodos((x) => (v ? patchTask(x, t.id, { text: v }) : removeTasks(x, [t.id])));
        };
        field.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); finish(true); }
          if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
        });
        field.addEventListener('blur', () => finish(true));
      }

      const reveal = () => requestAnimationFrame(() => { scroller.scrollTop = d.newOnTop ? 0 : scroller.scrollHeight; });
      plus.addEventListener('pointerdown', (e) => { if (!form.hidden) e.preventDefault(); }); // keep typing focus
      plus.addEventListener('click', () => {
        if (form.hidden) { setAdding(true); input.focus(); requestAnimationFrame(() => { scroller.scrollTop = scroller.scrollHeight; }); return; }
        if (input.value.trim()) form.requestSubmit();
        else setAdding(false);
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input.value.trim(), id = shownId(w);
        if (!text) return;
        const t = newTask({ text, ...(id === 'today' ? { due: ymd() } : id === 'all' ? {} : { list: id }) });
        input.value = '';
        changeTodos((x) => addTask(x, t, !!d.newOnTop));
        input.focus();
        reveal();
      });
      input.addEventListener('blur', () => { if (!input.value.trim()) setAdding(false); });
      input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); input.value = ''; setAdding(false); input.blur(); } });

      // One from before the app that arrived while this page was open: its tasks move in now.
      const ready = needsList(w) ? adoptTodoWidgets([w]).then(() => api.save()).catch(loadTodos) : loadTodos();
      ready.then(() => {
        draw();
        const stop = watchTodos(() => {
          if (!body.isConnected) { stop(); return; }
          if (!list.contains(document.activeElement) || !document.activeElement.matches('.todo-edit')) glide(scroller, '.todo-item, .todo-add', draw); // not under someone's typing
        });
      });
    },
    chips: (w) => [
      { label: 'Tasks left', title: 'How many are left, next to the title', get: () => !!w.data.count, set: (v) => { w.data.count = v; } },
      { label: 'Progress bar', get: () => !!w.data.progress, set: (v) => { w.data.progress = v; } },
    ],
    settings: (w) => [
      {
        label: 'Show', redraw: true, select: [['today', 'Today'], ['all', 'All tasks'], ...todos().lists.map((l) => [l.id, l.name]), ['+', 'New list…']],
        get: () => shownId(w),
        set: (v) => {
          if (v !== '+') { w.data.listId = v; return; }
          const list = { id: uid(), name: 'New list', color: COLORS[todos().lists.length % COLORS.length] };
          changeTodos((d) => addList(d, list));
          w.data.listId = list.id;
        },
      },
      ...(VIEW_NAMES[shownId(w)] ? [] : [{ label: 'List name', text: true, max: 32, placeholder: 'List', get: () => nameOf(w), set: (v) => { const id = shownId(w); if (v) changeTodos((d) => patchList(d, id, { name: v })); } }]),
      { label: 'New tasks go', choice: [['top', 'Top'], ['bottom', 'Bottom']], get: () => (w.data.newOnTop ? 'top' : 'bottom'), set: (v) => { w.data.newOnTop = v === 'top'; } },
      { label: 'Done tasks', hint: 'Hidden ones stay in the app', choice: [['bottom', 'Sink'], ['remove', 'Hide']], get: () => (w.data.completed === 'remove' ? 'remove' : 'bottom'), set: (v) => { w.data.completed = v; } },
      { label: 'Starred tasks first', get: () => w.data.starFirst !== false, set: (v) => { w.data.starFirst = v; } },
      {
        actions: [
          {
            label: 'Clear done…', danger: true, disabled: () => !tasksOf(w).some((t) => t.done),
            run: async () => {
              const ids = tasksOf(w).filter((t) => t.done).map((t) => t.id), n = ids.length;
              if (await uiConfirm({ title: 'Clear done tasks?', message: `${n} finished task${n === 1 ? ' is' : 's are'} deleted from To-do.`, confirmLabel: 'Clear', danger: true })) await changeTodos((d) => removeTasks(d, ids)).catch(() => {});
            },
          },
          ...(VIEW_NAMES[shownId(w)] ? [] : [{
            label: 'Delete all…', danger: true, disabled: () => !tasksOf(w).length,
            run: async () => {
              const ids = tasksOf(w).map((t) => t.id), n = ids.length;
              if (await uiConfirm({ title: 'Delete all tasks?', message: `All ${n} task${n === 1 ? '' : 's'} in “${nameOf(w)}” are deleted.`, confirmLabel: 'Delete all', danger: true })) await changeTodos((d) => removeTasks(d, ids)).catch(() => {});
            },
          }]),
        ],
      },
      { actions: [{ label: 'Open To-do', run: () => { openTodo({ view: shownId(w) }); } }] },
    ],
  },
};
