// dates.test.ts – Weeks, months and «how long ago».
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addMonths, ago, monthGrid, weekOrder, weekStartOf } from './dates.ts';

test('weekOrder and weekStartOf follow the first day of the week', () => {
  assert.deepEqual(weekOrder(1), [1, 2, 3, 4, 5, 6, 0]);
  assert.deepEqual(weekOrder(0), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(weekOrder(6), [6, 0, 1, 2, 3, 4, 5]);
  assert.equal(weekStartOf('2026-12-01', 1), '2026-11-30'); // Tuesday → Monday before
  assert.equal(weekStartOf('2026-11-30', 1), '2026-11-30'); // a Monday stays
  assert.equal(weekStartOf('2026-12-01', 0), '2026-11-29'); // → Sunday before
  assert.equal(weekStartOf('2026-12-05', 6), '2026-12-05'); // a Saturday stays
  assert.equal(weekStartOf('2026-12-04', 6), '2026-11-28'); // Friday → Saturday before
});

test('monthGrid shows six weeks starting on the Monday before the 1st', () => {
  const grid = monthGrid('2026-12-17'); // 1 December 2026 is a Tuesday
  assert.equal(grid.length, 42);
  assert.equal(grid[0], '2026-11-30');
  assert.equal(grid[1], '2026-12-01');
  assert.equal(monthGrid('2026-06-10')[0], '2026-06-01'); // 1 June 2026 is a Monday
  assert.equal(monthGrid('2026-12-17', 0)[0], '2026-11-29'); // weeks starting on Sunday
  assert.equal(monthGrid('2026-11-10', 0)[0], '2026-11-01'); // 1 November 2026 is a Sunday
  assert.equal(addMonths('2026-12-17', 1), '2027-01-01');
  assert.equal(addMonths('2026-01-31', -1), '2025-12-01');
});

test('ago says how long ago in short words', () => {
  const now = new Date(2026, 11, 1, 10, 0);
  const at = (d: Date) => d.toISOString();
  assert.equal(ago(at(new Date(2026, 11, 1, 9, 59, 30)), now), 'gerade eben');
  assert.equal(ago(at(new Date(2026, 11, 1, 9, 56)), now), 'vor 4 Min.');
  assert.equal(ago(at(new Date(2026, 11, 1, 7, 30)), now), 'vor 2 Std.');
  assert.equal(ago(at(new Date(2026, 10, 30, 22, 0)), now), 'gestern');
  assert.equal(ago(at(new Date(2026, 10, 3, 8, 0)), now), '3. Nov');
  assert.equal(ago(at(new Date(2025, 10, 3, 8, 0)), now), '3. Nov 2025');
  assert.equal(ago('kaputt', now), '');
});
