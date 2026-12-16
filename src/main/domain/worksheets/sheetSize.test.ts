import assert from 'node:assert/strict';
import { test } from 'node:test';

import { withSuggestions } from '../practice/amounts.ts';
import { sheetAsked, sheetSize, TEST_MINUTES, testMinutes } from './sheetSize.ts';

test('a sheet has two pages of tasks by default and as many pages as the parents set', () => {
  assert.equal(sheetSize(withSuggestions({}), {}), 30);
  assert.equal(sheetSize(withSuggestions({ pagesPerSheet: 3 }), {}), 45);
  assert.equal(sheetSize(withSuggestions({ pagesPerSheet: 4 }), {}), 60);
  assert.equal(sheetSize(withSuggestions({}), { minutes: 10 }), 30);
});

test('a practice test follows its minutes', () => {
  assert.equal(sheetSize(withSuggestions({}), { test: true, minutes: 40 }), 20);
  assert.equal(sheetSize(withSuggestions({}), { test: true }), 30);
});

test('a sheet takes test and minutes from what was asked, else from its step', () => {
  const step = { kind: 'practiceTest' as const, minutes: 30 };
  assert.deepEqual(sheetAsked(step, {}), { test: true, minutes: 30 });
  assert.deepEqual(sheetAsked(step, { test: false, minutes: 20 }), { test: false, minutes: 20 });
  assert.deepEqual(sheetAsked({ kind: 'worksheet', minutes: 15 }, {}), { test: false, minutes: 15 });
  assert.deepEqual(sheetAsked(undefined, { test: true, minutes: 20 }), { test: true, minutes: 20 });
  assert.deepEqual(sheetAsked(undefined, {}), { test: false, minutes: undefined });
});

test('a test sheet without minutes aims at the default test time', () => {
  assert.equal(testMinutes(undefined), TEST_MINUTES);
  assert.equal(testMinutes(35), 35);
});
