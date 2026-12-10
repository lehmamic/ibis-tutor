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
    w.workspace.notes.of(KID).map((n) => [n.text, n.by]),
    [
      ['Mag Lieder sehr.', 'ibis'],
      ['Lernt morgens.', 'parents'],
    ],
  );
});
