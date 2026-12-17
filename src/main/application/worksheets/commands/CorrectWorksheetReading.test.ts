import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkedWithMissing, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { KidError } from '../../../domain/KidError.ts';
import { STARS } from '../../../domain/progress/rewards.ts';
import { CorrectWorksheetReadingCommand } from './CorrectWorksheetReading.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';

const KID = 'kim';

test('what the kid types for a missing task is judged by the app and counts in the session', async () => {
  const world = worksheetMediator();
  const { w, ws, mediator, raised } = world;
  const { sheet, missing } = await checkedWithMissing(world);
  const before = structuredClone(w.record.sessions[0]);
  const [right, wrong] = missing;
  const solution = sheet.tasks[right - 1].solutions[0];
  assert.deepEqual(
    await mediator.send(CorrectWorksheetReadingCommand, { kidId: KID, sheetId: sheet.id, n: right, read: solution }),
    { correct: true },
  );
  assert.deepEqual(
    await mediator.send(CorrectWorksheetReadingCommand, { kidId: KID, sheetId: sheet.id, n: wrong, read: 'falsch' }),
    { correct: false },
  );
  const items = ws.worksheets.files.get(sheet.id)!.check!;
  assert.deepEqual(
    items.filter((i) => i.n === right || i.n === wrong).map((i) => [i.read, i.correct, i.missing]),
    [
      [solution, true, undefined],
      ['falsch', false, undefined],
    ],
  );
  const [session] = w.record.sessions;
  assert.deepEqual(
    [session.total, session.correct, session.stars],
    [before.total + 2, before.correct + 1, before.stars + STARS.firstTry],
  );
  assert.ok(raised().includes('WorksheetReadingCorrected'));
});

test('a task already judged or an empty reading is refused for the kid', async () => {
  const world = worksheetMediator();
  const { mediator } = world;
  const { sheet, missing } = await checkedWithMissing(world);
  await assert.rejects(
    mediator.send(CorrectWorksheetReadingCommand, { kidId: KID, sheetId: sheet.id, n: 2, read: 'x' }),
    (e) => e instanceof KidError && /schon geprüft/.test(e.message),
  );
  await assert.rejects(
    mediator.send(CorrectWorksheetReadingCommand, { kidId: KID, sheetId: sheet.id, n: missing[0], read: '  ' }),
    KidError,
  );
  const open = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  await assert.rejects(
    mediator.send(CorrectWorksheetReadingCommand, { kidId: KID, sheetId: open.id, n: 1, read: 'x' }),
    /noch nicht geprüft/,
  );
});
