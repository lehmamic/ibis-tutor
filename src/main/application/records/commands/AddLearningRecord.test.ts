import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddLearningRecordCommand } from './AddLearningRecord.ts';

const record = {
  subjectId: 'fr',
  kind: 'understood' as const,
  title: 'Begleiter',
  text: 'Kennt le und la.',
  topicIds: ['tp-a'],
};

test('Ibis adds numbered records and supersedes one by its LR number', async () => {
  const w = ibisWorld();
  assert.equal(await w.flat(AddLearningRecordCommand, record), 'Saved as LR-0001.');
  assert.equal(
    await w.flat(AddLearningRecordCommand, {
      ...record,
      kind: 'misconceptionCorrected' as const,
      supersedes: 'LR-0001',
    }),
    'Saved as LR-0002.',
  );
  assert.equal(w.workspace.records.of(KID)[0].supersededBy, 2);
  await assert.rejects(
    w.flat(AddLearningRecordCommand, { ...record, kind: 'missionChanged' as never }),
    /Invalid option/,
  );
  await assert.rejects(w.flat(AddLearningRecordCommand, { ...record, topicIds: ['tp-m'] }), /Unknown topic/);
  await assert.rejects(w.flat(AddLearningRecordCommand, { ...record, supersedes: 'gestern' }), /record number/);
});

test('prior knowledge keeps the items it names, and only items of the subject', async () => {
  const w = ibisWorld();
  w.content.repository.tasks = w.record.content.tasks as never;
  w.content.repository.words = w.record.content.words as never;
  const known = { ...record, kind: 'priorKnowledge' as const, itemIds: ['a1', 'w-a', 'a1'] };
  assert.equal(await w.flat(AddLearningRecordCommand, known), 'Saved as LR-0001.');
  assert.deepEqual(w.workspace.records.of(KID)[0].itemIds, ['a1', 'w-a']);
  await assert.rejects(w.flat(AddLearningRecordCommand, { ...known, itemIds: ['m1'] }), /Unknown item ids/);
});
