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
