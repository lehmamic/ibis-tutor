import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddLearningRecordCommand } from './AddLearningRecord.ts';
import { CorrectLearningRecordCommand } from './CorrectLearningRecord.ts';

test('the parents correct the text of a record; it keeps its number and nothing is deleted', async () => {
  const w = ibisWorld();
  await w.flat(AddLearningRecordCommand, {
    subjectId: 'fr',
    kind: 'priorKnowledge' as const,
    title: 'Zahlen',
    text: 'Bis 10.',
  });
  const input = { kidId: KID, number: 1, text: 'Bis 20.' };
  await assert.rejects(w.as('kid').send(CorrectLearningRecordCommand, input), /Eltern/);
  w.actor.parentsOpen = true;
  const fixed = await w.as('kid').send(CorrectLearningRecordCommand, input);
  assert.deepEqual([fixed.number, fixed.title, fixed.text], [1, 'Zahlen', 'Bis 20.']);
  assert.equal(w.workspace.records.of(KID).length, 1);
});
