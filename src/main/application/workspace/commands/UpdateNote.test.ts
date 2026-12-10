import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddNoteCommand } from './AddNote.ts';
import { SaveNoteCommand } from './SaveNote.ts';
import { UpdateNoteCommand } from './UpdateNote.ts';

test("Ibis changes its own notes, not the parents' ones", async () => {
  const w = ibisWorld();
  const own = await w.flat(AddNoteCommand, { text: 'Mag Lieder.' });
  assert.equal((await w.flat(UpdateNoteCommand, { noteId: own.id, text: 'Mag Reime.' })).text, 'Mag Reime.');
  w.actor.parentsOpen = true;
  const theirs = await w.as('kid').send(SaveNoteCommand, { kidId: KID, text: 'Nicht nach 19 Uhr.' });
  await assert.rejects(w.flat(UpdateNoteCommand, { noteId: theirs.id, text: 'x' }), /from the parents/);
});
