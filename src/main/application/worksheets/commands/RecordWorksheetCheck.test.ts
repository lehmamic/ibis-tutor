import assert from 'node:assert/strict';
import { test } from 'node:test';

import { worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { ClarifyWorksheetItemCommand } from './ClarifyWorksheetItem.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';
import { RecordWorksheetCheckCommand } from './RecordWorksheetCheck.ts';

const KID = 'kim';

test('a checked free sheet ticks off its step, counts the stars, and a clarified item counts later', async () => {
  const { w, ws, mediator, raised } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: 'g-1' });
  assert.equal(sheet.stepId, undefined);
  const items = sheet.tasks.map((_, i) => ({ n: i + 1, read: 'x', correct: i === 0 ? null : i % 2 === 1 }));
  w.actor.actor = 'app';
  const count = await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, items });
  assert.equal(count?.unsure.length, 1);
  const saved = ws.worksheets.files.get(sheet.id)!;
  assert.deepEqual([saved.status, saved.stepId, saved.goalId], ['checked', 's-1', 'g-1']);
  const step = (await w.goals.read(KID)).step('s-1')!.state;
  assert.equal(step.status, 'done');
  assert.deepEqual(step.result, { right: count!.right, total: count!.total, worksheetId: sheet.id });
  assert.equal(w.progress.profile.stars, count!.right * 15);
  assert.ok(raised().includes('WorksheetChecked'));
  assert.equal(
    await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, items }),
    null,
    'checked once only',
  );

  w.actor.actor = 'ibis';
  assert.equal(
    await mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: sheet.id, n: 1, correct: true }),
    'Task 1 counts as right now.',
  );
  assert.equal(w.progress.profile.stars, (count!.right + 1) * 15);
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
  const items = sheet.tasks.map((_, i) => ({ n: i + 1, read: 'x', correct: true }));
  w.actor.actor = 'app';
  w.progress.load = () => Promise.reject(new Error('disk full'));
  await assert.rejects(
    mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, items }),
    /disk full/,
  );
  assert.equal(w.record.sessions.length, 0);
  assert.notEqual(ws.worksheets.files.get(sheet.id)!.status, 'checked');
});

test('a right item with a form note keeps the note on the checked sheet', async () => {
  const { w, ws, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: 'g-1' });
  const items = sheet.tasks.map((_, i) => ({
    n: i + 1,
    read: 'x',
    correct: true,
    ...(i === 0 ? { tag: 'Form: Leerschlag', note: 'Achte noch auf die Leerschläge.' } : {}),
  }));
  w.actor.actor = 'app';
  await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, items });
  assert.equal(ws.worksheets.files.get(sheet.id)!.check?.[0].note, 'Achte noch auf die Leerschläge.');
});
