import assert from 'node:assert/strict';
import { test } from 'node:test';

import { practicePage } from './practicePage.ts';

test('the practice page opens a step, else a topic, else a goal, else the whole subject', () => {
  assert.equal(practicePage({ goalId: 'g-1', topicId: 'tp-a' }, 'fr'), 'practice/fr/tp-a');
  assert.equal(practicePage({ stepId: 's-1', topicId: 'tp-a' }, 'fr'), 'practice/fr/s-1');
  assert.equal(practicePage({ goalId: 'g-1' }, 'fr'), 'practice/fr/g-1');
  assert.equal(practicePage({}, 'fr'), 'practice/fr');
});
