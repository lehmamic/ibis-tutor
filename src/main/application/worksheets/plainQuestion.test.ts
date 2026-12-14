import assert from 'node:assert/strict';
import { test } from 'node:test';

import { plainQuestion } from './plainQuestion.ts';

test('the big part of a question stands in its place in the plain text', () => {
  assert.equal(plainQuestion({ question: ['Was ist ', { big: '3 + 4' }, '?'] }), 'Was ist 3 + 4?');
});
