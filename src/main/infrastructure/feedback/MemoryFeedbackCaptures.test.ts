import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MemoryFeedbackCaptures } from './MemoryFeedbackCaptures.ts';

test('only the newest capture is kept, and a dropped one is gone', () => {
  const captures = new MemoryFeedbackCaptures();
  const capture = { screenshot: null, log: '', details: [] };
  captures.keep('fb-1', capture);
  captures.keep('fb-2', capture);
  assert.equal(captures.get('fb-1'), null);
  assert.equal(captures.get('fb-2'), capture);
  captures.drop('fb-1');
  assert.equal(captures.get('fb-2'), capture);
  captures.drop('fb-2');
  assert.equal(captures.get('fb-2'), null);
});
