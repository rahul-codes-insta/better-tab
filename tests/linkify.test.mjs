import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findLinks, toggleCheck, toggleChecklistLine, continueChecklist } from '../js/linkify.js';

test('findLinks finds http(s) and www addresses where they sit', () => {
  const t = 'See https://github.com/a/b and www.example.com/x ok';
  const l = findLinks(t);
  assert.deepEqual(l.map((x) => x.href), ['https://github.com/a/b', 'https://www.example.com/x']);
  assert.equal(t.slice(l[0].start, l[0].end), 'https://github.com/a/b');
});

test('findLinks leaves trailing punctuation out', () => {
  assert.deepEqual(findLinks('(go to https://a.com/page).').map((x) => x.text), ['https://a.com/page']);
  assert.deepEqual(findLinks('www.example.com, then').map((x) => x.text), ['www.example.com']);
});

test('findLinks keeps query strings and fragments', () => {
  const u = 'https://docs.google.com/s/d/1/edit?gid=19#gid=19';
  assert.equal(findLinks(u)[0].href, u);
});

test('findLinks never makes javascript: or other schemes clickable', () => {
  assert.deepEqual(findLinks('javascript:alert(1) data:text/html,x ftp://a.com'), []);
});

test('findLinks ignores too-short and empty text', () => {
  assert.deepEqual(findLinks('http://'), []);
  assert.deepEqual(findLinks(''), []);
  assert.deepEqual(findLinks(null), []);
});

test('toggleCheck ticks and unticks one line', () => {
  const t = 'a\n- [ ] milk\n- [x] eggs';
  const ticked = toggleCheck(t, 2);
  assert.equal(ticked, 'a\n- [x] milk\n- [x] eggs');
  assert.equal(toggleCheck(ticked, 2), t);
  assert.equal(toggleCheck(t, 0), t); // not a checklist line: unchanged
});

test('toggleChecklistLine adds and removes the box on the caret line', () => {
  const [on, pos] = toggleChecklistLine('a\nmilk', 4);
  assert.equal(on, 'a\n- [ ] milk');
  assert.equal(pos, 10);
  assert.equal(toggleChecklistLine(on, pos)[0], 'a\nmilk');
});

test('continueChecklist starts the next item, and an empty item ends the list', () => {
  assert.deepEqual(continueChecklist('- [ ] milk', 10), ['- [ ] milk\n- [ ] ', 17]);
  assert.deepEqual(continueChecklist('  - [x] done', 12), ['  - [x] done\n  - [ ] ', 21]);
  assert.deepEqual(continueChecklist('x\n- [ ] ', 8), ['x\n', 2]);
  assert.equal(continueChecklist('plain', 5), null);
});
