// To-do: reading typed tasks, repeats, checking saved data, and moving old widgets' tasks in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/todo-core.js';

const now = new Date(2026, 11, 26, 14, 0); // a Saturday, 2 pm
const read = (s, opts = {}) => { const { found, ...rest } = T.parseTask(s, [{ id: 'h', name: 'My Home' }], { now, ...opts }); return rest; };

test('a typed task gives its date, time, priority and list', () => {
  assert.deepEqual(read('Pay rent tomorrow 5pm !high #myhome'), { text: 'Pay rent', due: '2026-12-27', time: '17:00', pri: 3, list: 'h' });
  assert.deepEqual(read('Call Sam at 9:30 am'), { text: 'Call Sam', due: '2026-12-27', time: '09:30' }); // 9:30 has passed today
  assert.deepEqual(read('Call Sam 16:15'), { text: 'Call Sam', due: '2026-12-26', time: '16:15' });
  assert.equal(read('Report on friday').due, '2027-01-01');
  assert.equal(read('Report next saturday').due, '2027-01-02');
  assert.equal(read('Plan next week').due, '2026-12-28');
  assert.equal(read('Trip 5 jan').due, '2027-01-05');
  assert.equal(read('Trip December 30th').due, '2026-12-30');
  assert.equal(read('Renew in 2 weeks').due, '2027-01-09');
  assert.deepEqual(read('Bins every monday'), { text: 'Bins', repeat: 'week', due: '2026-12-28' });
  assert.deepEqual(read('Stretch every day 7am'), { text: 'Stretch', repeat: 'day', due: '2026-12-26', time: '07:00' });
});

test('ordinary words stay in the task', () => {
  for (const s of ['Tomorrow', 'Review today’s plan', 'Buy sun cream', 'I sat down', 'Fix issue #42', 'Run 5 km', 'Try 25:99', 'Trip 31 feb']) assert.deepEqual(read(s), { text: s });
  assert.deepEqual(read('Read Friday Night Lights', { keep: new Set(['friday']) }), { text: 'Read Friday Night Lights' });
});

test('repeats land after today, and month ends come back', () => {
  assert.equal(T.nextDue('2026-12-20', 'day', '2026-12-26'), '2026-12-27');
  assert.equal(T.nextDue('2026-12-25', 'weekday', '2026-12-25'), '2026-12-28');
  assert.equal(T.nextDue('2026-12-30', 'week', '2026-12-26'), '2027-01-06');
  const feb = T.nextDue('2027-01-31', 'month', '2027-01-31', 31);
  assert.equal(feb, '2027-02-28');
  assert.equal(T.nextDue(feb, 'month', feb, 31), '2027-03-31');
  assert.equal(T.nextDue('2028-02-29', 'year', '2028-02-29', 29), '2029-02-28');
});

test('ticking a repeating task keeps a finished copy, and undo puts it back', () => {
  const d = T.cleanTodos();
  const today = T.ymd();
  T.addTask(d, T.newTask({ id: 'a', text: 'Water plants', due: today, repeat: 'day', steps: [{ id: 's', text: 'x', done: true }] }));
  const saved = [{ task: structuredClone(d.tasks[0]), index: 0 }];
  T.toggleTask(d, 'a', 'copy');
  assert.equal(T.taskOf(d, 'a').due, T.addDays(today, 1));
  assert.equal(T.taskOf(d, 'a').steps[0].done, false);
  assert.ok(T.taskOf(d, 'copy').done);
  T.restoreTasks(d, saved, ['copy']);
  assert.deepEqual(d.tasks, [saved[0].task]);
});

test('a time needs a day, and clearing the day clears both', () => {
  const d = T.cleanTodos();
  T.addTask(d, T.newTask({ id: 'a', text: 'x' }));
  T.patchTask(d, 'a', { time: '10:00' });
  assert.equal(d.tasks[0].due, T.ymd());
  T.patchTask(d, 'a', { due: '' });
  assert.equal(d.tasks[0].time, '');
});

test('damaged data is tidied, and good data is unchanged', () => {
  for (const bad of [null, 5, 'x', [], { lists: 3, tasks: {} }]) assert.deepEqual(T.cleanTodos(bad).lists.map((l) => l.id), ['inbox']);
  const d = T.cleanTodos({ lists: [{ id: 'a', name: 'A', color: 'red;}' }], tasks: [{ id: '1', text: 'ok', list: 'gone', due: '2026-02-31', time: '9', pri: 9, steps: [null, { id: 's', text: 't' }] }, { id: '1', text: 'twice' }, { id: '"><img>', text: 'bad' }, null] });
  assert.equal(d.tasks.length, 1);
  assert.deepEqual([d.tasks[0].list, d.tasks[0].due, d.tasks[0].time, d.tasks[0].pri, d.tasks[0].steps.length], ['inbox', '', '', 0, 1]);
  assert.ok(T.COLORS.includes(d.lists.find((l) => l.id === 'a').color));
  assert.deepEqual(T.cleanTodos(structuredClone(d)), d);
});

test('an old widget becomes a list once, with its order, stars and ticks', () => {
  const w = { id: 'w1', type: 'todo', data: { title: 'Shopping', items: [{ id: 'm', text: 'Milk', star: true }, { id: 'e', text: 'Eggs', done: true }] } };
  const d = T.cleanTodos();
  assert.ok(T.needsList(w));
  T.adoptWidget(d, w); T.adoptWidget(d, w);
  T.linkWidget(w);
  assert.equal(w.data.listId, 'w_w1');
  assert.equal(w.data.items.length, 2); // the old copy stays, for going back a version
  assert.equal(T.needsList(w), false);
  assert.equal(T.listOf(d, 'w_w1').name, 'Shopping');
  assert.deepEqual(d.tasks.map((t) => [t.text, t.star, !!t.done, t.list]), [['Milk', true, false, 'w_w1'], ['Eggs', false, true, 'w_w1']]);
  assert.deepEqual(T.cleanTodos(structuredClone(d)), d);
});

test('reminders: due ones once, not ones set after their time', () => {
  const at = now.getTime(), d = T.cleanTodos({ tasks: [
    { id: 'a', text: 'a', due: '2026-12-26', time: '14:00', set: 1 }, { id: 'b', text: 'b', due: '2026-12-26', time: '14:00', set: at + 5 },
    { id: 'c', text: 'c', due: '2026-12-26', time: '15:00', set: 1 }, { id: 'd', text: 'd', due: '2026-12-26', time: '14:00', done: 1, set: 1 }] });
  assert.deepEqual(T.remindersBetween(d, at - 1, at).map((t) => t.id), ['a']);
  assert.deepEqual(T.remindersBetween(d, at, at + 1000), []);
  assert.equal(T.nextReminder(d, at), at + 3600000);
  assert.equal(T.nextReminder(T.cleanTodos(), at), Infinity);
});
