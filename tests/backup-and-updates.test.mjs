// A backup file is something anyone can hand you, and "Update now" installs whatever the cached
// release (upd:last) points at. Import must never restore that cache, and the updater must only
// ever take this repository's own release files.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.addEventListener ??= () => {}; // quiet-errors.js listens for unhandled rejections on window

const { restorable, isLocalOnly } = await import('../js/backup.js');
const { isOwnReleaseUrl, checkForUpdate, REPO } = await import('../js/updates.js');

const OWN = `https://github.com/${REPO}/releases`;

/* ---------- backup import ---------- */

test('import keeps the state and saved data', () => {
  const data = { state: { profiles: [] }, 'icon:a': 'x', 'watch:prime': {}, 'wx:cache': {}, 'gh:someone': {} };
  assert.deepEqual(restorable(data), data);
});

test('import refuses the updater cache and sign-ins', () => {
  const data = {
    state: { profiles: [] },
    'upd:last': { at: Date.now(), latest: { version: '99', download: 'https://evil.example/x.zip' } },
    'upd:just': '99', 'upd:dismissed': '1',
    'pinterest:auth': { token: 't' }, 'gitlab:x': 1, 'jira:x': 1, 'gacc:list': [],
  };
  assert.deepEqual(Object.keys(restorable(data)), ['state']);
});

test('import drops keys without a prefix', () => {
  assert.deepEqual(Object.keys(restorable({ state: {}, betterTab: 1, popicons: {}, notes: 'x' })), ['state']);
});

test('export and import agree on what stays on this computer', () => {
  for (const k of ['upd:last', 'pinterest:auth', 'gitlab:token', 'jira:token', 'gacc:list']) assert.ok(isLocalOnly(k), k);
  for (const k of ['icon:a', 'watch:prime', 'wx:cache', 'gh:x', 'state']) assert.ok(!isLocalOnly(k), k);
});

/* ---------- release URLs ---------- */

test('this repository’s release pages and files are accepted', () => {
  assert.ok(isOwnReleaseUrl(`${OWN}/download/v1.0.1/BetterTab-1.0.1.zip`));
  assert.ok(isOwnReleaseUrl(`${OWN}/tag/v1.0.1`));
  assert.ok(isOwnReleaseUrl(`${OWN}/latest`));
});

test('anything else is refused', () => {
  for (const u of [
    'https://evil.example/BetterTab.zip',
    `http://github.com/${REPO}/releases/download/v1/x.zip`,                 // not https
    'https://github.com/someone-else/better-tab/releases/download/v1/x.zip',
    `https://github.com/${REPO}-fork/releases/download/v1/x.zip`,
    `https://github.com/${REPO}/archive/main.zip`,                          // not a release
    `https://github.com.evil.example/${REPO}/releases/download/v1/x.zip`,
    `https://user:pass@github.com/${REPO}/releases/download/v1/x.zip`,
    `https://github.com/${REPO}/releases/../../../evil/x/releases/download/v1/x.zip`,
    `https://github.com/${REPO}/releases/%2e%2e/%2e%2e/%2e%2e/evil/x.zip`,
    'javascript:alert(1)', '', null, undefined, 42,
  ]) assert.equal(isOwnReleaseUrl(u), false, String(u));
});

/* ---------- a tampered cache never reaches Update now ---------- */

function fakeStorage(initial) {
  const data = { ...initial };
  globalThis.localStorage = {
    getItem: (k) => (k in data ? JSON.stringify(data[k]) : null),
    setItem: (k, v) => { data[k] = JSON.parse(v); },
    removeItem: (k) => { delete data[k]; },
  };
  return data;
}

test('a cached release pointing elsewhere is dropped and asked for again', async () => {
  const data = fakeStorage({ 'upd:last': { at: Date.now(), latest: { version: '99.0.0', notes: `${OWN}/tag/v99`, download: 'https://evil.example/BetterTab.zip' } } });
  let asked = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('manifest.json')) return { ok: true, json: async () => ({ version: '1.0.0' }) };
    asked++;
    return {
      ok: true,
      json: async () => ({
        tag_name: 'v1.2.0', name: 'v1.2.0', html_url: `${OWN}/tag/v1.2.0`,
        assets: [
          { name: 'evil.zip', browser_download_url: 'https://evil.example/evil.zip' },
          { name: 'BetterTab-1.2.0.zip', browser_download_url: `${OWN}/download/v1.2.0/BetterTab-1.2.0.zip` },
        ],
      }),
    };
  };
  const rel = await checkForUpdate();
  assert.equal(asked, 1, 'the bad cache made it ask GitHub again');
  assert.equal(rel.version, '1.2.0');
  assert.equal(rel.download, `${OWN}/download/v1.2.0/BetterTab-1.2.0.zip`);
  assert.equal(data['upd:last'].latest.download, rel.download);
});

test('a release from GitHub with links elsewhere falls back to the releases page', async () => {
  fakeStorage({});
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('manifest.json')) return { ok: true, json: async () => ({ version: '1.0.0' }) };
    return { ok: true, json: async () => ({ tag_name: 'v2', html_url: 'https://evil.example/notes', assets: [{ name: 'x.zip', browser_download_url: 'https://evil.example/x.zip' }] }) };
  };
  const rel = await checkForUpdate();
  assert.equal(rel.notes, `${OWN}/latest`);
  assert.equal(rel.download, `${OWN}/latest`); // no zip: Update now refuses, Download opens the releases page
});
