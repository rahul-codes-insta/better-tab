// Saved for later: what may be stored, and that saves add up instead of overwriting each other.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const data = {};
globalThis.localStorage = {
  getItem: (k) => data[k] ?? null,
  setItem: (k, v) => { data[k] = v; },
};
let queue = Promise.resolve();
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { locks: { request: (_, fn) => { const run = queue.then(fn); queue = run.catch(() => {}); return run; } } },
});
const { cleanLater, laterList, saveForLater, removeLater } = await import('../js/later.js');

const urls = async () => (await laterList()).map((x) => x.url);
beforeEach(() => { for (const k of Object.keys(data)) delete data[k]; });

test('only web links are kept, from backups and from saves', async () => {
  const bad = ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'chrome://settings', 'https://', '', null, 5];
  assert.deepEqual(cleanLater([...bad.map((url) => ({ url })), null, 'x']), []);
  assert.deepEqual(cleanLater({ url: 'https://a.example/' }), []);
  const [ok] = cleanLater([{ url: 'https://a.example/', title: 'x'.repeat(999), extra: 1 }]);
  assert.equal(ok.title.length, 300);
  assert.deepEqual(Object.keys(ok), ['url', 'title', 'at']);
  await saveForLater([{ url: 'javascript:alert(1)' }]);
  assert.deepEqual(await urls(), []);
});

test('newest first, no duplicates, and saves at the same moment all stay', async () => {
  await Promise.all(['a', 'b', 'c'].map((h) => saveForLater([{ url: `https://${h}.example/` }])));
  assert.deepEqual(await urls(), ['https://c.example/', 'https://b.example/', 'https://a.example/']);
  await saveForLater([{ url: 'https://a.example/' }, { url: 'https://d.example/' }, { url: 'https://a.example/' }]);
  assert.deepEqual(await urls(), ['https://a.example/', 'https://d.example/', 'https://c.example/', 'https://b.example/']);
  await removeLater('https://d.example/');
  assert.equal((await urls()).length, 3);
});

test('the list stops at 200 pages', async () => {
  await saveForLater(Array.from({ length: 250 }, (_, i) => ({ url: `https://${i}.example/` })));
  assert.equal((await urls()).length, 200);
});
