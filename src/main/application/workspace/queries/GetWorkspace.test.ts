import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddLearningRecordCommand } from '../../records/commands/AddLearningRecord.ts';
import { AddNoteCommand } from '../commands/AddNote.ts';
import { SetMissionCommand } from '../commands/SetMission.ts';
import { GetWorkspaceQuery } from './GetWorkspace.ts';

test('get_workspace: mission, frame from profile and subject, active records with LR ids, notes', async () => {
  const w = ibisWorld();
  w.actor.parentsOpen = true;
  await w.as('kid').send(SetMissionCommand, { kidId: KID, subjectId: 'fr', why: 'Paris.', success: ['Bestellen.'] });
  await w.flat(AddLearningRecordCommand, { subjectId: 'fr', kind: 'understood' as const, title: 'A', text: 'B' });
  await w.flat(AddLearningRecordCommand, {
    subjectId: 'fr',
    kind: 'understood' as const,
    title: 'C',
    text: 'D',
    supersedes: '1',
  });
  await w.flat(AddNoteCommand, { text: 'Mag Lieder.' });
  const ws = (await w.flat(GetWorkspaceQuery, { subjectId: 'fr' })) as {
    mission: { why: string };
    frame: { maxMinutes: number };
    records: { id: string }[];
    notes: unknown[];
  };
  assert.equal(ws.mission.why, 'Paris.');
  assert.equal(ws.frame.maxMinutes, 40);
  assert.deepEqual(
    ws.records.map((r) => r.id),
    ['LR-0002'],
  );
  assert.equal(ws.notes.length, 1);
  await assert.rejects(w.flat(GetWorkspaceQuery, { subjectId: 'xx' }), /Unknown subject/);
});
