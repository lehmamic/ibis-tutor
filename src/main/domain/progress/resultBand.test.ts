import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rateOf, resultBand } from './resultBand.ts';

test('a result is good from 80 percent and weak below 60 percent', () => {
  assert.deepEqual([0.8, 0.79, 0.6, 0.59].map(resultBand), ['good', 'ok', 'ok', 'weak']);
});

test('a rate needs at least one answer', () => {
  assert.deepEqual([rateOf(3, 4), rateOf(0, 0)], [0.75, null]);
});
