import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topicId } from './topicId.ts';

test('topicId trims an id and refuses one that is not a topic id', () => {
  assert.equal(topicId.parse(' tp-1 '), 'tp-1');
  assert.equal(topicId.safeParse('a'.repeat(60)).success, true);
  assert.equal(topicId.safeParse('a'.repeat(61)).success, false, 'a longer id is refused, not cut');
  assert.equal(topicId.safeParse('Thema 1').success, false);
});
