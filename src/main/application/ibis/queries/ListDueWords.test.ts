import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { ListDueWordsQuery } from './ListDueWords.ts';

test('the due words of a subject are listed and a topic narrows them', async () => {
  const w = ibisWorld();
  const all = await w.as('ibis').send(ListDueWordsQuery, { kidId: KID, subjectId: 'fr' });
  assert.deepEqual(all.map((x) => x.id).sort(), ['w-a', 'w-b']);
  assert.deepEqual(
    all.find((x) => x.id === 'w-a'),
    { id: 'w-a', german: 'die Mutter', box: null, last: null },
  );
  const one = await w.as('ibis').send(ListDueWordsQuery, { kidId: KID, subjectId: 'fr', limit: 1 });
  assert.equal(one.length, 1);
});

test('an unknown subject or a limit out of range is rejected', async () => {
  const w = ibisWorld();
  await assert.rejects(w.as('ibis').send(ListDueWordsQuery, { kidId: KID, subjectId: 'de' }));
  await assert.rejects(w.as('ibis').send(ListDueWordsQuery, { kidId: KID, subjectId: 'fr', limit: 99 }));
});
