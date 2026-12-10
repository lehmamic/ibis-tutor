import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { ListDueWordsQuery } from './ListDueWords.ts';
import { ListTasksQuery } from './ListTasks.ts';

test('the talk lists tasks and due words for a step or a topic of a subject', async () => {
  const w = ibisWorld();
  const tasks = await w.as('ibis').send(ListTasksQuery, { kidId: KID, subjectId: 'fr', stepId: 's-1' });
  assert.deepEqual(
    tasks.tasks.map((t) => t.id),
    ['a1', 'a2'],
  );
  const all = await w.as('ibis').send(ListTasksQuery, { kidId: KID, subjectId: 'fr' });
  assert.equal(all.tasks.length, 3);
  const words = await w.as('ibis').send(ListDueWordsQuery, { kidId: KID, subjectId: 'fr', topicId: 'tp-b' });
  assert.deepEqual(
    words.map((x) => x.id),
    ['w-b'],
  );
  await assert.rejects(w.as('ibis').send(ListTasksQuery, { kidId: KID, subjectId: 'de' }));
});
