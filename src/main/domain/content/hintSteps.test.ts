import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanHint, hintSteps } from './hintSteps.ts';

test('a hint reads as steps, whether it is a text, a list or missing', () => {
  assert.deepEqual(hintSteps('Zähl weiter'), ['Zähl weiter']);
  assert.deepEqual(hintSteps(['Zeichne', 'Rechne']), ['Zeichne', 'Rechne']);
  assert.deepEqual(hintSteps(''), []);
  assert.deepEqual(hintSteps(undefined), []);
});

test('a list of hints keeps at most four filled steps, and one step stays a plain text', () => {
  assert.deepEqual(cleanHint(['a', ' ', 3, 'b', 'c', 'd', 'e']), ['a', 'b', 'c', 'd']);
  assert.equal(cleanHint(['nur einer', '']), 'nur einer');
  assert.equal(cleanHint([]), '');
  assert.equal(cleanHint('wie bisher'), 'wie bisher');
  assert.equal(cleanHint(undefined), '');
  assert.equal((cleanHint(['x'.repeat(300), 'y']) as string[])[0].length, 200);
});
