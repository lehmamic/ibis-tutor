import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanResult as clean } from './cleanResult.ts';

test('each page of one material may bring its words and tasks', async () => {
  const words = Array.from({ length: 450 }, (_, i) => ({ question: 'w' + i, answer: 'a' + i }));
  assert.equal(clean({ words }).words.length, 200);
  assert.equal(clean({ words }, 3).words.length, 450);
});
