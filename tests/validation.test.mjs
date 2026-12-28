import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { isSafeUrl } from '../js/icons.js';
import { LATER_KEY, cleanLater } from '../js/later.js';
import { TODO_KEY, cleanTodos } from '../js/todo-core.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

test('only absolute HTTP and HTTPS links are accepted', () => {
  for (const url of ['http://gitlab.local:8080/group/project', 'https://example.com/']) assert.ok(isSafeUrl(url), url);
  for (const url of ['javascript:', 'data:', 'file:///tmp/link', 'chrome://extensions', '/relative', 'https://', null]) {
    assert.equal(isSafeUrl(url), false, String(url));
  }
});

test('export excludes every streaming service cache and keeps normal settings', async () => {
  const fn = app.slice(app.indexOf('async function exportBackup'), app.indexOf('async function resetEverything'));
  let exported;
  await runInNewContext(fn + 'exportBackup();', {
    store: { getAll: async () => ({ state: {}, 'watch:prime': [{}], 'watch:netflix-art': {}, 'pinterest:auth': {} }) },
    POP_KEY: 'pop',
    Blob,
    document: { createElement: () => ({ click() {} }) },
    URL: { createObjectURL: (blob) => { exported = blob; } },
    setTimeout() {},
  });
  assert.deepEqual(JSON.parse(await exported.text()), { betterTab: 1, state: {} });
});

test('import rewrites the built-in app links for the current browser and checks tasks', () => {
  const fn = app.slice(app.indexOf('function checkBackup'), app.indexOf('async function importBackup'));
  const BUILTIN_APPS = { notes: { url: 'moz-extension://test/newtab.html#notes' }, todo: { url: 'moz-extension://test/newtab.html#todo' } };
  const isBuiltin = (a) => Object.hasOwn(BUILTIN_APPS, a.builtin || '');
  const data = { state: { profiles: [{ id: 'only-mode', apps: [
    { id: 'notes', builtin: 'notes', url: 'chrome-extension://old/newtab.html#notes' },
    { id: 'todo', builtin: 'todo', url: 'chrome-extension://old/newtab.html#todo' },
    { id: 'site', url: 'https://example.com/' },
    { id: 'invalid', url: 'file:///local' },
    { id: 'made-up', builtin: 'constructor', url: 'javascript:alert(1)' },
  ] }] }, todos: { remind: true, tasks: [{ id: 'a', text: 'Keep me' }, { id: 'b' }] } };
  const checked = runInNewContext(fn + 'checkBackup(data);', { data, BUILTIN_APPS, isBuiltin, isSafeUrl, LATER_KEY, cleanLater, TODO_KEY, cleanTodos });
  assert.deepEqual(Array.from(checked.state.profiles[0].apps, (app) => app.url), [BUILTIN_APPS.notes.url, BUILTIN_APPS.todo.url, 'https://example.com/']);
  assert.deepEqual(checked.todos.tasks.map((t) => t.text), ['Keep me']);
  assert.equal(checked.todos.remind, false);
});
