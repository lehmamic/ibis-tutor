import assert from 'node:assert/strict';
import { test } from 'node:test';

import { suggestionText } from './suggestionText.ts';

test('the talk hears the record suggestions of a practice with their evidence, a lesson as no record', () => {
  assert.equal(suggestionText([]), '');
  const text = suggestionText([
    {
      reason: 'misconceptionCorrected',
      subjectId: 'fr',
      topicId: 'tp-a',
      topic: 'Familie',
      kind: 'misconceptionCorrected',
      label: 'Akzent',
      evidence: '5 right answers in a row',
    },
    { reason: 'lesson', subjectId: 'fr', topicId: 'tp-a', topic: 'Familie', label: 'Artikel', evidence: 'stays' },
  ]);
  assert.match(text, /add_learning_record/);
  assert.match(text, /"evidence":"5 right answers in a row"/);
  assert.match(text, /reason lesson is no record/);
});
