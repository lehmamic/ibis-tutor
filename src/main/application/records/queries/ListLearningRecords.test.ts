import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { AddLearningRecordCommand } from '../commands/AddLearningRecord.ts';
import { ListLearningRecordsQuery } from './ListLearningRecords.ts';

test('Ibis lists the active records with their LR id; all shows the superseded ones too', async () => {
  const w = ibisWorld();
  const one = { kind: 'understood' as const, title: 'A', text: 'B' };
  await w.flat(AddLearningRecordCommand, { ...one, subjectId: 'fr' });
  await w.flat(AddLearningRecordCommand, { ...one, subjectId: 'fr', supersedes: '1' });
  await w.flat(AddLearningRecordCommand, { ...one, subjectId: 'ma' });
  const active = await w.flat(ListLearningRecordsQuery, { subjectId: 'fr' });
  assert.deepEqual(
    active.map((r) => [r.id, r.status]),
    [['LR-0002', 'active']],
  );
  const all = await w.flat(ListLearningRecordsQuery, { all: true });
  assert.deepEqual(
    all.map((r) => [r.id, r.status]),
    [
      ['LR-0001', 'superseded by LR-0002'],
      ['LR-0002', 'active'],
      ['LR-0003', 'active'],
    ],
  );
});
