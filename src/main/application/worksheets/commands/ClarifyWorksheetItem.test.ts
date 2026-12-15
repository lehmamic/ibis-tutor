import assert from 'node:assert/strict';
import { test } from 'node:test';

import { photoAnswer, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { STARS } from '../../../domain/progress/rewards.ts';
import { ClarifyWorksheetItemCommand } from './ClarifyWorksheetItem.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';
import { RecordWorksheetCheckCommand } from './RecordWorksheetCheck.ts';

const KID = 'kim';

test('an unknown or unchecked worksheet cannot be clarified', async () => {
  const { w, mediator } = worksheetMediator();
  w.actor.actor = 'ibis';
  await assert.rejects(
    mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: 'ws-none', n: 1, correct: true }),
    /Unknown or unchecked worksheet/,
  );
});

test('a worksheet id without the ws- prefix is rejected', async () => {
  const { w, mediator } = worksheetMediator();
  w.actor.actor = 'ibis';
  await assert.rejects(
    mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: 'abc', n: 1, correct: true }),
    /worksheet id looks like ws-/,
  );
});

test('a clarified item is counted by the session, and a failed clarify leaves the session as it was', async () => {
  const { w, mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: 'g-1' });
  const answer = photoAnswer(
    sheet,
    sheet.tasks.map((_, i) => (i < 2 ? null : true)),
  );
  w.actor.actor = 'app';
  const count = await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, answer });
  const before = structuredClone(w.record.sessions[0]);
  w.actor.actor = 'ibis';
  const load = w.progress.load.bind(w.progress);
  w.progress.load = () => Promise.reject(new Error('disk full'));
  await assert.rejects(
    mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: sheet.id, n: 1, correct: true }),
    /disk full/,
  );
  assert.deepEqual(w.record.sessions[0], before);
  w.progress.load = load;
  await mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: sheet.id, n: 1, correct: true });
  await mediator.send(ClarifyWorksheetItemCommand, { kidId: KID, worksheetId: sheet.id, n: 2, correct: false });
  const [session] = w.record.sessions;
  assert.deepEqual(
    [session.total, session.correct, session.stars],
    [count!.total + 2, count!.right + 1, before.stars + STARS.firstTry],
  );
});
