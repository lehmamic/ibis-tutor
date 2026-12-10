import assert from 'node:assert/strict';
import { test } from 'node:test';

import { textDiff } from './textDiff.ts';

test('equal texts have no marks', () => {
  assert.deepEqual(textDiff('la mère', 'la mère'), { given: [{ text: 'la mère' }], expected: [{ text: 'la mère' }] });
});

test('an extra space is marked in the answer, a missing character in the solution', () => {
  assert.deepEqual(textDiff('la  mère', 'la mère').given, [
    { text: 'la ' },
    { text: ' ', mark: true },
    { text: 'mère' },
  ]);
  assert.deepEqual(textDiff('Bonjour', 'Bonjour.').expected, [{ text: 'Bonjour' }, { text: '.', mark: true }]);
});

test('oe against œ marks both letters as one spot', () => {
  assert.deepEqual(textDiff('soeur', 'sœur'), {
    given: [{ text: 's' }, { text: 'oe', mark: true }, { text: 'ur' }],
    expected: [{ text: 's' }, { text: 'œ', mark: true }, { text: 'ur' }],
  });
});

test('an empty side is one marked part', () => {
  assert.deepEqual(textDiff('', 'ab'), { given: [], expected: [{ text: 'ab', mark: true }] });
});
