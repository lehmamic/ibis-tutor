import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddLearningRecordCommand } from '../../records/commands/AddLearningRecord.ts';
import { AddNoteCommand } from '../commands/AddNote.ts';
import { NoteGapCommand } from '../commands/NoteGap.ts';
import { GetSubjectMissionQuery } from './GetSubjectMission.ts';

test('the kid gets only the mission and the open gaps of a subject, without the password', async () => {
  const w = ibisWorld();
  await w.flat(AddLearningRecordCommand, { subjectId: 'fr', kind: 'understood' as const, title: 'A', text: 'B' });
  await w.flat(AddNoteCommand, { text: 'Mag Lieder.' });
  await w.flat(NoteGapCommand, { subjectId: 'fr', text: 'Uhrzeit' });
  const view = await w.as('kid').send(GetSubjectMissionQuery, { kidId: KID, subjectId: 'fr' });
  assert.deepEqual(Object.keys(view).sort(), ['gaps', 'mission', 'missionPostponed']);
  assert.equal(view.mission, null);
  assert.ok(view.gaps.some((g) => g.text === 'Uhrzeit' && g.reported));
});
