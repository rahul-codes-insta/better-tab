// GitHub repo widget: parsing, the release sentence, and keeping a token out of backups.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseRepo, looksLikeToken, safeGitHubUrl, countFromLink, aheadText, DEFAULT_REPO, AUTH_KEY,
} from '../js/widgets-github.js';

if (typeof globalThis.addEventListener !== 'function') globalThis.addEventListener = () => {};
if (typeof globalThis.window === 'undefined') globalThis.window = { addEventListener() {} };
if (typeof globalThis.matchMedia !== 'function') globalThis.matchMedia = () => ({ matches: false });

const { WIDGET_TYPES } = await import('../js/widgets.js');

test('the default repository is this project', () => {
  assert.equal(DEFAULT_REPO, 'rahul-codes-insta/better-tab');
  assert.deepEqual(parseRepo(DEFAULT_REPO), { owner: 'rahul-codes-insta', repo: 'better-tab' });
});

test('a repository link, extra path and .git all mean owner/repo', () => {
  assert.deepEqual(parseRepo('https://github.com/rahul-codes-insta/better-tab'), { owner: 'rahul-codes-insta', repo: 'better-tab' });
  assert.deepEqual(parseRepo('https://github.com/rahul-codes-insta/better-tab/issues/1'), { owner: 'rahul-codes-insta', repo: 'better-tab' });
  assert.deepEqual(parseRepo('rahul-codes-insta/better-tab.git'), { owner: 'rahul-codes-insta', repo: 'better-tab' });
  assert.equal(parseRepo(''), null);
  assert.equal(parseRepo('not a repo'), null);
  assert.equal(parseRepo('https://example.com/a/b'), null);
});

test('a token is not stored as the repository name', () => {
  assert.equal(looksLikeToken('ghp_abcDEF1234567890'), true);
  assert.equal(looksLikeToken('github_pat_abcDEF1234567890'), true);
  assert.equal(parseRepo('ghp_abcDEF1234567890'), null);
  assert.equal(looksLikeToken('rahul-codes-insta/better-tab'), false);
});

test('only https://github.com links are kept', () => {
  assert.equal(safeGitHubUrl('https://github.com/rahul-codes-insta/better-tab/pull/1'), 'https://github.com/rahul-codes-insta/better-tab/pull/1');
  assert.equal(safeGitHubUrl('http://github.com/a/b'), '');
  assert.equal(safeGitHubUrl('https://evil.example/github.com'), '');
  assert.equal(safeGitHubUrl('javascript:alert(1)'), '');
});

test('the last page of a per_page=1 list is the open count', () => {
  const link = '<https://api.github.com/repositories/1/pulls?state=open&per_page=1&page=2>; rel="next", <https://api.github.com/repositories/1/pulls?state=open&per_page=1&page=5>; rel="last"';
  assert.equal(countFromLink(link, 1), 5);
  assert.equal(countFromLink('', 0), 0);
  assert.equal(countFromLink('', 1), 1);
});

test('the release line says whether the default branch is ahead', () => {
  assert.equal(aheadText('main', 'v1.0.1', 0, 0), 'main matches v1.0.1');
  assert.equal(aheadText('main', 'v1.0.1', 1, 0), 'main is 1 commit ahead of v1.0.1');
  assert.equal(aheadText('main', 'v1.0.1', 4, 0), 'main is 4 commits ahead of v1.0.1');
  assert.equal(aheadText('main', 'v1.0.1', 0, 2), 'main is 2 commits behind v1.0.1');
  assert.equal(aheadText('develop', 'v1.0.1', 3, 1), 'develop is 3 ahead and 1 behind v1.0.1');
});

test('the widget starts at 4×2 and can grow to 4×4', () => {
  const t = WIDGET_TYPES.ghrepo;
  assert.equal(t.name, 'GitHub repo');
  assert.equal(t.size, '4x2');
  assert.deepEqual(t.sizes, ['4x2', '4x4']);
  assert.equal(t.create().repo, DEFAULT_REPO);
  assert.equal(typeof t.mount, 'function');
});

test('backups leave out the github token', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, new RegExp(AUTH_KEY.split(':')[0] + ':'));
  assert.match(app, /ghrepo[\s\S]{0,120}delete w\.data\.token/);
});
