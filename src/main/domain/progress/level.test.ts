import assert from 'node:assert/strict';
import { test } from 'node:test';

import { levelFromStars, subjectLevelAfter } from './level.ts';

test('the subject level moves at most one step, within 1 to 5', () => {
  assert.equal(subjectLevelAfter(2, 5), 3);
  assert.equal(subjectLevelAfter(3, 1), 2);
  assert.equal(subjectLevelAfter(3, 3), 3);
  assert.equal(subjectLevelAfter(5, 9), 5);
  assert.equal(subjectLevelAfter(1, -3), 1);
  assert.equal(subjectLevelAfter(2, Number.NaN), 2);
  assert.equal(subjectLevelAfter(2, 2.6), 3);
});

test('every 400 stars are one level, the rest counts towards the next', () => {
  assert.deepEqual(levelFromStars(0), { level: 1, rest: 0 });
  assert.deepEqual(levelFromStars(820), { level: 3, rest: 20 });
  assert.deepEqual(levelFromStars(Number.NaN), { level: 1, rest: 0 });
});
