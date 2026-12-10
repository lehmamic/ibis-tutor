import assert from 'node:assert/strict';
import { test } from 'node:test';

import { repeatStart } from './repeatStart.ts';

test('a practice is repeated in the same scope, also when only one topic is known', () => {
  assert.deepEqual(repeatStart({ subjectId: 'fr', topicId: 'tp-a' }), { topicId: 'tp-a' });
  assert.deepEqual(repeatStart({ subjectId: 'fr', topicIds: ['tp-a'] }), { topicId: 'tp-a' });
  assert.deepEqual(repeatStart({ subjectId: 'fr', goalId: 'g-1', topicIds: ['tp-a', 'tp-b'] }), { goalId: 'g-1' });
  assert.deepEqual(repeatStart({ subjectId: 'fr', topicId: 'tp-a', again: { goalId: 'g-1' } }), { goalId: 'g-1' });
  assert.deepEqual(repeatStart({ subjectId: 'fr' }), { subjectId: 'fr' });
});
