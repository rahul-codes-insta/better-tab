// Pure logic: link checks for the add-app form, backup import safety, and the mode schedule.
import test from 'node:test';
import assert from 'node:assert/strict';

const { normalizeUrl } = await import('../js/icons.js');
const { checkBackup, cleanLater, moveFavourite, modeForTime, isOtherScheme, inertHtml } = await import('../js/logic.js');

/* ---------- normalizeUrl ---------- */

test('normalizeUrl adds https:// to a bare site', () => {
  assert.equal(normalizeUrl('netflix.com'), 'https://netflix.com/');
  assert.equal(normalizeUrl('  web.whatsapp.com/  '), 'https://web.whatsapp.com/');
});

test('normalizeUrl keeps http and https links', () => {
  assert.equal(normalizeUrl('http://example.com/a?b=1'), 'http://example.com/a?b=1');
  assert.equal(normalizeUrl('https://localhost:3000/x'), 'https://localhost:3000/x');
});

test('normalizeUrl refuses other schemes instead of turning them into https', () => {
  for (const bad of ['javascript:alert(1)', 'chrome://extensions', 'file:///C:/x', 'data:text/html,hi']) {
    assert.throws(() => normalizeUrl(bad), /Only http and https/, bad);
  }
});

test('normalizeUrl refuses empty input and non-sites', () => {
  assert.throws(() => normalizeUrl(''), /Enter a link/);
  assert.throws(() => normalizeUrl('hello'), /doesn’t look like a website/);
});

/* ---------- checkBackup ---------- */

const backup = (extra = {}) => ({
  betterTab: 1,
  state: {
    activeProfile: 'chill',
    settings: { clock24: true },
    profiles: [
      { id: 'chill', name: 'Chill', apps: [{ id: 'a1', url: 'https://youtube.com/' }], widgets: [] },
      { id: 'work', name: 'Work', apps: [], widgets: [{ id: 'w1', type: 'notes' }] },
    ],
  },
  ...extra,
});

test('checkBackup accepts a normal backup', () => {
  const out = checkBackup(backup());
  assert.equal(out.state.profiles.length, 2);
  assert.equal(out.state.profiles[0].apps[0].url, 'https://youtube.com/');
});

test('checkBackup rejects files that are not backups', () => {
  for (const bad of [null, [], {}, { state: [] }, { state: { profiles: [] } }, { state: { profiles: [{ id: '' }] } }]) {
    assert.throws(() => checkBackup(bad), undefined, JSON.stringify(bad));
  }
  assert.throws(() => checkBackup(backup({ state: { profiles: [{ id: 'x' }], settings: 'nope' } })));
});

test('checkBackup drops malformed apps and widgets', () => {
  const b = backup();
  b.state.profiles[0].apps.push({ id: 5, url: 'x' }, null, 'str');
  b.state.profiles[1].widgets.push({ id: 'w2' });
  const out = checkBackup(b);
  assert.equal(out.state.profiles[0].apps.length, 1);
  assert.equal(out.state.profiles[1].widgets.length, 1);
});

test('checkBackup fixes a missing active mode', () => {
  const b = backup();
  b.state.activeProfile = 'gone';
  assert.equal(checkBackup(b).state.activeProfile, 'chill');
});

test('checkBackup ignores keys that belong to this computer only', () => {
  const out = checkBackup(backup({ 'upd:last': { latest: { download: 'https://evil.example/x.zip' } }, 'pinterest:token': 'x', 'gitlab:auth': {} }));
  assert.deepEqual(Object.keys(out).sort(), ['state']);
});

test('checkBackup keeps only image data for icons', () => {
  const out = checkBackup(backup({ 'icon:a1': 'data:image/png;base64,AAAA', 'icon:a2': 'javascript:alert(1)', 'icon:../x': 'data:image/png;base64,AAAA' }));
  assert.ok(out['icon:a1']);
  assert.equal(out['icon:a2'], undefined);
  assert.equal(out['icon:../x'], undefined);
});

test('checkBackup keeps Saved for later, web links only', () => {
  const out = checkBackup(backup({ later: [{ url: 'https://a.com/', title: 'A', at: 1 }, { url: 'javascript:alert(1)' }, 'x'] }));
  assert.deepEqual(out.later.map((x) => x.url), ['https://a.com/']);
});

test('cleanLater caps the list and the title length', () => {
  const many = Array.from({ length: 250 }, (_, i) => ({ url: `https://s${i}.com/`, title: 'x'.repeat(400) }));
  const out = cleanLater(many);
  assert.equal(out.length, 200);
  assert.equal(out[0].title.length, 300);
  assert.equal(cleanLater('nope'), null);
});

/* ---------- mode schedule ---------- */

// 2026-12-07 is a Monday.
const at = (day, hour) => new Date(2026, 11, 7 + day, hour, 30);
const nine2six = { scheduleStart: 9, scheduleEnd: 18 };

test('schedule: Work on weekdays during work hours', () => {
  assert.equal(modeForTime(nine2six, at(0, 9)), 'work');   // Monday 9:30
  assert.equal(modeForTime(nine2six, at(4, 17)), 'work');  // Friday 17:30
});

test('schedule: Chill outside work hours and at weekends', () => {
  assert.equal(modeForTime(nine2six, at(0, 8)), 'chill');  // Monday 8:30
  assert.equal(modeForTime(nine2six, at(0, 18)), 'chill'); // Monday 18:30 (end hour not included)
  assert.equal(modeForTime(nine2six, at(5, 11)), 'chill'); // Saturday
  assert.equal(modeForTime(nine2six, at(6, 11)), 'chill'); // Sunday
});

test('schedule: hours across midnight', () => {
  const night = { scheduleStart: 22, scheduleEnd: 6 };
  assert.equal(modeForTime(night, at(1, 23)), 'work');
  assert.equal(modeForTime(night, at(1, 3)), 'work');
  assert.equal(modeForTime(night, at(1, 12)), 'chill');
});

/* ---------- isOtherScheme (GitLab / Jira address fields) ---------- */

test('isOtherScheme flags non-web schemes, including ones followed by digits', () => {
  for (const bad of ['javascript:alert(1)', 'chrome://extensions', 'javascript:123@evil.example', 'data:text/html,x', 'file:///C:/x']) {
    assert.equal(isOtherScheme(bad), true, bad);
  }
});

test('isOtherScheme lets web addresses and host:port through', () => {
  for (const ok of ['https://gitlab.com', 'http://jira.local', 'gitlab.example.com:8443', 'example.com:', 'localhost:8080/x', 'gitlab.com', '']) {
    assert.equal(isOtherScheme(ok), false, ok);
  }
});

/* ---------- inertHtml (fetched pages, before DOMParser) ---------- */

test('inertHtml removes inline handlers in every quoting style', () => {
  const out = inertHtml(`<link rel=preload href=a.css onload="this.rel='stylesheet'"><img src=x onerror='go()'><body onLoad=start()>`);
  assert.doesNotMatch(out, /\bon[a-z]+\s*=/i);
  assert.match(out, /href=a\.css/);
});

test('inertHtml keeps only the head when asked', () => {
  const out = inertHtml('<head><title>T</title><meta property="og:image" content="i.jpg"></head><body onload=x()>B</body>', { headOnly: true });
  assert.match(out, /og:image/);
  assert.doesNotMatch(out, /<body|B<\/body>/);
});

test('inertHtml leaves words that only start with "on" alone', () => {
  assert.equal(inertHtml('<p class="one">online</p>'), '<p class="one">online</p>');
});

/* ---------- moveFavourite (Google apps menu editing) ---------- */

test('moveFavourite moves a favourite down just before the tile it was dropped on', () => {
  // Dragging B onto D must land before D, not after it.
  assert.deepEqual(moveFavourite(['A', 'B', 'C', 'D'], 'B', true, 'D'), ['A', 'C', 'B', 'D']);
  assert.deepEqual(moveFavourite(['A', 'B', 'C', 'D'], 'A', true, 'C'), ['B', 'A', 'C', 'D']);
});

test('moveFavourite moves a favourite up just before the tile it was dropped on', () => {
  assert.deepEqual(moveFavourite(['A', 'B', 'C', 'D'], 'C', true, 'B'), ['A', 'C', 'B', 'D']);
});

test('moveFavourite appends when dropped on no tile, adds from More, and removes cleanly', () => {
  assert.deepEqual(moveFavourite(['A', 'B', 'C'], 'A', true, null), ['B', 'C', 'A']);
  assert.deepEqual(moveFavourite(['A', 'B', 'C'], 'B', true), ['A', 'C', 'B']);
  assert.deepEqual(moveFavourite(['A', 'B'], 'X', true, 'B'), ['A', 'X', 'B']);
  assert.deepEqual(moveFavourite(['A', 'B'], 'X', true, null), ['A', 'B', 'X']);
  assert.deepEqual(moveFavourite(['A', 'B', 'C'], 'B', false), ['A', 'C']);
  assert.deepEqual(moveFavourite(['A', 'B', 'C'], 'X', false), ['A', 'B', 'C']);
});

test('moveFavourite dropping a tile on itself changes nothing', () => {
  assert.deepEqual(moveFavourite(['A', 'B', 'C'], 'B', true, 'B'), ['A', 'B', 'C']);
});
