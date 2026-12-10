import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { CloseGapCommand } from './CloseGap.ts';
import { NoteGapCommand } from './NoteGap.ts';

test('the parents close a reported gap; it stays in the file', async () => {
  const w = ibisWorld();
  const { id } = await w.flat(NoteGapCommand, { subjectId: 'fr', text: 'Uhrzeit' });
  await assert.rejects(w.as('kid').send(CloseGapCommand, { kidId: KID, gapId: id }), /Eltern/);
  w.actor.parentsOpen = true;
  assert.equal((await w.as('kid').send(CloseGapCommand, { kidId: KID, gapId: id })).closed, TODAY);
  assert.equal(w.workspace.sources.of(KID).gaps.length, 1);
});
