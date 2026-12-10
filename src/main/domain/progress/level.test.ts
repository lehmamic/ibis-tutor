// level.test.ts – The subject level moves at most one step.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { subjectLevelAfter } from './level.ts';

test('the subject level moves at most one step, within 1 to 5', () => {
  assert.equal(subjectLevelAfter(2, 5), 3);
  assert.equal(subjectLevelAfter(3, 1), 2);
  assert.equal(subjectLevelAfter(3, 3), 3);
  assert.equal(subjectLevelAfter(5, 9), 5);
  assert.equal(subjectLevelAfter(1, -3), 1);
  assert.equal(subjectLevelAfter(2, Number.NaN), 2);
  assert.equal(subjectLevelAfter(2, 2.6), 3);
});
