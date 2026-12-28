// To-do's data and rules, with no page or storage in sight, so the app (todo.js), the widget
// (todo-widget.js), reminders (background.js), backups (app.js) and the tests all share them.
//
// Saved under 'todos':
//   lists  [{ id, name, color }]            'inbox' ("Tasks") is always there
//   tasks  [{ id, list, text, note, due, time, repeat, pri, star, done, at, set, day, steps }]
//          due 'YYYY-MM-DD' and time 'HH:MM' are local, '' when unset; done is when it was finished, or 0;
//          set is when the date was last picked; day is the day of the month a monthly task aims for
//   ui     the last view, sort order and whether finished tasks show
//   remind whether tasks with a time send a notification

export const TODO_KEY = 'todos';
export const INBOX = 'inbox';
export const COLORS = ['#0a84ff', '#2fb36a', '#ff9f0a', '#ff5f57', '#b57bff', '#1fb5cc', '#ff6fa5', '#9aa5b1'];
export const REPEATS = [['', 'Never'], ['day', 'Every day'], ['weekday', 'Every weekday'], ['week', 'Every week'], ['month', 'Every month'], ['year', 'Every year']];
export const PRIORITIES = [[0, 'None'], [1, 'Low'], [2, 'Medium'], [3, 'High']];
export const SORTS = [['manual', 'My order'], ['due', 'Due date'], ['pri', 'Priority'], ['name', 'Name'], ['new', 'Newest']];
export const VIEWS = [['today', 'Today'], ['upcoming', 'Upcoming'], ['starred', 'Starred'], ['all', 'All tasks'], ['done', 'Done']];
const MAX_TASKS = 5000, MAX_LISTS = 100, MAX_STEPS = 100;
export const MAX_TEXT = 300;

export const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------- dates ---------- */

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dateOf = (due, time = '') => {
  const [y, m, d] = due.split('-').map(Number), [h, min] = (time || '0:0').split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
};
export const addDays = (due, n) => { const d = dateOf(due); d.setDate(d.getDate() + n); return ymd(d); };
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && ymd(dateOf(s)) === s;
const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const isOverdue = (t, now = new Date()) => !t.done && !!t.due && (t.due < ymd(now) || (!!t.time && dateOf(t.due, t.time) < now));

// One step on. Months and years keep aiming for the same day, so the 31st goes 28 Feb, then 31 Mar.
function step(due, repeat, day) {
  if (repeat === 'week') return addDays(due, 7);
  if (repeat === 'month' || repeat === 'year') {
    const d = dateOf(due), first = new Date(d.getFullYear(), d.getMonth() + (repeat === 'year' ? 12 : 1), 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    first.setDate(Math.min(day, last));
    return ymd(first);
  }
  let next = addDays(due, 1);
  if (repeat === 'weekday') while ([0, 6].includes(dateOf(next).getDay())) next = addDays(next, 1);
  return next;
}
/** When a repeating task comes round again: the first time after both its date and today. */
export function nextDue(due, repeat, today = ymd(), day = dateOf(due).getDate()) {
  let next = step(due, repeat, day);
  while (next <= today) next = step(next, repeat, day);
  return next;
}

/* ---------- checking saved data ---------- */

const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
const goodId = (v) => typeof v === 'string' && /^[\w-]{1,80}$/.test(v);
const oneOf = (v, pairs, other) => (pairs.some(([x]) => x === v) ? v : other);

/** Anything in (a backup, an older save, nothing at all), well-formed to-do data out. */
export function cleanTodos(v) {
  const from = v && typeof v === 'object' ? v : {};
  const lists = [], ids = new Set();
  for (const l of Array.isArray(from.lists) ? from.lists : []) {
    if (!l || !goodId(l.id) || ids.has(l.id) || lists.length >= MAX_LISTS) continue;
    ids.add(l.id);
    lists.push({ id: l.id, name: str(l.name, 32).trim() || 'List', color: COLORS.includes(l.color) ? l.color : COLORS[0] });
  }
  if (!ids.has(INBOX)) { lists.unshift({ id: INBOX, name: 'Tasks', color: COLORS[0] }); ids.add(INBOX); }
  const tasks = [], seen = new Set();
  for (const t of Array.isArray(from.tasks) ? from.tasks : []) {
    if (!t || !goodId(t.id) || seen.has(t.id) || !str(t.text, MAX_TEXT).trim() || tasks.length >= MAX_TASKS) continue;
    seen.add(t.id);
    const due = isDate(t.due) ? t.due : '';
    tasks.push({
      id: t.id, list: ids.has(t.list) ? t.list : INBOX, text: str(t.text, MAX_TEXT), note: str(t.note, 20000),
      due, time: due && isTime(t.time) ? t.time : '', repeat: due ? oneOf(t.repeat, REPEATS, '') : '',
      pri: oneOf(t.pri, PRIORITIES, 0), star: !!t.star, done: t.done ? Number(t.done) || 1 : 0,
      at: Number(t.at) || Date.now(), set: Number(t.set) || 0, day: Number.isInteger(t.day) && t.day > 0 && t.day < 32 ? t.day : 0,
      steps: (Array.isArray(t.steps) ? t.steps : []).filter((s) => s && goodId(s.id) && typeof s.text === 'string')
        .slice(0, MAX_STEPS).map((s) => ({ id: s.id, text: s.text.slice(0, MAX_TEXT), done: !!s.done })),
    });
  }
  const ui = from.ui && typeof from.ui === 'object' ? from.ui : {};
  return {
    lists, tasks, remind: from.remind === true,
    ui: { view: ids.has(ui.view) ? ui.view : oneOf(ui.view, VIEWS, 'today'), sort: oneOf(ui.sort, SORTS, 'manual'), showDone: ui.showDone !== false },
  };
}

/* ---------- changes ----------
   Each takes the data and edits it in place. The same change is made twice: at once to what's on
   screen, then to what's saved (another tab may have added to it). So they find things by id, and take
   the value to set: "star: true", never "the opposite of what it is now". */

export const taskOf = (d, id) => d.tasks.find((t) => t.id === id);
export const listOf = (d, id) => d.lists.find((l) => l.id === id);

export const newTask = (fields) => ({
  id: uid(), list: INBOX, text: '', note: '', due: '', time: '', repeat: '', pri: 0, star: false, done: 0,
  at: Date.now(), set: Date.now(), day: 0, steps: [], ...fields,
});
export function addTask(d, task, top = true) {
  if (taskOf(d, task.id)) return;
  d.tasks[top ? 'unshift' : 'push'](structuredClone(task));
}
export function patchTask(d, id, patch) {
  const t = taskOf(d, id);
  if (!t) return;
  Object.assign(t, structuredClone(patch));
  if ('due' in patch || 'time' in patch) t.set = Date.now();
  if ('due' in patch) t.day = 0;
  if (!t.due) {
    // a time or a repeat needs a day to start from; taking the day away takes them too
    if ('due' in patch) t.time = t.repeat = '';
    else if (t.time || t.repeat) t.due = ymd();
  }
}
/** Tick or untick. A repeating task moves on to its next date and leaves a finished copy (copyId). */
export function toggleTask(d, id, copyId) {
  const t = taskOf(d, id);
  if (!t) return;
  if (t.done) { t.done = 0; return; }
  if (!t.repeat || !t.due) { t.done = Date.now(); return; }
  d.tasks.splice(d.tasks.indexOf(t), 0, { ...structuredClone(t), id: copyId, repeat: '', done: Date.now() });
  t.day = t.day || dateOf(t.due).getDate();
  t.due = nextDue(t.due, t.repeat, ymd(), t.day);
  for (const s of t.steps) s.done = false;
}
export const removeTasks = (d, ids) => { d.tasks = d.tasks.filter((t) => !ids.includes(t.id)); };
/** Undo: put tasks back as they were ([{ task, index }]), and take away ones the change made. */
export function restoreTasks(d, saved, made = []) {
  removeTasks(d, made);
  for (const { task, index } of saved) {
    const now = taskOf(d, task.id);
    if (now) Object.assign(now, structuredClone(task));
    else d.tasks.splice(Math.min(index, d.tasks.length), 0, structuredClone(task));
  }
}
export function moveTask(d, id, besideId, after) {
  const t = taskOf(d, id);
  if (!t || id === besideId || !taskOf(d, besideId)) return;
  removeTasks(d, [id]);
  d.tasks.splice(d.tasks.findIndex((x) => x.id === besideId) + (after ? 1 : 0), 0, t);
}
export function addList(d, list) { if (!listOf(d, list.id)) d.lists.push({ ...list }); }
export function patchList(d, id, patch) { const l = listOf(d, id); if (l) Object.assign(l, patch); }
export function removeList(d, id) {
  if (id === INBOX) return;
  d.lists = d.lists.filter((l) => l.id !== id);
  d.tasks = d.tasks.filter((t) => t.list !== id);
}

/* ---------- To-do widgets from before the app ----------
   They kept their own tasks. Each becomes a list with the widget's name, and the widget shows that
   list. The widget's old copy stays where it was, so going back to an older BetterTab loses nothing. */

const ownList = (w) => (w.data?.items?.length || (w.data?.title && w.data.title !== 'To-do') ? `w_${w.id}` : INBOX);
export const needsList = (w) => w?.type === 'todo' && !w.data?.listId;
export function adoptWidget(d, w) {
  const id = ownList(w);
  if (id === INBOX) return;
  addList(d, { id, name: str(w.data.title, 32) || 'To-do', color: COLORS[d.lists.length % COLORS.length] });
  for (const it of w.data.items || []) {
    if (it && goodId(it.id) && str(it.text, MAX_TEXT).trim()) addTask(d, newTask({ id: it.id, list: id, text: str(it.text, MAX_TEXT), star: !!it.star, done: it.done ? Date.now() : 0 }), false);
  }
}
export const linkWidget = (w) => { w.data = { ...w.data, listId: ownList(w) }; };

/* ---------- what a view shows ---------- */

export function inView(t, view, today = ymd()) {
  switch (view) {
    case 'today': return !!t.due && t.due <= today;
    case 'upcoming': return t.due > today;
    case 'starred': return t.star;
    case 'all': return true;
    case 'done': return !!t.done;
    default: return t.list === view;
  }
}
export const countOf = (d, view, today = ymd()) => d.tasks.filter((t) => (view === 'done' ? t.done : !t.done && inView(t, view, today))).length;

const when = (t) => (t.due ? `${t.due} ${t.time || '99'}` : '9999');
const by = {
  manual: () => 0,
  due: (a, b) => when(a).localeCompare(when(b)) || b.pri - a.pri,
  pri: (a, b) => b.pri - a.pri || when(a).localeCompare(when(b)),
  name: (a, b) => a.text.localeCompare(b.text, undefined, { numeric: true, sensitivity: 'base' }),
  new: (a, b) => b.at - a.at,
};
/** Unfinished tasks in order: starred ones first, then the chosen order. */
export const sortTasks = (tasks, sort = 'manual', starFirst = true) => [...tasks].sort((a, b) => (starFirst ? b.star - a.star : 0) || (by[sort] || by.manual)(a, b));

/** The groups of tasks a view draws: [{ key, title, tasks }]. A search looks through everything. */
export function groupsOf(d, { view, sort = 'manual', q = '', now = new Date() }) {
  const today = ymd(now), words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (t) => { const all = `${t.text} ${t.note} ${t.steps.map((s) => s.text).join(' ')}`.toLowerCase(); return words.every((w) => all.includes(w)); };
  const tasks = d.tasks.filter((t) => (words.length ? hit(t) : inView(t, view, today)));
  const open = sortTasks(tasks.filter((t) => !t.done), sort);
  const done = tasks.filter((t) => t.done).sort((a, b) => b.done - a.done);
  const group = (key, title, list) => ({ key, title, tasks: list });
  const doneGroup = group('done', 'Done', view === 'today' && !words.length ? done.filter((t) => ymd(new Date(t.done)) === today) : done);
  let out;
  if (words.length) out = [group('open', '', open), doneGroup];
  else if (view === 'today') {
    const list = sort === 'manual' ? sortTasks(open, 'due') : open;
    out = [group('late', 'Overdue', list.filter((t) => t.due < today)), group('today', 'Today', list.filter((t) => t.due === today)), doneGroup];
  } else if (view === 'upcoming') {
    const list = sort === 'manual' ? sortTasks(open, 'due') : open;
    const days = [...new Set(list.map((t) => t.due))].sort();
    out = days.map((day) => group(day, dayName(day, today, 'long'), list.filter((t) => t.due === day)));
  } else if (view === 'all') {
    out = [...d.lists.map((l) => group(l.id, l.name, open.filter((t) => t.list === l.id))), doneGroup];
  } else if (view === 'done') {
    const days = [...new Set(done.map((t) => ymd(new Date(t.done))))];
    out = days.map((day) => group(day, dayName(day, today, 'long'), done.filter((t) => ymd(new Date(t.done)) === day)));
  } else out = [group('open', '', open), doneGroup];
  return out.filter((g) => g.tasks.length);
}

/** Today, Tomorrow, Thursday, 5 Jan… style 'long' gives the weekday and date, 'short' fits a widget. */
export function dayName(day, today = ymd(), style = '') {
  if (day === today) return 'Today';
  if (day === addDays(today, 1)) return 'Tomorrow';
  if (day === addDays(today, -1)) return 'Yesterday';
  const d = dateOf(day), soon = day > today && day < addDays(today, 7);
  if (soon && style !== 'long') return d.toLocaleDateString(undefined, { weekday: style || 'long' });
  return d.toLocaleDateString(undefined, { weekday: style === 'long' ? 'long' : undefined, day: 'numeric', month: 'short', year: style === 'short' || day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' });
}

/* ---------- typing a task: "Pay rent tomorrow 5pm !high #Home" ---------- */

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY = '(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?)';
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const dayIndex = (s) => DAYS.findIndex((x) => x.startsWith(s.toLowerCase().slice(0, 3)));
const word = (src) => new RegExp(`(?<=^|\\s)(?:${src})(?=$|[\\s,.])`, 'gi');

/**
 * Reads a date, time, repeat, priority and list out of what was typed. `keep` holds words to leave
 * alone (the person said "that's just text"). Gives { text, due, time, repeat, pri, list, found }.
 */
export function parseTask(typed, lists = [], { now = new Date(), keep = new Set() } = {}) {
  const today = ymd(now), out = {}, found = [];
  let text = typed.replace(/\s+/g, ' ').trim();
  const whole = text;
  const onDay = (i, from = today) => addDays(from, (i - dateOf(from).getDay() + 7) % 7);
  const monthDay = (m, day) => {
    const month = MONTHS.indexOf(m.toLowerCase().slice(0, 3)) + 1;
    let due = `${today.slice(0, 4)}-${pad(month)}-${pad(day)}`;
    if (isDate(due) && due < today) due = `${+today.slice(0, 4) + 1}${due.slice(4)}`;
    return isDate(due) ? { due } : null;
  };
  const clock = (h, m, ap) => {
    h = +h;
    if (ap) { if (h < 1 || h > 12) return null; h = (h % 12) + (ap.toLowerCase()[0] === 'p' ? 12 : 0); }
    const time = `${pad(h)}:${m || '00'}`;
    return isTime(time) ? { time } : null;
  };
  // Tries each pattern in turn; the first that makes sense is taken out of the text.
  const take = (kind, rules) => {
    for (const [src, read] of rules) {
      for (const m of text.matchAll(word(src))) {
        if (keep.has(m[0].toLowerCase())) continue;
        const got = read(...m.slice(1));
        if (!got) continue;
        Object.assign(out, got);
        found.push({ kind, raw: m[0] });
        text = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').replace(/ (?=[,.])/g, '').trim();
        return;
      }
    }
  };
  take('repeat', [
    ['every\\s?day', () => ({ repeat: 'day' })],
    ['every weekday', () => ({ repeat: 'weekday' })],
    ['every (week|month|year)', (r) => ({ repeat: r.toLowerCase() })],
    [`every ${DAY}`, (day) => ({ repeat: 'week', due: onDay(dayIndex(day)) })],
  ]);
  take('due', [
    ['today', () => ({ due: today })],
    ['tomorrow|tmrw?', () => ({ due: addDays(today, 1) })],
    ['next week', () => ({ due: onDay(1, addDays(today, 1)) })],
    ['in (\\d{1,3}) (day|week)s?', (n, unit) => ({ due: addDays(today, n * (unit.toLowerCase() === 'week' ? 7 : 1)) })],
    ['(\\d{4}-\\d\\d-\\d\\d)', (due) => (isDate(due) ? { due } : null)],
    [`(?:on )?(\\d{1,2})(?:st|nd|rd|th)? ${MONTH}`, (day, m) => monthDay(m, day)],
    [`(?:on )?${MONTH} (\\d{1,2})(?:st|nd|rd|th)?`, (m, day) => monthDay(m, day)],
    // Short names need "on" or "next": "sat" and "sun" are ordinary words too.
    [`(?:on|next) ${DAY}`, (day) => ({ due: onDay(dayIndex(day), addDays(today, 1)) })],
    [`(${DAYS.join('|')})`, (day) => ({ due: onDay(dayIndex(day), addDays(today, 1)) })],
  ]);
  take('time', [
    ['(?:at )?(\\d{1,2})(?::([0-5]\\d))? ?(am|pm)', clock],
    ['(?:at )?(\\d{1,2}):([0-5]\\d)', (h, m) => clock(h, m)],
  ]);
  take('pri', [['!(high|medium|low|[123])', (p) => ({ pri: { high: 3, 1: 3, medium: 2, 2: 2, low: 1, 3: 1 }[p.toLowerCase()] })]]);
  const flat = (s) => s.toLowerCase().replace(/\s+/g, '');
  take('list', [['#([^\\s,.]+)', (name) => { const l = lists.find((x) => flat(x.name) === flat(name)); return l && { list: l.id }; }]]);
  if (!text) return { text: whole, found: [] }; // "Tomorrow" on its own is a task called Tomorrow
  if (out.time && !out.due) out.due = !out.repeat && dateOf(today, out.time) < now ? addDays(today, 1) : today;
  if (out.repeat && !out.due) out.due = today;
  return { ...out, text: text.slice(0, MAX_TEXT), found };
}

/* ---------- reminders ---------- */

const remindAt = (t) => (!t.done && t.due && t.time ? dateOf(t.due, t.time).getTime() : 0);
/** Tasks whose time came after `from`, up to `to`. One given a time already past isn't announced. */
export const remindersBetween = (d, from, to) => d.tasks.filter((t) => { const at = remindAt(t); return at > from && at <= to && at > t.set; });
export const nextReminder = (d, after) => Math.min(...d.tasks.map(remindAt).filter((at) => at > after));
