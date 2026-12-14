import assert from 'node:assert/strict';
import { test } from 'node:test';

import { levelFromStars } from './level.ts';

test('every 400 stars are one level, the rest counts towards the next', () => {
  assert.deepEqual(levelFromStars(0), { level: 1, rest: 0 });
  assert.deepEqual(levelFromStars(820), { level: 3, rest: 20 });
  assert.deepEqual(levelFromStars(Number.NaN), { level: 1, rest: 0 });
});
