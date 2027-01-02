// The widgets folder: nothing missing, and only safe entries in the list of downloadable ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// The page's own things, which some of the files use as they load.
globalThis.addEventListener ??= () => {};
globalThis.window ??= { addEventListener() {} };
globalThis.matchMedia ??= () => ({ matches: false });
const { WIDGET_TYPES, adoptOldSize } = await import('../js/widgets.js');
const { builtIn } = await import('../widgets/index.js');
const { cleanEntry } = await import('../js/widget-store.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const has = (p) => existsSync(new URL(`../${p}`, import.meta.url));
const list = JSON.parse(read('widgets/list.json'));

test('every widget folder is either built in or in the list, not both', () => {
  const folders = readdirSync(new URL('../widgets/', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'previews').map((d) => d.name);
  assert.deepEqual(folders.sort(), [...Object.keys(builtIn), ...Object.keys(list)].sort());
  const page = read('newtab.html');
  for (const id of Object.keys(builtIn)) if (has(`widgets/${id}/widget.css`)) assert.ok(page.includes(`widgets/${id}/widget.css`), `${id}: widget.css is not in newtab.html`);
});

test('every downloadable widget has its files, its picture and is left out of the release zip', async () => {
  const left = read('.gitattributes');
  for (const [id, m] of Object.entries(list)) {
    assert.ok(cleanEntry(id, m), `${id}: something is wrong in list.json`);
    assert.deepEqual([...m.files].sort(), readdirSync(new URL(`../widgets/${id}/`, import.meta.url)).filter((f) => !f.startsWith('.') && f !== 'downloaded.json').sort(), `${id}: files in list.json`);
    assert.ok(has(`widgets/previews/${id}.webp`), `${id}: no picture in previews/`);
    assert.ok(left.includes(`widgets/${id}/ export-ignore`), `${id}: not in .gitattributes`);
    const mod = await import(`../widgets/${id}/widget.js`);
    assert.equal(typeof mod.default.mount, 'function');
    assert.equal(typeof mod.sample, 'function');
    assert.deepEqual([mod.default.name, mod.default.description, mod.default.size], [m.name, m.description, m.size], `${id}: differs from list.json`);
  }
});

test('a downloadable widget is known before its files are here, and Notes and To-do always come with BetterTab', () => {
  for (const id of Object.keys(list)) assert.ok(WIDGET_TYPES[id].away && WIDGET_TYPES[id].download);
  assert.ok(builtIn.notes && builtIn.todo && !list.notes && !list.todo);
});

test('an entry that could write outside its folder is refused', () => {
  const ok = { name: 'X', version: 1, files: ['widget.js'] };
  assert.ok(cleanEntry('x', ok));
  for (const id of ['../js', 'a/b', '', 'A', '__proto__', '.git']) assert.equal(cleanEntry(id, ok), null);
  for (const files of [['widget.js', '../app.js'], ['widget.js', 'a/b.js'], ['widget.js', '.git'], ['widget.js', 'downloaded.json'], ['x.js'], 'widget.js', null]) assert.equal(cleanEntry('x', { ...ok, files }), null);
  assert.equal(cleanEntry('x', { ...ok, version: 0 }), null);
});

test('a size dragged before 2.0 is kept', () => {
  const g = { gap: 10, gapY: 20, pitch: 100, pitchY: 110 };
  const w = { size: '4x2', fw: 520, fh: 310 };
  assert.equal(adoptOldSize(w, g), true);
  assert.deepEqual(w, { size: '4x2', free: { w: 5.3, h: 3, size: '4x2' } });
  assert.equal(adoptOldSize(w, g), false);
  const newer = { size: '2x2', fw: 520, fh: 310, free: { w: 3, h: 3, size: '2x2' } };
  adoptOldSize(newer, g);
  assert.deepEqual(newer, { size: '2x2', free: { w: 3, h: 3, size: '2x2' } });
});
