import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddNoteCommand } from './AddNote.ts';
import { RemoveNoteCommand } from './RemoveNote.ts';

test('only the parents remove a note', async () => {
  const w = ibisWorld();
  const { id } = await w.flat(AddNoteCommand, { text: 'Mag Lieder.' });
  await assert.rejects(w.as('kid').send(RemoveNoteCommand, { kidId: KID, noteId: id }), /Eltern/);
  w.actor.parentsOpen = true;
  await w.as('kid').send(RemoveNoteCommand, { kidId: KID, noteId: id });
  assert.deepEqual(w.workspace.notes.of(KID), []);
});
