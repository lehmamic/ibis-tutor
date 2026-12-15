import assert from 'node:assert/strict';
import { test } from 'node:test';

import { photoAnswer, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { STARS } from '../../../domain/progress/rewards.ts';
import { ClarifyWorksheetItemCommand } from './ClarifyWorksheetItem.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';
import { RecordWorksheetCheckCommand } from './RecordWorksheetCheck.ts';

const KID = 'kim';

test('a checked free sheet ticks off its step, counts the stars, and a clarified item counts later', async () => {
  const { w, ws, mediator, raised } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: 'g-1' });
  assert.equal(sheet.stepId, undefined);
  const answer = photoAnswer(
    sheet,
    sheet.tasks.map((_, i) => (i === 0 ? null : i % 2 === 1)),
  );
  w.actor.actor = 'app';
  const count = await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, answer });
  assert.equal(count?.unsure.length, 1);
  const saved = ws.worksheets.files.get(sheet.id)!;
  assert.deepEqual([saved.status, saved.stepId, saved.goalId], ['checked', 's-1', 'g-1']);
  const step = (await w.goals.read(KID)).step('s-1')!.state;
  assert.equal(step.status, 'done');
  assert.deepEqual(step.result, { right: count!.right, total: count!.total, worksheetId: sheet.id });
  assert.equal(w.progress.profile.stars, count!.right * STARS.firstTry + STARS.step);
  assert.ok(raised().includes('WorksheetChecked'));
  assert.equal(
    await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, answer }),
    null,
    'checked once only',
  );

  w.actor.actor = 'ibis';
  assert.equal(
    await mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: sheet.id, n: 1, correct: true }),
    'Task 1 counts as right now.',
  );
  assert.equal(w.progress.profile.stars, (count!.right + 1) * STARS.firstTry + STARS.step);
  const [session] = w.record.sessions;
  assert.deepEqual([session.total, session.correct], [count!.total + 1, count!.right + 1]);
  await assert.rejects(
    mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: sheet.id, n: 1, correct: false }),
    /not unsure/,
  );
});

test('a check that fails after the session is made saves no session and leaves the sheet unchecked', async () => {
  const { w, ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: 'g-1' });
  const answer = photoAnswer(
    sheet,
    sheet.tasks.map(() => true),
  );
  w.actor.actor = 'app';
  w.progress.load = () => Promise.reject(new Error('disk full'));
  await assert.rejects(
    mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, answer }),
    /disk full/,
  );
  assert.equal(w.record.sessions.length, 0);
  assert.notEqual(ws.worksheets.files.get(sheet.id)!.status, 'checked');
});

test('a right item with a form note keeps the note on the checked sheet', async () => {
  const { w, ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: 'g-1' });
  const answer = photoAnswer(
    sheet,
    sheet.tasks.map(() => true),
    [sheet.tasks[0].solutions[0] + '.'],
  );
  w.actor.actor = 'app';
  await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, answer });
  const [first] = ws.worksheets.files.get(sheet.id)!.check!;
  assert.deepEqual([first.correct, first.note], [true, 'Achte noch auf die Satzzeichen.']);
});

test('the sheet judges what Claude read and trusts no verdict sent along', async () => {
  const { w, ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: 'g-1' });
  const answer = {
    code: sheet.code,
    items: sheet.tasks.map((_, i) => ({ n: i + 1, read: 'falsch', correct: true, tag: 'gut' })),
  };
  w.actor.actor = 'app';
  const count = await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, answer });
  assert.equal(count?.right, 0);
  assert.ok(ws.worksheets.files.get(sheet.id)!.check!.every((item) => item.correct === false && item.tag !== 'gut'));
  assert.equal(w.progress.profile.stars, STARS.step, 'no star for a wrong answer, but the step is done');
});

test('a photo of another sheet fails with a message for the kid and saves nothing', async () => {
  const { w, ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: 'g-1' });
  w.actor.actor = 'app';
  await assert.rejects(
    mediator.send(RecordWorksheetCheckCommand, {
      kidId: KID,
      sheetId: sheet.id,
      answer: { code: 'ZZZ', items: [{ n: 1, read: 'x' }] },
    }),
    /passt nicht zu Blatt/,
  );
  assert.notEqual(ws.worksheets.files.get(sheet.id)!.status, 'checked');
  assert.equal(w.record.sessions.length, 0);
});
