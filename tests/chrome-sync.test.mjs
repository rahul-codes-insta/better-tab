// Chrome sync's pieces: what goes in comes back out, and every piece is within Chrome's limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toPieces, fromPieces } from '../js/chrome-sync.js';

test('a setup comes back as it was, in pieces Chrome accepts', () => {
  const data = { state: { name: 'Café "☕" 🏔️', apps: Array.from({ length: 300 }, (_, i) => ({ id: `a${i}`, name: '日本語' })) } };
  const pieces = toPieces(data, 5);
  assert.ok(pieces['bt:n'] > 1);
  for (const [k, v] of Object.entries(pieces)) assert.ok(Buffer.byteLength(k + JSON.stringify(v)) <= 8192, k);
  assert.deepEqual(fromPieces(pieces), { data, at: 5 });
});

test('nothing saved, a missing piece and a setup that is too big', () => {
  assert.equal(fromPieces({}), null);
  const pieces = toPieces({ a: 'x'.repeat(9000) });
  delete pieces['bt:1'];
  assert.throws(() => fromPieces(pieces), /incomplete/);
  assert.throws(() => toPieces({ a: 'x'.repeat(95000) }), /too big/);
});
