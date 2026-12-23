// Safety checks around external links and backups: only http(s) links, no watch history in
// exports, safe app links and Notes URL on import, and a single-mode setup kept intact.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { checkBackup, isSafeUrl } from '../js/logic.js';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

test('only absolute HTTP and HTTPS links are accepted', () => {
  for (const url of ['http://gitlab.local:8080/group/project', 'https://example.com/', 'HTTP://EXAMPLE.COM']) {
    assert.ok(isSafeUrl(url), url);
  }
  for (const url of [
    'javascript:', 'javascript:alert(1)', 'data:text/html,hi', 'file:///tmp/link', 'chrome://extensions',
    'mailto:a@b.c', 'webcal://example.com/x', '/relative', 'example.com', 'https://', '', null, undefined, 42,
  ]) {
    assert.equal(isSafeUrl(url), false, String(url));
  }
});

test('export leaves out service caches and watch history but keeps normal data', async () => {
  const fn = app.slice(app.indexOf('async function exportBackup'), app.indexOf('async function resetEverything'));
  let exported;
  const sandbox = {
    store: {
      getAll: async () => ({
        state: { profiles: [] },
        notes: { list: [] },
        later: [],
        'watch:prime': { url: 'https://www.primevideo.com/x', duration: 10 },
        'watch:netflix-art': { x: 'y' },
        'watch:hotstar-cards': [],
        'pinterest:auth': { token: 'secret' },
        'gitlab:auth': { token: 'secret' },
        'jira:auth': { token: 'secret' },
        'gacc:list': [{ email: 'a@b.c' }],
        'upd:last': { at: 1 },
        pop: { x: 'y' },
      }),
    },
    POP_KEY: 'pop',
    Blob,
    document: { createElement: () => ({ click() {} }) },
    URL: { createObjectURL: (blob) => { exported = blob; }, revokeObjectURL() {} },
    setTimeout() {},
  };
  await runInNewContext(`(async () => { ${fn}\nawait exportBackup(); })()`, sandbox);
  const out = JSON.parse(await exported.text());
  assert.deepEqual(Object.keys(out).sort(), ['betterTab', 'later', 'notes', 'state']);
  assert.deepEqual(out, { betterTab: 1, state: { profiles: [] }, notes: { list: [] }, later: [] });
});

test('import keeps Notes, points it at this browser, and drops unsafe app links', () => {
  const NOTES_URL = 'moz-extension://test/newtab.html#notes';
  const make = () => ({
    state: {
      activeProfile: 'only-mode',
      profiles: [{
        id: 'only-mode',
        apps: [
          { id: 'notes', builtin: 'notes', url: 'chrome-extension://old/newtab.html#notes' },
          { id: 'site', url: 'https://example.com/' },
          { id: 'local', url: 'http://gitlab.local:8080/group/project' },
          { id: 'invalid', url: 'file:///local' },
          { id: 'script', url: 'javascript:alert(1)' },
          { id: 'nodata' },
        ],
      }],
    },
  });
  const checked = checkBackup(make(), NOTES_URL);
  assert.deepEqual(Array.from(checked.state.profiles[0].apps, (a) => a.url), [
    NOTES_URL, 'https://example.com/', 'http://gitlab.local:8080/group/project',
  ]);
  assert.equal(checked.state.activeProfile, 'only-mode');

  const badNotes = make();
  badNotes.state.profiles[0].apps = [{ id: 'notes', builtin: 'notes', url: 'javascript:alert(1)' }];
  assert.equal(checkBackup(badNotes, NOTES_URL).state.profiles[0].apps[0].url, NOTES_URL);
});

test('a v2 setup with one custom mode is kept instead of being rewritten to Chill and Work', () => {
  const fn = app.slice(app.indexOf('function migrate'), app.indexOf('let state;'));
  const MODES = [{ id: 'chill' }, { id: 'work' }];
  const single = { v: 2, activeProfile: 'm_1', profiles: [{ id: 'm_1', name: 'Focus', apps: [{ id: 'a' }] }] };
  const kept = runInNewContext(`${fn}\nmigrate(st);`, { st: single, MODES });
  assert.equal(kept.profiles.length, 1);
  assert.equal(kept.profiles[0].id, 'm_1');
  assert.equal(kept.activeProfile, 'm_1');

  const v1 = { v: 1, activeProfile: 'p2', profiles: [{ id: 'p1', apps: [{ id: 'a' }] }, { id: 'p2', apps: [{ id: 'b' }] }] };
  const migrated = runInNewContext(`${fn}\nmigrate(st);`, { st: v1, MODES });
  assert.deepEqual(Array.from(migrated.profiles, (p) => p.id), ['chill', 'work']);
  assert.equal(migrated.activeProfile, 'work');
  assert.equal(migrated.profiles[1].apps[0].id, 'b');
});
