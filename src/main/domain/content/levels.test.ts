import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clampLevel, TASK_LEVELS } from './levels.ts';

test('a level stays between the easiest and the hardest level', () => {
  assert.equal(clampLevel(0), TASK_LEVELS.easiest);
  assert.equal(clampLevel(3), 3);
  assert.equal(clampLevel(9), TASK_LEVELS.hardest);
});
