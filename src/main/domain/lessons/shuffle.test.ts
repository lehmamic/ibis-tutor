import assert from 'node:assert/strict';
import { test } from 'node:test';

import { shuffled } from './shuffle.ts';

test('choices are mixed the same way for the same seed and keep every item', () => {
  const choices = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(shuffled(choices, 'l1/3'), shuffled(choices, 'l1/3'));
  assert.deepEqual([...shuffled(choices, 'l1/3')].sort(), choices);
  const orders = new Set(['l1/1', 'l1/2', 'l1/3', 'l2/1', 'l2/2'].map((s) => shuffled(choices, s).join('')));
  assert.ok(orders.size > 1);
});
