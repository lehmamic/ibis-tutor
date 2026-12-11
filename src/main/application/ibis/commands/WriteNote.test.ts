import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { WriteNoteCommand } from './WriteNote.ts';

test('a note goes into the journal and covers the talk so far', async () => {
  const w = ibisWorld();
  await assert.rejects(w.tool(WriteNoteCommand, { text: ' ' }), /text: must not be empty/);
  assert.equal(await w.tool(WriteNoteCommand, { text: 'Kim plant die Prüfung.' }), 'Saved in the journal.');
  assert.deepEqual(
    w.journal.map((j) => [j.kind, j.text]),
    [['talk', 'Kim plant die Prüfung.']],
  );
  assert.equal(w.talk.notes, 1);
});
