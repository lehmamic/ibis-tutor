import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FIRST_LEVEL_STARS, LEVEL_STEP_STARS, levelFromStars, oldLevelFromStars, starsForLevel } from './level.ts';

test('each level needs more stars than the one before', () => {
  assert.deepEqual([1, 2, 3].map(starsForLevel), [
    FIRST_LEVEL_STARS,
    FIRST_LEVEL_STARS + LEVEL_STEP_STARS,
    FIRST_LEVEL_STARS + 2 * LEVEL_STEP_STARS,
  ]);
});

test('the rest counts towards the next level, which needs the stars of the current one', () => {
  assert.deepEqual(levelFromStars(0), { level: 1, rest: 0, next: 180 });
  assert.deepEqual(levelFromStars(179), { level: 1, rest: 179, next: 180 });
  assert.deepEqual(levelFromStars(180), { level: 2, rest: 0, next: 260 });
  assert.deepEqual(levelFromStars(820), { level: 4, rest: 40, next: 420 });
});

test('broken stars count as none', () => {
  assert.deepEqual(levelFromStars(Number.NaN), { level: 1, rest: 0, next: 180 });
  assert.deepEqual(levelFromStars(-50), { level: 1, rest: 0, next: 180 });
});

test('the level never sinks below the floor; the rest starts again there', () => {
  assert.deepEqual(levelFromStars(200, 5), { level: 5, rest: 0, next: 500 });
  assert.deepEqual(levelFromStars(820, 2), { level: 4, rest: 40, next: 420 });
  assert.deepEqual(levelFromStars(820, Number.NaN), { level: 4, rest: 40, next: 420 });
});

test('the old rule gave a level every 400 stars', () => {
  assert.deepEqual([0, 399, 400, 820].map(oldLevelFromStars), [1, 1, 2, 3]);
});
