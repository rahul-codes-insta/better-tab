import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findLinks } from '../js/linkify.js';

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
