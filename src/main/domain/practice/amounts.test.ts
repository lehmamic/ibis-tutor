import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cleanAmounts,
  minutesFor,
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

test('the minutes for a scope follow the amounts, the inverse of a round', () => {
  const amounts = withSuggestions({});
  assert.equal(minutesFor(amounts, { tasks: 8, words: 0 }), 16);
  assert.equal(minutesFor(amounts, { tasks: 0, words: 15 }), 15);
  assert.equal(minutesFor(amounts, { tasks: 3, words: 5 }), 11);
  assert.equal(minutesFor(withSuggestions({ tasksPer10: 3 }), { tasks: 1, words: 0 }), 4);
  assert.equal(minutesFor(amounts, { tasks: 0, words: 0 }), 0);
  assert.equal(roundSize(amounts, minutesFor(amounts, { tasks: 8, words: 0 }), 'task'), 8);
});

test('the minutes for a mixed scope buy a mixed round that holds all its items', () => {
  const amounts = withSuggestions({});
  for (const items of [
    { tasks: 10, words: 30 },
    { tasks: 3, words: 5 },
    { tasks: 1, words: 40 },
  ])
    assert.ok(roundSize(amounts, minutesFor(amounts, items), 'mixed') >= items.tasks + items.words);
});

test('the minutes for a scope never ask a step for more items than a round holds', () => {
  const fast = withSuggestions({ tasksPer10: 15, wordsPer10: 30 });
  assert.equal(minutesFor(fast, { tasks: 0, words: 120 }), 120);
  assert.equal(roundSize(fast, 60, 'word'), ROUND_ITEMS.max);
});
