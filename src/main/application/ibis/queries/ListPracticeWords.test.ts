import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { ListPracticeWordsQuery } from './ListPracticeWords.ts';

test('a practice lists the due words of its scope only', async () => {
  const w = ibisWorld();
  await w.start({ topicId: 'tp-a' });
  assert.deepEqual(
    (await w.tool(ListPracticeWordsQuery, {})).map((x) => x.id),
    ['w-a'],
  );
  const whole = ibisWorld();
  await whole.start({ subjectId: 'fr' });
  assert.deepEqual((await whole.tool(ListPracticeWordsQuery, { limit: 1 })).length, 1);
});
