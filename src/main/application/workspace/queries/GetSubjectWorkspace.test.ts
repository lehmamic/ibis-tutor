import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { topic } from '../../../../../test/fakes/topics.ts';
import { AddLearningRecordCommand } from '../../records/commands/AddLearningRecord.ts';
import { GetSubjectWorkspaceQuery } from './GetSubjectWorkspace.ts';

test("the parents' window gets all records of a subject, objectives on the topics and no mission yet", async () => {
  const w = ibisWorld();
  w.topics.topics.push(topic('tp-o', 'fr', { objectives: ['Ich kann zählen.'] }));
  await w.flat(AddLearningRecordCommand, { subjectId: 'fr', kind: 'understood' as const, title: 'A', text: 'B' });
  await w.flat(AddLearningRecordCommand, {
    subjectId: 'fr',
    kind: 'understood' as const,
    title: 'C',
    text: 'D',
    supersedes: '1',
  });
  await assert.rejects(w.as('kid').send(GetSubjectWorkspaceQuery, { kidId: KID, subjectId: 'fr' }), /Eltern/);
  w.actor.parentsOpen = true;
  const ws = await w.as('kid').send(GetSubjectWorkspaceQuery, { kidId: KID, subjectId: 'fr' });
  assert.equal(ws.mission, null);
  assert.equal(ws.records.length, 2);
  assert.deepEqual(ws.topics.find((t) => t.id === 'tp-o')?.objectives, ['Ich kann zählen.']);
  assert.deepEqual(ws.subject, { id: 'fr', name: 'Französisch' });
});
