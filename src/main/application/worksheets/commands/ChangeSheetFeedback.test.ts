import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedbackNote } from '../../../../../test/fakes/sheetFeedback.ts';
import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { ChangeSheetFeedbackCommand } from './ChangeSheetFeedback.ts';

const KID = 'kim';

async function given(by: 'kid' | 'parents' = 'kid') {
  const world = worksheetMediator();
  world.w.actor.actor = 'kid';
  world.w.workspace.notes.files.set(KID, [feedbackNote({ by })]);
  return world;
}

test('the kid changes the words of its feedback, and Ibis hears it', async () => {
  const { w, mediator, raised } = await given();
  await mediator.send(ChangeSheetFeedbackCommand, { kidId: KID, noteId: 'note-1', text: 'Mit dem Meter.' });
  const [note] = w.workspace.notes.of(KID);
  assert.deepEqual([note.text, note.feedback?.reason], ['Mit dem Meter.', 'otherWay']);
  assert.ok(raised().includes('SheetFeedbackChanged'));
});

test('an unknown note, a note of the parents and a way without words are refused', async () => {
  const { mediator } = await given();
  const change = (noteId: string, text: string) =>
    mediator.send(ChangeSheetFeedbackCommand, { kidId: KID, noteId, text });
  await assert.rejects(change('note-9', 'x'), /gibt es nicht mehr/);
  await assert.rejects(change('note-1', ' '), /Schreib kurz/);
  const parents = await given('parents');
  await assert.rejects(
    parents.mediator.send(ChangeSheetFeedbackCommand, { kidId: KID, noteId: 'note-1', text: 'x' }),
    /nur die Eltern/,
  );
});
