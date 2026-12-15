import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cleanAmounts,
  ROUND_ITEMS,
  roundSize,
  SESSION_ITEMS_MAX,
  SUGGESTED_AMOUNTS,
  withSuggestions,
} from './amounts.ts';

test('the suggestion is one word a minute and a task every two minutes, on two pages a sheet', () => {
  assert.deepEqual(SUGGESTED_AMOUNTS, { tasksPer10: 5, wordsPer10: 10, pagesPerSheet: 2 });
});

test('a round follows the planned minutes', () => {
  const amounts = withSuggestions({});
  assert.equal(roundSize(amounts, 30, 'task'), 15);
  assert.equal(roundSize(amounts, 15, 'word'), 15);
  assert.equal(roundSize(amounts, 20, 'mixed'), 15);
  assert.equal(roundSize(amounts, 15, 'task'), 8);
});

test('a round has at least 4 and at most 60 items', () => {
  const amounts = withSuggestions({ wordsPer10: 30 });
  assert.equal(roundSize(amounts, 5, 'task'), 4);
  assert.equal(roundSize(amounts, 0, 'task'), 4);
  assert.equal(roundSize(amounts, Number.NaN, 'word'), 4);
  assert.equal(roundSize(amounts, 60, 'word'), 60);
});

test('the parents change the pace, a broken value is the suggestion', () => {
  assert.equal(roundSize(withSuggestions({ tasksPer10: 10 }), 30, 'task'), 30);
  assert.deepEqual(cleanAmounts({ tasksPer10: 0, wordsPer10: 2.5, pagesPerSheet: 3, other: 1 }), { pagesPerSheet: 3 });
  assert.deepEqual(cleanAmounts('nonsense'), {});
  assert.deepEqual(cleanAmounts([4]), {});
  assert.deepEqual(withSuggestions({ pagesPerSheet: 99 }), SUGGESTED_AMOUNTS);
});

test('a session holds more than the longest round, for variants and items that come back', () => {
  assert.ok(SESSION_ITEMS_MAX > ROUND_ITEMS.max);
});
