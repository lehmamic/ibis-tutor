import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedbackNote } from '../../../../../test/fakes/sheetFeedback.ts';
import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { RemoveSheetFeedbackCommand } from './RemoveSheetFeedback.ts';

const KID = 'kim';

async function given(by: 'kid' | 'parents' = 'kid') {
  const world = worksheetMediator();
  world.w.actor.actor = 'kid';
  world.w.workspace.notes.files.set(KID, [feedbackNote({ by })]);
  return world;
}

test('the kid takes its feedback back, and Ibis hears it', async () => {
  const { w, mediator, raised } = await given();
  await mediator.send(RemoveSheetFeedbackCommand, { kidId: KID, noteId: 'note-1' });
  assert.deepEqual(w.workspace.notes.of(KID), []);
  assert.ok(raised().includes('SheetFeedbackRemoved'));
});

test('a note of the parents stays', async () => {
  const { w, mediator } = await given('parents');
  await assert.rejects(mediator.send(RemoveSheetFeedbackCommand, { kidId: KID, noteId: 'note-1' }), /nur die Eltern/);
  assert.equal(w.workspace.notes.of(KID).length, 1);
});
