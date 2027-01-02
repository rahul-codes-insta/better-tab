import test from 'node:test';
import assert from 'node:assert/strict';

const { inOrder, reorderSome } = await import('../js/logic.js');

/* ---------- the top bar's order ---------- */

test('inOrder follows the saved order and places buttons it does not know', () => {
  const ids = ['tabs', 'gapps', 'widgets', 'night'];
  assert.deepEqual(inOrder(ids, []), ids);
  assert.deepEqual(inOrder(ids, undefined), ids);
  assert.deepEqual(inOrder(ids, ['night', 'tabs', 'gapps', 'widgets']), ['night', 'tabs', 'gapps', 'widgets']);
  assert.deepEqual(inOrder(ids, ['night', 'gone', 'night', 'gapps', 'tabs']), ['night', 'gapps', 'widgets', 'tabs']);
});

test('reorderSome leaves buttons that are somewhere else in their place', () => {
  assert.deepEqual(reorderSome(['a', 'b', 'c', 'd'], ['d', 'a', 'c']), ['d', 'b', 'a', 'c']);
  assert.deepEqual(reorderSome(['a', 'b'], ['x', 'b', 'a']), ['b', 'a']);
});
