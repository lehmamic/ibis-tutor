import assert from 'node:assert/strict';
import { test } from 'node:test';

import { countsForStreak } from './streakRule.ts';

const TODAY = '2026-12-14';

test('in the first compartment every right answer counts, also several on one day', () => {
  assert.ok(countsForStreak({ box: 1 }, TODAY));
  assert.ok(countsForStreak({ box: 1, counted: TODAY }, TODAY));
});

test('from the second compartment on one right answer a day counts', () => {
  for (const box of [2, 3, 4, 5]) {
    assert.ok(countsForStreak({ box }, TODAY));
    assert.ok(!countsForStreak({ box, counted: TODAY }, TODAY));
    assert.ok(countsForStreak({ box, counted: '2026-12-13' }, TODAY));
  }
});
