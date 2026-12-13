import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBackup } from '../js/backup.js';
globalThis.addEventListener ??= () => {};
globalThis.window ??= { addEventListener() {} };
globalThis.matchMedia ??= () => ({ matches: false });
const { download } = await import('../js/updater.js');

const known = (type) => type === 'todo';
const backup = () => ({ state: { profiles: [{ id: 'home', widgets: [] }] } });

test('backup restores valid notes and rejects malformed notes', () => {
  const input = backup();
  input.notes = { list: [{ id: '1', title: 'Hello', body: 'world' }] };
  assert.equal(checkBackup(input, known).notes.list[0].body, 'world');
  input.notes.list.push({ id: '2' });
  assert.throws(() => checkBackup(input, known), /bad notes/);
});

test('backup skips unknown widgets and ignores private top-level keys', () => {
  const input = backup();
  input.state.profiles[0].widgets = [{ id: '1', type: 'todo' }, { id: '2', type: 'future' }];
  input['jira:token'] = 'secret';
  const out = checkBackup(input, known);
  assert.deepEqual(out.state.profiles[0].widgets.map(w => w.type), ['todo']);
  assert.equal(out['jira:token'], undefined);
});

test('update download bounds declared and actual size', async () => {
  await assert.rejects(download('https://example.test', null, { maxBytes: 3, fetcher: async () => new Response('x', { headers: { 'content-length': '4' } }) }), /too large/);
  await assert.rejects(download('https://example.test', null, { maxBytes: 3, fetcher: async () => new Response('1234') }), /too large/);
  const result = await download('https://example.test', null, { maxBytes: 3, fetcher: async () => new Response('123') });
  assert.equal(new TextDecoder().decode(result), '123');
});
