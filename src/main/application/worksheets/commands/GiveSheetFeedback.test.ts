import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NUMBER_LINE } from '../../../../../test/fakes/representations.ts';
import { STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
import { checkedWithMissing, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { KidError } from '../../../domain/KidError.ts';
import { WAY_MISSING } from '../../../domain/workspace/sheetFeedback.ts';
import type { SheetFeedbackReason } from '../../../domain/workspace/types.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';
import { GiveSheetFeedbackCommand } from './GiveSheetFeedback.ts';
import { RemoveWorksheetCommand } from './RemoveWorksheet.ts';

const KID = 'kim';

async function checked() {
  const world = worksheetMediator();
  const { sheet } = await checkedWithMissing(world);
  world.w.actor.actor = 'kid';
  const give = (reason: SheetFeedbackReason, over: { n?: number; text?: string; photo?: unknown } = {}) =>
    world.mediator.send(GiveSheetFeedbackCommand, { kidId: KID, sheetId: sheet.id, reason, text: '', ...over });
  const notes = () => world.w.workspace.notes.of(KID);
  const revisions = () => [...world.w.jobs.files.values()].filter((j) => j.kind === 'representation');
  return { ...world, sheet, give, notes, revisions };
}

test('a different way becomes a note at the topic of the task, and Ibis hears it', async () => {
  const { sheet, give, notes, raised } = await checked();
  const { feedback, revising } = await give('otherWay', {
    n: 1,
    text: STEP_WAY,
    photo: [{ name: 'heft.jpg', bytes: new ArrayBuffer(4) }],
  });
  const task = sheet.tasks[0];
  const [note] = notes();
  assert.deepEqual([note.by, note.subject, note.topicId, note.text], ['kid', 'fr', 'tp-a', STEP_WAY]);
  assert.deepEqual(note.feedback, {
    reason: 'otherWay',
    sheetId: sheet.id,
    code: sheet.code,
    n: 1,
    taskId: task.id,
    question: 'Wort 1',
    level: task.level,
    photo: '1~heft.jpg',
  });
  assert.deepEqual([feedback.text, feedback.photo, feedback.canChange, revising], [STEP_WAY, true, true, false]);
  assert.ok(raised().includes('SheetFeedbackGiven'));
});

test('feedback on the whole sheet has no task but its level, and outlives the sheet', async () => {
  const { sheet, give, notes, mediator } = await checked();
  await give('tooHard');
  const [note] = notes();
  assert.deepEqual([note.feedback?.n, note.feedback?.taskId, note.feedback?.level], [undefined, undefined, 1]);
  await mediator.send(RemoveWorksheetCommand, { kidId: KID, sheetId: sheet.id });
  assert.equal(notes()[0].feedback?.code, sheet.code);
});

test('a different way without words, an unknown task and an unchecked sheet are refused', async () => {
  const { give, notes, mediator } = await checked();
  await assert.rejects(give('otherWay', { n: 1 }), new RegExp(WAY_MISSING));
  await assert.rejects(give('tooHard', { n: 60 }), /gibt es auf dem Blatt nicht/);
  const open = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  await assert.rejects(
    mediator.send(GiveSheetFeedbackCommand, { kidId: KID, sheetId: open.id, reason: 'tooHard', text: '' }),
    (e) => e instanceof KidError && /noch nicht geprüft/.test(e.message),
  );
  assert.deepEqual(notes(), []);
});

test('a figure that looks different is revised once; without a figure only the note stays', async () => {
  const { w, sheet, give, notes, revisions } = await checked();
  assert.equal((await give('looksDifferent', { n: 1 })).revising, false);
  assert.equal(revisions().length, 0);
  const task = w.content.repository.tasks.find((t) => t.id === sheet.tasks[0].id)!;
  task.representation = { template: NUMBER_LINE, values: { to: 40 } } as never;
  assert.equal((await give('looksDifferent', { n: 1 })).revising, true);
  assert.equal((await give('looksDifferent', { n: 1 })).revising, false);
  assert.deepEqual(
    revisions().map((j) => j.revision?.taskId),
    [task.id],
  );
  assert.equal(notes().length, 3);
});
