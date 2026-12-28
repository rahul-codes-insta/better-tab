// To-do's saved data for the page: one copy shared by the app and every To-do widget.
import * as store from './store.js';
import { note } from './quiet-errors.js';
import { TODO_KEY, cleanTodos, needsList, adoptWidget, linkWidget, ymd } from './todo-core.js';

let data = null, loading = null, waiting = 0, work = Promise.resolve(), day = ymd(), clock;
const watchers = new Set();
const tell = (problem) => { for (const fn of [...watchers]) fn(problem); };
const read = async () => cleanTodos((await store.get(TODO_KEY))[TODO_KEY]);

export const loadTodos = () => (loading ??= read().then((d) => { data = d; return d; }));
export const todos = () => data;

/** Calls fn after every change, here or in another tab, and when a new day starts. */
export function watchTodos(fn) {
  watchers.add(fn);
  clock ??= setInterval(() => { if (day !== ymd()) { day = ymd(); tell(); } }, 30000);
  return () => watchers.delete(fn);
}

/**
 * Make a change (a function that edits the data in place). It shows at once; then it's made again on
 * what's saved, one tab at a time, so tasks added in two tabs both stay.
 */
export function changeTodos(fn) {
  if (data) { fn(data); tell(); }
  waiting++;
  let saved;
  const done = work.then(() => navigator.locks.request('bettertab-todos', async () => {
    const fresh = await read();
    fn(fresh);
    await store.set({ [TODO_KEY]: fresh });
    saved = fresh;
  })).finally(() => {
    waiting--;
    if (saved && !waiting) show(saved);
  });
  work = done.catch((e) => { note('to-do could not be saved', e); tell('Couldn’t save that change'); });
  return done;
}
// Making a change twice stamps it a moment apart. That alone isn't worth a redraw, which would cut its animation short.
const looks = (d) => JSON.stringify(d, (k, v) => (k === 'set' ? 0 : k === 'done' ? !!v : v));
function show(fresh) {
  const same = looks(fresh) === looks(data);
  data = fresh;
  if (same) return;
  tell();
}
store.onChange(async (changes) => {
  if (!changes[TODO_KEY] || !data || waiting) return;
  const fresh = await read();
  if (!waiting) show(fresh);
});

/** Move the tasks of To-do widgets from before the app into it. True if any widget changed. */
export async function adoptTodoWidgets(widgets) {
  const old = widgets.filter(needsList);
  if (!old.length) return false;
  await loadTodos();
  await changeTodos((d) => { for (const w of old) adoptWidget(d, w); });
  old.forEach(linkWidget); // only once the tasks are safely saved
  return true;
}
