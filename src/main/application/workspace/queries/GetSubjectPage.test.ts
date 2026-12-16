import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddLearningRecordCommand } from '../../records/commands/AddLearningRecord.ts';
import { AddNoteCommand } from '../commands/AddNote.ts';
import { NoteGapCommand } from '../commands/NoteGap.ts';
import { GetSubjectPageQuery } from './GetSubjectPage.ts';

test("the kid gets the workspace of a subject without the password: no replaced records, no contact details, only Ibis' notes", async () => {
  const w = ibisWorld();
  await w.flat(AddLearningRecordCommand, { subjectId: 'fr', kind: 'understood' as const, title: 'Old', text: 'B' });
  await w.flat(AddLearningRecordCommand, {
    subjectId: 'fr',
    kind: 'wobbling' as const,
    title: 'New',
    text: 'C',
    supersedes: 'LR-0001',
  });
  await w.flat(AddNoteCommand, { subjectId: 'fr', text: 'Note by Ibis' });
  await w.flat(NoteGapCommand, { subjectId: 'fr', text: 'Gap A' });
  w.workspace.sources.files.set(KID, {
    ...w.workspace.sources.of(KID),
    contacts: [{ id: 'ct-1', subject: 'fr', role: 'teacher', name: 'Frau M.', reach: '079 000 00 00' }],
  });
  w.workspace.notes.files.set(KID, [
    ...w.workspace.notes.of(KID),
    { id: 'note-p', subject: 'fr', text: 'Note by the parents', by: 'parents', created: TODAY, updated: TODAY },
    { id: 'note-k', text: 'Ibis note about the kid', by: 'ibis', created: TODAY, updated: TODAY },
  ]);
  w.workspace.glossary.files.set(KID, [
    {
      id: 'gl-1',
      subject: 'fr',
      term: 'Term A',
      definition: 'Definition A',
      avoid: ['Term B'],
      evidence: 'Source A',
      created: TODAY,
      updated: TODAY,
    },
  ]);

  const view = await w.as('kid').send(GetSubjectPageQuery, { kidId: KID, subjectId: 'fr' });

  assert.equal(view.mission, null);
  assert.ok(view.gaps.some((g) => g.text === 'Gap A' && g.reported));
  assert.deepEqual(
    view.records.map((r) => r.title),
    ['New'],
    'a replaced record is only for the parents',
  );
  assert.deepEqual(view.contacts, [{ id: 'ct-1', role: 'teacher', name: 'Frau M.' }], 'how to reach someone stays out');
  assert.deepEqual(view.glossary, [{ id: 'gl-1', term: 'Term A', definition: 'Definition A' }]);
  assert.deepEqual(
    view.notes.map((n) => n.text),
    ['Note by Ibis'],
    "the parents' notes stay in the parents area, notes without a subject are not about this subject",
  );
  assert.deepEqual(view.finds, []);
  await assert.rejects(w.as('kid').send(GetSubjectPageQuery, { kidId: KID, subjectId: 'xx' }), /Fach gibt es nicht/);
});

test('during a mock exam the subject page holds no glossary and says why', async () => {
  const w = ibisWorld();
  w.workspace.glossary.files.set(KID, [
    {
      id: 'gl-1',
      subject: 'fr',
      term: 'Term A',
      definition: 'Definition A',
      avoid: [],
      evidence: 'Source A',
      created: TODAY,
      updated: TODAY,
    },
  ]);
  w.practices.memory.set(`${KID}/alone`, { isDone: false, info: { mode: 'test' } } as never);
  const view = await w.as('kid').send(GetSubjectPageQuery, { kidId: KID, subjectId: 'fr' });
  assert.deepEqual([view.mockExam, view.glossary], [true, []]);
});
