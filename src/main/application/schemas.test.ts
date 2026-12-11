import assert from 'node:assert/strict';
import { test } from 'node:test';

import { boundedList, count } from './schemas.ts';

test('boundedList refuses a value that is not a list and drops blanks before counting', () => {
  const options = boundedList(2, 10);
  assert.deepEqual(options.parse(undefined), []);
  assert.equal(options.safeParse('["Ja","Nein"]').success, false);
  assert.deepEqual(options.parse(['', ' ', 'Ja', 'Nein']), ['Ja', 'Nein']);
  assert.equal(options.safeParse(['a', 'b', 'c']).success, false);
});

test('count is a whole number of at least zero', () => {
  assert.equal(count.parse(2.6), 3);
  assert.equal(count.parse(-4), 0);
  assert.equal(count.parse('x'), 0);
});
