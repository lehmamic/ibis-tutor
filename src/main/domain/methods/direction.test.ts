import assert from 'node:assert/strict';
import { test } from 'node:test';

import { directionItemId } from './direction.ts';
import { itemIdOf } from './itemGroups.ts';
import { baseItemId } from './stumblingBlocks.ts';

test('a direction has its own key, writing keeps the id of the word', () => {
  assert.equal(directionItemId('w-1', undefined), 'w-1');
  assert.equal(directionItemId('w-1', 'hear-write'), 'w-1~hear-write');
  assert.equal(itemIdOf({ wordId: 'w-1', direction: 'hear-meaning' }), 'w-1~hear-meaning');
  assert.equal(itemIdOf({ taskId: 't-1' }), 't-1');
});

test('the key of a direction is no variant of the word', () => {
  assert.equal(baseItemId('w-1~hear-write'), 'w-1~hear-write');
});
