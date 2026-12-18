import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FEEDBACK_LABELS, feedbackText, ownWords } from './sheetFeedback.ts';

test('without words the label is the text, and own words never repeat it', () => {
  assert.equal(feedbackText('tooHard', '  ', 300), FEEDBACK_LABELS.tooHard);
  assert.equal(ownWords(FEEDBACK_LABELS.tooHard, { reason: 'tooHard' }), '');
  assert.equal(ownWords('Zu viele Schritte', { reason: 'tooHard' }), 'Zu viele Schritte');
});

test('only another way needs words, because the way itself is the point', () => {
  assert.throws(() => feedbackText('otherWay', '', 300), /needs the way/);
  assert.equal(feedbackText('otherWay', 'x'.repeat(400), 300).length, 300);
});
