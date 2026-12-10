import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { AddNoteCommand } from './AddNote.ts';

test('Ibis adds a note for the kid or for a subject', async () => {
  const w = ibisWorld();
  await w.flat(AddNoteCommand, { text: 'Mag kurze Runden.' });
  await w.flat(AddNoteCommand, { text: 'Mag Lieder.', subjectId: 'fr' });
  await assert.rejects(w.flat(AddNoteCommand, { text: 'x', subjectId: 'xx' }), /Unknown subject/);
  assert.deepEqual(
    w.workspace.notes.of(KID).map((n) => [n.text, n.subject, n.by]),
    [
      ['Mag kurze Runden.', undefined, 'ibis'],
      ['Mag Lieder.', 'fr', 'ibis'],
    ],
  );
});
