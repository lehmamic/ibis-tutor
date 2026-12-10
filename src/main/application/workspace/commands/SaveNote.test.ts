import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddNoteCommand } from './AddNote.ts';
import { SaveNoteCommand } from './SaveNote.ts';

test('the parents add a note or correct any note', async () => {
  const w = ibisWorld();
  const ibisNote = await w.flat(AddNoteCommand, { text: 'Mag Lieder.' });
  await assert.rejects(w.as('kid').send(SaveNoteCommand, { kidId: KID, text: 'x' }), /Eltern/);
  w.actor.parentsOpen = true;
  await w.as('kid').send(SaveNoteCommand, { kidId: KID, text: 'Lernt morgens.', subjectId: 'fr' });
  await w.as('kid').send(SaveNoteCommand, { kidId: KID, noteId: ibisNote.id, text: 'Mag Lieder sehr.' });
  assert.deepEqual(
    w.workspace.notes.of(KID).map((n) => [n.text, n.by, n.subject]),
    [
      ['Mag Lieder sehr.', 'ibis', undefined],
      ['Lernt morgens.', 'parents', 'fr'],
    ],
  );
});

test('the parents move a note to a subject and back to all subjects', async () => {
  const w = ibisWorld();
  w.actor.parentsOpen = true;
  const note = await w.as('kid').send(SaveNoteCommand, { kidId: KID, text: 'Lernt morgens.' });
  await w.as('kid').send(SaveNoteCommand, { kidId: KID, noteId: note.id, text: 'Lernt morgens.', subjectId: 'fr' });
  assert.equal(w.workspace.notes.of(KID)[0]?.subject, 'fr');
  await w.as('kid').send(SaveNoteCommand, { kidId: KID, noteId: note.id, text: 'Lernt abends.' });
  assert.deepEqual(
    w.workspace.notes.of(KID).map((n) => [n.text, n.subject]),
    [['Lernt abends.', undefined]],
  );
});
